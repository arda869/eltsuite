import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error a plain script, shared with the scripts that build the app
import { emojiWords } from './scripts/emoji-vite.mjs';
// @ts-expect-error a plain script
import { deviceLayer } from './scripts/device-layer.mjs';

// Each build gets an id; the app checks /version.json to offer a refresh after a deploy.
const BUILD = String(Date.now());
const versionFile = (): Plugin => ({
  name: 'version-file',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD }) });
  },
});

export default defineConfig({
  plugins: [deviceLayer(), emojiWords(), react(), versionFile()],
  // The check of suggestions (functions/collab) is shared with the server, which has a Yjs of its own.
  resolve: { dedupe: ['yjs'] },
  define: { __BUILD__: JSON.stringify(BUILD) },
  // device.html: a device on the desk of “As a learner” (src/devices).
  build: { rollupOptions: { input: ['index.html', 'device.html'] } },
});
