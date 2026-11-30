import {Generator, getConfig} from '@tanstack/router-generator';
import path from 'node:path';

const root = process.cwd();
const config = getConfig(
  {
    routesDirectory: path.resolve('src/routes'),
    generatedRouteTree: path.resolve('src/routeTree.gen.ts'),
    quoteStyle: 'single',
    semicolons: true,
  },
  root,
);

const gen = new Generator({config, root});
await gen.run();
