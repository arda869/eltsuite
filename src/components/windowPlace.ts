// A window keeps its place on the screen.
//
// 1. Its size. A window whose page changes (tabs, steps, a search, something loading) has one fixed
//    size: `steady`, with `--wn-w` and `--wn-h`. Any other window is as tall as what is on its page
//    when it opens, and stays that tall from the first click or key in it: a fold, an error or an
//    added row makes the page scroll, and what is new comes into sight. Nothing moves under the pointer.
// 2. Messages (saved, copied, Undo) go beside a window, never over it. Where a window leaves no room,
//    they go over its header, clear of Close, the page and the buttons. On a phone they stand above the
//    sheet, at the top of the screen.

import { onPhone } from '../lib/useMedia';

const windows: HTMLElement[] = [];
const ROOM = 200, GAP = 16;

function placeMessages() {
  const root = document.documentElement;
  if (onPhone()) { root.removeAttribute('data-messages'); return; } // above the sheet (undo-toast.css)
  const boxes = windows.filter((w) => w.ownerDocument === document && w.getClientRects().length).map((w) => {
    // Where it will be, not where the opening animation has it.
    const r = w.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return { left: cx - w.offsetWidth / 2, right: cx + w.offsetWidth / 2, top: cy - w.offsetHeight / 2, bottom: cy + w.offsetHeight / 2, close: w.querySelector<HTMLElement>('.win-acts')?.offsetWidth ?? 36 };
  });
  if (!boxes.length) { root.removeAttribute('data-messages'); return; }
  const left = Math.min(...boxes.map((b) => b.left)), right = Math.max(...boxes.map((b) => b.right)), bottom = Math.max(...boxes.map((b) => b.bottom)), top = boxes.at(-1)!;
  const set = (at: string, l: string, r: string, t: string, b: string, w: number) => {
    root.setAttribute('data-messages', at);
    for (const [k, v] of Object.entries({ l, r, t, b, w: `${Math.floor(w)}px` })) root.style.setProperty(`--msg-${k}`, v);
  };
  if (left >= ROOM + 2 * GAP) set('beside', `${GAP}px`, 'auto', 'auto', `${GAP}px`, Math.min(320, left - 2 * GAP));
  else if (innerWidth - right >= ROOM + 2 * GAP) set('beside', 'auto', `${GAP}px`, 'auto', `${GAP}px`, Math.min(320, innerWidth - right - 2 * GAP));
  else if (innerHeight - bottom >= 96) set('under', `${GAP}px`, 'auto', 'auto', `${GAP}px`, innerWidth - 2 * GAP);
  else { const w = Math.min(600, top.right - top.left - top.close - 36); set('header', 'auto', `${Math.round(innerWidth - top.right + top.close + 20)}px`, `${Math.round(top.top + 12)}px`, 'auto', w); }
}

/** Something open that isn't a window: messages go beside it while it stands where they come up (the middle of the bottom). */
export function keepClear(el: HTMLElement): () => void {
  const inTheWay = () => { const r = el.getBoundingClientRect(); return r.bottom > innerHeight - 96 && r.right > innerWidth / 2 - 320 && r.left < innerWidth / 2 + 320; };
  const look = () => { const at = windows.indexOf(el), on = inTheWay(); if (on === at >= 0) return; if (on) windows.push(el); else windows.splice(at, 1); placeMessages(); };
  const size = new ResizeObserver(look);
  size.observe(el);
  window.addEventListener('resize', look);
  document.addEventListener('pointerup', look);
  return () => { size.disconnect(); window.removeEventListener('resize', look); document.removeEventListener('pointerup', look); const at = windows.indexOf(el); if (at >= 0) windows.splice(at, 1); placeMessages(); };
}

export function keepPlace(el: HTMLElement): () => void {
  windows.push(el);
  const doc = el.ownerDocument, win = doc.defaultView ?? window;
  const page = () => el.querySelector<HTMLElement>(':scope > .wn-body');
  let held = false;
  const hold = () => {
    if (held || el.classList.contains('steady') || !el.offsetHeight) return;
    held = true;
    el.style.height = `${el.offsetHeight}px`;
  };
  // The screen turned or the browser window changed: as tall as its page again, then held.
  const again = () => {
    if (held) { held = false; el.style.height = ''; hold(); }
    placeMessages();
  };
  el.addEventListener('pointerdown', hold, true);
  el.addEventListener('keydown', hold, true);
  el.addEventListener('input', hold, true);
  win.addEventListener('resize', again);
  const size = new ResizeObserver(placeMessages);
  size.observe(el);
  const moved = () => placeMessages();
  doc.addEventListener('pointerup', moved);
  // An error that appears where the page has to scroll to show it comes into sight.
  const news = new MutationObserver((all) => {
    const box = page();
    if (!box || box.scrollHeight <= box.clientHeight + 1) return;
    for (const m of all) for (const n of m.addedNodes) {
      if (!(n instanceof win.HTMLElement)) continue;
      const alert = n.matches('[role="alert"], .err') ? n : n.querySelector<HTMLElement>('[role="alert"], .err');
      if (alert) { alert.scrollIntoView({ block: 'nearest' }); return; }
    }
  });
  news.observe(el, { childList: true, subtree: true });
  placeMessages();
  return () => {
    el.removeEventListener('pointerdown', hold, true);
    el.removeEventListener('keydown', hold, true);
    el.removeEventListener('input', hold, true);
    win.removeEventListener('resize', again);
    doc.removeEventListener('pointerup', moved);
    size.disconnect();
    news.disconnect();
    // One that has closed keeps it: its picture, made after this, fades at the size it had (lib/leaving.ts).
    if (held && el.isConnected) el.style.height = '';
    const at = windows.indexOf(el);
    if (at >= 0) windows.splice(at, 1);
    placeMessages();
  };
}
