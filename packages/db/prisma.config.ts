import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { defineConfig } from "prisma/config";

function applyEnvFile(filePath: string | null | undefined): void {
  if (!filePath) return;
  const resolved = resolve(filePath);
  if (!existsSync(resolved)) return;
  try {
    const parsed = dotenv.parse(readFileSync(resolved, "utf8"));
    for (const [key, value] of Object.entries(parsed)) {
      const current = process.env[key];
      if (current === undefined || current.trim() === "") {
        if (value.trim() !== "") {
          process.env[key] = value;
        }
      }
    }
  } catch {
    // Ignore optional unreadable .env files
  }
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const explicitEnvFile =
  process.env.ENV_FILE?.trim() || process.env.SCACE_ENV_FILE?.trim();
for (const candidate of [
  explicitEnvFile,
  resolve(process.cwd(), ".env"),
  resolve(__dirname, "../../.env"),
  resolve(process.cwd(), "../../.env"),
]) {
  applyEnvFile(candidate);
}

const configuredDatabaseUrl =
  process.env.DATABASE_URL?.trim() ||
  "postgresql://scace:scace_dev_password@localhost:5432/scace_db?schema=public";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: configuredDatabaseUrl,
  },
});
