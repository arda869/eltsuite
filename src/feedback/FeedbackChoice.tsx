import { useId, useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { cleanAreas, MAX_AREAS, type FeedbackChoice as Choice, type FeedbackKind } from '../../functions/ai/feedback-choice.js';
import { guideForTask, readyGuide, type GuideKind } from '../../functions/ai/guides.js';
import { GuideWindow } from './GuideWindow';
import { useGuides, type KeptGuide } from './guides';
import './feedback.css';

// “What learners get back”: the one control for it, in writing tasks, conversations and pronunciation practices, on their own
// pages and in a lesson. The choice itself is functions/ai/feedback-choice.js, which the functions read too.

const KINDS: [FeedbackKind, string, string][] = [
  ['general', 'General feedback', 'What went well and what to try next.'],
  ['areas', 'Feedback on certain areas', 'You choose the areas for feedback.'],
  ['mark', 'A mark or a level', 'Marked on all the criteria, like an exam.'],
];

export function FeedbackChoice({ kind, areas, value, onChange, disabled, marking, headed }: {
  /** Which guides to offer. */
  kind: GuideKind;
  /** The areas offered first; the teacher can type their own. */
  areas: string[];
  value: Choice;
  onChange: (next: Choice) => void;
  disabled?: boolean;
  /** Marks that come from the task itself, not from a guide: pronunciation counts the chosen words. */
  marking?: { about: string; note: string };
  /** It is under a heading that says “Feedback for learners” already. */
  headed?: boolean;
}) {
  const id = useId();
  const [other, setOther] = useState('');
  const [guiding, setGuiding] = useState<{ guide?: KeptGuide } | null>(null);
  const { rows, admin, org, error } = useGuides(kind);
  const chosen = cleanAreas(value.areas), has = (a: string) => chosen.some((x) => x.toLowerCase() === a.toLowerCase());
  const chips = [...areas, ...chosen.filter((a) => !areas.some((x) => x.toLowerCase() === a.toLowerCase()))], full = chosen.length >= MAX_AREAS;
  // Each kind keeps what was chosen in it, so looking at another loses nothing.
  const set = (p: Partial<Choice>) => onChange({ ...value, ...p });
  const add = () => { const a = other.trim(); if (!a || full) return; set({ areas: cleanAreas([...chosen, a]) }); setOther(''); };
  const now = value.guide, there = rows.find((r) => r.guide.id === now?.id);
  return (
    <div className="wlb">
      <div className="wlb-part"><span id={id + 'k'} className={headed ? 'sr-only' : undefined}>Feedback for learners</span>
        <div className="wlb-cards" role="radiogroup" aria-labelledby={id + 'k'}>{KINDS.map(([k, name, about]) => <button key={k} type="button" role="radio" aria-checked={value.kind === k} disabled={disabled} onClick={() => set({ kind: k })}><b>{name}</b><small>{k === 'mark' && marking ? marking.about : about}</small></button>)}</div>
        {value.kind === 'mark' && marking && <p>{marking.note}</p>}
      </div>
      {value.kind === 'areas' && <div className="wlb-part"><span id={id + 'a'}>{kind === 'pronunciation' ? 'Areas of pronunciation, up to three' : 'Areas for the feedback, up to three'}</span>
        <div className="wlb-chips" role="group" aria-labelledby={id + 'a'}>
          {chips.map((a) => <button key={a} type="button" aria-pressed={has(a)} disabled={disabled || (full && !has(a))} onClick={() => set({ areas: has(a) ? chosen.filter((x) => x.toLowerCase() !== a.toLowerCase()) : [...chosen, a] })}>{has(a) && <UiIcon name="check" size={14} />}{a}</button>)}
          {!full && <input value={other} maxLength={60} disabled={disabled} aria-label="Another area for the feedback" placeholder="Something else…" onChange={(e) => setOther(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />}
        </div>
      </div>}
      {value.kind === 'mark' && !marking && <div className="wlb-part"><span id={id + 'g'}>How you mark</span>
        <div className="wlb-cards" role="radiogroup" aria-labelledby={id + 'g'}>
          {rows.map((r) => <button key={r.guide.id} type="button" role="radio" aria-checked={now?.id === r.guide.id} disabled={disabled} onClick={() => set({ guide: guideForTask(r.guide) })}><b>{r.guide.name}</b><small>{r.about}</small></button>)}
          {/* A guide that is a colleague's, or was deleted: the task keeps its criteria. */}
          {now && !there && <button type="button" role="radio" aria-checked disabled={disabled}><b>{now.name}</b><small>Saved with this task</small></button>}
          <button type="button" className="wlb-own" disabled={disabled} onClick={() => setGuiding({})}><b><UiIcon name="plus" size={16} /> Your own</b><small>Add the criteria you use</small></button>
        </div>
        {kind === 'talk' && now && readyGuide(now.id) && <p>We use these criteria to mark a practice conversation. A short role play isn’t the same as the exam.</p>}
        {there?.mine && <button type="button" className="btn small-btn wlb-edit" disabled={disabled} onClick={() => setGuiding({ guide: there.mine })}>Change this guide</button>}
        {error && <p role="alert">We couldn’t open your own guides. Check your connection.</p>}
      </div>}
      {guiding && <GuideWindow kind={kind} guide={guiding.guide} org={org} admin={admin} onClose={() => setGuiding(null)}
        onSaved={(g) => { setGuiding(null); set({ guide: guideForTask(g) }); }} onDeleted={(gone) => { setGuiding(null); if (now?.id === gone) set({ guide: null }); }} />}
    </div>
  );
}
