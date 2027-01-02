import type { JSONContent } from '@tiptap/react';
import type { Card, CardGap, Field, FlashConfig } from '../lib/flash';
import { isDoc, hasMarks, plainOf, type CardValue } from './text';
import type { AnswerRule } from './scoring';

// What a card asks for, kept free of browser code so test/flash-cards.test.mjs can check it.
//
// A card has a target expression (what learners write), a short meaning, accepted variants (the
// teacher's Also right list), an example sentence, IPA and a recording. The teacher can say which
// field is which (FlashConfig.roles); otherwise the first text on the front is the expression, the
// first text on the back the meaning, and a field called “Example” the example.
//
// Prompts are made only from what a card has. IPA is shown, never typed: it can't become the answer.
// When the teacher hides words of the example (Card.gap), a side that asks for the expression shows
// the sentence with that gap; a side that shows the expression shows the sentence with it in bold.

export type Roles = { target?: string; meaning?: string; example?: string; ipa?: string; audio?: string };

export const wordy = (f?: Field | null) => !!f && (f.type === 'text' || f.type === 'rich');
// The word class (“noun”) is a note on the card, never what learners are asked for or shown as an answer.
export const CLASS_FIELD = 'pos';
const asks = (f?: Field | null) => wordy(f) && f!.id !== CLASS_FIELD;
export const looksLikeExample = (f: Field) => f.id === 'example' || /example|sentence/i.test(f.name);

export function rolesOf(cfg: FlashConfig): Roles {
  const by = (id?: string | null) => (id ? cfg.fields.find((f) => f.id === id) : undefined);
  const chosen = cfg.roles ?? {};
  const onCard = [...cfg.front, ...cfg.back];
  const firstOn = (ids: string[], not: (string | undefined)[]) => ids.map(by).find((f) => asks(f) && !not.includes(f!.id))?.id;
  const example = chosen.example === null ? undefined : wordy(by(chosen.example)) ? chosen.example! : cfg.fields.find((f) => wordy(f) && looksLikeExample(f) && onCard.includes(f.id))?.id;
  const target = wordy(by(chosen.target)) && chosen.target !== example ? chosen.target! : firstOn(cfg.front, [example]) ?? firstOn(onCard, [example]);
  const meaning = wordy(by(chosen.meaning)) && chosen.meaning !== target && chosen.meaning !== example ? chosen.meaning! : firstOn(cfg.back, [target, example]) ?? firstOn(cfg.front, [target, example]);
  const ipa = cfg.fields.find((f) => f.type === 'ipa' && onCard.includes(f.id))?.id;
  const audio = onCard.map(by).find((f) => f?.type === 'audio')?.id ?? cfg.fields.find((f) => f.type === 'audio')?.id;
  return { target, meaning, example, ipa, audio };
}

// ------------------------------------------------------------------ the example and its gap

export const GAP = '________';
const doc = (v: CardValue | undefined): JSONContent =>
  isDoc(v) ? v : { type: 'doc', content: [{ type: 'paragraph', ...(v ? { content: [{ type: 'text', text: String(v) }] } : {}) }] };
const lenOf = (n: JSONContent) => (n.type === 'text' ? (n.text ?? '').length : n.type === 'stress' ? ((n.attrs?.syllables as string[]) ?? []).join('').length : n.type === 'hardBreak' ? 1 : 0);
const textOfNode = (n: JSONContent) => (n.type === 'text' ? n.text ?? '' : n.type === 'stress' ? ((n.attrs?.syllables as string[]) ?? []).join('') : n.type === 'hardBreak' ? ' ' : '');
const paras = (d: JSONContent): JSONContent[] => (d.content ?? []).flatMap((n) => (n.type === 'paragraph' || n.type === 'heading' ? [n] : paras(n)));

// The words of a value on one line, with nothing left out or added, so a place in it is a place in
// the document. IPA is not part of the words.
export function lineOf(v: CardValue | undefined): string {
  return paras(doc(v)).map((p) => (p.content ?? []).map(textOfNode).join('')).join('\n');
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Where the words are in the sentence, as whole words, case and spacing aside: the place nearest to
// `at` when they come more than once.
export function findWords(line: string, words: string, at?: number): { start: number; end: number } | null {
  const parts = words.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${parts.map(esc).join('\\s+')}(?![\\p{L}\\p{N}])`, 'giu');
  let best: { start: number; end: number } | null = null;
  for (const m of line.matchAll(re)) {
    const hit = { start: m.index!, end: m.index! + m[0].length };
    if (!best || (at !== undefined && Math.abs(hit.start - at) < Math.abs(best.start - at))) best = hit;
    if (at === undefined) break;
  }
  return best;
}

// The expression in its example, also with a regular ending: “take off” in “Our flight takes off”, “plan” in “We’re
// planning it”, never “plan” in “plane”. The list, the pane and every way to practise use this one guess, so the gap
// a teacher sees is the gap learners get.
export function findForm(line: string, words: string): { start: number; end: number } | null {
  const exact = findWords(line, words);
  if (exact) return exact;
  const [first = '', ...rest] = words.trim().split(/\s+/);
  if (first.length < 3) return null;
  const w = esc(first), cut = esc(first.slice(0, -1)), last = esc(first.slice(-1));
  const forms = /e$/i.test(first) ? `${w}[sd]|${cut}ing`
    : /[^aeiou]y$/i.test(first) ? `${cut}ie[sd]|${w}ing`
    : /^[^aeiou]*[aeiou][^aeiouwxy]$/i.test(first) ? `${w}${/[sz]$/i.test(first) ? 'es' : 's'}|${w}${last}(?:ed|ing)`
    : `${w}${/([sxzo]|[cs]h)$/i.test(first) ? 'es' : 's'}|${w}(?:ed|ing)`;
  const m = new RegExp(`(?<![\\p{L}\\p{N}])(?:${forms})${rest.map((r) => `\\s+${esc(r)}`).join('')}(?![\\p{L}\\p{N}])`, 'iu').exec(line);
  return m && { start: m.index, end: m.index + m[0].length };
}

// The sentence with the words hidden (gap) or in bold (show), marks kept.
export function cutDoc(v: CardValue | undefined, start: number, end: number, how: 'gap' | 'show'): JSONContent {
  const d = doc(v);
  let pos = 0;
  let gapPut = false;
  const inline = (nodes: JSONContent[] = []): JSONContent[] => {
    const out: JSONContent[] = [];
    for (const n of nodes) {
      const a = pos, len = lenOf(n), b = a + len;
      pos = b;
      if (!len || b <= start || a >= end) { out.push(n); continue; }
      if (n.type !== 'text') {
        // Word stress inside the words: hidden with them, left as it is when they are shown.
        if (how === 'show') out.push(n);
        else if (!gapPut) { out.push({ type: 'text', text: GAP }); gapPut = true; }
        continue;
      }
      const t = n.text ?? '';
      const s = Math.max(0, start - a), e = Math.min(len, end - a);
      if (s > 0) out.push({ ...n, text: t.slice(0, s) });
      if (how === 'show') out.push({ ...n, text: t.slice(s, e), marks: [...(n.marks ?? []).filter((m) => m.type !== 'bold'), { type: 'bold' }] });
      else if (!gapPut) { out.push({ type: 'text', text: GAP }); gapPut = true; }
      if (e < len) out.push({ ...n, text: t.slice(e) });
    }
    return out;
  };
  const walk = (n: JSONContent, first: { v: boolean }): JSONContent => {
    if (n.type === 'paragraph' || n.type === 'heading') {
      if (!first.v) pos += 1; // the line between paragraphs
      first.v = false;
      return { ...n, ...(n.content ? { content: inline(n.content) } : {}) };
    }
    return n.content ? { ...n, content: n.content.map((c) => walk(c, first)) } : n;
  };
  return walk(d, { v: true });
}

// The card's gap, where it is in the example now: none when the example has changed and the
// words are no longer in it.
export function gapOf(card: Card, example?: string): { field: string; text: string; start: number; end: number } | null {
  const g: CardGap | undefined = card.gap;
  if (!g?.text?.trim()) return null;
  const field = g.field || example;
  if (!field) return null;
  const hit = findWords(lineOf(card.f[field]), g.text, g.at);
  return hit ? { field, text: g.text.trim(), ...hit } : null;
}

/** The example with its expression left out, in plain words: what a question asks. Empty when the expression isn't in it. */
export function gappedExample(cfg: FlashConfig, card: Card): string {
  const r = rolesOf(cfg), set = gapOf(card, r.example), field = set?.field ?? r.example; if (!field) return '';
  const line = lineOf(card.f[field]), hit = set ?? findForm(line, r.target ? plainOf(card.f[r.target], { ipa: false }) : '');
  return hit ? (line.slice(0, hit.start) + GAP + line.slice(hit.end)).replace(/\s+/g, ' ').trim() : '';
}
// A gap for words chosen in the example: the words as written there, and where they start.
export function gapFor(sentence: CardValue | undefined, field: string, start: number, end: number): CardGap | null {
  const line = lineOf(sentence);
  const s = Math.max(0, Math.min(start, end)), e = Math.min(line.length, Math.max(start, end));
  const raw = line.slice(s, e);
  const text = raw.trim();
  if (!text) return null;
  return { field, text, at: s + (raw.length - raw.trimStart().length) };
}

// ------------------------------------------------------------------ the two sides

// An example sentence beside a side's words: with the gap when the expression is the answer, with
// the expression in bold when the side shows it. gap is the hidden words; shown is the same sentence
// with them in bold, for when the side is seen after the expression (the back of a turned card).
export type Cue = { text: string; doc: JSONContent; gap?: string; shown?: { text: string; doc: JSONContent } };

// The cue as it reads once the learner has seen the answer: the hidden words back, in bold.
export const revealed = (cue?: Cue): Cue | undefined => (cue?.shown ? { text: cue.shown.text, doc: cue.shown.doc } : cue);

// front and back are the words of each side, as typed and checked; frontDoc and backDoc the same words
// with their language marks, for showing. frontField and backField say which field gave the words,
// so its accepted alternatives can be found. IPA is never in front or back.
export type Sides = {
  front: string; back: string;
  frontDoc?: JSONContent; backDoc?: JSONContent;
  frontIpa?: string; backIpa?: string;
  frontCue?: Cue; backCue?: Cue;
  frontPic?: string; backPic?: string;
  frontAudio?: string; backAudio?: string;
  frontField?: string; backField?: string;
  /** The word class on the card, which shows how a word such as “record” is said. */
  pos?: string;
};

const filled = (v: CardValue | undefined) => (typeof v === 'string' ? v.trim() !== '' : isDoc(v) ? plainOf(v).trim() !== '' : false);

export function sidesOf(cfg: FlashConfig, card: Card): Sides {
  const r = rolesOf(cfg);
  const field = (id: string) => cfg.fields.find((f) => f.id === id);
  const has = (id?: string) => !!id && filled(card.f[id]);
  const targetSide = r.target ? (cfg.front.includes(r.target) ? 'front' : cfg.back.includes(r.target) ? 'back' : undefined) : undefined;
  const targetText = r.target ? plainOf(card.f[r.target], { ipa: false }) : '';
  const exLine = r.example && has(r.example) ? lineOf(card.f[r.example]) : '';
  // The teacher's gap, or else the expression found in the example.
  const set = gapOf(card, r.example);
  const found = !set && exLine && targetText ? findForm(exLine, targetText) : null;
  const gap = set ?? (found && r.example ? { field: r.example, text: exLine.slice(found.start, found.end), ...found } : null);

  const exOnCard = !!r.example && (cfg.front.includes(r.example) || cfg.back.includes(r.example));
  const side = (ids: string[], which: 'front' | 'back') => {
    let lead = [r.target, r.meaning].find((id) => id && ids.includes(id) && has(id));
    lead ??= ids.find((id) => asks(field(id)) && id !== r.example && has(id));
    const media = (type: Field['type']) => { for (const id of ids) { const v = card.f[id]; if (field(id)?.type === type && typeof v === 'string' && v) return v; } return undefined; };
    const exOn = !!r.example && ids.includes(r.example) && has(r.example);
    const asksForTarget = !!targetSide && targetSide !== which;
    let cue: Cue | undefined;
    if (gap && asksForTarget && (exOn || set || exOnCard)) {
      const line = lineOf(card.f[gap.field]);
      cue = { text: (line.slice(0, gap.start) + GAP + line.slice(gap.end)).replace(/\s+/g, ' ').trim(), doc: cutDoc(card.f[gap.field], gap.start, gap.end, 'gap'), gap: gap.text, shown: { text: line.replace(/\s+/g, ' ').trim(), doc: cutDoc(card.f[gap.field], gap.start, gap.end, 'show') } };
    }
    else if (exOn && lead) cue = { text: plainOf(card.f[r.example!], { ipa: false }), doc: gap && targetSide === which ? cutDoc(card.f[r.example!], gap.start, gap.end, 'show') : doc(card.f[r.example!]) };
    // A side with only its example: the example is its words, as before, unless it gives the answer away.
    if (!lead && exOn && !cue) lead = r.example;
    const v = lead ? card.f[lead] : undefined;
    return {
      text: lead ? plainOf(v, { ipa: false }) : '',
      doc: isDoc(v) && hasMarks(v) ? v : undefined,
      field: lead,
      cue,
      pic: media('image'),
      audio: media('audio'),
    };
  };
  const f = side(cfg.front, 'front'), b = side(cfg.back, 'back');
  const out: Sides = { front: f.text, back: b.text };
  const put = <K extends keyof Sides>(k: K, v: Sides[K] | undefined) => { if (v !== undefined && v !== '') out[k] = v; };
  put('frontDoc', f.doc); put('backDoc', b.doc);
  // The recording goes with the expression too (older sets keep it on the back, with the meaning), so
  // Listen and write can use it and a prompt that asks for the expression doesn't play it.
  const rec = r.audio && typeof card.f[r.audio] === 'string' ? (card.f[r.audio] as string) : '';
  if (rec && targetSide) {
    const own = cfg.front.includes(r.audio!) ? 'front' : cfg.back.includes(r.audio!) ? 'back' : null;
    // A side made only for listening (nothing else on it) keeps its recording.
    const alone = own && (own === 'front' ? cfg.front : cfg.back).every((id) => field(id)?.type === 'audio');
    if (own !== targetSide && !alone) {
      if (own && out[own === 'front' ? 'frontAudio' : 'backAudio'] === rec) delete out[own === 'front' ? 'frontAudio' : 'backAudio'];
      out[targetSide === 'front' ? 'frontAudio' : 'backAudio'] = rec;
    }
  }
  // IPA goes with the expression, wherever it is on the card: beside it in a prompt, and shown with the
  // answer once it has been written, never before.
  const ipaId = [...cfg.front, ...cfg.back].find((id) => field(id)?.type === 'ipa' && has(id));
  if (ipaId) {
    const own = cfg.front.includes(ipaId) ? 'front' : 'back';
    // A side with only IPA keeps it: “read the IPA, write the word”.
    const at = !(own === 'front' ? f : b).text && !(own === 'front' ? f : b).cue ? own : targetSide ?? own;
    out[at === 'front' ? 'frontIpa' : 'backIpa'] = plainOf(card.f[ipaId]).replace(/^\/|\/$/g, '');
  }
  put('frontCue', f.cue); put('backCue', b.cue);
  put('frontPic', f.pic); put('backPic', b.pic);
  put('frontAudio', f.audio); put('backAudio', b.audio);
  put('frontField', f.field); put('backField', b.field);
  put('pos', plainOf(card.f[CLASS_FIELD] ?? null));
  return out;
}

/** What one side of a card gives, for the words that ask for it: the expression (“word”), its meaning, or neither. */
export type Wanted = 'word' | 'meaning' | 'answer';
export function fieldIs(cfg: FlashConfig, field?: string): Wanted {
  const r = rolesOf(cfg);
  return !field ? 'answer' : field === r.target ? 'word' : field === r.meaning ? 'meaning' : 'answer';
}

export type Ask = 'back' | 'front';
// The prompt shows one side; the answer is the other. With ask = 'front', learners answer with the front.
export function promptOf(s: Sides, ask: Ask): Sides {
  if (ask === 'back') return s;
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(s)) out[k.startsWith('front') ? 'back' + k.slice(5) : k.startsWith('back') ? 'front' + k.slice(4) : k] = v;
  return out as Sides;
}
// Whether the front has anything to show as a prompt.
export const showsFront = (s: Sides) => !!(s.front || s.frontPic || s.frontAudio || s.frontIpa || s.frontCue);
// The cards a question can be made from: something to show, and an answer to give.
export const askable = (cfg: FlashConfig, cards: Card[], ask: Ask) => cards.filter((c) => { const s = promptOf(sidesOf(cfg, c), ask); return showsFront(s) && !!s.back; });
// Whether a card has something on both sides, so it can be asked about either way. A card brought into
// a class without its pictures (a large set) can be left with an empty side.
export const bothSides = (cfg: FlashConfig, card: Card) => { const s = sidesOf(cfg, card); return showsFront(s) && showsFront(promptOf(s, 'front')); };
// The sides with the expression on the front: Spell asks for the expression, wherever it is.
export function targetFirst(cfg: FlashConfig, s: Sides): Sides {
  const t = rolesOf(cfg).target;
  return t && cfg.back.includes(t) && !cfg.front.includes(t) ? promptOf(s, 'front') : s;
}

// The words hidden in the prompt's sentence count as well as the expression (“put it off” for “put
// off”): they are what fits the gap.
export function withGap(rule: AnswerRule, prompt: Sides): AnswerRule {
  const g = prompt.frontCue?.gap;
  if (!g || g.trim().toLowerCase() === prompt.back.trim().toLowerCase()) return rule;
  return { ...rule, alts: [...(rule.alts ?? []), g] };
}

// ------------------------------------------------------------------ listening

// How a card is heard in Listen and write: its own recording first, then the AI voice, else not at all, with the
// reason the teacher and learner see.
export type Listen = { how: 'recording' | 'voice' | 'off'; why?: string };
export function listenOf(s: Sides): Listen {
  if (s.frontAudio) return { how: 'recording' };
  return s.front ? { how: 'voice' } : { how: 'off', why: 'This card has no words to write.' };
}
// For a whole set: how many cards can be heard, and why Listen and write is off when none can.
export function listening(cfg: FlashConfig, cards: Card[]): { on: number; recorded: number; why?: string } {
  let on = 0, recorded = 0;
  for (const c of cards) {
    const l = listenOf(targetFirst(cfg, sidesOf(cfg, c)));
    if (l.how !== 'off') on++;
    if (l.how === 'recording') recorded++;
  }
  return { on, recorded, why: on ? undefined : !cards.length ? 'There are no cards yet.' : 'The cards have no words to write.' };
}

// ------------------------------------------------------------------ what learners get

// One card as a learner meets it in one way of studying: the prompt, what they hear and the answer.
export type Preview = { prompt: string; promptDoc?: JSONContent; ipa?: string; cue?: Cue; pic?: string; hear: Listen & { text?: string }; answer: string; also: string[]; skipped?: string };
export function previewOf(cfg: FlashConfig, card: Card, way: string, ask: Ask): Preview {
  const all = sidesOf(cfg, card);
  const alts = (field?: string) => (field ? card.alts?.[field] ?? [] : []);
  if (way === 'spell') {
    const s = targetFirst(cfg, all);
    const hear = listenOf(s);
    return { prompt: s.back, promptDoc: s.backDoc, pic: s.backPic, hear: { ...hear, text: hear.how === 'voice' ? s.front : undefined }, answer: s.front, also: alts(s.frontField), ...(hear.how === 'off' ? { skipped: hear.why } : {}) };
  }
  // Write asks for the front, whatever the deck's choice: see the meaning, write the word.
  const s = promptOf(all, way === 'write' ? (ask === 'back' ? 'front' : 'back') : ask);
  const hear: Listen & { text?: string } = s.frontAudio ? { how: 'recording' } : s.front ? { how: 'voice', text: s.front } : { how: 'off' };
  const rule = withGap({ alts: alts(s.backField) }, s);
  const skipped = !showsFront(s) ? 'This card has nothing to show on this side.' : !s.back ? (s.backIpa ? 'This side has only IPA, and learners never have to write IPA.' : 'This card has no answer on this side.') : undefined;
  return { prompt: s.front, promptDoc: s.frontDoc, ipa: s.frontIpa, cue: s.frontCue, pic: s.frontPic, hear, answer: s.back, also: rule.alts ?? [], ...(skipped ? { skipped } : {}) };
}
