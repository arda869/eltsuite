import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer } from '../components/TaskRenderer';
import type { Card, FlashConfig } from '../lib/flash';
import { hasMarks, isDoc, plainOf } from './text';
import type { Cue } from './sides';

// A card's words as learners see them: with their language marks (word and sentence stress, weak
// forms, linking, phonemes, grammar labels and the rest), drawn by the lesson's own renderer. The
// study modes pass plain words around, so the marked version of each one is looked up here.

const Marked = createContext<Map<string, JSONContent>>(new Map());

export function MarksOf({ cfg, cards, children }: { cfg: FlashConfig; cards: Card[]; children: ReactNode }) {
  const map = useMemo(() => {
    const m = new Map<string, JSONContent>();
    for (const c of cards) for (const f of cfg.fields) {
      const v = c.f[f.id];
      if (!isDoc(v) || !hasMarks(v)) continue;
      const k = plainOf(v, { ipa: false });
      if (k && !m.has(k)) m.set(k, v);
    }
    return m;
  }, [cfg, cards]);
  return <Marked.Provider value={map}>{children}</Marked.Provider>;
}

// The words, marked when the card marks them.
export function Words({ t, doc }: { t: string; doc?: JSONContent }) {
  const m = useContext(Marked);
  const d = (doc && hasMarks(doc) ? doc : undefined) ?? m.get(t);
  if (!d) return <bdi>{t}</bdi>; // each side goes the way of its own language (direction.css)
  return <span className="fc-x"><TaskRenderer content={d} responses={{}} disabled /></span>;
}

// The example beside a prompt: with the gap, or with the expression in bold.
export function CueLine({ cue }: { cue: Cue }) {
  return <span className={'st-cue' + (cue.gap ? ' gapped' : '')}><Words t={cue.text} doc={cue.doc} /></span>;
}

export const IpaLine = ({ ipa }: { ipa: string }) => <span className="st-ipa" lang="en-fonipa">/{ipa}/</span>;
