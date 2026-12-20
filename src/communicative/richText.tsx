import { Fragment, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { highlightBg } from '../editor/Highlight';
import { textColor } from '../editor/TextColor';
import { prosodyAttrs, LinkMark } from '../editor/Prosody';
import { glabelAttrs, Sym } from '../editor/Symbols';
import { StressedWord } from '../editor/Stress';
import { IpaText } from '../editor/Ipa';
import { fieldDoc, inlineOf, splitInline, wordsParagraph, hasMarks } from './richFields';
import type { ActivityItem } from './model';
import { wordKey } from '../lib/richWordsKey';

// Words with their marks, as learners see them on a card, square or cell: the same marks as in a task
// (bold, italic, underline, colour, highlight, a definition, IPA, word stress, symbols and the
// pronunciation marks). The rest of a card (pictures, questions) is drawn by the activity itself.

function marked(text: ReactNode, marks: JSONContent['marks']): ReactNode {
  let out = text;
  for (const mark of marks ?? []) {
    if (mark.type === 'bold') out = <strong>{out}</strong>;
    else if (mark.type === 'italic') out = <em>{out}</em>;
    else if (mark.type === 'underline') out = <u>{out}</u>;
    else if (mark.type === 'strike') out = <s>{out}</s>;
    else if (mark.type === 'textColor') out = <span style={{ color: textColor(mark.attrs?.color) }}>{out}</span>;
    else if (mark.type === 'highlight') out = <mark className="hl" style={{ backgroundColor: highlightBg(mark.attrs?.color) }}>{out}</mark>;
    else if (mark.type === 'definition') out = <span className="def-word" title={String((mark.attrs?.data as Record<string, unknown> | undefined)?.meaning ?? '') || undefined}>{out}</span>;
    else if (mark.type === 'link' && /^https:\/\//i.test(String(mark.attrs?.href ?? ''))) out = <a href={String(mark.attrs!.href)} target="_blank" rel="noopener noreferrer" className="web-link">{out}</a>;
    else if (mark.type === 'glabel') out = <span {...glabelAttrs(mark.attrs)}>{out}</span>;
    else { const p = prosodyAttrs(mark.type ?? '', mark.attrs); if (p) out = <span {...p}>{out}</span>; }
  }
  return out;
}

export function RichInline({ nodes, classId = '' }: { nodes: JSONContent[]; classId?: string }) {
  return <>{nodes.map((n, i) => {
    switch (n.type) {
      case 'text': return <Fragment key={i}>{marked(n.text ?? '', n.marks)}</Fragment>;
      case 'hardBreak': return <br key={i} />;
      case 'ipa': return <IpaText key={i} text={String(n.attrs?.text ?? '')} accent={(n.attrs?.accent ?? 'RP') as 'RP' | 'GA'} showAccent={!!n.attrs?.showAccent} listen={{ mode: (n.attrs?.listen ?? 'off') as 'off' | 'voice' | 'audio', say: n.attrs?.say, audioId: n.attrs?.audioId, classId }} />;
      case 'stress': return <StressedWord key={i} syllables={(n.attrs?.syllables as string[]) ?? []} stressed={Number(n.attrs?.stressed ?? 0)} style={(n.attrs?.style ?? 'box') as 'box' | 'bold' | 'big'} />;
      case 'sym': return <Sym key={i} text={n.attrs?.text ?? '+'} shape={n.attrs?.shape ?? 'box'} tone={n.attrs?.tone ?? 'ink'} />;
      case 'plink': return <LinkMark key={i} k={String(n.attrs?.k ?? 'link')} s={String(n.attrs?.s ?? 'under')} />;
      default: return n.content ? <RichInline key={i} nodes={n.content} classId={classId} /> : null;
    }
  })}</>;
}

/** A field's words: with their marks when it has them, else the plain words. */
export function FieldWords({ item, field, text, classId }: { item: Pick<ActivityItem, 'rich'>; field: string; text: string; classId?: string }) {
  const doc = fieldDoc(item, field);
  return doc ? <RichInline nodes={inlineOf(doc)} classId={classId} /> : <>{text}</>;
}
/** A card's main words: with their marks when its text has them, else the plain words. */
export function MainWords({ item, text, classId }: { item: Pick<ActivityItem, 'content'>; text: string; classId?: string }) {
  const words = (item.content ?? []).filter(wordsParagraph);
  return hasMarks(words) ? <RichInline nodes={inlineOf({ type: 'doc', content: words })} classId={classId} /> : <>{text}</>;
}
/** A list field (answers, taboo words, phrases): each part with its marks, or the plain parts. */
export function listWords(item: Pick<ActivityItem, 'rich'>, field: string, parts: string[], sep: RegExp, classId?: string): ReactNode[] {
  const rich = splitInline(fieldDoc(item, field), sep, parts.length);
  return parts.map((p, n) => rich ? <RichInline key={n} nodes={rich[n]} classId={classId} /> : p);
}

/** An element's own field (a note, a question, an option) with its marks when it has them
 * (src/editor/richWords.ts), else the plain words. */
export function AttrWords({ attrs, field, text, classId, map }: { attrs: Record<string, unknown> | undefined | null; field: string; text: string; classId?: string; /** Changes the words as they show ({name} becomes a classmate's name). */ map?: (words: string) => string }) {
  const d = (attrs?.richWords as Record<string, JSONContent> | null | undefined)?.[field];
  if (!d?.content?.length) return <>{map ? map(text) : text}</>;
  const swap = (nodes: JSONContent[]): JSONContent[] => nodes.map((n) => (n.type === 'text' && map ? { ...n, text: map(n.text ?? '') } : n.content ? { ...n, content: swap(n.content) } : n));
  return <RichInline nodes={swap(inlineOf(d))} classId={classId} />;
}

/** One part of a list learners may see in another order (src/lib/richWordsKey.ts wordKey), with its marks. */
export function ListWords({ attrs, list, text, classId }: { attrs: Record<string, unknown> | undefined | null; list: string; text: string; classId?: string }) {
  return <AttrWords attrs={attrs} field={wordKey(list, text)} text={text} classId={classId} />;
}
/** An element's field split as its plain words split (a sentence into the words learners tap), each part
 * with its marks; null when it has none or the parts don't line up. */
export function attrParts(attrs: Record<string, unknown> | undefined | null, field: string, sep: RegExp, count: number): JSONContent[][] | null {
  const d = (attrs?.richWords as Record<string, JSONContent> | null | undefined)?.[field];
  return d?.content?.length ? splitInline(d, sep, count) : null;
}
