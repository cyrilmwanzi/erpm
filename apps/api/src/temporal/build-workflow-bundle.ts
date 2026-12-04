import { bundleWorkflowCode } from "@temporalio/worker";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const apiRoot = resolve(__dirname, "../..");

async function main() {
  const tsWorkflowsPath = resolve(apiRoot, "src/temporal/workflows/index.ts");
  const workflowsPath = existsSync(tsWorkflowsPath)
    ? tsWorkflowsPath
    : resolve(__dirname, "./workflows/index.js");
  const outputPath = resolve(apiRoot, "dist/temporal/workflow-bundle.js");

  const { code } = await bundleWorkflowCode({
    workflowsPath,
  });

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, code, "utf8");
  console.log(`[temporal] Bundled workflows -> ${outputPath}`);
}

main().catch((err) => {
  console.error("[temporal] Failed to bundle workflows:", err);
  process.exit(1);
});
