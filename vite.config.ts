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

// The iPhone app's copy of the site (npm run build:ios) goes beside the website's, never in its place.
const APP = process.env.ELT_APP === 'ios';
// The app starts without a connection, so its letters come from inside it and not from Google Fonts.
const FACES: [string, string, string][] = [['Fraunces', '100 900', 'Fraunces.ttf'], ['Karla', '200 800', 'Karla.ttf'], ['Kalam', '400', 'kalam/kalam-latin-400-normal.woff2'], ['Atkinson Hyperlegible', '400', 'atkinson/Regular.ttf'], ['Atkinson Hyperlegible', '700', 'atkinson/Bold.ttf'], ['Noto Sans', '400', 'noto/noto-sans-latin-400-normal.woff2']];
const appFonts = (): Plugin => ({
  name: 'app-fonts',
  transformIndexHtml: (html) => html.replace(/\s*<link rel="preconnect"[^>]*>/g, '').replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]+>/, `<style>${FACES.map(([name, weight, file]) => `@font-face{font-family:"${name}";font-weight:${weight};font-display:swap;src:url(/fonts/${file})}`).join('')}</style>`),
});

export default defineConfig({
  build: { outDir: APP ? 'dist-ios' : 'dist' },
  plugins: [emojiWords(), react(), versionFile(), ...(APP ? [appFonts()] : [])],
  // The check of suggestions (functions/collab) is shared with the server, which has a Yjs of its own.
  resolve: { dedupe: ['yjs'] },
  define: { __BUILD__: JSON.stringify(BUILD) },
});
