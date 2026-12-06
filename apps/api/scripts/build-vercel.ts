/**
 * Writes the Vercel Build Output (v3): one function holding the whole api as a single bundle, and a route that sends every path to it.
 *
 * Vercel's own TypeScript builder cannot run this repo: it emits ESM with extensionless relative imports, which Node
 * rejects, and `@you-are/shared` is exported as TypeScript source from node_modules, which Node will not run either.
 * Bundling resolves both, and leaves no node_modules to trace.
 */
import { build } from 'esbuild';
import { mkdir, rm, writeFile } from 'node:fs/promises';

const OUTPUT = '.vercel/output';
const FUNCTION = `${OUTPUT}/functions/index.func`;

await rm(OUTPUT, { recursive: true, force: true });
await mkdir(FUNCTION, { recursive: true });

await build({
  entryPoints: ['src/handler.ts'],
  outfile: `${FUNCTION}/index.mjs`,
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  // Some dependencies are CommonJS and call require() at load time, which an ES module does not define.
  banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
  logLevel: 'info',
});

await writeFile(
  `${FUNCTION}/.vc-config.json`,
  JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 300 }, null, 2),
);
await writeFile(`${FUNCTION}/package.json`, JSON.stringify({ type: 'module' }));
await writeFile(
  `${OUTPUT}/config.json`,
  JSON.stringify({ version: 3, routes: [{ handle: 'filesystem' }, { src: '/(.*)', dest: '/index' }] }, null, 2),
);
