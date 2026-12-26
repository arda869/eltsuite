import { createElement } from 'react';
import { inWords } from '../../functions/emoji/teaching.js';
import { codeOf } from './parse';
import { ownClass, want } from './pictures';
import './emoji.css';

/** One emoji at a size of its own: a button, a reaction, an old icon. Emoji in words need nothing (draw.ts). With no
 *  label it says nothing, for a button that has its own name. */
export function Emoji({ char, size = '1.15em', label }: { char: string; size?: string; label?: string }) {
  const code = codeOf(char), s = /^\d+$/.test(size) ? size + 'px' : size;
  want(code, char);
  return createElement('e-moji', { class: 'box e-' + code + ownClass(char), style: { ['--s' as string]: s }, ...(label ? { role: 'img', 'aria-label': inWords(label) } : { 'aria-hidden': true }) }, char);
}
