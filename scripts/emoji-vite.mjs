// Draws our emoji in everything the app shows: the app's own files get their elements from src/emoji/jsx-runtime.ts,
// which hands them on to React's. For every Vite config that builds the app. Without it people see their device's emoji.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url)).split(path.sep).join('/');
export const emojiWords = () => ({
  name: 'emoji-words',
  enforce: 'pre',
  resolveId: (id, from) => (/^react\/jsx-(dev-)?runtime$/.test(id) && from && from.split(path.sep).join('/').startsWith(src) && !from.includes('/emoji/jsx-') ? `${src}emoji/${id.slice(6)}.ts` : null),
});
