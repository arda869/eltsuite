// Bundles the app's Resource Hub code to run in Node. `firestore: 'admin'` puts firestore.cjs in place of
// firebase/firestore; 'web' keeps the real one, for the test that compares the two.
import { build } from 'esbuild';
import { withoutDesk } from '../device-layer.mjs';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../', import.meta.url));

export async function bundleApp(outfile, { firestore = 'admin' } = {}) {
  await build({
    stdin: { contents: `export * from './app.ts'; export { signIn } from '../../src/lib/firebase.ts';${firestore === 'admin' ? " export { store } from 'firebase/firestore';" : ''}`, resolveDir: here, loader: 'ts' },
    bundle: true, outfile, format: 'esm', platform: 'node', target: 'node22', logLevel: 'error', jsx: 'automatic', absWorkingDir: root,
    define: { 'import.meta.env': '{}' },
    loader: { '.css': 'empty', '.svg': 'text', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty', '.woff2': 'empty', '.mp3': 'empty' },
    banner: { js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);" },
    plugins: [withoutDesk(), {
      name: 'release-stand-ins',
      setup(b) {
        b.onResolve({ filter: /(^|\/)lib\/firebase(\.ts)?$|^\.\/firebase$/ }, args => /[\\/]src[\\/]/.test(args.importer) || args.path.includes('src/lib/firebase') ? { path: here + 'firebase.ts' } : undefined);
        b.onResolve({ filter: /^firebase\/firestore$/ }, () => firestore === 'admin' ? { path: here + 'firestore.cjs' } : { path: 'firebase/firestore', external: true });
        // Sign-in, the live database and server functions have no part in publishing: using one stops the run.
        b.onResolve({ filter: /^firebase\/(app|auth|database|functions|storage)$/ }, args => ({ path: args.path, namespace: 'not-here' }));
        // Asking for the service, as some files do when they load, is fine.
        b.onLoad({ filter: /.*/, namespace: 'not-here' }, args => ({ contents: `
          const refuse = name => () => { throw new Error('${args.path} ' + name + ' is not available in the release.'); };
          module.exports = Object.create(new Proxy({}, { get: (_, name) => typeof name !== 'string' || name === '__esModule' ? undefined : /^get[A-Z]/.test(name) ? () => ({}) : name === 'httpsCallable' ? () => refuse(name) : refuse(name) }));`, loader: 'js' }));
      },
    }],
  });
}
