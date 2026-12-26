import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../styles.css';
import '../../cohesion.css';
import '../../controls.css';
import '../../minigames/mini-file.css';
import '../../pages/minigame-page.css';
import './game.css';
import { fileAt } from '../files';
import { openLesson } from '../opening';
import { ASSET, type GamePackage } from '../package';

// The page of a game downloaded on its own: the game on the whole screen, behind the cover every downloaded file has
// (cover.ts). Nothing here can reach the network, and nothing a player does or says leaves the device.

declare global { interface Window { __eltGames?: Record<string, string>; __eltLetters?: () => string; __eltFile?: (id: string) => string } }

export const data = JSON.parse(document.getElementById('offline-data')!.textContent!) as GamePackage;
// Its picture stands in the file once: the screen the game starts from has the cover’s.
window.__eltGames = { [data.art]: document.querySelector<HTMLImageElement>('#offline-loading .cv-art img')?.src ?? '' };
// Its recordings and pictures, wherever the app asks for one by its id (scripts/build-offline.mjs puts this in media.ts).
window.__eltFile = (id) => fileAt(ASSET + id);
// The letters of the 3D signs are the page's own: their file is read from its styles.
window.__eltLetters = () => { for (const s of document.styleSheets) for (const r of s.cssRules) if (r instanceof CSSFontFaceRule && r.style.getPropertyValue('font-family').includes('Lilita')) return /url\("?([^")]+)/.exec(r.style.getPropertyValue('src'))?.[1] ?? ''; return ''; };

// Some of a device's voices send their words to the company that makes them, and so does listening to a learner in some
// browsers. Only voices on the device speak here, and learners type instead of speaking.
try {
  const synth = window.speechSynthesis, all = synth?.getVoices.bind(synth);
  if (synth && all) synth.getVoices = () => all().filter((v) => v.localService);
  for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, name, { value: undefined, configurable: true });
} catch { /* it goes on without a voice */ }

/** Something kept on this device for this file. A browser may not let a file keep anything: then it lasts until the page closes. */
export const keep = {
  read<T>(what: string): T | null { try { return JSON.parse(localStorage.getItem(`elt.game.${data.id}.${what}`) ?? 'null') as T | null; } catch { return null; } },
  write(what: string, value: unknown) { try { if (value === null) localStorage.removeItem(`elt.game.${data.id}.${what}`); else localStorage.setItem(`elt.game.${data.id}.${what}`, JSON.stringify(value)); } catch { /* as above */ } },
};

export function open(game: ReactNode) {
  document.documentElement.dataset.look = data.look;
  createRoot(document.getElementById('root')!).render(
    <main className="mini-guest is-playing"><h1 className="sr-only">{data.title}</h1><div className="mini-room"><div className="mini-stage">{game}</div></div></main>,
  );
  void openLesson();
}
