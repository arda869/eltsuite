import { createElement, Fragment, type ReactNode } from 'react';
import { inWords, ownEmoji } from '../../functions/emoji/teaching.js';
import { hasEmoji, piecesOf } from './parse';
import { ownClass, want } from './pictures';

// Our emoji in everything the app shows. Every element the app makes (jsx-runtime.ts) comes through withEmoji: where its
// words have an emoji, that emoji is put in an <e-moji> of its own, which emoji.css and pictures.ts draw over. The words
// stay the same characters in the same order.

const PLAIN = new Set<unknown>(['option', 'title', 'textarea', 'style', 'script', 'code', 'pre', 'text', 'tspan', 'textPath', 'noscript', 'e-moji', 'e-text']);
const moji = (code: string, text: string, key?: string | number) => { want(code, text); const own = ownEmoji(text); return createElement('e-moji', { key, class: 'e-' + code + ownClass(text), ...(own ? { role: 'img', 'aria-label': own.name } : {}) }, text); };
function words(s: string, key?: string): ReactNode {
  const parts = piecesOf(s);
  // One element for one piece of text, so a row that lays out its children still has the same number of them.
  return parts.length === 1 ? moji(parts[0].code!, s, key) : createElement('e-text', { key }, ...parts.map((p) => (p.code ? moji(p.code, p.t) : p.t)));
}
function drawn(c: ReactNode[]): ReactNode[] {
  let out = c;
  c.forEach((x, i) => {
    const y = typeof x === 'string' ? (hasEmoji(x) ? words(x, 'e' + i) : x) : Array.isArray(x) ? drawn(x) : x;
    if (y !== x) (out === c ? (out = c.slice()) : out)[i] = y;
  });
  return out;
}
// Where no picture can go, one of our own is its words: a label, a tooltip, a one-line box, an option in a list.
const SAID = ['aria-label', 'title', 'alt', 'placeholder', 'data-tip', 'value'], OWN = /[\uee10-\ueeff]/;
function said<P>(type: string, props: P): P {
  const p = props as Record<string, unknown>;
  let out = p;
  for (const k of SAID) if (typeof p[k] === 'string' && OWN.test(p[k] as string) && (k !== 'value' || type === 'input' || type === 'textarea')) out = { ...out, [k]: inWords(p[k]) };
  if (PLAIN.has(type) && type !== 'e-moji' && p.children) { const c = p.children, now = Array.isArray(c) ? (c.some((x) => typeof x === 'string' && OWN.test(x)) ? c.map(inWords) : c) : inWords(c); if (now !== c) out = { ...out, children: now }; }
  return out as P;
}
export function withEmoji<P>(type: unknown, was: P): P {
  const props = typeof type === 'string' && was ? said(type, was) : was;
  const c = (props as { children?: ReactNode } | null)?.children;
  if (c === undefined || c === null || (typeof type !== 'string' && type !== Fragment) || PLAIN.has(type)) return props;
  // What is typed into is left to the browser.
  if (typeof c === 'string' ? !hasEmoji(c) : !Array.isArray(c)) return props;
  if (![undefined, false, 'false'].includes((props as { contentEditable?: boolean | string }).contentEditable)) return props;
  const now = typeof c === 'string' ? words(c) : drawn(c as ReactNode[]);
  return now === c ? props : { ...props, children: now };
}
