// An equation as it is typed (1/2, x^2, sqrt(x), pi, or LaTeX such as \frac{1}{2}), read into parts. Pure. What is
// typed is what is kept; the page draws it as MathML (mathml.ts) and a Word file gets a real equation (omml.ts).
export type M =
  | { t: 'row'; of: M[] } | { t: 'id' | 'num' | 'op' | 'text' | 'fn' | 'gap'; v: string }
  | { t: 'frac'; a: M; b: M } | { t: 'root'; of: M; n?: M } | { t: 'script'; of: M; sub?: M; sup?: M }
  | { t: 'big'; v: string; sub?: M; sup?: M } | { t: 'fence'; open: string; close: string; of: M }
  | { t: 'grid'; rows: M[][]; left?: boolean } | { t: 'accent'; k: Accent; of: M } | { t: 'space'; em: number };
export type Accent = 'bar' | 'vec' | 'hat' | 'dot' | 'line' | 'under';
/** A word beside a letter or a number has a space between them: if x. */
const wordy = (m: M) => m.t === 'text' && m.v.length > 1, plainish = (m: M) => m.t === 'id' || m.t === 'num' || m.t === 'frac' || m.t === 'root' || (m.t === 'script' && m.of.t !== 'text') || (m.t === 'text' && m.v.length > 1);
const row = (of: M[]): M => (of.length === 1 ? of[0] : { t: 'row', of });

export const GREEK: Record<string, string> = Object.fromEntries('alpha α beta β gamma γ delta δ epsilon ε zeta ζ eta η theta θ iota ι kappa κ lambda λ mu μ nu ν xi ξ pi π rho ρ sigma σ tau τ upsilon υ phi φ chi χ psi ψ omega ω Gamma Γ Delta Δ Theta Θ Lambda Λ Xi Ξ Pi Π Sigma Σ Phi Φ Psi Ψ Omega Ω'.split(' ').reduce<string[][]>((l, x, i) => (i % 2 ? (l[l.length - 1].push(x), l) : [...l, [x]]), []));
const OPS: Record<string, string> = { times: '×', cdot: '·', div: '÷', pm: '±', mp: '∓', le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝', to: '→', rightarrow: '→', leftarrow: '←', leftrightarrow: '↔', Rightarrow: '⇒', Leftarrow: '⇐', Leftrightarrow: '⇔', implies: '⇒', iff: '⇔', rightleftharpoons: '⇌', in: '∈', notin: '∉', ni: '∋', subset: '⊂', supset: '⊃', subseteq: '⊆', supseteq: '⊇', cup: '∪', cap: '∩', setminus: '∖', forall: '∀', exists: '∃', neg: '¬', land: '∧', wedge: '∧', lor: '∨', vee: '∨', perp: '⊥', parallel: '∥', angle: '∠', therefore: '∴', because: '∵', ast: '∗', star: '⋆', circ: '∘', bullet: '•', oplus: '⊕', otimes: '⊗', ll: '≪', gg: '≫', mid: '|', colon: ':', slash: '/', cdots: '⋯', ldots: '…', dots: '…', vdots: '⋮', ddots: '⋱', prime: '′', partial: '∂', nabla: '∇', backslash: '\\' };
const IDS: Record<string, string> = { infty: '∞', infinity: '∞', degree: '°', emptyset: '∅', varnothing: '∅', hbar: 'ℏ', ell: 'ℓ', varepsilon: 'ϵ', vartheta: 'ϑ', varphi: 'ϕ', square: '□', triangle: '△', Re: 'ℜ', Im: 'ℑ' };
export const BIG: Record<string, string> = { sum: '∑', prod: '∏', int: '∫', iint: '∬', iiint: '∭', oint: '∮', bigcup: '⋃', bigcap: '⋂' };
export const FUNCS = new Set('sin cos tan cot sec csc sinh cosh tanh arcsin arccos arctan log ln lg exp lim max min sup inf det dim gcd mod arg ker'.split(' '));
const ACCENTS: Record<string, Accent> = { bar: 'bar', vec: 'vec', hat: 'hat', dot: 'dot', overline: 'line', widehat: 'hat', overrightarrow: 'vec', underline: 'under', tilde: 'hat' };
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '⟨': '⟩', '⌊': '⌋', '⌈': '⌉' };
const FENCES: Record<string, string> = { langle: '⟨', rangle: '⟩', lfloor: '⌊', rfloor: '⌋', lceil: '⌈', rceil: '⌉', lbrace: '{', rbrace: '}', '{': '{', '}': '}', '|': '‖', vert: '|', Vert: '‖' };
const DOUBLE: Record<string, string> = { R: 'ℝ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', C: 'ℂ', P: 'ℙ' };
const PAIRED: [string, string][] = [['<=>', '⇔'], ['<->', '↔'], ['...', '…'], ['<=', '≤'], ['>=', '≥'], ['!=', '≠'], ['=>', '⇒'], ['->', '→'], ['<-', '←'], ['+-', '±'], ['~=', '≈'], ['==', '≡']];
const SINGLE: Record<string, string> = { '*': '×', '-': '−', "'": '′' };
/** Words that are signs when typed without a backslash. The short ones (in, to, le) could be words, so they need it. */
const BARE = new Set(['times', 'cdot', 'infinity', 'infty', 'approx', 'angle', 'therefore', 'because', 'degree', 'square']);

type Token = { k: 'cmd' | 'word' | 'num' | 'char' | 'text' | 'br' | 'space'; v: string; gap: boolean };
function tokens(s: string): Token[] {
  const out: Token[] = [];
  let i = 0, gap = false;
  const put = (k: Token['k'], v: string, n: number) => { out.push({ k, v, gap }); gap = false; i += n; };
  while (i < s.length) {
    const rest = s.slice(i);
    let m: RegExpExecArray | null;
    if ((m = /^\s+/.exec(rest))) { gap = true; i += m[0].length; } else if (rest.startsWith('\\\\')) put('br', '', 2);
    else if ((m = /^\\(text|mathrm|textrm|operatorname|mbox)\s*\{([^{}]*)\}/.exec(rest))) put('text', m[2], m[0].length);
    else if ((m = /^\\([a-zA-Z]+)/.exec(rest))) put('cmd', m[1], m[0].length);
    else if ((m = /^\\([,;:! ])/.exec(rest))) put('space', { ',': '0.17', ':': '0.22', ';': '0.28', ' ': '0.3', '!': '0' }[m[1]]!, 2);
    else if ((m = /^\\(.)/.exec(rest))) put('cmd', m[1], 2);
    else if ((m = /^["“]([^"”]*)["”]?/.exec(rest))) put('text', m[1], m[0].length);
    else if ((m = /^\d+(?:,\d{3}(?!\d))*(?:\.\d+)?|^\.\d+/.exec(rest))) put('num', m[0], m[0].length);
    else if ((m = /^[a-zA-Z]+/.exec(rest))) put('word', m[0], m[0].length);
    else { const pair = PAIRED.find(([a]) => rest.startsWith(a)); if (pair) put('char', pair[1], pair[0].length); else { const c = String.fromCodePoint(rest.codePointAt(0)!); put('char', c, c.length); } }
  }
  return out;
}

export function parse(source: string): { of: M; problems: string[] } {
  const ts = tokens(source.slice(0, 4000)), problems: string[] = [];
  let i = 0, deep = 0;
  const is = (v: string, at = i) => ts[at]?.k === 'char' && ts[at].v === v;
  const isCmd = (v: string) => ts[i]?.k === 'cmd' && ts[i].v === v;
  const EMPTY: M = { t: 'gap', v: '□' };
  type Stop = () => boolean;
  /** What stands between here and the stop, as one part. A / makes a fraction of the parts beside it. */
  const run = (stop: Stop): M => {
    const list: M[] = [];
    while (i < ts.length && !stop()) {
      if (is('/')) { i++; const b = i < ts.length && !stop() ? open(unit(stop)) : EMPTY, a = list.length ? open(list.pop()!) : EMPTY; list.push({ t: 'frac', a, b }); continue; }
      const before = i, u = unit(stop);
      if (u) { const last = list[list.length - 1]; if (last && ((wordy(last) && plainish(u)) || (wordy(u) && plainish(last)))) list.push({ t: 'space', em: 0.25 }); list.push(u); }
      if (i === before) i++;
    }
    return list.length ? row(list) : EMPTY;
  };
  /** Brackets round the top or bottom of a fraction, or a power, only say how far it goes. */
  const open = (m: M): M => (m.t === 'fence' && m.open === '(' && m.close === ')' ? m.of : m);
  const unit = (stop: Stop): M => {
    let m = atom(stop);
    for (;;) {
      if (is('^') || is('_') ) {
        const up = is('^'); i++;
        const s = i < ts.length && !stop() ? open(atom(stop, true)) : EMPTY;
        const old = m.t === 'script' || m.t === 'big' ? m : null;
        if (old && (up ? !old.sup : !old.sub)) m = { ...old, ...(up ? { sup: s } : { sub: s }) } as M; else m = { t: 'script', of: m, ...(up ? { sup: s } : { sub: s }) };
      } else if (is("'") || is('′')) { let n = ''; while (is("'") || is('′')) { n += '′'; i++; } m = m.t === 'script' && !m.sup ? { ...m, sup: { t: 'op', v: n } } : { t: 'script', of: m, sup: { t: 'op', v: n } }; } else return m;
    }
  };
  const group = (): M => {
    if (is('{')) { i++; const m = run(() => is('}')); if (is('}')) i++; else problems.push('}'); return m; }
    if (is('(')) return open(atom(() => false));
    return i < ts.length ? atom(() => false, true) : EMPTY;
  };
  const fenced = (o: string, c: string): M => { i++; const m = run(() => is(c)); if (is(c)) { i++; return { t: 'fence', open: o, close: c, of: m }; } problems.push(c); return { t: 'fence', open: o, close: '', of: m }; };
  /** One letter of a run in a power: x^ab is x to the a, times b. */
  const atom = (stop: Stop, one = false): M => {
    if (++deep > 60) { i = ts.length; deep--; return EMPTY; }
    try { return part(stop, one); } finally { deep--; }
  };
  const part = (stop: Stop, one: boolean): M => {
    const k = ts[i];
    if (!k || stop()) return EMPTY;
    if (k.k === 'num') { i++; return { t: 'num', v: k.v }; }
    if (k.k === 'text') { i++; return { t: 'text', v: k.v }; }
    if (k.k === 'space') { i++; return { t: 'space', em: Number(k.v) }; }
    if (k.k === 'br') { i++; return EMPTY; }
    if (k.k === 'word') {
      const w = k.v;
      if (GREEK[w] && w.length > 1) { i++; return { t: 'id', v: GREEK[w] }; }
      if (w === 'sqrt') { i++; return { t: 'root', of: group() }; }
      if (w === 'root') { i++; const n = group(); return { t: 'root', n, of: group() }; }
      if (BIG[w] && w !== 'int') { i++; return { t: 'big', v: BIG[w] }; }
      if (w === 'int' && (is('_', i + 1) || is('^', i + 1))) { i++; return { t: 'big', v: BIG.int }; }
      if (FUNCS.has(w)) { i++; return { t: 'fn', v: w }; }
      if (BARE.has(w)) { i++; return OPS[w] ? { t: 'op', v: OPS[w] } : IDS[w] === '□' ? EMPTY : { t: 'id', v: IDS[w] }; }
      // A word (speed, distance) stays a word; one or two letters are letters of their own.
      if (w.length >= 3) { let v = w; i++; while (ts[i]?.k === 'word' && ts[i].gap && ts[i].v.length >= 2 && !FUNCS.has(ts[i].v) && !GREEK[ts[i].v] && !stop()) { v += ' ' + ts[i].v; i++; } return { t: 'text', v }; }
      if (w.length === 2) { if (one || is('^', i + 1) || is('_', i + 1) || is("'", i + 1)) { ts.splice(i, 1, { ...k, v: w[0] }, { ...k, v: w[1], gap: false }); i++; return { t: 'id', v: w[0] }; } i++; return row([...w].map((v) => ({ t: 'id', v }))); }
      i++; return { t: 'id', v: w };
    }
    if (k.k === 'cmd') return command(k.v, stop);
    const c = k.v;
    if (c === '{') return group();
    if (PAIRS[c]) return fenced(c, PAIRS[c]);
    if (c === '|') { let d = 0, j = i + 1; for (; j < ts.length; j++) { if (is('|', j) && !d) break; if (/^[([{]$/.test(ts[j].v) && ts[j].k === 'char') d++; if (/^[)\]}]$/.test(ts[j].v) && ts[j].k === 'char' && --d < 0) { j = ts.length; } } if (j < ts.length && j > i + 1) return fenced('|', '|'); i++; return { t: 'op', v: '|' }; }
    i++;
    if (c === '□') return EMPTY;
    if (c === '}' || c === '&') { problems.push(c); return { t: 'op', v: c }; }
    if (c === '^' || c === '_') { i--; return EMPTY; }
    if (c === '√') return { t: 'root', of: group() };
    if (Object.values(BIG).includes(c)) return { t: 'big', v: c };
    if (/\p{L}|[∞°∅]/u.test(c)) return { t: 'id', v: c };
    return { t: 'op', v: SINGLE[c] ?? c };
  };
  const delimiter = (): string => { const k = ts[i]; if (!k) return ''; i++; if (k.k === 'cmd') return FENCES[k.v] ?? ''; return k.v === '.' ? '' : k.v; };
  const command = (v: string, _stop: Stop): M => {
    i++;
    if (v === 'frac' || v === 'dfrac' || v === 'tfrac') { const a = group(); return { t: 'frac', a, b: group() }; }
    if (v === 'binom') { const a = group(), b = group(); return { t: 'fence', open: '(', close: ')', of: { t: 'grid', rows: [[a], [b]] } }; }
    if (v === 'sqrt') { let n: M | undefined; if (is('[')) { i++; n = run(() => is(']')); if (is(']')) i++; } return { t: 'root', of: group(), ...(n ? { n } : {}) }; }
    if (ACCENTS[v]) return { t: 'accent', k: ACCENTS[v], of: group() };
    if (BIG[v]) return { t: 'big', v: BIG[v] };
    if (FUNCS.has(v)) return { t: 'fn', v };
    if (GREEK[v]) return { t: 'id', v: GREEK[v] };
    if (IDS[v]) return v === 'square' ? EMPTY : { t: 'id', v: IDS[v] };
    if (OPS[v]) return { t: 'op', v: OPS[v] };
    if (v === 'quad' || v === 'qquad') return { t: 'space', em: v === 'quad' ? 1 : 2 };
    if (v === 'mathbb') { const m = group(); return m.t === 'id' && DOUBLE[m.v] ? { t: 'id', v: DOUBLE[m.v] } : m; }
    if (/^(mathbf|mathit|mathcal|boldsymbol|displaystyle|textstyle|limits|nolimits|mathsf)$/.test(v)) return is('{') ? group() : { t: 'space', em: 0 };
    if (v === 'left') { const o = delimiter(), of = run(() => isCmd('right')); let c = ''; if (isCmd('right')) { i++; c = delimiter(); } else problems.push('\\right'); return { t: 'fence', open: o, close: c, of }; }
    if (v === 'begin') {
      const name = env(), rows: M[][] = [[]], stop = () => isCmd('end');
      while (i < ts.length && !stop()) {
        rows[rows.length - 1].push(run(() => stop() || is('&') || ts[i]?.k === 'br'));
        if (is('&')) { i++; if (stop()) rows[rows.length - 1].push(EMPTY); } else if (ts[i]?.k === 'br') { i++; if (!stop() && i < ts.length) rows.push([]); }
      }
      if (stop()) { i++; env(); } else problems.push('\\end{' + name + '}');
      const wide = Math.max(1, ...rows.map((r) => r.length)), grid: M = { t: 'grid', rows: rows.map((r) => [...r, ...Array.from({ length: wide - r.length }, (): M => ({ t: 'row', of: [] }))]), ...(/cases|align/.test(name) ? { left: true } : {}) };
      const f = ({ pmatrix: '()', bmatrix: '[]', vmatrix: '||', Bmatrix: '{}', cases: '{' } as Record<string, string>)[name];
      return f ? { t: 'fence', open: f[0], close: f[1] ?? '', of: grid } : grid;
    }
    if (FENCES[v]) return { t: 'op', v: FENCES[v] };
    if (v.length === 1 && !/[a-z]/i.test(v)) return { t: 'op', v };
    problems.push('\\' + v);
    return { t: 'text', v: '\\' + v };
  };
  const env = () => { let name = ''; if (is('{')) { i++; while (i < ts.length && !is('}')) { name += ts[i].v; i++; } i++; } return name; };
  const all: M[] = [];
  while (i < ts.length) { const m = run(() => false); all.push(m); }
  return { of: all.length ? row(all) : EMPTY, problems: [...new Set(problems)] };
}
/** Whether it still has places to fill in. */
export const hasGap = (m: M): boolean => { const kids: (M | undefined)[] = m.t === 'row' ? m.of : m.t === 'grid' ? m.rows.flat() : m.t === 'frac' ? [m.a, m.b] : m.t === 'root' ? [m.of, m.n] : m.t === 'script' ? [m.of, m.sub, m.sup] : m.t === 'big' ? [m.sub, m.sup] : m.t === 'fence' || m.t === 'accent' ? [m.of] : []; return m.t === 'gap' || kids.some((k) => !!k && hasGap(k)); };
