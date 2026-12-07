import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';

await mkdir('node_modules/.cache/contexto-pt', { recursive: true });
const file = 'node_modules/.cache/contexto-pt/core.test.mjs';
const bundle = await build({ entryPoints: ['tests/core.test.ts'], bundle: true, platform: 'node',
  format: 'esm', packages: 'external', write: false });
await writeFile(file, bundle.outputFiles[0].text);
const tests = run({ files: [file] });
tests.on('test:fail', () => { process.exitCode = 1; });
tests.compose(spec).pipe(process.stdout);
