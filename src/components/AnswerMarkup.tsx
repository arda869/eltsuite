import { useState } from 'react';
import { AnswerNotes, type Talking } from '../comments/AnswerNotes';
import { addAnnotation, removeAnnotation, type Annotation, type Code } from '../lib/annotations';

// A learner's long answer as text, with the teacher's codes, highlights and comments on it.
// The teacher selects words and picks a code or writes a comment; the learner sees the same marks (comments/AnswerNotes.tsx).

export function segments(text: string, anns: Annotation[]) {
  const cuts = new Set<number>([0, text.length]);
  anns.forEach((a) => (cuts.add(Math.max(0, Math.min(text.length, a.start))), cuts.add(Math.max(0, Math.min(text.length, a.end)))));
  const pts = [...cuts].sort((a, b) => a - b);
  return pts.slice(0, -1).map((s, i) => ({ s, e: pts[i + 1], text: text.slice(s, pts[i + 1]), anns: anns.filter((a) => a.start <= s && a.end >= pts[i + 1] && a.end > a.start) }));
}

export function AnswerMarkup({ text, anns, codes, editable, onAdd, onRemove, talking, of = '' }: { text: string; anns: Annotation[]; codes: Code[]; editable?: boolean; onAdd?: (a: { start: number; end: number; quote: string; kind: Annotation['kind']; code?: string; comment?: string }) => void; onRemove?: (id: string) => void; talking?: Talking; of?: string }) {
  const parts = segments(text, anns), endsHere = (e: number) => anns.filter((a) => a.end === e && a.kind !== 'comment' && (a.kind === 'code' || (editable && onRemove)));
  return (
    <div className="am"><AnswerNotes {...{ of: 'answer:' + of, anns, codes, editable, onAdd, onRemove, talking }}>
      {parts.map((p, i) => {
        const code = p.anns.find((a) => a.kind === 'code'), hl = p.anns.find((a) => a.kind === 'highlight');
        return (
          <span key={i}>
            <span className={(code ? 'am-coded' + (code.code === '✓' ? ' good' : '') : '') + (hl ? ' am-hl' : '')}>{p.text}</span>
            {endsHere(p.e).map((a) => (
              <sup key={a.id} className={'am-code' + (a.code === '✓' ? ' good' : '') + (a.kind === 'highlight' ? ' hl' : '')} title={a.kind === 'code' ? codes.find((c) => c.code === a.code)?.meaning : undefined}>
                {a.kind === 'code' && a.code}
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
    </AnswerNotes></div>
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
