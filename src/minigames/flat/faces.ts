import { createElement, Fragment } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { avatarByKey, loadPhoto } from '../../components/avatars';

// The learner's own picture, as one that can be drawn on a canvas. Somebody without one gets one of these, always the same.
const SPARE = ['fox', 'owl', 'frog', 'panda', 'penguin', 'koala', 'chick', 'tiger'];
const made = new Map<string, Promise<HTMLImageElement | null>>();
/** key: the picture's name, or a photo. id: whose it is. */
export function faceOf(key: string | undefined, id: string): Promise<HTMLImageElement | null> {
  const k = key || SPARE[[...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7) % SPARE.length]; if (!made.has(k)) made.set(k, draw(k)); return made.get(k)!;
}
async function draw(k: string): Promise<HTMLImageElement | null> {
  let src = '';
  if (k.startsWith('photo:')) src = await loadPhoto(k.slice(6));
  else {
    const a = avatarByKey(k) ?? avatarByKey('fox')!, at = document.createElement('div'), root = createRoot(at);
    await Promise.resolve(); flushSync(() => root.render(createElement('svg', { xmlns: 'http://www.w3.org/2000/svg', width: 256, height: 256, viewBox: '0 0 64 64' }, createElement(Fragment, null, createElement('rect', { width: 64, height: 64, fill: a.bg }), a.art))));
    src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(at.innerHTML); root.unmount();
  }
  if (!src) return null;
  return new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });
}
