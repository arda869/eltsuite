import { parse, type Accent, type M } from './parse';
// An equation as MathML, which browsers draw and screen readers read.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const MARK: Record<Accent, string> = { bar: '¯', vec: '→', hat: '^', dot: '˙', line: '―', under: '_' };
const OVER = new Set(['lim', 'max', 'min', 'sup', 'inf', 'gcd', 'det']);
const kid = (m: M) => (m.t === 'row' ? `<mrow>${m.of.map((x, i) => one(x, m.of[i + 1])).join('')}</mrow>` : one(m));
function one(m: M, next?: M): string {
  switch (m.t) {
    case 'row': return kid(m);
    case 'id': return m.v.length > 1 ? `<mi>${esc(m.v)}</mi>` : /[°∅∞ℝℕℤℚℂℙ]|[Α-Ω]/.test(m.v) ? `<mi mathvariant="normal">${m.v}</mi>` : `<mi>${esc(m.v)}</mi>`;
    case 'num': return `<mn>${esc(m.v)}</mn>`;
    case 'text': return `<mtext>${esc(m.v.replace(/^ | $/g, '\u00a0'))}</mtext>`;
    case 'gap': return '<mi class="eq-gap" mathvariant="normal">□</mi>';
    case 'op': return `<mo${/^[|/]$/.test(m.v) ? ' stretchy="false"' : ''}>${esc(m.v)}</mo>`;
    case 'fn': return `<mi>${m.v}</mi>${next && next.t !== 'fence' ? '<mspace width="0.17em"></mspace>' : ''}`;
    case 'frac': return `<mfrac>${kid(m.a)}${kid(m.b)}</mfrac>`;
    case 'root': return m.n ? `<mroot>${kid(m.of)}${kid(m.n)}</mroot>` : `<msqrt>${kid(m.of)}</msqrt>`;
    case 'space': return `<mspace width="${m.em}em"></mspace>`;
    case 'accent': return m.k === 'under' ? `<munder>${kid(m.of)}<mo stretchy="true">_</mo></munder>` : `<mover accent="true">${kid(m.of)}<mo stretchy="${m.k === 'line' || m.k === 'vec' ? 'true' : 'false'}">${MARK[m.k]}</mo></mover>`;
    case 'fence': return `<mrow>${m.open ? `<mo fence="true" stretchy="true" form="prefix">${esc(m.open)}</mo>` : ''}${kid(m.of)}${m.close ? `<mo fence="true" stretchy="true" form="postfix">${esc(m.close)}</mo>` : ''}</mrow>`;
    case 'grid': return `<mtable${m.left ? ' class="eq-left"' : ''}>${m.rows.map((r) => `<mtr>${r.map((c) => `<mtd${m.left ? ' style="text-align:left"' : ''}>${kid(c)}</mtd>`).join('')}</mtr>`).join('')}</mtable>`;
    case 'big': { const o = `<mo largeop="true"${/[∫∬∭∮]/.test(m.v) ? '' : ' movablelimits="true"'}>${m.v}</mo>`, side = /[∫∬∭∮]/.test(m.v), n = side ? ['msub', 'msup', 'msubsup'] : ['munder', 'mover', 'munderover']; return m.sub && m.sup ? `<${n[2]}>${o}${kid(m.sub)}${kid(m.sup)}</${n[2]}>` : m.sub ? `<${n[0]}>${o}${kid(m.sub)}</${n[0]}>` : m.sup ? `<${n[1]}>${o}${kid(m.sup)}</${n[1]}>` : o; }
    case 'script': {
      const low = m.of.t === 'fn' && OVER.has(m.of.v) && m.sub && !m.sup, b = m.of.t === 'fn' ? (low ? `<mo movablelimits="true" lspace="0" rspace="0">${m.of.v}</mo>` : `<mi>${m.of.v}</mi>`) : kid(m.of), end = m.of.t === 'fn' && next && next.t !== 'fence' ? '<mspace width="0.17em"></mspace>' : '';
      return (low ? `<munder>${b}${kid(m.sub!)}</munder>` : m.sub && m.sup ? `<msubsup>${b}${kid(m.sub)}${kid(m.sup)}</msubsup>` : m.sub ? `<msub>${b}${kid(m.sub)}</msub>` : `<msup>${b}${kid(m.sup!)}</msup>`) + end;
    }
  }
}
const kept = new Map<string, string>();
/** `display` is an equation on a line of its own: its fractions and sums are drawn at full size. */
export function mathml(source: string, display: boolean): string {
  const key = (display ? '1' : '0') + source;
  let s = kept.get(key);
  if (s === undefined) {
    s = `<math xmlns="http://www.w3.org/1998/Math/MathML" class="eq-math" displaystyle="${display}">${kid(parse(source).of)}</math>`;
    if (kept.size > 500) kept.clear();
    kept.set(key, s);
  }
  return s;
}
/** In print, in a lesson of the words, and where the document is read. */
export const equationHtml = (a: { source?: unknown; display?: unknown }) => `<span class="eq${a.display ? ' is-display' : ''}">${mathml(String(a.source ?? ''), !!a.display)}</span>`;
