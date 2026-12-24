import { createElement, Fragment, type ReactNode } from 'react';
import { hasEmoji, piecesOf } from './parse';
import { want } from './pictures';

// Our emoji in everything the app shows. Every element the app makes (jsx-runtime.ts) comes through withEmoji: where its
// words have an emoji, that emoji is put in an <e-moji> of its own, which emoji.css and pictures.ts draw over. The words
// stay the same characters in the same order.

const PLAIN = new Set<unknown>(['option', 'title', 'textarea', 'style', 'script', 'code', 'pre', 'text', 'tspan', 'textPath', 'noscript', 'e-moji', 'e-text']);
const moji = (code: string, text: string, key?: string | number) => { want(code, text); return createElement('e-moji', { key, class: 'e-' + code }, text); };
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
export function withEmoji<P>(type: unknown, props: P): P {
  const c = (props as { children?: ReactNode } | null)?.children;
  if (c === undefined || c === null || (typeof type !== 'string' && type !== Fragment) || PLAIN.has(type)) return props;
  // What is typed into is left to the browser.
  if (typeof c === 'string' ? !hasEmoji(c) : !Array.isArray(c)) return props;
  if (![undefined, false, 'false'].includes((props as { contentEditable?: boolean | string }).contentEditable)) return props;
  const now = typeof c === 'string' ? words(c) : drawn(c as ReactNode[]);
  return now === c ? props : { ...props, children: now };
}
