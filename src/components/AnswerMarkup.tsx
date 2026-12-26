import { useId, useRef, useState } from 'react';
import { AnswerNotes, type Talking } from '../comments/AnswerNotes';
import { placed } from '../lib/versions';
import { addAnnotation, removeAnnotation, type Annotation, type Code } from '../lib/annotations';

// A learner's long answer as text, with the teacher's codes, highlights and comments on it.
// The teacher selects words and picks a code or writes a comment; the learner sees the same marks (comments/AnswerNotes.tsx).

export function segments(text: string, anns: Annotation[]) {
  const cuts = new Set<number>([0, text.length]);
  anns.forEach((a) => (cuts.add(Math.max(0, Math.min(text.length, a.start))), cuts.add(Math.max(0, Math.min(text.length, a.end)))));
  const pts = [...cuts].sort((a, b) => a - b);
  return pts.slice(0, -1).map((s, i) => ({ s, e: pts[i + 1], text: text.slice(s, pts[i + 1]), anns: anns.filter((a) => a.start <= s && a.end >= pts[i + 1] && a.end > a.start) }));
}

export function AnswerMarkup({ text, anns: all, codes, editable, onAdd, onRemove, onPick, talking, of = '' }: { /** Opens a mark to see and change what is behind it. */ onPick?: (id: string) => void; text: string; anns: Annotation[]; codes: Code[]; editable?: boolean; onAdd?: (a: { start: number; end: number; quote: string; kind: Annotation['kind']; code?: string; comment?: string }) => void; onRemove?: (id: string) => void; talking?: Talking; of?: string }) {
  // A note made on words that have changed since isn't drawn on the words there now.
  const { on: anns, off } = placed(text, all);
  const parts = segments(text, anns), endsHere = (e: number) => anns.filter((a) => a.end === e && a.kind !== 'comment' && (a.kind === 'code' || (editable && onRemove)));
  return (
    <div className="am"><AnswerNotes {...{ of: 'answer:' + of, anns, codes, editable, onAdd, onRemove, talking }}>
      {parts.map((p, i) => {
        const code = p.anns.find((a) => a.kind === 'code'), hl = p.anns.find((a) => a.kind === 'highlight');
        return (
          <span key={i}>
            <span className={(code ? 'am-coded' + (code.code === '✓' ? ' good' : '') : '') + (hl ? ' am-hl' : '')}>{p.text}</span>
            {endsHere(p.e).map((a) => (
              <sup key={a.id} className={'am-code' + (a.code === '✓' ? ' good' : '') + (a.kind === 'highlight' ? ' hl' : '')} title={a.kind === 'code' && editable && onRemove ? codes.find((c) => c.code === a.code)?.meaning : undefined}>
                {a.kind === 'code' && (onPick ? <button type="button" className="am-pick" onClick={() => onPick(a.id)} aria-label={`${a.code === '✓' ? 'Good' : a.code}: “${a.quote}”`}>{a.code}</button> : editable && onRemove ? a.code : <CodeTip code={a.code ?? ''} says={[a.code === '✓' ? 'Good use of language' : codes.find((c) => c.code === a.code)?.meaning ?? '', a.replies?.[0]?.text ?? ''].filter(Boolean)} />)}
                {editable && onRemove && (
                  <button type="button" className="am-x" onMouseDown={(e) => e.preventDefault()} onClick={() => onRemove(a.id)} aria-label={a.kind === 'highlight' ? 'Remove the highlight' : `Remove ${a.code}`}>
                    ×
                  </button>
                )}
              </sup>
            ))}
          </span>
        );
      })}
      {!text && <span className="hint">No answer yet.</span>}
    </AnswerNotes>
      {off.length > 0 && <ul className="am-off" aria-label="Notes on words that have changed">{off.map((a) => <li key={a.id}>“{a.quote}”{a.code && <> <span className={'am-code' + (a.code === '✓' ? ' good' : '')}>{a.code}</span></>}{a.replies[0]?.text && ` ${a.replies[0].text}`} <span className="hint">These words have changed.</span>{editable && onRemove && <button type="button" className="am-x" onClick={() => onRemove(a.id)} aria-label={`Remove the note on “${a.quote}”`}>×</button>}</li>)}</ul>}
    </div>
  );
}

// A code says what it means in plain words: point at it, reach it with the keyboard, or tap it.
function CodeTip({ code, says }: { code: string; says: string[] }) {
  const id = useId(), [open, setOpen] = useState(false), at = useRef<HTMLSpanElement>(null);
  // Near the right edge it opens to the left, so it is never cut off.
  const show = () => { const r = at.current?.getBoundingClientRect(), box = at.current?.closest('.am-text')?.getBoundingClientRect(); if (r && box && at.current) at.current.dataset.side = r.left - box.left > box.width / 2 ? 'left' : 'right'; setOpen(true); };
  if (!says.length) return <>{code}</>;
  return (
    <span className="am-tip" ref={at} onMouseEnter={show} onMouseLeave={() => setOpen(false)}>
      <button type="button" aria-describedby={open ? id : undefined} aria-label={code === '✓' ? 'Good' : `Code ${code}`} onFocus={show} onBlur={() => setOpen(false)} onClick={show} onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); } }}>{code}</button>
      {open && <span role="tooltip" id={id}>{says.map((x) => <span key={x}>{x}</span>)}</span>}
    </span>
  );
}

// The code key learners can open.
export function CodeKey({ codes }: { codes: Code[] }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="code-key">
      <button type="button" className="btn link small" onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide the code key' : 'What do the codes mean?'}
      </button>
      {open && (
        <span className="code-key-list">
          {codes.map((c) => (
            <span key={c.code}>
              <strong>{c.code}</strong> {c.meaning}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

export { addAnnotation, removeAnnotation };
