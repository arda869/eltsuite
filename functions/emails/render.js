// An email made from a template: Super Admin → Emails. A template is data, never code: words, chips (a value the server
// knows, such as a first name) and blocks. Every value is escaped, a link is https only and is either typed whole or one
// the server makes, so a chip can never stand inside a link. It uses nothing only Node has: the editor's preview runs it too.
//
//   template   { subject: Run[], preview: Run[], blocks: Block[] }
//   Run        { s: words, b?, i?, l?: link key, u?: https address }   words
//              { c: chip key, p?: words before it, only when it has something in it (“at ”), e?: words when it is empty, b?, i? }
//              { a: link key }                                          a link's address, written out
//   Block      { id, type, when?, runs | items: { runs }[] | (l | u) for a button | src, alt | k: part key }
//   when       { any?: true, rules: { k: chip or fact, op, v? }[] }     “Show this only if …”
import { button, callout, code, frame, h1, h2, hero, kicker, list, p, pad, rule, small } from '../notifications/email-layout.js';
import { inWords } from '../emoji/teaching.js';

export const TYPES = ['heading', 'subheading', 'label', 'text', 'small', 'button', 'picture', 'panel', 'list', 'code', 'line', 'footer', 'part'];
export const OPS = ['yes', 'no', 'filled', 'empty', 'is', 'not', 'has'];
export const MOST_BLOCKS = 60;
const MOST_RUNS = 200, MOST_WORDS = 4000, MOST_ITEMS = 20, MOST_RULES = 10;

/** What is wrong with a template, in words for the person who writes it. */
export class TemplateError extends Error {}
const wrong = (words) => { throw new TemplateError(words); };

const attr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const html = (s) => inWords(String(s ?? '')).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '<br>');
/** An https address and nothing else, or ''. */
export function safeLink(v) {
  if (typeof v !== 'string' || v.length > 2000 || !/^https:\/\/[^\s"'<>\\^`{|}]+$/i.test(v)) return '';
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? v : ''; } catch { return ''; }
}
const words = (v, most = MOST_WORDS) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\p{Cc}\u2028\u2029]/gu, (c) => (c === '\n' ? c : ' ')).slice(0, most) : '');

// ------------------------------------------------------------------ filling in

const valueOf = (ctx, k) => String(ctx.values?.[k] ?? '').trim();
/** Whether a block is shown. A rule about something the email doesn't have is false. */
export function shown(when, ctx) {
  if (!when?.rules?.length) return true;
  const one = ({ k, op, v }) => {
    const x = valueOf(ctx, k), low = x.toLowerCase(), want = String(v ?? '').trim().toLowerCase();
    return op === 'yes' ? !!ctx.facts?.[k] : op === 'no' ? !ctx.facts?.[k] : op === 'filled' ? !!x : op === 'empty' ? !x : op === 'is' ? low === want : op === 'not' ? low !== want : op === 'has' ? !!want && low.includes(want) : false;
  };
  return when.any ? when.rules.some(one) : when.rules.every(one);
}
// The words with every chip filled in. A chip with nothing to say takes the space before it along: “Hello {First name},” is “Hello,”.
function fill(runs, ctx) {
  const out = [];
  let trim = false;
  for (const r of runs ?? []) {
    let s = r.c ? (valueOf(ctx, r.c) ? String(r.p ?? '') + valueOf(ctx, r.c) : String(r.e ?? '')) : r.a ? safeLink(ctx.links?.[r.a]) : String(r.s ?? '');
    const link = r.a ? s : r.u ? safeLink(r.u) : r.l ? safeLink(ctx.links?.[r.l]) : '';
    if (!s) {
      const last = out.at(-1);
      if (last) last.s = last.s.replace(/ $/, ''); else trim = true;
      continue;
    }
    if (trim) { s = s.replace(/^ /, ''); trim = false; }
    out.push({ s, link, b: !!r.b, i: !!r.i, address: !!r.a });
  }
  return out;
}
const LINK = 'color:#975f40';
const inHtml = (runs, ctx) => fill(runs, ctx).map((x) => {
  let t = html(x.s);
  if (x.b) t = `<b>${t}</b>`;
  if (x.i) t = `<i>${t}</i>`;
  return x.link ? `<a class="link" href="${attr(x.link)}" style="${LINK}${x.address ? ';word-break:break-all' : ''}">${t}</a>` : t;
}).join('');
export const inText = (runs, ctx) => inWords(fill(runs, ctx).map((x) => x.s + (x.link && !x.address ? ` (${x.link})` : '')).join(''));
const plain = (runs, ctx) => inWords(fill(runs, ctx).map((x) => x.s).join('')).replace(/\s+/g, ' ').trim();

const goes = (b, ctx) => (b.u ? safeLink(b.u) : safeLink(ctx.links?.[b.l]));
function blockHtml(b, ctx) {
  const t = () => inHtml(b.runs, ctx);
  switch (b.type) {
    case 'heading': return h1(plain(b.runs, ctx));
    case 'subheading': return h2(plain(b.runs, ctx));
    case 'label': return kicker(plain(b.runs, ctx));
    case 'text': return p(t());
    case 'small': return small(t());
    case 'panel': return callout(t());
    case 'code': return code(plain(b.runs, ctx));
    case 'button': return button(goes(b, ctx), plain(b.runs, ctx));
    case 'picture': return hero(safeLink(b.src), b.alt ?? '');
    case 'list': return list(b.items.map((x) => inHtml(x.runs, ctx)));
    case 'line': return rule();
    case 'part': return ctx.parts?.[b.k]?.html ?? '';
    default: return '';
  }
}
function blockText(b, ctx) {
  if (b.type === 'line') return '';
  if (b.type === 'picture') return '';
  if (b.type === 'part') return ctx.parts?.[b.k]?.text ?? '';
  if (b.type === 'button') return `${plain(b.runs, ctx)}: ${goes(b, ctx)}`;
  if (b.type === 'list') return b.items.map((x) => inText(x.runs, ctx)).join('\n\n');
  return inText(b.runs, ctx);
}
/** Nothing to show: no words, or a button with nowhere to go. */
const bare = (b, ctx) => (b.type === 'button' ? !goes(b, ctx) || !plain(b.runs, ctx) : b.type === 'picture' ? !safeLink(b.src) : b.type === 'part' ? !ctx.parts?.[b.k]?.html : b.type === 'list' ? !b.items.some((x) => plain(x.runs, ctx)) : b.type !== 'line' && !plain(b.runs, ctx));

/** The email: its subject, its page and its plain words. `mark`: each block has its id on it, for the preview in the editor. */
export function renderEmail(t, ctx, { mark = false } = {}) {
  const blocks = t.blocks.filter((b) => shown(b.when, ctx) && !bare(b, ctx));
  const subject = plain(t.subject, ctx), preview = plain(t.preview, ctx);
  const body = blocks.filter((b) => b.type !== 'footer'), foot = blocks.filter((b) => b.type === 'footer');
  const at = (b, x) => (mark ? `<div data-block="${attr(b.id)}">${x}</div>` : x);
  return {
    subject,
    html: frame({ title: subject, preview, body: pad(body.map((b) => at(b, blockHtml(b, ctx))).join('')), footer: foot.map((b) => (mark ? `<span data-block="${attr(b.id)}">${inHtml(b.runs, ctx)}</span>` : inHtml(b.runs, ctx))).join(' '), brand: ctx.brand ?? {} }),
    text: [...body, ...foot].map((b) => blockText(b, ctx)).filter(Boolean).join('\n\n'),
  };
}

// ------------------------------------------------------------------ what an email can't work without

/** The keys of `must` this email has and the template left out. */
export function leftOut(must = [], ctx, mail) {
  return must.filter(({ l, k, c, s }) => {
    if (l) { const x = safeLink(ctx.links?.[l]); return !!x && !(mail.html.includes(`href="${attr(x)}"`) && mail.text.includes(x)); }
    if (k) { const x = ctx.parts?.[k]?.html; return !!x && !mail.html.includes(x); }
    if (c) { const x = valueOf(ctx, c); return !!x && !mail.html.slice(mail.html.indexOf('<body>')).replace(/<(?!br>)[^>]*>/g, '').includes(html(x)); }
    const x = valueOf(ctx, s).replace(/\s+/g, ' ');
    return !!x && !mail.subject.includes(inWords(x));
  });
}
/** The email from its saved template. The original words go instead when there is no template, or when anything is wrong with it. */
export function fromTemplate(def, template, ctx, original) {
  if (!template) return original;
  try {
    const t = cleanTemplate(def, template), mail = renderEmail(t, ctx);
    if (!mail.subject || leftOut(def.must, ctx, mail).length) throw new TemplateError('Something this email needs is missing.');
    return { ...original, ...mail };
  } catch (e) {
    console.error('An email template could not be used, so the original words went:', def.key, e instanceof TemplateError ? e.message : 'unknown');
    return original;
  }
}

// ------------------------------------------------------------------ checking what is saved

/** The template with nothing in it but what a template can have. Says what is wrong when it can't be used. `draft`: it may be
 *  unfinished (a button with nowhere to go yet), and what is unfinished is kept empty. */
export function cleanTemplate(def, t, { draft = false } = {}) {
  if (!t || typeof t !== 'object') wrong('We didn’t get the whole email. Try again.');
  const chips = new Set(def.chips.map((c) => c.k)), facts = new Set((def.facts ?? []).map((c) => c.k)), links = new Set((def.links ?? []).map((c) => c.k)), parts = new Set((def.parts ?? []).map((c) => c.k));
  const runs = (list, { most = MOST_WORDS, link = true, lines = true } = {}) => {
    if (!Array.isArray(list)) return [];
    if (list.length > MOST_RUNS) wrong('One of the blocks is too long. Make two of it.');
    let left = most;
    return list.flatMap((r) => {
      const marks = { ...(r?.b ? { b: true } : {}), ...(r?.i ? { i: true } : {}) };
      if (r?.c !== undefined) { if (!chips.has(r.c)) wrong('A chip in this email isn’t one it can fill in. Take the chip out.'); const e = words(r.e, 200).replace(/\n/g, ' '), p = words(r.p, 60).replace(/\n/g, ' '); return [{ c: r.c, ...(p ? { p } : {}), ...(e ? { e } : {}), ...marks }]; }
      if (r?.a !== undefined) { if (!link || !links.has(r.a)) wrong('A link in this email isn’t one it can fill in. Take the link out.'); return [{ a: r.a }]; }
      let s = words(r?.s, left);
      if (!lines) s = s.replace(/\n/g, ' ');
      left -= s.length;
      if (!s) return [];
      if (link && r.l !== undefined) { if (!links.has(r.l)) wrong('A link in this email isn’t one it can fill in. Take the link out.'); return [{ s, ...marks, l: r.l }]; }
      if (link && r.u !== undefined) { if (!safeLink(r.u)) { if (draft) return [{ s, ...marks }]; wrong(`The link on “${s.slice(0, 40)}” must be a whole address that starts with https://.`); } return [{ s, ...marks, u: r.u }]; }
      return [{ s, ...marks }];
    });
  };
  const when = (w) => {
    const rules = (Array.isArray(w?.rules) ? w.rules : []).slice(0, MOST_RULES).map((r) => {
      const fact = facts.has(r?.k);
      if (!(fact ? ['yes', 'no'] : chips.has(r?.k) ? OPS.slice(2) : []).includes(r?.op)) wrong('One “Show this only if” isn’t finished. Finish the condition or take it out.');
      const v = words(r.v, 200).trim();
      if (['is', 'not', 'has'].includes(r.op) && !v && !draft) wrong('One “Show this only if” has no words to compare with. Add the words or take the condition out.');
      return { k: r.k, op: r.op, ...(['is', 'not', 'has'].includes(r.op) ? { v } : {}) };
    });
    return rules.length ? { when: { ...(w.any ? { any: true } : {}), rules } } : {};
  };
  if (!Array.isArray(t.blocks) || t.blocks.length > MOST_BLOCKS) wrong(`An email can have up to ${MOST_BLOCKS} blocks.`);
  const seen = new Set();
  const blocks = t.blocks.map((b, n) => {
    if (!TYPES.includes(b?.type)) wrong('This email has a block we don’t know. Take the block out.');
    let id = /^[a-z0-9]{1,20}$/.test(b.id ?? '') ? b.id : 'b' + n;
    while (seen.has(id)) id += 'x';
    seen.add(id);
    const base = { id, type: b.type, ...when(b.when) };
    if (b.type === 'line') return base;
    if (b.type === 'part') { if (!parts.has(b.k)) wrong('This email has a part we don’t know. Take the part out.'); return { ...base, k: b.k }; }
    if (b.type === 'picture') { if (!safeLink(b.src) && !draft) wrong('A picture needs its whole address, starting with https://.'); return { ...base, src: safeLink(b.src), alt: words(b.alt, 300).replace(/\n/g, ' ') }; }
    if (b.type === 'list') return { ...base, items: (Array.isArray(b.items) ? b.items : []).slice(0, MOST_ITEMS).map((x) => ({ runs: runs(x?.runs) })) };
    if (b.type === 'button') {
      const to = b.l !== undefined ? { l: b.l } : { u: draft ? safeLink(b.u) : b.u };
      if (!(draft && to.u === '') && (to.l !== undefined ? !links.has(to.l) : !safeLink(to.u))) wrong('A button needs somewhere to go: a whole address that starts with https://.');
      return { ...base, runs: runs(b.runs, { most: 80, link: false, lines: false }), ...to };
    }
    const one = ['heading', 'subheading', 'label', 'code'].includes(b.type);
    return { ...base, runs: runs(b.runs, one ? { most: 300, link: false, lines: false } : {}) };
  });
  return { subject: runs(t.subject, { most: 300, link: false, lines: false }), preview: runs(t.preview, { most: 300, link: false, lines: false }), blocks };
}

/** What stands in the way of publishing, for every example of this email; '' when nothing does. */
export function cantPublish(def, template) {
  let t;
  try { t = cleanTemplate(def, template); } catch (e) { return e instanceof TemplateError ? e.message : 'We couldn’t read this email. Go back to an earlier version.'; }
  for (const x of def.examples) {
    const mail = renderEmail(t, x);
    if (!mail.subject) return 'Add a subject.';
    if (!t.blocks.some((b) => b.type !== 'footer' && b.type !== 'line')) return 'Add something to the email.';
    const [gone] = leftOut(def.must, x, mail);
    if (gone) {
      const name = [...(def.links ?? []), ...(def.parts ?? []), ...def.chips].find((c) => c.k === (gone.l ?? gone.k ?? gone.c ?? gone.s))?.label ?? 'one part';
      return `This email can’t work without “${name}”${gone.s ? ' in its subject' : ''}${def.examples.length > 1 ? `, and it isn’t there when the example is “${x.name}”` : ''}. Put it back, or take its condition out.`;
    }
  }
  return '';
}

/** Words with chips in curly brackets, as runs: “Hello {firstName|there}, you’re invited {at >orgName}, see [Settings](settings) or {@link}”, **bold**. */
export function runsOf(text) {
  const out = [], push = (s, m = {}) => { if (s) out.push({ s, ...m }); };
  let at = 0;
  for (const m of text.matchAll(/\{@(\w+)\}|(\*\*)?\{(?:([^}|>]*)>)?(\w+)(?:\|([^}]*))?\}(\*\*)?|\[([^\]]+)\]\((\w+)\)|\*\*([^*{]+)\*\*/g)) {
    push(text.slice(at, m.index));
    if (m[1]) out.push({ a: m[1] });
    else if (m[4]) out.push({ c: m[4], ...(m[3] ? { p: m[3] } : {}), ...(m[5] ? { e: m[5] } : {}), ...(m[2] ? { b: true } : {}) });
    else if (m[7]) push(m[7], { l: m[8] });
    else push(m[9], { b: true });
    at = m.index + m[0].length;
  }
  push(text.slice(at));
  return out;
}
