import { lazy, Suspense, useRef, useState, type ComponentProps } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { Editor } from '@tiptap/react';
import type { CardField as CardFieldType } from '../communicative/CardEditor';
import { richWordOf, richWordsOf, withRichWord, withRichWords, wordKey } from './richWords';
import { hasMarks, splitInline } from '../communicative/richFields';

// The card editor loads when a field first shows, so the element files never load the editor (and
// everything it draws with) while the editor's own extensions are being set up.
const CardFieldNow = lazy(() => import('../communicative/CardEditor').then((m) => ({ default: m.CardField })));
export function CardField(props: ComponentProps<typeof CardFieldType>) {
  return (
    <Suspense fallback={<span className={'cf ' + (props.className ?? '')}>{props.text || props.placeholder}</span>}>
      <CardFieldNow {...props} />
    </Suspense>
  );
}

// One of an element's own fields (a note for learners, a question, an option), typed in the one card
// editor (src/communicative/CardEditor.tsx): words with their marks. The plain words stay in the
// element's attribute, as before; the marks go in richWords (src/editor/richWords.ts).
// A field written on several lines (a plan's procedure, an observer's notes): each line is a line break in
// the card editor, and the plain words keep their lines (\n), so whatever reads them line by line still can.
const linesDoc = (text: string): JSONContent | null => (text.includes('\n')
  ? { type: 'doc', content: [{ type: 'paragraph', content: text.split('\n').flatMap((l, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...(l ? [{ type: 'text', text: l }] : [])]) }] }
  : null);
const lineText = (n: JSONContent): string => n.type === 'hardBreak' ? '\n' : n.type === 'stress' ? ((n.attrs?.syllables as string[] | undefined) ?? []).join('') : n.type === 'ipa' ? `/${String(n.attrs?.text ?? '')}/` : (n.text ?? '') + (n.content ?? []).map(lineText).join('');
const linesOf = (doc: JSONContent) => (doc.content ?? []).map(lineText).join('\n').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
// Line breaks alone are no formatting: they are kept in the plain words.
const onlyBreaks = (doc: JSONContent) => !/"marks"|"type":"(?!doc"|paragraph"|text"|hardBreak")/.test(JSON.stringify(doc));

export function RichAttrField({ attrs, field, update, label, placeholder, name, className, onKey, fieldAttrs, text, set, lines = false }: {
  attrs: Record<string, unknown>; field: string; update: (p: Record<string, unknown>) => void;
  label: string; placeholder?: string; name?: string; className?: string;
  onKey?: (e: KeyboardEvent, editor: Editor) => boolean; fieldAttrs?: Record<string, string>;
  /** The plain words, when they don't sit in attrs[field] (an option in a list)… */
  text?: string;
  /** …and where they go then, with the element's richWords. */
  set?: (words: string, richWords: Record<string, JSONContent> | null) => void;
  /** Enter starts a new line, and the plain words keep their lines. */
  lines?: boolean;
}) {
  const latest = useRef(attrs);
  latest.current = attrs;
  const plain = text ?? String(attrs[field] ?? '');
  const keyed = lines ? (e: KeyboardEvent, editor: Editor) => (!!onKey?.(e, editor) || (e.key === 'Enter' && !e.shiftKey && editor.commands.setHardBreak())) : onKey;
  return (
    <CardField tools="words" className={className} label={label} name={name ?? label.toLowerCase()} placeholder={placeholder} fieldAttrs={fieldAttrs} onKey={keyed}
      doc={richWordsOf(attrs, field) ?? (lines ? linesDoc(plain) : null)} text={lines ? plain.replace(/\s+/g, ' ').trim() : plain}
      onChange={(given: JSONContent | null, flat: string) => {
        const words = lines && given ? linesOf(given) : flat;
        const doc = lines && given && onlyBreaks(given) ? null : given;
        const richWords = withRichWords(latest.current, field, doc);
        if (set) set(words, richWords);
        else update({ [field]: words, richWords });
      }} />
  );
}

type WordProps = {
  attrs: Record<string, unknown>; label: string; placeholder?: string; name?: string; className?: string;
  onKey?: (e: KeyboardEvent, editor: Editor) => boolean; fieldAttrs?: Record<string, string>;
};

// One part of a list learners may see in another order (a word to sort, a sentence to put in order), in
// the same card editor. Its marks are kept by its own words (wordKey in src/editor/richWords.ts), so they
// follow it wherever it goes. `others`: the list's other parts, whose marks stay when this one changes.
export function RichWordField({ attrs, list, text, others, set, ...rest }: WordProps & {
  list: string; text: string; others?: string[];
  set: (words: string, richWords: Record<string, JSONContent> | null) => void;
}) {
  const latest = useRef({ attrs, text, others, set });
  latest.current = { attrs, text, others, set };
  return (
    <CardField tools="words" className={rest.className} label={rest.label} name={rest.name ?? rest.label.toLowerCase()} placeholder={rest.placeholder} fieldAttrs={rest.fieldAttrs} onKey={rest.onKey}
      doc={richWordOf(attrs, list, text)} text={text}
      onChange={(doc: JSONContent | null, words: string) => {
        const now = latest.current;
        const richWords = withRichWord(now.attrs, list, now.text, words, doc, now.others);
        now.text = words;
        now.attrs = { ...now.attrs, richWords };
        now.set(words, richWords);
      }} />
  );
}

const joinParts = (parts: string[], sep: string) => parts.join(sep === ',' ? ', ' : ` ${sep} `);
const splitParts = (words: string, sep: string) => words.split(sep).map((x) => x.trim()).filter(Boolean);
// A short list typed in one line, its parts separated by commas (extra words in a word bank, the words in
// a column): in the card editor, each part's marks kept by its own words, as RichWordField does.
export function RichListField({ attrs, list, parts, set, sep = ',', others = [], ...rest }: WordProps & {
  list: string; parts: string[]; sep?: ',' | '|';
  /** Parts of the same list typed elsewhere (another column's words), whose marks stay. */
  others?: string[];
  /** The parts, and the element's richWords with every part's marks (and none for parts gone). */
  set: (parts: string[], richWords: Record<string, JSONContent> | null) => void;
}) {
  // While typing, the line keeps exactly what was typed (“apple,” before the next word).
  const [mine, setMine] = useState<{ doc: JSONContent | null; words: string } | null>(null);
  const same = !!mine && JSON.stringify(splitParts(mine.words, sep)) === JSON.stringify(parts.map((x) => x.trim()).filter(Boolean));
  const stored = parts.some((p) => richWordOf(attrs, list, p))
    ? { type: 'doc', content: [{ type: 'paragraph', content: parts.flatMap((p, i) => [...(i ? [{ type: 'text', text: sep === ',' ? ', ' : ` ${sep} ` }] : []), ...(richWordOf(attrs, list, p)?.content?.[0]?.content ?? (p ? [{ type: 'text', text: p }] : []))]) }] }
    : null;
  const latest = useRef({ attrs, set, parts, others });
  latest.current = { attrs, set, parts, others };
  return (
    <CardField tools="words" className={rest.className} label={rest.label} name={rest.name ?? rest.label.toLowerCase()} placeholder={rest.placeholder} fieldAttrs={rest.fieldAttrs} onKey={rest.onKey}
      doc={same && mine ? mine.doc : stored} text={same && mine ? mine.words : joinParts(parts, sep)}
      onChange={(doc: JSONContent | null, words: string) => {
        setMine({ doc, words });
        const next = splitParts(words, sep);
        const pieces = splitInline(doc, sep === ',' ? /,/ : /\|/, next.length);
        let rich = (latest.current.attrs.richWords as Record<string, JSONContent> | null | undefined) ?? null;
        const keep = new Set(latest.current.others.map((o) => wordKey(list, o)));
        for (const p of latest.current.parts) if (!keep.has(wordKey(list, p))) rich = withRichWords({ richWords: rich }, wordKey(list, p), null);
        next.forEach((p, i) => {
          const piece = pieces?.[i];
          if (piece && hasMarks(piece)) rich = withRichWords({ richWords: rich }, wordKey(list, p), { type: 'doc', content: [{ type: 'paragraph', content: piece }] });
        });
        latest.current.parts = next;
        latest.current.attrs = { ...latest.current.attrs, richWords: rich };
        latest.current.set(next, rich);
      }} />
  );
}
