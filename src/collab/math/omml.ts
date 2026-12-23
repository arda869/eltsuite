import { FUNCS, parse, type Accent, type M } from './parse';
// Equations in Word files, both ways: ours to Office Math (OMML), and OMML to what is typed here. Pure, but for the
// XML elements given to `ommlToSource`.
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const MATH_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math', W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const CHR: Record<Accent, string> = { bar: '\u0304', vec: '\u20D7', hat: '\u0302', dot: '\u0307', line: '', under: '' };
export function omml(source: string, display: boolean, look: { pt?: number; colour?: string } = {}): string {
  const rpr = `<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>${look.colour ? `<w:color w:val="${look.colour}"/>` : ''}${look.pt ? `<w:sz w:val="${Math.round(look.pt * 2)}"/>` : ''}</w:rPr>`;
  const ctrl = `<m:ctrlPr>${rpr}</m:ctrlPr>`;
  // A run of spaces alone is lost on the way into the file, so a mark with no width goes with it.
  const r = (v0: string, how: 'i' | 'p' | 'nor' = 'i', v = v0 && !v0.trim() ? v0 + '\u2060' : v0) => (v ? `<m:r>${how === 'nor' ? '<m:rPr><m:nor/></m:rPr>' : how === 'p' ? '<m:rPr><m:sty m:val="p"/></m:rPr>' : ''}${rpr}<m:t xml:space="preserve">${esc(v)}</m:t></m:r>` : '');
  const e = (tag: string, m?: M) => `<m:${tag}>${m ? go(m) : ''}</m:${tag}>`;
  const go = (m: M): string => {
    switch (m.t) {
      case 'row': return m.of.map((x, i) => (x.t === 'big' ? '' : i && m.of[i - 1].t === 'big' ? big(m.of[i - 1] as Extract<M, { t: 'big' }>, x) : go(x))).join('') + (m.of[m.of.length - 1]?.t === 'big' ? big(m.of[m.of.length - 1] as Extract<M, { t: 'big' }>) : '');
      case 'id': return r(m.v);
      case 'num': case 'op': return r(m.v, 'p');
      case 'gap': return r('□', 'p');
      case 'text': return r(m.v, 'nor');
      case 'fn': return r(m.v + '\u2009', 'p');
      case 'space': return m.em ? r(m.em >= 1 ? '\u2003'.repeat(Math.round(m.em)) : '\u2009', 'p') : '';
      case 'frac': return `<m:f><m:fPr>${ctrl}</m:fPr>${e('num', m.a)}${e('den', m.b)}</m:f>`;
      case 'root': return `<m:rad><m:radPr>${m.n ? '' : '<m:degHide m:val="1"/>'}${ctrl}</m:radPr>${e('deg', m.n)}${e('e', m.of)}</m:rad>`;
      case 'big': return big(m);
      case 'fence': return `<m:d><m:dPr><m:begChr m:val="${esc(m.open)}"/><m:endChr m:val="${esc(m.close)}"/>${ctrl}</m:dPr>${e('e', m.of)}</m:d>`;
      case 'grid': return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${m.rows[0]?.length ?? 1}"/><m:mcJc m:val="${m.left ? 'left' : 'center'}"/></m:mcPr></m:mc></m:mcs>${ctrl}</m:mPr>${m.rows.map((x) => `<m:mr>${x.map((c) => e('e', c)).join('')}</m:mr>`).join('')}</m:m>`;
      case 'accent': return m.k === 'line' || m.k === 'under' ? `<m:bar><m:barPr><m:pos m:val="${m.k === 'line' ? 'top' : 'bot'}"/>${ctrl}</m:barPr>${e('e', m.of)}</m:bar>` : `<m:acc><m:accPr><m:chr m:val="${CHR[m.k]}"/>${ctrl}</m:accPr>${e('e', m.of)}</m:acc>`;
      case 'script': {
        const base = m.of.t === 'fn' ? { t: 'op' as const, v: m.of.v } : m.of;
        if (m.of.t === 'fn' && /^(lim|max|min|sup|inf)$/.test(m.of.v) && m.sub && !m.sup) return `<m:limLow><m:limLowPr>${ctrl}</m:limLowPr>${e('e', base)}${e('lim', m.sub)}</m:limLow>${r('\u2009', 'p')}`;
        const n = m.sub && m.sup ? 'sSubSup' : m.sub ? 'sSub' : 'sSup';
        return `<m:${n}><m:${n}Pr>${ctrl}</m:${n}Pr>${e('e', base)}${m.sub ? e('sub', m.sub) : ''}${m.sup ? e('sup', m.sup) : ''}</m:${n}>${m.of.t === 'fn' ? r('\u2009', 'p') : ''}`;
      }
    }
  };
  const big = (m: Extract<M, { t: 'big' }>, of?: M) => `<m:nary><m:naryPr><m:chr m:val="${m.v}"/><m:limLoc m:val="${/[∫∬∭∮]/.test(m.v) || !display ? 'subSup' : 'undOvr'}"/>${m.sub ? '' : '<m:subHide m:val="1"/>'}${m.sup ? '' : '<m:supHide m:val="1"/>'}${ctrl}</m:naryPr>${e('sub', m.sub)}${e('sup', m.sup)}${e('e', of)}</m:nary>`;
  const ns = `xmlns:m="${MATH_NS}" xmlns:w="${W_NS}"`, body = go(parse(source).of);
  return display ? `<m:oMathPara ${ns}><m:oMathParaPr><m:jc m:val="center"/></m:oMathParaPr><m:oMath>${body}</m:oMath></m:oMathPara>` : `<m:oMath ${ns}>${body}</m:oMath>`;
}

const NAMES: Record<string, string> = { '∑': '\\sum', '∏': '\\prod', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '⋃': '\\bigcup', '⋂': '\\bigcap' };
const ACC: Record<string, string> = { '\u0304': 'bar', '\u0305': 'overline', '\u20D7': 'vec', '\u0302': 'hat', '\u0307': 'dot', '\u0303': 'hat', '¯': 'bar', '→': 'vec', '^': 'hat', '˙': 'dot' };
type El = { localName: string; children: ArrayLike<El>; textContent: string | null; getAttributeNS: (ns: string, n: string) => string | null; getAttribute: (n: string) => string | null };
/** What is typed here for an m:oMath. */
export function ommlToSource(el: El): string {
  const kids = (x: El) => Array.from(x.children), kid = (x: El | undefined, n: string) => x && kids(x).find((c) => c.localName === n), val = (x: El | undefined) => (x ? x.getAttributeNS(MATH_NS, 'val') ?? x.getAttribute('m:val') : null);
  const g = (x: El | undefined) => `{${x ? all(x) : ''}}`, all = (x: El) => kids(x).map(go).filter(Boolean).join(' ').trim();
  const on = (x: El | undefined) => !!x && !/^(0|false|off)$/.test(val(x) ?? '1');
  const delim = (c: string) => (!c ? '.' : c === '{' ? '\\{' : c === '}' ? '\\}' : c === '‖' ? '\\|' : c === '⟨' ? '\\langle' : c === '⟩' ? '\\rangle' : c === '⌊' ? '\\lfloor' : c === '⌋' ? '\\rfloor' : c === '⌈' ? '\\lceil' : c === '⌉' ? '\\rceil' : c);
  const go = (x: El): string => {
    const pr = kid(x, x.localName + 'Pr');
    switch (x.localName) {
      case 'r': {
        const t = kids(x).filter((c) => c.localName === 't').map((c) => c.textContent ?? '').join('').replace(/\u2060/g, ''), p = kid(x, 'rPr');
        if (!t) return '';
        if (FUNCS.has(t.trim())) return '\\' + t.trim();
        if (on(kid(p, 'nor'))) return `"${t.replace(/"/g, '')}"`;
        return t.split(/([A-Za-z]{2,}(?: [A-Za-z]{2,})*)/).map((s) => (/^[A-Za-z]{2,}/.test(s) ? (FUNCS.has(s) ? '\\' + s + ' ' : val(kid(p, 'sty')) === 'p' && s.length > 2 ? `"${s}"` : [...s.replace(/ /g, '')].join(' ')) : s.replace(/[\\{}&]/g, (c) => (c === '\\' ? '\\backslash ' : '\\' + c)).replace(/\//g, '\\slash ').replace(/[\u2009\u2006\u200a\u2005]/g, '\\,').replace(/\u2003/g, '\\quad '))).join(' ').replace(/\s+/g, ' ').trim();
      }
      case 'f': return val(kid(pr, 'type')) === 'noBar' ? `\\begin{matrix}${kid(x, 'num') ? all(kid(x, 'num')!) : ''}\\\\${kid(x, 'den') ? all(kid(x, 'den')!) : ''}\\end{matrix}` : val(kid(pr, 'type')) === 'lin' ? `${g(kid(x, 'num'))} \\slash ${g(kid(x, 'den'))}` : `\\frac${g(kid(x, 'num'))}${g(kid(x, 'den'))}`;
      case 'rad': { const n = kid(x, 'deg'), d = n && !on(kid(pr, 'degHide')) ? all(n) : ''; return `\\sqrt${d ? `[${d}]` : ''}${g(kid(x, 'e'))}`; }
      case 'sSup': return `${g(kid(x, 'e'))}^${g(kid(x, 'sup'))}`;
      case 'sSub': return `${g(kid(x, 'e'))}_${g(kid(x, 'sub'))}`;
      case 'sSubSup': return `${g(kid(x, 'e'))}_${g(kid(x, 'sub'))}^${g(kid(x, 'sup'))}`;
      case 'sPre': return `{}_${g(kid(x, 'sub'))}^${g(kid(x, 'sup'))}${g(kid(x, 'e'))}`;
      case 'nary': { const c = val(kid(pr, 'chr')) ?? '∫', s = kid(x, 'sub'), u = kid(x, 'sup'), a = s && all(s), b = u && all(u); return `${NAMES[c] ?? c}${a ? `_{${a}}` : ''}${b ? `^{${b}}` : ''} ${kid(x, 'e') ? all(kid(x, 'e')!) : ''}`; }
      case 'd': { const o = kid(pr, 'begChr'), c = kid(pr, 'endChr'), sep = val(kid(pr, 'sepChr')) ?? '|'; return `\\left${delim(o ? val(o) ?? '' : '(')} ${kids(x).filter((k) => k.localName === 'e').map(all).join(sep === '|' ? ' \\mid ' : ` ${sep} `)} \\right${delim(c ? val(c) ?? '' : ')')}`; }
      case 'm': { const left = val(kid(kid(kid(kid(pr, 'mcs'), 'mc'), 'mcPr'), 'mcJc')) === 'left' ? 'aligned' : 'matrix'; return `\\begin{${left}}${kids(x).filter((k) => k.localName === 'mr').map((w) => kids(w).filter((k) => k.localName === 'e').map(all).join(' & ')).join(' \\\\ ')}\\end{${left}}`; }
      case 'eqArr': return `\\begin{aligned}${kids(x).filter((k) => k.localName === 'e').map((w) => all(w).replace(/\\&/g, '')).join(' \\\\ ')}\\end{aligned}`;
      case 'func': return `${kid(x, 'fName') ? all(kid(x, 'fName')!) : ''} ${g(kid(x, 'e'))}`;
      case 'limLow': case 'limUpp': return `${kid(x, 'e') ? all(kid(x, 'e')!) : ''}${x.localName === 'limLow' ? '_' : '^'}${g(kid(x, 'lim'))}`;
      case 'acc': return `\\${ACC[val(kid(pr, 'chr')) ?? '\u0302'] ?? 'hat'}${g(kid(x, 'e'))}`;
      case 'bar': return `\\${val(kid(pr, 'pos')) === 'top' ? 'overline' : 'underline'}${g(kid(x, 'e'))}`;
      case 'groupChr': case 'box': case 'borderBox': case 'phant': return g(kid(x, 'e'));
      default: return /Pr$/.test(x.localName) ? '' : all(x);
    }
  };
  return all(el).replace(/\{([A-Za-z0-9])\}(?=[\^_])/g, '$1').replace(/([\^_])\{([A-Za-z0-9])\}(?![A-Za-z0-9])/g, '$1$2').replace(/\s+/g, ' ').trim().slice(0, 4000);
}
