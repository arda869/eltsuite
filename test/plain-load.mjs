import { build } from 'esbuild';

/** The plain text form of tasks (src/lib/plain), bundled as it is: it needs no browser and no Firebase. */
export async function loadPlain(more = '') {
  const parts = ['read', 'task', 'write', 'forms', 'same', 'kept', 'guide', 'html', 'syntax'].map((m) => `export * from './src/lib/plain/${m}.ts';`).join(' ');
  const out = await build({ stdin: { contents: parts + more, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', write: false, jsx: 'automatic', logLevel: 'error' });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
}
