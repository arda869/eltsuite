// Equations (src/collab/math), without a browser: what is typed, as MathML and as Word's own equations, and back.
// Run: node test/collab-equations.test.mjs
import assert from 'node:assert/strict';
import { build } from 'esbuild';
const load = async (f) => { const r = await build({ entryPoints: [f], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' }); return import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].contents).toString('base64')); };
const { parse, hasGap } = await load('src/collab/math/parse.ts'), { mathml } = await load('src/collab/math/mathml.ts'), { omml, ommlToSource, MATH_NS } = await load('src/collab/math/omml.ts'), { PALETTE, putPiece } = await load('src/collab/math/palette.ts');
const inner = (s, d = false) => mathml(s, d).replace(/^<math[^>]*>|<\/math>$/g, '');
assert.equal(inner('1/2'), '<mfrac><mn>1</mn><mn>2</mn></mfrac>'); assert.equal(inner('\\frac{1}{2}'), inner('1/2')); assert.equal(inner('(a+b)/2'), inner('\\frac{a+b}{2}'), 'brackets round a top go');
assert.equal(inner('x^2'), '<msup><mi>x</mi><mn>2</mn></msup>'); assert.equal(inner('x^{2n}'), inner('x^(2n)')); assert.equal(inner('x_1^2'), inner('x^2_1'));
assert.equal(inner('sqrt(x)'), '<msqrt><mi>x</mi></msqrt>'); assert.equal(inner('pi'), '<mi>π</mi>'); assert.equal(inner('a <= b'), inner('a \\le b')); assert.equal(inner('2 * 3'), inner('2 \\times 3'));
assert.match(inner('average speed = distance/time'), /<mtext>average speed<\/mtext>.*<mtext>distance<\/mtext>/); assert.match(inner('mc^2'), /<mi>m<\/mi><msup><mi>c<\/mi>/);
assert.match(inner('\\begin{pmatrix}1&2\\\\3&4\\end{pmatrix}'), /<mtr>.*<mtr>/); assert.match(inner('\\sum_{i=1}^n i', true), /munderover/);
// Nothing typed can break the page or run: it is all text.
for (const bad of ['<script>alert(1)</script>', '"<img src=x onerror=alert(1)>"', '\\text{<b>}', '{'.repeat(500), '('.repeat(3000), '^'.repeat(50), '////', '\\frac', '\\begin{', '&&\\\\', '|', "'''"]) { const h = mathml(bad, true); assert.doesNotMatch(h, /<(script|img|b)\b/); }
assert.deepEqual(parse('\\foo x').problems, ['\\foo']); assert.deepEqual(parse('(a').problems, [')']); assert.ok(hasGap(parse('\\frac{□}{2}').of)); assert.ok(!hasGap(parse('1/2').of));
// Every button makes something we can draw.
for (const g of PALETTE) for (const p of g.pieces) { assert.deepEqual(parse(p.put).problems, [], p.say); assert.ok(mathml(p.put, true).length > 60, p.say); }
assert.deepEqual(putPiece('x+', 2, 2, '\\frac{□}{□}'), { text: 'x+\\frac{□}{□}'.replace('+\\', '+ \\'), from: 9, to: 10 }); assert.equal(putPiece('ab', 0, 2, '\\sqrt{□}').text, '\\sqrt{ab}', 'what is chosen goes inside');
// To Word's own equations and back: the same drawing. A small reader stands in for the browser's.
const xml = (s) => { const root = { localName: '#', children: [], textContent: '' }, stack = [root]; for (const m of s.matchAll(/<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g)) { const top = stack[stack.length - 1]; if (m[5] !== undefined) { const t = m[5].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'); for (const x of stack) x.textContent += t; continue; } if (m[1]) { stack.pop(); continue; } const at = Object.fromEntries([...m[3].matchAll(/([\w:]+)="([^"]*)"/g)].map((a) => [a[1], a[2].replace(/&amp;/g, '&')])); const el = { localName: m[2].split(':').pop(), children: [], textContent: '', getAttribute: (n) => at[n] ?? null, getAttributeNS: (ns, n) => (ns === MATH_NS ? at['m:' + n] ?? null : null) }; top.children.push(el); if (!m[4]) stack.push(el); } assert.equal(stack.length, 1, 'every tag is closed'); return root.children[0]; };
const plain = (h) => h.replace(/<\/?mrow>|<mspace[^>]*><\/mspace>/g, '');
for (const s of ['\\frac{1}{2}', 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', 'a^2 + b^2 = c^2', '\\sqrt[3]{x}', 'x_1^2', '\\sum_{i=1}^{n} i^2', '\\int_0^1 x \\, dx', '\\left\\{ a \\right\\}', '\\begin{matrix} 1 & 2 \\\\ 3 & 4 \\end{matrix}', '\\bar{x}', '\\overline{ab}', '\\vec{v}', '"speed" = \\frac{"distance"}{"time"}', '\\alpha + \\beta \\le \\gamma', '2"H"_2"O"', '(1 + r)^n', '100%', '\\sin^2 x', 'a \\quad b', '\\begin{cases} 1 & x \\\\ 2 & y \\end{cases}']) {
  const back = ommlToSource(xml(omml(s, false))); assert.equal(plain(inner(back)), plain(inner(s)), `${s} → ${back}`);
}
assert.match(omml('x', true), /^<m:oMathPara /); assert.match(omml('x', false), /^<m:oMath /); assert.match(omml('"a & b"', false), /a &amp; b/);
console.log('collab equations: OK');
