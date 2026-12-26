import { inWords, ownEmoji, TEACHING } from '../../functions/emoji/teaching.js';
import { piecesOf } from './parse';

// Our pictures of emoji (public/emoji/<code>.svg). The text keeps the real character: a picture lies behind it and the
// character is made see-through, so the caret, copying, search and screen readers work as they always did, and nothing
// moves when it arrives. A picture is only used once it has loaded: until then, and for an emoji that has none yet
// (public/emoji/have.json says which do), people see their device's own.

let have: Set<string> | null = null, version = '', asking: Promise<void> | null = null;
const wanted = new Map<string, string>(), rules: string[] = [], sheets = new Map<Document, CSSStyleSheet>();
const page = () => typeof document !== 'undefined' && typeof Image !== 'undefined';
const address = (code: string, origin: string) => `${origin}/emoji/${code}.svg?v=${version}`;

export function setHave(list: { v?: string; codes?: string }) {
  version = list.v ?? '';
  have = new Set((list.codes ?? '').split(' ').filter(Boolean).flatMap((c) => { // “1f44d+”: also in the five skin tones
    if (!c.endsWith('+')) return [c];
    const one = c.slice(0, -1);
    return [one, ...['b', 'c', 'd', 'e', 'f'].map((t) => one.replace(/^[\da-f]+/, (first) => `${first}-1f3f${t}`))];
  }));
  if (page()) { TEACHING.forEach((e) => { if (!have!.has(e.code)) sayIt(e.code, e.char); }); wanted.forEach((text, code) => fetchPicture(code, text)); }
}
/** Which emoji have a picture: read once, the first time one is on the page, or when nothing else is going on. */
export function loadHave(): Promise<void> {
  if (!page() || have) return Promise.resolve();
  if (!/^https?:$/.test(location.protocol)) { ownInWords(); return Promise.resolve(); }
  return (asking ??= fetch('/emoji/have.json').then((r) => (r.ok ? r.json() : {})).then(setHave).catch(() => { asking = null; ownInWords(); }));
}
// One of our own is nothing on any device: with no picture it is its words.
const said = new Set<string>();
const sayIt = (code: string, char: string) => { if (said.has(code)) return; said.add(code); add(`e-moji.own.own.e-${code}{width:auto;height:auto;overflow:visible;vertical-align:baseline}`); add(`e-moji.e-${code}::before{content:"${inWords(char)}";-webkit-text-fill-color:currentcolor}`); };
const ownInWords = () => TEACHING.forEach((e) => sayIt(e.code, e.char));
export const ownClass = (char: string) => (ownEmoji(char) ? ' own' : '');
export const hasPicture = (code: string) => !!have?.has(code);

/** An emoji is on the page: get its picture, once. */
export function want(code: string, text: string) {
  if (!page() || wanted.has(code)) return;
  wanted.set(code, text);
  if (have) fetchPicture(code, text); else void loadHave();
}
function fetchPicture(code: string, text: string) {
  if (!have?.has(code)) return;
  const img = new Image(), src = address(code, location.origin);
  const own = !!ownEmoji(text);
  img.onload = () => { if (said.delete(code)) add(`e-moji.e-${code}::before{content:none}`), add(`e-moji.own.own.e-${code}{width:1.25em;height:1.2em;overflow:hidden;vertical-align:-.25em}`); add(`e-moji.e-${code}{background-image:url("${src}");-webkit-text-fill-color:transparent${!own && narrow(text) ? '' : ODD}}`); };
  if (own) img.onerror = () => sayIt(code, text);
  img.src = src;
}
// A device that doesn't know an emoji writes it as two or three signs, or an empty box: then the picture has a place of
// the usual size, with the signs clipped.
const ODD = ';display:inline-block;box-sizing:border-box;width:1.25em;height:1.2em;line-height:1.2em;overflow:hidden;white-space:pre;vertical-align:-.25em';
let pen: CanvasRenderingContext2D | null | undefined;
function narrow(text: string) {
  pen = pen === undefined ? document.createElement('canvas').getContext('2d') : pen;
  if (!pen) return true;
  pen.font = '100px sans-serif';
  const w = pen.measureText(text).width;
  return w > 95 && w < 165;
}
// Pictures arrive by the dozen while a list scrolls: their rules go in together, so the page is styled once for all.
let next: string[] = [];
function add(rule: string) {
  if (next.push(rule) === 1) window.setTimeout(() => {
    const some = next;
    next = [];
    emojiIn(document);
    rules.push(...some);
    sheets.forEach((s, d) => { if (d.defaultView) some.forEach((r) => s.insertRule(r, s.cssRules.length)); else sheets.delete(d); });
  }, 30);
}
/** Draws our emoji in a page too: this one, or a window the app opened (LivePopout.ts). */
export function emojiIn(d: Document) {
  if (sheets.has(d)) return;
  const el = d.createElement('style');
  el.dataset.emoji = '';
  d.head.append(el);
  if (!el.sheet) return;
  if (d !== document) rules.forEach((r) => el.sheet!.insertRule(r, el.sheet!.cssRules.length));
  sheets.set(d, el.sheet);
}

// Printed pages and PDFs are made as HTML of their own, and wait for their pictures: there an emoji is an <img> with the
// character as its words. Tags, styles, scripts and drawings are passed over.
const PARTS = /(<(svg|style|script|title|textarea)\b[\s\S]*?<\/\2>|<!--[\s\S]*?-->|<(?:"[^"]*"|'[^']*'|[^'">])*>)/gi;
const PIC = 'display:inline-block;width:1.2em;height:1.2em;max-width:none;margin:0 .03em;border:0;border-radius:0;vertical-align:-.25em;object-fit:contain';
export function emojiHtml(html: string, origin = typeof location === 'undefined' ? '' : location.origin): string {
  if (!have) void loadHave();
  if (!have?.size) return inWords(html);
  html = html.replace(/<\/?e-(?:moji|text)\b[^>]*>/g, ''); // drawn for the screen already
  let out = '', at = 0;
  const words = (s: string) => piecesOf(s).map((p) => (p.code && have!.has(p.code) ? `<img class="e-pic" src="${address(p.code, origin)}" alt="${inWords(p.t)}" style="${PIC}">` : p.t)).join('');
  for (const m of html.matchAll(PARTS)) { out += words(html.slice(at, m.index)) + m[0]; at = m.index + m[0].length; }
  return inWords(out + words(html.slice(at)));
}
