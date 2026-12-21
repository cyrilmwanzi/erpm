import "./instrument.js";
import "./config/env.js";
import "reflect-metadata";
import cors, { type FastifyCorsOptions } from "@fastify/cors";
import multipart, { type FastifyMultipartOptions } from "@fastify/multipart";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import * as Sentry from "@sentry/nestjs";
import { Readable } from "node:stream";
import { AppModule } from "./app.module.js";
import {
  API_CORS_ALLOWED_HEADERS,
  API_CORS_EXPOSED_HEADERS,
  API_CORS_METHODS,
  isApiCorsOriginAllowed,
} from "./auth/api-cors.utils.js";
import {
  authRedisClient,
  normalizeForwardedProxyHeaders,
} from "./auth/auth.config.js";
import { getEnv } from "./config/env.js";
import { sanitizeRequestId } from "./observability/scrubbing.utils.js";

function isHealthCheckUrl(url?: string): boolean {
  if (!url) return false;
  const firstPart = url.split("?")[0];
  const pathname = (firstPart ? firstPart.replace(/\/+$/, "") : "") || "/";
  return (
    pathname === "/api/v1/health" ||
    pathname.startsWith("/api/v1/health/") ||
    pathname === "/health" ||
    pathname === "/healthz" ||
    pathname === "/live" ||
    pathname === "/ready" ||
    pathname === "/api/auth/ok"
  );
}

async function bootstrap() {
  const env = getEnv();
  const logger = new Logger("Bootstrap");

  const fastifyAdapter = new FastifyAdapter({
    logger: env.NODE_ENV !== "test",
    trustProxy: true,
    ignoreTrailingSlash: true,
  });

  const fastifyInstance = fastifyAdapter.getInstance();

  fastifyInstance.addHook("onRoute", (routeOptions) => {
    if (isHealthCheckUrl(routeOptions.url)) {
      routeOptions.logLevel = "silent";
    }
  });

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    fastifyAdapter,
    {
      bodyParser: false,
    },
  );

  const corsOptions: FastifyCorsOptions = {
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (isApiCorsOriginAllowed(origin, env)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
    methods: API_CORS_METHODS,
    allowedHeaders: API_CORS_ALLOWED_HEADERS,
    exposedHeaders: API_CORS_EXPOSED_HEADERS,
  };
  await app.register(cors as any, corsOptions);

  const multipartOptions: FastifyMultipartOptions = {
    limits: {
      fileSize: env.STORAGE_MAX_FILE_BYTES,
      files: 1,
    },
  };
  await app.register(multipart as any, multipartOptions);

  app.enableShutdownHooks();

  fastifyInstance.addHook("onRequest", async (request, reply) => {
    if (isHealthCheckUrl(request.raw.url ?? request.url)) {
      (request as unknown as { log: typeof fastifyInstance.log }).log =
        fastifyInstance.log.child({}, { level: "silent" });
    }

    normalizeForwardedProxyHeaders(request.raw.headers);
    normalizeForwardedProxyHeaders(request.headers);

    const requestId = sanitizeRequestId(
      request.headers["x-request-id"] ?? request.id,
    );
    (request as unknown as { requestId?: string }).requestId = requestId;
    reply.header("X-Request-Id", requestId);
    const reqUrl = request.raw.url ?? request.url;
    if (reqUrl === "/api/auth" || reqUrl.startsWith("/api/auth/")) {
      reply.raw.setHeader("X-Request-Id", requestId);
    }
    Sentry.getIsolationScope().setTag("request_id", requestId);
  });

  fastifyInstance.addHook("preParsing", async (request, _reply, payload) => {
    if (
      request.method !== "POST" ||
      !request.url.startsWith("/api/v1/crm/webhooks/")
    ) {
      return payload;
    }
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    const maxBytes = 1024 * 1024;
    for await (const chunk of payload) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.byteLength;
      if (totalBytes > maxBytes) {
        const err = new Error("Webhook payload exceeds 1 MiB limit.") as Error & {
          statusCode?: number;
        };
        err.statusCode = 413;
        throw err;
      }
      chunks.push(buf);
    }
    const rawBuffer = Buffer.concat(chunks);
    (request as unknown as { crmRawBody?: Buffer }).crmRawBody = rawBuffer;
    return Readable.from(rawBuffer);
  });

  fastifyInstance.addHook("onClose", async () => {
    await Promise.allSettled([
      Sentry.flush(2000),
      authRedisClient.status !== "end" ? authRedisClient.quit() : Promise.resolve(),
    ]);
  });

  await app.listen(env.PORT, env.HOST);
  logger.log(`Scace API (Fastify) listening on http://${env.HOST}:${env.PORT}`);
}

bootstrap().catch((error: unknown) => {
  console.error("Failed to start Scace API:", error);
  process.exit(1);
});
