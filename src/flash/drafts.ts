import type { JSONContent } from '@tiptap/react';
import type { Card, CardGap, CardValue, Field, FlashConfig } from '../lib/flash';
import { plainOf } from './text';
import { findWords, rolesOf } from './sides';

// Card drafts: what a lesson (its word bank, gap answers, glossary and definitions), a selection in
// the lesson editor or an AI request suggests as cards, before the teacher checks them. Nothing here
// writes: the review (DraftReview.tsx) keeps the drafts the teacher ticks and only those become cards,
// so a rejected draft never reaches a set or a class. Free of browser code so it can be tested on its
// own (test/flash-drafts.test.mjs).

export type DraftFrom = 'gap' | 'bank' | 'glossary' | 'definition' | 'selection' | 'ai';

export type CardDraft = {
  id: string;
  from: DraftFrom;
  expression: string;
  meaning: string;
  // The example sentence, and the words of it to hide (the gap). The words are found again when the
  // card is made, so the teacher can change the sentence.
  example: string;
  hide?: string;
  alts?: string[];
  ipa?: string;
  picture?: string;
  credit?: string;
  // Where it came from in the lesson: the task, and the sentence as it reads there.
  task?: string;
  source?: string;
  keep: boolean;
  // Another draft (or a card already in the set) with the same words and meaning.
  dupOf?: string;
  inSet?: boolean;
  // Fill with AI: the teacher's card the suggestions are for, which parts AI wrote, the chunk it
  // suggests in place of a single word, and the words to look for a picture with.
  cardId?: string;
  ai?: ('meaning' | 'example')[];
  chunk?: string;
  find?: string;
};

export const FROM_LABEL: Record<DraftFrom, string> = {
  gap: 'Gap answer',
  bank: 'Word bank',
  glossary: 'Glossary',
  definition: 'Definition',
  selection: 'Selected words',
  ai: 'Suggested by AI',
};

const squash = (s: string) => s.replace(/\s+/g, ' ').trim();
// The same words, whatever their capitals, quotes or end punctuation. Articles and small words stay:
// “a book” and “book a room” are never the same.
export const normal = (s: string) => squash(s.toLowerCase().replace(/[’‘`]/g, "'").replace(/[“”]/g, '"')).replace(/^["'(]+|["').,;:!?…]+$/g, '').trim();

// ------------------------------------------------------------------ sentences

// The sentence of a line around [start, end): a line can hold several.
export function sentenceAround(line: string, start: number, end: number): { text: string; start: number } {
  let from = 0;
  let to = line.length;
  const stop = /[.!?…]+["”’)\]]*\s+/g;
  for (let m = stop.exec(line); m; m = stop.exec(line)) {
    const after = m.index + m[0].length;
    if (after <= start) from = after;
    else if (m.index >= end) { to = m.index + m[0].trimEnd().length; break; }
  }
  const raw = line.slice(from, to);
  const lead = raw.length - raw.trimStart().length;
  return { text: raw.trim(), start: from + lead };
}

// ------------------------------------------------------------------ a line of the lesson

type Piece = { kind: 'gap' | 'bank'; start: number; end: number; answers: string[] };
type Def = { start: number; end: number; data: Record<string, unknown> };
type Line = { text: string; pieces: Piece[]; defs: Def[]; bold: { start: number; end: number }[] };

const answerOf = (n: JSONContent): string[] => {
  if (n.type === 'gap') return ((n.attrs?.answers as string[]) ?? []).map((a) => squash(String(a ?? ''))).filter(Boolean);
  if (n.type === 'dropgap') { const a = squash(String(n.attrs?.answer ?? '')); return a ? [a] : []; }
  return [];
};

// A paragraph's words, with each gap filled with its answer so the sentence reads as learners will
// hear it, and where the gaps, definitions and bold words are.
function lineOfBlock(block: JSONContent): Line {
  let text = '';
  const pieces: Piece[] = [];
  const defs: Def[] = [];
  const bold: Line['bold'] = [];
  const walk = (n: JSONContent) => {
    if (n.type === 'text') {
      const start = text.length;
      text += n.text ?? '';
      const def = n.marks?.find((m) => m.type === 'definition');
      if (def) {
        const last = defs[defs.length - 1];
        if (last && last.end === start && JSON.stringify(last.data) === JSON.stringify(def.attrs?.data ?? {})) last.end = text.length;
        else defs.push({ start, end: text.length, data: (def.attrs?.data as Record<string, unknown>) ?? {} });
      }
      if (n.marks?.some((m) => m.type === 'bold')) {
        const last = bold[bold.length - 1];
        if (last && last.end === start) last.end = text.length;
        else bold.push({ start, end: text.length });
      }
      return;
    }
    if (n.type === 'gap' || n.type === 'dropgap') {
      const answers = answerOf(n);
      const start = text.length;
      text += answers[0] ?? '';
      if (answers.length) pieces.push({ kind: n.type === 'gap' ? 'gap' : 'bank', start, end: text.length, answers });
      return;
    }
    if (n.type === 'hardBreak') { text += ' '; return; }
    if (n.type === 'choice') {
      const opts = (n.attrs?.options as string[]) ?? [];
      const c = n.attrs?.correct;
      text += typeof c === 'number' && opts[c] ? opts[c] : '';
      return;
    }
    if (n.content) n.content.forEach(walk);
    else if (n.type === 'ipa' || n.type === 'stress') text += plainOf({ type: 'doc', content: [n] });
  };
  (block.content ?? []).forEach(walk);
  return { text, pieces, defs, bold };
}

const isTextBlock = (n: JSONContent) => n.type === 'paragraph' || n.type === 'heading';

// ------------------------------------------------------------------ collecting

let seq = 0;
const nextId = () => 'd' + (++seq).toString(36);

const fromSentence = (line: string, start: number, end: number) => {
  const s = sentenceAround(line, start, end);
  return { example: s.text, hide: line.slice(start, end) };
};

// A glossary line: “reluctant (adj.) not wanting to do something”, the words in bold or before a dash.
function glossaryEntry(line: Line): { expression: string; meaning: string } | null {
  const text = line.text;
  let expression = '';
  let rest = '';
  const b = line.bold[0];
  if (b && text.slice(0, b.start).trim() === '') { expression = text.slice(b.start, b.end); rest = text.slice(b.end); }
  else {
    const m = /^(.+?)\s*(?:[–—=:]|\s-\s|\()/.exec(text);
    if (!m) return null;
    expression = m[1];
    rest = text.slice(m[1].length);
  }
  const meaning = squash(rest.replace(/^\s*\((?:[a-z]+\.?\s*)+\)\s*/i, '').replace(/^\s*[–—=:\-]\s*/, '').replace(/^\s*\((?:[a-z]+\.?\s*)+\)\s*/i, ''));
  expression = squash(expression.replace(/[:–—=]$/, ''));
  return expression ? { expression, meaning } : null;
}

// Everything in a lesson's tasks that could be a card: gap answers (with the sentence they sit in), the
// word bank (its words in the text, and its extra words), glossary boxes, word boxes and definitions.
export function draftsFromLesson(tasks: { title?: string; content: JSONContent | null | undefined }[]): CardDraft[] {
  const out: CardDraft[] = [];
  const add = (d: Omit<CardDraft, 'id' | 'keep'>) => { if (squash(d.expression)) out.push({ id: nextId(), keep: false, ...d, expression: squash(d.expression), meaning: squash(d.meaning), example: squash(d.example) }); };
  for (const t of tasks) {
    const task = t.title?.trim() || undefined;
    const walk = (n: JSONContent, box: string) => {
      if (n.type === 'wordbank') {
        for (const w of ((n.attrs?.extras as string[]) ?? []).map((x) => squash(String(x ?? ''))).filter(Boolean)) add({ from: 'bank', expression: w, meaning: '', example: '', task, source: '' });
        return;
      }
      if (isTextBlock(n)) {
        const line = lineOfBlock(n);
        if (/glossary/i.test(box)) {
          const g = glossaryEntry(line);
          if (g) add({ from: 'glossary', ...g, example: '', task, source: squash(line.text) });
          return;
        }
        if (/word\s*(box|bank)/i.test(box)) {
          for (const w of line.text.split(/\s*[·•,;|/]\s*|\s{2,}/).map(squash).filter(Boolean)) add({ from: 'bank', expression: w, meaning: '', example: '', task, source: '' });
          return;
        }
        for (const p of line.pieces) {
          const { example, hide } = fromSentence(line.text, p.start, p.end);
          add({ from: p.kind, expression: p.answers[0], meaning: '', example, hide, ...(p.answers.length > 1 ? { alts: p.answers.slice(1) } : {}), task, source: example });
        }
        for (const d of line.defs) {
          const data = d.data as { meaning?: string; example?: string; ipa?: string; image?: string };
          const own = squash(String(data.example ?? ''));
          const words = line.text.slice(d.start, d.end);
          const s = fromSentence(line.text, d.start, d.end);
          const img = String(data.image ?? '');
          add({
            from: 'definition', expression: words, meaning: String(data.meaning ?? ''),
            ...(own ? { example: own, hide: words } : s),
            ...(data.ipa ? { ipa: String(data.ipa).replace(/^\/|\/$/g, '') } : {}),
            ...(/^(https:|data:image\/)/.test(img) ? { picture: img } : {}),
            task, source: s.example,
          });
        }
        return;
      }
      const label = n.type === 'textBox' ? String(n.attrs?.label ?? '') : box;
      (n.content ?? []).forEach((k) => walk(k, label));
    };
    if (t.content) walk(t.content, '');
  }
  return markDuplicates(out);
}

// A selection in the lesson editor: what it holds (gaps, definitions, a word bank), or else the
// selected words as one card, with the sentence they are in as its example and the words as its gap.
export function draftsFromSelection(slice: JSONContent | null | undefined, words: string, block: JSONContent | null | undefined, near: number, task?: string): CardDraft[] {
  // The teacher chose these, so they start ticked (repeats aside).
  const inside = slice ? draftsFromLesson([{ title: task, content: slice }]) : [];
  if (inside.length) return inside.map((d) => ({ ...d, keep: !d.dupOf }));
  const w = squash(words);
  if (!w) return [];
  const line = block ? lineOfBlock(block).text : w;
  const at = findWords(line, w, near) ?? (line.includes(w) ? { start: line.indexOf(w), end: line.indexOf(w) + w.length } : null);
  const s = at ? fromSentence(line, at.start, at.end) : { example: '', hide: undefined };
  return [{ id: nextId(), from: 'selection', expression: w, meaning: '', example: s.example, ...(s.hide ? { hide: s.hide } : {}), task, source: s.example, keep: true }];
}

// ------------------------------------------------------------------ duplicates and merging

// The same card twice: the same words and the same meaning. Words alone are not enough, so “book”
// (reserve) and “book” (something to read) are two cards; a draft with no meaning yet repeats one
// with the same words.
export const sameCard = (a: { expression: string; meaning: string }, b: { expression: string; meaning: string }) => {
  if (normal(a.expression) !== normal(b.expression)) return false;
  const ma = normal(a.meaning), mb = normal(b.meaning);
  return !ma || !mb || ma === mb;
};

// Later repeats point to the first, and start unticked; the teacher can merge them into it.
export function markDuplicates(drafts: CardDraft[], inSet: { expression: string; meaning: string }[] = []): CardDraft[] {
  const out: CardDraft[] = [];
  for (const d of drafts) {
    const clean: CardDraft = { ...d };
    delete clean.dupOf;
    delete clean.inSet;
    const first = out.find((o) => !o.dupOf && !o.inSet && sameCard(o, clean));
    const there = inSet.some((c) => sameCard(c, clean));
    out.push(there ? { ...clean, inSet: true, keep: false } : first ? { ...clean, dupOf: first.id, keep: false } : clean);
  }
  return out;
}

// Merging fills what the first draft lacks from the second. Nothing the teacher wrote is replaced.
export function mergeDraft(into: CardDraft, other: CardDraft): CardDraft {
  const fill = <K extends 'meaning' | 'example' | 'ipa' | 'picture' | 'credit' | 'source'>(k: K) => (into[k] ? into[k] : other[k]);
  const example = fill('example');
  const alts = [...new Set([...(into.alts ?? []), ...(other.alts ?? [])])].filter((a) => normal(a) !== normal(into.expression));
  return {
    ...into,
    meaning: fill('meaning') ?? '',
    example: example ?? '',
    ...(into.example ? (into.hide ? { hide: into.hide } : {}) : other.hide ? { hide: other.hide } : {}),
    ...(alts.length ? { alts } : {}),
    ...(fill('ipa') ? { ipa: fill('ipa') } : {}),
    ...(fill('picture') ? { picture: fill('picture'), ...(fill('credit') ? { credit: fill('credit') } : {}) } : {}),
  };
}

// Merge one draft into the draft it repeats, and drop it.
export function mergeInto(drafts: CardDraft[], id: string): CardDraft[] {
  const d = drafts.find((x) => x.id === id);
  const into = d?.dupOf ? drafts.find((x) => x.id === d.dupOf) : undefined;
  if (!d || !into) return drafts;
  return drafts.filter((x) => x.id !== id).map((x) => (x.id === into.id ? mergeDraft(into, d) : x));
}

// ------------------------------------------------------------------ making cards

// Where each part of a draft goes on a set's cards. A set without a place for examples, pronunciation
// or pictures gets one when a kept draft has them; one where the teacher chose “No example” keeps that.
export type Places = { target: string; meaning?: string; example?: string; ipa?: string; picture?: string };

const NEW_SET_LOOK: FlashConfig['look'] = { style: 'classic', font: 'serif', size: 'm', pic: 'top', align: 'center' };

export function configFor(kept: CardDraft[], base?: FlashConfig): { cfg: FlashConfig; places: Places } {
  const has = (k: 'example' | 'ipa' | 'picture') => kept.some((d) => !!d[k]);
  if (!base) {
    const fields: Field[] = [{ id: 'word', name: 'Expression', type: 'text' }];
    const front = ['word'];
    const back: string[] = [];
    if (has('ipa')) { fields.push({ id: 'ipa', name: 'Pronunciation', type: 'ipa' }); front.push('ipa'); }
    if (has('picture')) { fields.push({ id: 'pic', name: 'Picture', type: 'image' }); front.push('pic'); }
    fields.push({ id: 'meaning', name: 'Meaning', type: 'text' }); back.push('meaning');
    fields.push({ id: 'example', name: 'Example', type: 'text' }); back.push('example');
    return { cfg: { fields, front, back, look: NEW_SET_LOOK, answers: 'whole' }, places: { target: 'word', meaning: 'meaning', example: 'example', ...(has('ipa') ? { ipa: 'ipa' } : {}), ...(has('picture') ? { picture: 'pic' } : {}) } };
  }
  const cfg: FlashConfig = { ...base, fields: [...base.fields], front: [...base.front], back: [...base.back] };
  const r = rolesOf(cfg);
  const free = (id: string) => { let k = id, n = 2; while (cfg.fields.some((f) => f.id === k)) k = id + n++; return k; };
  const addField = (f: Field, side: 'front' | 'back') => { cfg.fields.push(f); cfg[side].push(f.id); return f.id; };
  const target = r.target ?? cfg.fields.find((f) => f.type === 'text' || f.type === 'rich')?.id ?? addField({ id: free('word'), name: 'Expression', type: 'text' }, 'front');
  const meaning = r.meaning ?? (kept.some((d) => d.meaning) ? addField({ id: free('meaning'), name: 'Meaning', type: 'text' }, 'back') : undefined);
  const noExample = cfg.roles?.example === null;
  const example = noExample ? undefined : r.example ?? (has('example') ? addField({ id: free('example'), name: 'Example', type: 'text' }, 'back') : undefined);
  const ipa = r.ipa ?? (has('ipa') ? addField({ id: free('ipa'), name: 'Pronunciation', type: 'ipa' }, 'back') : undefined);
  const picture = cfg.fields.find((f) => f.type === 'image')?.id ?? (has('picture') ? addField({ id: free('pic'), name: 'Picture', type: 'image' }, 'front') : undefined);
  return { cfg, places: { target, ...(meaning ? { meaning } : {}), ...(example ? { example } : {}), ...(ipa ? { ipa } : {}), ...(picture ? { picture } : {}) } };
}

// The kept drafts as card rows, in the teacher's words: never a rejected draft, never a repeat.
export function rowsOf(drafts: CardDraft[], places: Places): { f: Record<string, CardValue>; gap?: CardGap; alts?: Record<string, string[]>; credit?: string }[] {
  return drafts.filter((d) => d.keep && !d.dupOf && !d.inSet && squash(d.expression)).map((d) => {
    const f: Record<string, CardValue> = { [places.target]: d.expression.trim() };
    if (places.meaning && d.meaning.trim()) f[places.meaning] = d.meaning.trim();
    if (places.example && d.example.trim()) f[places.example] = d.example.trim();
    if (places.ipa && d.ipa?.trim()) f[places.ipa] = d.ipa.trim().replace(/^\/|\/$/g, '');
    const pictured = !!(places.picture && d.picture);
    if (pictured) f[places.picture!] = d.picture!;
    let gap: CardGap | undefined;
    const ex = d.example.trim();
    if (places.example && ex && d.hide?.trim()) {
      const at = findWords(ex, d.hide.trim());
      if (at && ex.slice(at.start, at.end).trim()) gap = { field: places.example, text: ex.slice(at.start, at.end), at: at.start };
    }
    const alts = (d.alts ?? []).map(squash).filter((a) => a && normal(a) !== normal(d.expression));
    return { f, ...(gap ? { gap } : {}), ...(alts.length ? { alts: { [places.target]: alts } } : {}), ...(pictured && d.credit ? { credit: d.credit } : {}) };
  });
}

// ------------------------------------------------------------------ drafts and suggestions from AI

// Cards AI drafted from a request. None is kept until the teacher ticks it.
export function draftsFromAi(cards: { expression: string; meaning: string; example: string; picture?: string }[]): CardDraft[] {
  return markDuplicates(cards.filter((c) => squash(c.expression)).map((c) => ({
    id: nextId(), from: 'ai' as const, keep: false,
    expression: squash(c.expression), meaning: squash(c.meaning), example: squash(c.example), hide: squash(c.expression),
    ...(squash(c.picture ?? '') ? { find: squash(c.picture ?? '') } : {}),
  })));
}

const wordsOn = (cfg: FlashConfig, c: Card) => {
  const r = rolesOf(cfg);
  const pic = cfg.fields.find((f) => f.type === 'image')?.id;
  return {
    expression: r.target ? plainOf(c.f[r.target], { ipa: false }).trim() : '',
    meaning: r.meaning ? plainOf(c.f[r.meaning], { ipa: false }).trim() : '',
    example: r.example ? plainOf(c.f[r.example], { ipa: false }).trim() : '',
    picture: pic && typeof c.f[pic] === 'string' ? (c.f[pic] as string) : '',
  };
};

// The cards Fill with AI can help: they have their words, and no meaning, example or picture yet.
// Only these words are sent; a set that leaves examples out is not asked for them.
export function fillable(cfg: FlashConfig, cards: Card[], max = 30): { id: string; expression: string; meaning: string; example: string }[] {
  const noExample = cfg.roles?.example === null;
  return cards.map((c) => ({ id: c.id, ...wordsOn(cfg, c) }))
    .filter((w) => w.expression && (!w.meaning || (!noExample && !w.example) || !w.picture))
    .slice(0, max)
    .map(({ id, expression, meaning, example }) => ({ id, expression, meaning, example }));
}

// AI's suggestions for the teacher's own cards, as drafts to check: the card's words as they are, with
// what was suggested only where the card had nothing.
export function fillDrafts(cfg: FlashConfig, cards: Card[], got: { id: string; chunk?: string; meaning?: string; example?: string; picture?: string }[]): CardDraft[] {
  const noExample = cfg.roles?.example === null;
  const out: CardDraft[] = [];
  for (const g of got) {
    const card = cards.find((c) => c.id === g.id);
    if (!card) continue;
    const w = wordsOn(cfg, card);
    if (!w.expression) continue;
    const meaning = w.meaning ? '' : squash(g.meaning ?? '');
    const example = w.example || noExample ? '' : squash(g.example ?? '');
    const find = w.picture ? '' : squash(g.picture ?? '');
    const chunk = squash(g.chunk ?? '');
    if (!meaning && !example && !find && !chunk) continue;
    const ai: CardDraft['ai'] = [...(meaning ? ['meaning' as const] : []), ...(example ? ['example' as const] : [])];
    out.push({
      id: nextId(), from: 'ai', keep: false, cardId: card.id,
      expression: w.expression, meaning: w.meaning || meaning, example: w.example || example,
      hide: card.gap?.text || w.expression, source: w.meaning ? `${w.expression}: ${w.meaning}` : w.expression,
      ...(ai.length ? { ai } : {}), ...(chunk ? { chunk } : {}), ...(find ? { find } : {}),
    });
  }
  return out;
}

// What the ticked suggestions change on the teacher's cards: only words that differ from the card's
// own, so marks on a card's text and anything the teacher left alone stay as they are.
export function patchesOf(drafts: CardDraft[], places: Places, cfg: FlashConfig, cards: Card[]): { id: string; f?: Record<string, CardValue>; gap?: CardGap; credit?: string }[] {
  const out: { id: string; f?: Record<string, CardValue>; gap?: CardGap; credit?: string }[] = [];
  for (const d of drafts) {
    const card = d.keep && d.cardId ? cards.find((c) => c.id === d.cardId) : undefined;
    if (!card || !squash(d.expression)) continue;
    const was = wordsOn(cfg, card);
    const f: Record<string, CardValue> = {};
    if (d.expression.trim() !== was.expression) f[places.target] = d.expression.trim();
    if (places.meaning && d.meaning.trim() && d.meaning.trim() !== was.meaning) f[places.meaning] = d.meaning.trim();
    const ex = d.example.trim();
    if (places.example && ex && ex !== was.example) f[places.example] = ex;
    if (places.picture && d.picture && d.picture !== was.picture) f[places.picture] = d.picture;
    let gap: CardGap | undefined;
    if (places.example && ex && !card.gap) {
      const at = findWords(ex, (d.hide ?? d.expression).trim()) ?? findWords(ex, d.expression.trim());
      if (at && ex.slice(at.start, at.end).trim()) gap = { field: places.example, text: ex.slice(at.start, at.end), at: at.start };
    }
    const credit = places.picture && d.picture && d.picture !== was.picture ? d.credit ?? '' : undefined;
    if (Object.keys(f).length || gap || credit !== undefined) out.push({ id: card.id, ...(Object.keys(f).length ? { f } : {}), ...(gap ? { gap } : {}), ...(credit !== undefined ? { credit } : {}) });
  }
  return out;
}

// What a set already holds, for spotting repeats: its words and meanings.
export function entriesOf(cfg: FlashConfig, cards: Card[]): { expression: string; meaning: string }[] {
  const r = rolesOf(cfg);
  return cards.map((c) => ({ expression: r.target ? plainOf(c.f[r.target], { ipa: false }) : '', meaning: r.meaning ? plainOf(c.f[r.meaning], { ipa: false }) : '' })).filter((e) => e.expression);
}

// What the teacher sees in place of the gap, before the card is made.
export function gappedOf(d: CardDraft): string | null {
  const ex = d.example.trim();
  const words = (d.hide ?? d.expression).trim();
  if (!ex || !words) return null;
  const at = findWords(ex, words);
  return at ? (ex.slice(0, at.start) + '________' + ex.slice(at.end)).replace(/\s+/g, ' ') : null;
}
