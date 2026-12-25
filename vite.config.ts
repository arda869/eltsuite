import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error a plain script, shared with the scripts that build the app
import { emojiWords } from './scripts/emoji-vite.mjs';

// Each build gets an id; the app checks /version.json to offer a refresh after a deploy.
const BUILD = String(Date.now());
const versionFile = (): Plugin => ({
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
  },
});

export default defineConfig({
  plugins: [emojiWords(), react(), versionFile()],
  // The check of suggestions (functions/collab) is shared with the server, which has a Yjs of its own.
  resolve: { dedupe: ['yjs'] },
  define: { __BUILD__: JSON.stringify(BUILD) },
});
