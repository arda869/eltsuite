import { playShort } from '../lib/oneSound';
import type { JSONContent } from '@tiptap/react';
import { TaskRenderer } from '../components/TaskRenderer';
import { plainOf, tagsOf, type Card, type CardValue, type Field, type FlashConfig } from '../lib/flash';
import { CueLine } from './CardText';
import { CLASS_FIELD, revealed, rolesOf, sidesOf, type Cue, type Sides } from './sides';
import { isDoc } from './text';
import '../lib/extras.css';

// One card, as it looks everywhere: in the set, while studying, in lessons and on the class wall.

export function Value({ field, v, big }: { field: Field; v: CardValue; big?: boolean }) {
  if (v === null || v === undefined || v === '') return null;
  if (field.type === 'image') return typeof v === 'string' ? <img className="fc-img" src={v} alt="" draggable={false} /> : null;
  if (field.type === 'audio')
    return typeof v === 'string' ? (
      <button type="button" className="fc-audio" onClick={(e) => (e.stopPropagation(), void playShort(new Audio(v)).catch(() => {}))} aria-label="Listen">
        <svg width={big ? 20 : 15} height={big ? 20 : 15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9v6h4l5 4V5L8 9H4z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      </button>
    ) : null;
  if (field.type === 'tag') return <span className="fc-tags">{tagsOf(v).map((t) => <span key={t} className="fc-tag">{t}</span>)}</span>;
  if (field.type === 'ipa') return <span className="fc-ipa">/{String(v).replace(/^\/|\/$/g, '')}/</span>;
  if (field.type === 'rich' && typeof v === 'object') return <span className="fc-rich"><TaskRenderer content={v as JSONContent} responses={{}} disabled /></span>;
  // Words with language marks (word stress, weak forms, linking…), as the lesson shows them.
  if (field.type === 'text' && isDoc(v)) return <span className={'fc-text fc-marked f-' + field.id}><TaskRenderer content={v} responses={{}} disabled /></span>;
  return <span className={'fc-text f-' + field.id}>{plainOf(v)}</span>;
}

// cue is the example as this side shows it: with the gap on the side that asks for the expression, with
// the expression in bold on the side that shows it. A gap the teacher chose shows even when the
// example is kept on the other side.
function Face({ cfg, card, side, big, cue, exId }: { cfg: FlashConfig; card: Card; side: 'front' | 'back'; big?: boolean; cue?: Cue; exId?: string }) {
  const ids = side === 'front' ? cfg.front : cfg.back;
  const fields = ids.map((id) => cfg.fields.find((f) => f.id === id)).filter(Boolean) as Field[];
  const pic = fields.find((f) => f.type === 'image' && card.f[f.id]);
  const rest = fields.filter((f) => f !== pic);
  // The word class is a small label, never the side's main words.
  const first = rest.find((f) => f.type === 'text' && f.id !== CLASS_FIELD && card.f[f.id]);
  return (
    <span className={'fc-face ' + side + (pic ? ' has-pic' : '')}>
      {pic && <span className="fc-pic">{<Value field={pic} v={card.f[pic.id]} big={big} />}</span>}
      <span className="fc-body">
        {rest.map((f) => (
          <span key={f.id} className={'fc-field t-' + f.type + (f === first ? ' lead' : '') + (f.id === exId && cue ? ' fc-ex' : '')}>
            {f.id === exId && cue ? <CueLine cue={cue} /> : <Value field={f} v={card.f[f.id]} big={big} />}
          </span>
        ))}
        {cue && exId && !ids.includes(exId) && <span className="fc-field t-text fc-ex"><CueLine cue={cue} /></span>}
      </span>
    </span>
  );
}

// sides and exId are given when the card is shown the other way round (Flashcards with “Answer with
// the front”): the faces swap, the example and its gap stay with the card's own roles.
export function FlashCard({ cfg, card, flipped, onFlip, big, sides, exId }: { cfg: FlashConfig; card: Card; flipped: boolean; onFlip?: () => void; big?: boolean; sides?: Sides; exId?: string }) {
  const l = cfg.look;
  const s = sides ?? sidesOf(cfg, card);
  const ex = exId ?? rolesOf(cfg).example;
  return (
    <span className={`fc s-${l.style} font-${l.font} size-${l.size} pic-${l.pic} al-${l.align}` + (flipped ? ' flipped' : '') + (big ? ' big' : '')} onClick={onFlip} role="button" tabIndex={0} aria-label={flipped ? 'Back of the card. Show the front' : 'Front of the card. Turn it over'} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onFlip?.())}>
      <span className="fc-in">
        <Face cfg={cfg} card={card} side="front" big={big} cue={s.frontCue} exId={ex} />
        {/* The back is seen after the front: a gap there would hide words the learner has just read. */}
        <Face cfg={cfg} card={card} side="back" big={big} cue={revealed(s.backCue)} exId={ex} />
      </span>
    </span>
  );
}

