// Every import of Firebase in the app goes to the files in src/devices/base, which hand on Firebase’s own functions, or a
// stand-in on a device of “As a learner”. Used by vite.config.ts and test/vite.config.ts, which gives its own `real` files.
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const base = path.join(root, 'src/devices/base') + '/', functions = path.join(root, 'functions') + '/';
export const LAYERED = ['app', 'auth', 'database', 'firestore', 'functions', 'messaging'];

export const deviceLayer = ({ real = {}, server = path.join(root, 'src/devices/server/shims.ts') } = {}) => ({
  name: 'device-layer',
  enforce: 'pre',
  resolveId(id, from = '') {
    const [, part] = /^firebase\/([a-z]+)$/.exec(id) ?? [];
    if (part && LAYERED.includes(part)) {
      const asked = from.split('?')[0];
      if (asked.startsWith(base)) return real[id] ?? null;
      if (!asked.includes('/node_modules/')) return base + part + '.ts';
    }
    // The server’s own rules run on the desk over its stand-in database. What they take from the server’s kit is in one file.
    if (server && /^firebase-(admin|functions)\//.test(id) && from.startsWith(functions)) return server;
    return null;
  },
});

/** For a build made with esbuild (a script's or a test's), where every part asked for later is put in the one file: the desk
 *  of devices stays out, and what the server's rules take from the server's kit is in the same one file. Put it first. */
export const withoutDesk = () => ({
  name: 'without-desk',
  setup(b) {
    b.onResolve({ filter: /\/devices\/(LearnerDesk|PhoneDesk)$/ }, (a) => (a.kind === 'dynamic-import' ? { path: a.path, namespace: 'no-desk' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'no-desk' }, () => ({ contents: 'export const LearnerDesk = null, PhoneDesk = null;', loader: 'js' }));
    b.onResolve({ filter: /^firebase-(admin|functions)\// }, (a) => (a.importer.startsWith(functions) ? { path: path.join(root, 'src/devices/server/shims.ts') } : undefined));
  },
});
