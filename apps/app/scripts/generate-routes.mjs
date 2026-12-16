import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
process.chdir(appDir);

let Generator;
let getConfig;

try {
  const mod = await import('@tanstack/router-generator');
  Generator = mod.Generator;
  getConfig = mod.getConfig;
} catch (err) {
  const pnpmDirs = [
    path.resolve(process.cwd(), 'node_modules/.pnpm'),
    path.resolve(process.cwd(), '../../node_modules/.pnpm'),
  ];
  let fallbackFound = false;
  for (const pnpmDir of pnpmDirs) {
    if (!existsSync(pnpmDir)) continue;
    const entries = readdirSync(pnpmDir);
    const genEntry = entries.find((e) => e.startsWith('@tanstack+router-generator@'));
    if (genEntry) {
      const targetPath = path.resolve(
        pnpmDir,
        genEntry,
        'node_modules/@tanstack/router-generator/dist/esm/index.js',
      );
      if (existsSync(targetPath)) {
        const mod = await import(`file://${targetPath}`);
        Generator = mod.Generator;
        getConfig = mod.getConfig;
        fallbackFound = true;
        break;
      }
    }
  }
  if (!fallbackFound) {
    throw err;
  }
}

const generator = new Generator({ config: getConfig() });
await generator.run();
console.log('TanStack Router route tree generated successfully.');

