import type { JSONContent } from '@tiptap/react';
import type { ActivityItem, ActivityKind, ActivityPicture } from './model';

// One rich card editor for every card, square and cell (src/communicative/CardEditor.tsx).
// How the words are kept, so older readers still work:
// - A card's main words: plain in `title`, as before. With formatting they also sit in the card's
//   paragraphs (`content`), and `title` keeps the plain words. Readers that know about formatting
//   show the paragraphs; the rest show the title.
// - Kinds whose title is a name of its own (cue cards, the timer, Draw a card): the title is a field
//   of its own and the paragraphs are the card's text.
// - Every other field keeps its plain words where it always was (`call`, `match`, `useful`…). With
//   formatting, the same words with their marks go in `rich[field]` as a one-paragraph document.
// - The card's picture is `picture` (with `layout`: above, beside or picture only).

export type RichDoc = JSONContent;
export type PictureLayout = NonNullable<ActivityPicture['layout']>;
export const PICTURE_LAYOUTS: { k: PictureLayout; label: string }[] = [
  { k: 'above', label: 'Above the words' },
  { k: 'beside', label: 'Beside the words' },
  { k: 'only', label: 'Picture only' },
];

// Kinds whose title is a field of its own, apart from the card's text.
export const ownTitle = (kind?: ActivityKind | 'pick') => kind === 'cue' || kind === 'speaking' || kind === 'pick';

const INLINE_ONLY = new Set(['text', 'hardBreak', 'ipa', 'stress', 'sym', 'plink', 'inlineMedia', 'lessonLink', 'activityRef', 'phonCard', 'phonChart', 'subst']);
const isPicture = (n?: JSONContent) => n?.type === 'picture' || n?.type === 'image';
/** A paragraph that holds only words and marks (no picture, question or gap). */
export const wordsParagraph = (n: JSONContent) => n.type === 'paragraph' && (n.content ?? []).every(x => INLINE_ONLY.has(x.type ?? ''));
/** Anything plain text can't keep: a mark, or a node such as IPA or word stress. */
export const hasMarks = (nodes?: JSONContent[] | null): boolean => !!nodes?.some(n => (n.marks?.length ?? 0) > 0 || (n.type !== 'text' && n.type !== 'paragraph' && n.type !== 'doc' && n.type !== 'hardBreak') || hasMarks(n.content));
export const docText = (doc?: JSONContent | null): string => {
  const walk = (n: JSONContent): string => n.type === 'text' ? n.text ?? '' : n.type === 'hardBreak' ? ' ' : n.type === 'ipa' ? `/${String(n.attrs?.text ?? '').replace(/^\/|\/$/g, '')}/` : n.type === 'stress' ? ((n.attrs?.syllables as string[] | undefined) ?? []).join('') : n.type === 'sym' ? String(n.attrs?.text ?? '') : (n.content ?? []).map(walk).join(n.type === 'doc' ? ' ' : '');
  return doc ? walk(doc).replace(/\s+/g, ' ').trim() : '';
};
const paragraph = (text: string): JSONContent => text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' };

/** The card's main words as the editor holds them, the picture it shows, and anything else the card
 * holds from before (a question, a list) that stays as it is, after the words. */
export function mainWords(item: Pick<ActivityItem, 'title' | 'content' | 'picture'>, titleIsOwn = false): { doc: RichDoc | null; text: string; picture?: ActivityPicture; inContent?: JSONContent; rest: JSONContent[] } {
  const content = item.content ?? [];
  const words: JSONContent[] = [], rest: JSONContent[] = [];
  let inContent: JSONContent | undefined;
  for (const n of content) {
    if (wordsParagraph(n)) words.push(n);
    else if (!inContent && n.type === 'paragraph' && n.content?.length === 1 && isPicture(n.content[0])) inContent = n;
    else if (!inContent && isPicture(n)) inContent = n;
    else rest.push(n);
  }
  const fromContent = inContent && (isPicture(inContent) ? inContent : inContent.content![0]);
  const picture = item.picture?.src ? item.picture : fromContent?.attrs?.src ? { src: String(fromContent.attrs.src), alt: String(fromContent.attrs.alt ?? ''), fit: 'cover' as const } : undefined;
  const filled = words.filter(n => docText({ type: 'doc', content: [n] }));
  const said = docText({ type: 'doc', content: filled });
  const title = titleIsOwn ? '' : item.title ?? '';
  // An older card can have a title and text of its own: the editor shows both, the title first.
  const all = title && said && title.replace(/\s/g, '') !== said.replace(/\s/g, '') ? [paragraph(title), ...filled] : filled.length ? filled : [paragraph(title)];
  const doc = { type: 'doc', content: all };
  const text = docText(doc);
  return { doc: all.length > 1 || hasMarks(all) ? doc : null, text, picture, inContent: item.picture?.src ? undefined : inContent, rest };
}

/** A field's words with their marks, or null when they are plain. */
export const fieldDoc = (item: Pick<ActivityItem, 'rich'>, key: string): RichDoc | null => {
  const d = item.rich?.[key];
  return d && typeof d === 'object' && Array.isArray(d.content) ? d : null;
};
/** The paragraphs of a document as one line of inline content (new lines become line breaks). */
export function inlineOf(doc?: RichDoc | null): JSONContent[] {
  return (doc?.content ?? []).flatMap((p, n) => [...(n ? [{ type: 'hardBreak' }] : []), ...(p.content ?? [])]);
}
/** A rich field's words split where the plain list splits (“;”, “,”, “·”, “|” or a new line), so each
 * answer, taboo word or phrase keeps its marks. Null when the parts don't line up with the plain list. */
export function splitInline(doc: RichDoc | null, sep: RegExp, count: number): JSONContent[][] | null {
  if (!doc) return null;
  const parts: JSONContent[][] = [[]];
  for (const n of inlineOf(doc)) {
    if (n.type === 'hardBreak') { parts.push([]); continue; }
    if (n.type !== 'text') { parts[parts.length - 1].push(n); continue; }
    const pieces = (n.text ?? '').split(sep);
    pieces.forEach((t, i) => { if (i) parts.push([]); if (t) parts[parts.length - 1].push({ ...n, text: t }); });
  }
  const trimmed = parts.map(trimInline).filter(p => p.length);
  return trimmed.length === count ? trimmed : null;
}
function trimInline(nodes: JSONContent[]): JSONContent[] {
  const out = nodes.map(n => ({ ...n }));
  if (out[0]?.type === 'text') out[0].text = (out[0].text ?? '').replace(/^\s+/, '');
  const last = out[out.length - 1];
  if (last?.type === 'text') last.text = (last.text ?? '').replace(/\s+$/, '');
  return out.filter(n => n.type !== 'text' || n.text);
}

/** The cards' rich parts, gathered for paper: the main words, and each rich field. */
export function richParts(item: ActivityItem, kind?: ActivityKind): Record<string, JSONContent[]> {
  const out: Record<string, JSONContent[]> = {};
  const words = (item.content ?? []).filter(wordsParagraph);
  if (hasMarks(words)) out[''] = inlineOf({ type: 'doc', content: words });
  if (ownTitle(kind) && fieldDoc(item, 'title')) out.title = inlineOf(fieldDoc(item, 'title'));
  for (const key of Object.keys(item.rich ?? {})) if (key !== 'title' && fieldDoc(item, key)) out[key] = inlineOf(fieldDoc(item, key));
  return out;
}

/** The list fields and where their parts split. */
export const LIST_FIELDS: Record<string, RegExp> = { options: /;|\n/, taboo: /,|;|\n/, useful: /\s*·\s*|\n/ };
