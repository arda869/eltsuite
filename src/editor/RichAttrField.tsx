import { lazy, Suspense, useRef, type ComponentProps } from 'react';
import type { JSONContent } from '@tiptap/react';
import type { Editor } from '@tiptap/react';
import type { CardField as CardFieldType } from '../communicative/CardEditor';
import { richWordsOf, withRichWords } from './richWords';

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
export function RichAttrField({ attrs, field, update, label, placeholder, name, className, onKey, fieldAttrs, text, set }: {
  attrs: Record<string, unknown>; field: string; update: (p: Record<string, unknown>) => void;
  label: string; placeholder?: string; name?: string; className?: string;
  onKey?: (e: KeyboardEvent, editor: Editor) => boolean; fieldAttrs?: Record<string, string>;
  /** The plain words, when they don't sit in attrs[field] (an option in a list)… */
  text?: string;
  /** …and where they go then, with the element's richWords. */
  set?: (words: string, richWords: Record<string, JSONContent> | null) => void;
}) {
  const latest = useRef(attrs);
  latest.current = attrs;
  return (
    <CardField tools="words" className={className} label={label} name={name ?? label.toLowerCase()} placeholder={placeholder} fieldAttrs={fieldAttrs} onKey={onKey}
      doc={richWordsOf(attrs, field)} text={text ?? String(attrs[field] ?? '')}
      onChange={(doc: JSONContent | null, words: string) => {
        const richWords = withRichWords(latest.current, field, doc);
        if (set) set(words, richWords);
        else update({ [field]: words, richWords });
      }} />
  );
}
