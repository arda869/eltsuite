import { emojiHtml } from '../emoji/pictures';
import { Window } from '../components/Window';
import { useMemo, useState } from 'react';
import { usePhone } from '../components/phone';
import { Chevron } from '../components/Chevron';
import { addRows, plainOf, type Card, type CardValue, type FlashConfig } from '../lib/flash';
import { closeUnlessTyped } from '../lib/ask';
import type { JSONContent } from '@tiptap/react';
import { rolesOf, sidesOf, type Cue } from './sides';
import { hasMarks, isDoc } from './text';
import { brandMark } from '../lib/brand';

// Import: paste a word list from anywhere (a spreadsheet, a document, another flashcard site) and
// choose what separates the two sides and the cards. Print: cut-out cards (fronts, then backs in
// mirror order for double-sided printing) or a word list, in the house style for paper.

type Sep = 'tab' | 'comma' | 'dash' | 'colon' | 'custom';
type CardSep = 'line' | 'semicolon' | 'blank' | 'custom';
const SEPS: [Sep, string][] = [['tab', 'Tab'], ['comma', 'Comma'], ['dash', 'Dash ( - )'], ['colon', 'Colon'], ['custom', 'Other']];
const CARD_SEPS: [CardSep, string][] = [['line', 'New line'], ['semicolon', 'Semicolon'], ['blank', 'Empty line'], ['custom', 'Other']];

export function parseImport(text: string, sep: Sep, cardSep: CardSep, customSep = '', customCard = ''): string[][] {
  const cards = cardSep === 'line' ? text.split(/\r?\n/) : cardSep === 'semicolon' ? text.split(';') : cardSep === 'blank' ? text.split(/\r?\n\s*\r?\n/) : customCard ? text.split(customCard) : [text];
  const splitOne = (row: string) => {
    if (sep === 'tab') return row.split('\t');
    if (sep === 'comma') { const i = row.indexOf(','); return i < 0 ? [row] : [row.slice(0, i), row.slice(i + 1)]; }
    if (sep === 'dash') { const m = row.match(/^(.*?)\s+[-–—]\s+(.*)$/s); return m ? [m[1], m[2]] : [row]; }
    if (sep === 'colon') { const i = row.indexOf(':'); return i < 0 ? [row] : [row.slice(0, i), row.slice(i + 1)]; }
    return customSep ? row.split(customSep) : [row];
  };
  return cards.map((r) => r.replace(/\r?\n/g, cardSep === 'blank' ? ' ' : '\n').trim()).filter(Boolean).map((r) => splitOne(r).map((x) => x.trim()));
}
// Guess the separators from what was pasted.
function guess(text: string): { sep: Sep; card: CardSep; cut?: string } {
  const lines = text.split(/\r?\n/).filter(Boolean);
  // One line of words with commas between them is a list of words, not one card.
  if (lines.length === 1 && text.split(',').length > 2 && !/[;\t]|\s[-–—]\s/.test(text)) return { sep: 'tab', card: 'custom', cut: ',' };
  const card: CardSep = lines.length <= 1 && text.includes(';') ? 'semicolon' : 'line';
  const rows = card === 'line' ? lines : text.split(';');
  const share = (re: RegExp) => rows.filter((l) => re.test(l)).length / Math.max(1, rows.length);
  const sep: Sep = share(/\t/) > 0.6 ? 'tab' : share(/\s[-–—]\s/) > 0.6 ? 'dash' : share(/:/) > 0.6 ? 'colon' : 'comma';
  return { sep, card };
}

export function ImportCards({ set, cfg, count, onClose, quizlet }: { set: string; cfg: FlashConfig; count: number; onClose: () => void; quizlet?: boolean }) {
  const [text, setText] = useState('');
  const [sep, setSep] = useState<Sep>('tab');
  const [cardSep, setCardSep] = useState<CardSep>('line');
  const [customSep, setCustomSep] = useState('');
  const [customCard, setCustomCard] = useState('');
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  // On a phone: only the box, then what was found. How it is split is a question only when the guess was wrong.
  const phone = usePhone(), [splits, setSplits] = useState(false);
  const rows = useMemo(() => parseImport(text, sep, cardSep, customSep, customCard), [text, sep, cardSep, customSep, customCard]);
  // Columns go to the front fields, then the back fields, then the rest, in the set's order.
  const late = (id: string) => ['ipa', 'tag'].includes(cfg.fields.find((f) => f.id === id)?.type ?? '');
  const order = [...cfg.front, ...cfg.back, ...cfg.fields.map((f) => f.id)].filter((id, i, a) => a.indexOf(id) === i).filter((id) => ['text', 'rich', 'ipa', 'tag'].includes(cfg.fields.find((f) => f.id === id)?.type ?? ''));
  // The words before what is made of them: a second column is a meaning, not a pronunciation.
  order.sort((a, b) => Number(late(a)) - Number(late(b)));
  const names = order.map((id) => cfg.fields.find((f) => f.id === id)?.name ?? '');
  const paste = (t: string) => { setText(t); if (!touched) { const g = guess(t); setSep(g.sep); setCardSep(g.card); if (g.cut) setCustomCard(g.cut); } };
  const add = async () => {
    setBusy(true);
    const data = rows.map((r) => Object.fromEntries(order.map((id, i) => [id, (r[i] ?? '') as CardValue]).filter(([, v]) => v !== '')) as Record<string, CardValue>);
    await addRows(set, count, data);
    setBusy(false);
    onClose();
  };
  const close = () => void closeUnlessTyped(!!text.trim(), onClose);
  const found = (
    <div className="fi-preview" aria-live="polite">
          <span className="st-k">{rows.length ? `${rows.length} ${rows.length === 1 ? 'card' : 'cards'} to add` : 'Nothing to add yet'}</span>
          {rows.length > 0 && (
            <table className="fi-table"><thead><tr>{names.slice(0, Math.max(2, Math.min(names.length, Math.max(...rows.map((r) => r.length))))).map((n, i) => <th key={i}>{n}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{names.slice(0, Math.max(2, Math.min(names.length, Math.max(...rows.map((x) => x.length))))).map((_, j) => <td key={j}>{r[j] ?? ''}</td>)}</tr>)}</tbody></table>
          )}
          {rows.length > 5 && <span className="hint">and {rows.length - 5} more</span>}
    </div>
  );
  return (
    <Window steady title={quizlet ? 'Bring a Quizlet set' : 'Import cards'} size="md" className="fi-dialog" onClose={close}
      actions={<>
        <button type="button" className="btn" onClick={close}>Cancel</button>
          <button type="button" className="btn primary" disabled={!rows.length || busy} onClick={() => void add()}>{busy ? 'Adding…' : `Add ${rows.length || ''} ${rows.length === 1 ? 'card' : 'cards'}`.replace('  ', ' ')}</button>
      </>}
    >
      {quizlet && <ol className="fi-steps"><li>In Quizlet, open your set and choose Export.</li><li>Keep “Between term and definition” as Tab and “Between rows” as New line.</li><li>Copy the text, then paste it below.</li></ol>}
        {!quizlet && phone ? <p className="hint">Paste a list from a message, a document or a spreadsheet.</p> : !quizlet && <p className="hint">Paste a list from a spreadsheet, a document or another flashcard site. Put each card on a new line, with a tab, comma or dash between the front and the back.</p>}
        <textarea className="fs-in fi-text" value={text} onChange={(e) => paste(e.target.value)} placeholder={'take off\tleave the ground\nlook after\ttake care of\nput off\tmake something happen later'} aria-label="Cards to import" autoFocus={!phone} rows={phone ? 5 : 8} spellCheck={false} />
        {phone && !!text.trim() && <>{found}<button type="button" className="btn fi-wrong" aria-expanded={splits} onClick={() => setSplits((x) => !x)}>Not right? Change how it’s split <Chevron open={splits} /></button></>}
        {(!phone || splits) && <div className="fi-seps">
          <fieldset><legend>Between the front and the back</legend>
            {SEPS.map(([k, l]) => <label key={k} className="st-check"><input type="radio" name="fi-sep" checked={sep === k} onChange={() => (setSep(k), setTouched(true))} /> {l}</label>)}
            {sep === 'custom' && <input className="fs-in fi-custom" value={customSep} onChange={(e) => setCustomSep(e.target.value)} aria-label="Your separator" placeholder="=" />}
          </fieldset>
          <fieldset><legend>Between cards</legend>
            {CARD_SEPS.map(([k, l]) => <label key={k} className="st-check"><input type="radio" name="fi-card" checked={cardSep === k} onChange={() => (setCardSep(k), setTouched(true))} /> {l}</label>)}
            {cardSep === 'custom' && <input className="fs-in fi-custom" value={customCard} onChange={(e) => setCustomCard(e.target.value)} aria-label="Your card separator" placeholder="|" />}
          </fieldset>
        </div>}
        {!phone && found}
    </Window>
  );
}

// ------------------------------------------------------------------ print

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
// Language marks print the way a worksheet prints them: the print engine's own drawing and styles,
// loaded only when a card has marks.
type Marks = { html: (doc: JSONContent) => string; css: string };
async function marksFor(cfg: FlashConfig, cards: Card[], accent: string): Promise<Marks | null> {
  const ex = rolesOf(cfg).example;
  const marked = cards.some((c) => Object.values(c.f).some((v) => isDoc(v) && hasMarks(v)) || (ex && c.f[ex]));
  if (!marked) return null;
  const [{ flattenTask }, { marksHtml, marksCss }] = await Promise.all([import('../lib/worksheet'), import('../lib/worksheetHtml')]);
  return { html: (doc) => marksHtml(flattenTask({ title: '', content: doc } as Parameters<typeof flattenTask>[0])), css: marksCss(accent) };
}
export function printCards(cfg: FlashConfig, cards: Card[], title: string, how: 'cards' | 'list', accent = '#975f40') {
  // Opened at once, while the click still counts, then filled once the logo is ready.
  const w = window.open('', '_blank');
  if (!w) return false;
  void Promise.all([brandMark().catch(() => null), marksFor(cfg, cards, accent).catch(() => null)]).then(([brand, marks]) => writeCards(w, cfg, cards, title, how, accent, brand?.dataUrl ?? '', marks));
  return true;
}
function writeCards(w: Window, cfg: FlashConfig, cards: Card[], title: string, how: 'cards' | 'list', accent: string, logo: string, marks: Marks | null) {
  const mark = logo ? `<img class="brand" src="${logo}" alt="ELT Suite">` : '';
  const per = 8; // two across, four down on A4
  const ex = rolesOf(cfg).example;
  const words = (v: CardValue | undefined) => (marks && isDoc(v) && hasMarks(v) ? marks.html(v) : esc(plainOf(v ?? null).trim()));
  const cueHtml = (cue: Cue) => (marks ? marks.html(cue.doc) : esc(cue.text)).replace(/_{4,}/g, '<span class="gap"></span>');
  // Each side as the card shows it: the picture, the words (marked), IPA, and the example with its gap
  // on the side that asks for the expression, or with the expression in bold on the side that shows it.
  const side = (c: Card, s: 'front' | 'back') => {
    const x = sidesOf(cfg, c);
    const pic = s === 'front' ? x.frontPic : x.backPic;
    const lead = s === 'front' ? x.frontField : x.backField;
    const cue = s === 'front' ? x.frontCue : x.backCue;
    const fields = (s === 'front' ? cfg.front : cfg.back).map((id) => cfg.fields.find((f) => f.id === id)).filter((f) => f && (f.type === 'ipa' || f.type === 'text' || f.type === 'rich') && plainOf(c.f[f.id] ?? null).trim());
    const parts = fields.map((f) => {
      if (f!.id === ex && cue) return `<span class="ex">${cueHtml(cue)}</span>`;
      if (f!.type === 'ipa') return `<span class="ipa">/${esc(plainOf(c.f[f!.id] ?? null).replace(/^\/|\/$/g, ''))}/</span>`;
      return f!.id === lead ? `<b>${words(c.f[f!.id])}</b>` : `<span>${words(c.f[f!.id])}</span>`;
    });
    if (cue && ex && !fields.some((f) => f!.id === ex)) parts.push(`<span class="ex">${cueHtml(cue)}</span>`);
    // The words first, as before: the lead field leads even when another field comes before it.
    const at = parts.findIndex((p) => p.startsWith('<b>'));
    if (at > 0) parts.unshift(parts.splice(at, 1)[0]);
    return `${pic ? `<img src="${esc(pic)}" alt="">` : ''}${parts.join('')}`;
  };
  const pages: string[] = [];
  if (how === 'cards') {
    for (let i = 0; i < cards.length; i += per) {
      const chunk = cards.slice(i, i + per);
      pages.push(`<section class="sheet"><div class="grid">${chunk.map((c) => `<div class="card">${side(c, 'front')}</div>`).join('')}</div><i class="cut">✂</i><span class="foot">${mark}</span></section>`);
      // The backs, with each row mirrored, so they line up when printed on both sides (flip on the long edge).
      const backs: (Card | null)[] = [];
      for (let r = 0; r < per / 2; r++) { const a = chunk[r * 2] ?? null, b = chunk[r * 2 + 1] ?? null; if (a || b) backs.push(b, a); }
      pages.push(`<section class="sheet backs"><div class="grid">${backs.map((c) => `<div class="card${c ? '' : ' empty'}">${c ? side(c, 'back') : ''}</div>`).join('')}</div></section>`);
    }
  } else {
    pages.push(`<section class="list"><header><span class="k">Flashcards</span><h1>${esc(title)}</h1><span class="name">Name ________________________</span><span class="chip">${mark}</span></header><ol>${cards.map((c) => { const x = sidesOf(cfg, c); return `<li><b>${x.frontField ? words(c.f[x.frontField]) : esc(x.front)}</b><span>${x.backField ? words(c.f[x.backField]) : esc(x.back)}</span></li>`; }).join('')}</ol></section>`);
  }
  // Printed cut-out cards show their pictures, so the pictures' credits are printed with them.
  const credits = how === 'cards' ? [...new Set(cards.map((c) => c.credit).filter((c): c is string => !!c))] : [];
  if (credits.length) pages.push(`<section class="credits"><h2>Picture credits</h2>${credits.map((c) => `<p>${esc(c)}</p>`).join('')}</section>`);
  w.document.write(emojiHtml(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
@font-face{font-family:Fraunces;src:url('${location.origin}/fonts/Fraunces.ttf') format('truetype');font-weight:100 900;font-display:block}
@font-face{font-family:Karla;src:url('${location.origin}/fonts/Karla.ttf') format('truetype');font-weight:200 800;font-display:block}
@page{size:A4;margin:0}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;font:10.2pt/1.5 Fraunces,Georgia,serif;color:#262420}
.sheet{position:relative;width:210mm;height:297mm;padding:12mm;page-break-after:always;break-after:page}
.grid{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(4,1fr);height:100%;gap:0}
.card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2mm;padding:6mm;border:0.3mm dashed #a9a49d;text-align:center;overflow:hidden}
.card b{font:600 18pt/1.2 Fraunces,Georgia,serif}.card > span{font-size:11pt;color:#66615b}
.card .ex{color:#262420;font-size:10.2pt;line-height:1.5}.card .ex b{font:inherit;font-weight:700}
.gap{display:inline-block;width:18mm;border-bottom:0.3mm solid #262420;vertical-align:-0.4mm}
.ipa{font-family:'Noto Sans','Charis SIL','Doulos SIL','Lucida Sans Unicode','Segoe UI',sans-serif}
.card img{max-width:60%;max-height:32mm;object-fit:contain;border-radius:2mm}
.card.empty{border-color:transparent}
.cut{position:absolute;left:5mm;top:10mm;font-style:normal;color:${accent};font-size:11pt}
.list{width:210mm;padding:16mm 18mm}
.list header{display:flex;flex-wrap:wrap;align-items:end;gap:2mm 8mm;padding:8mm;margin-bottom:8mm;background:#ecebe7;border-radius:3mm}
.brand{display:block;height:100%;width:auto}
.foot{position:absolute;right:12mm;bottom:4mm;height:3.6mm}
.list header .chip{display:flex;align-items:center;height:9mm;padding:2mm 3mm;background:#fff;border-radius:2mm}
.list .k{flex-basis:100%;font:800 7pt Karla,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:${accent}}
.list h1{flex:1;margin:0;font:800 15.5pt/1.2 Karla,Arial,sans-serif}.list .name{font:600 8pt Karla,Arial,sans-serif;background:#fff;padding:2mm 3mm;border-radius:2mm}
.list ol{margin:0;padding:0;list-style:none;counter-reset:n}
.list li{display:grid;grid-template-columns:8mm 1fr 1.4fr;gap:4mm;padding:2.6mm 0;border-bottom:0.2mm solid #d6d3cd;break-inside:avoid;counter-increment:n}
.list li::before{content:counter(n);font:800 9pt Karla,Arial,sans-serif;color:${accent}}
.list li span{color:#66615b}
.credits{width:210mm;padding:16mm 18mm;font:6.8pt/1.5 Karla,Arial,sans-serif;color:#66615b;overflow-wrap:anywhere}
.credits h2{margin:0 0 3mm;font:800 7pt Karla,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:${accent}}.credits p{margin:0 0 1.5mm;break-inside:avoid}
@media screen{body{background:#e6e4e0}.sheet,.list,.credits{margin:8mm auto;background:#fff;box-shadow:0 1mm 4mm rgba(0,0,0,.12)}}
</style>${marks ? `<style>${marks.css}</style>` : ''}</head><body>${pages.join('')}<script>document.fonts.ready.then(()=>setTimeout(()=>print(),200))</script></body></html>`));
  w.document.close();
}
