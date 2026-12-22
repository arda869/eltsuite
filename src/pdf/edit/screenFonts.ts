import { useEffect, useState } from 'react';
import { letterFont } from './client';
import { closest, shipped, type Shipped } from './fontChoice';
import type { Block, EditRun } from './types';

// The fonts to type with: the page's own letters when the browser can use them, and otherwise the
// closest of ours. Every one is given the same height, so a line sits where the page has it.
export type FontFor = (r: EditRun) => { family: string; bold: boolean; italic: boolean };
const HEIGHT = { ascentOverride: '80%', descentOverride: '20%', lineGapOverride: '0%' };
const own = new Map<string, Promise<string>>(); // the page's fonts, by file and font: '' when they can't be used
const ours = new Set<string>();
let count = 0;

function loadOurs(s: Shipped): Promise<unknown> {
  if (ours.has(s.key)) return Promise.resolve();
  ours.add(s.key);
  return Promise.all(s.files.map((f, i) => { if (!f) return; const face = new FontFace(`pdf-${s.key}`, `url(${import.meta.env.BASE_URL}fonts/${f})`, { weight: i % 2 ? '700' : '400', style: i > 1 ? 'italic' : 'normal', ...HEIGHT }); document.fonts.add(face); return face.load(); })).catch((e) => { console.error(e); ours.delete(s.key); });
}
function loadOwn(src: string, rev: number, page: number, letter: number, key: string): Promise<string> {
  const id = `${src}#${rev}|${key}`;
  if (!own.has(id)) own.set(id, letterFont({ src, rev }, page, letter).then(async (b) => {
    if (!b) return '';
    const name = `pdf-own-${++count}`, face = new FontFace(name, b as BufferSource, HEIGHT);
    await face.load();
    document.fonts.add(face);
    return name;
  }).catch(() => ''));
  return own.get(id)!;
}

export function useFonts(src: string, rev: number, page: number, b: Block, runs: EditRun[], instead?: string): { css: FontFor; ready: number } {
  const [names, setNames] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(0);
  const near = (r: EditRun): Shipped => { const st = b.styles[r.s]; return shipped(r.f ?? '') ?? shipped(instead ?? '') ?? closest(st?.label ?? '', st?.kind === 'hand' ? 'sans' : st?.kind ?? 'sans')[0]; };
  const chosen = [...new Set(runs.map((r) => r.f ?? ''))].join() + (instead ?? '');
  useEffect(() => {
    let live = true;
    void (async () => {
      const got: Record<string, string> = {};
      await Promise.all(Object.entries(b.styles).map(async ([s, st]) => { got[st.key] = await loadOwn(src, rev, page, +s, st.key); }));
      await Promise.all(runs.map((r) => (r.f || instead || !got[b.styles[r.s]?.key]) && loadOurs(near(r))));
      if (live) { setNames(got); setReady((n) => n + 1); }
    })();
    return () => { live = false; };
  }, [src, rev, page, b, chosen]); // eslint-disable-line react-hooks/exhaustive-deps
  const css: FontFor = (r) => {
    const st = b.styles[r.s], mine = !r.f && !instead ? names[st?.key ?? ''] : '', bold = r.b ?? st?.bold ?? false, italic = r.i ?? st?.italic ?? false;
    // The page's own bold is bold already; asking again would thicken it.
    if (mine) return { family: `"${mine}"`, bold: bold && !st?.bold, italic: italic && !st?.italic };
    return { family: `"pdf-${near(r).key}"`, bold, italic };
  };
  return { css, ready };
}
