import { useState } from 'react';
import { NSelect } from '../components/Select';
import type { TaskGuide } from '../../functions/ai/guides.js';
import { shortMark } from './Given';
import './feedback.css';

// The teacher's marks for each criterion. AI's estimate is there to start from; a change can be put back.

type Crit = Record<string, number | null>;
/** Every criterion with its mark to choose, the reason for it, and the way back to the estimate. */
export function CriteriaFields({ guide, first, value, why = {}, proof = {}, onChange, disabled }: { guide: TaskGuide; /** AI's estimates. */ first: Crit; value: Crit; why?: Record<string, string>; /** Words from the text that show it. */ proof?: Record<string, string>; onChange: (name: string, mark: number | null) => void; disabled?: boolean }) {
  return <ul className="mkc-rows">{guide.criteria.map((c) => {
    const was = first[c.name], now = value[c.name], changed = typeof was === 'number' && now !== was;
    return <li key={c.name}>
      <label><b>{c.name}</b><NSelect aria-label={`${c.name}, ${guide.scale === 'bands' ? 'band' : `out of ${c.max}`}`} disabled={disabled} value={typeof now === 'number' ? String(now) : ''} onChange={(e) => onChange(c.name, e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">Choose…</option>{Array.from({ length: c.max + 1 }, (_, i) => c.max - i).map((n) => <option key={n} value={n}>{n}</option>)}
      </NSelect></label>
      {changed ? <p>You changed this mark from {was}. <button type="button" className="btn link small" disabled={disabled} onClick={() => onChange(c.name, was)}>Undo</button></p>
        : c.teacher && typeof now !== 'number' ? <p>You mark this part yourself, because written words can’t show how someone sounds.</p> : why[c.name] ? <p>{why[c.name]}{proof[c.name] && <q>{proof[c.name]}</q>}</p> : null}
    </li>;
  })}</ul>;
}

/** The same with its own Save, for a conversation. */
export function CriteriaMarks({ guide, first, given, why, note, onGive }: { /** What to know before giving it: that it is too short to be complete. */ note?: string; guide: TaskGuide; first: Crit; given: Crit; why?: Record<string, string>; onGive: (crit: Crit) => Promise<void> }) {
  const [draft, setDraft] = useState<Crit>({}), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const kept = { ...first, ...given }, value = { ...kept, ...draft }, changed = Object.keys(draft).some((k) => draft[k] !== kept[k]);
  // Saving gives every mark there is, so nothing is left as an estimate once the teacher has looked.
  const save = async () => {
    setBusy(true); setError('');
    try { await onGive(Object.fromEntries(guide.criteria.filter((c) => typeof value[c.name] === 'number').map((c) => [c.name, value[c.name]]))); setDraft({}); }
    catch { setError('We couldn’t save the marks. Check your connection and try again. Your choices are still here.'); }
    setBusy(false);
  };
  const looked = guide.criteria.every((c) => typeof given[c.name] === 'number'), mark = shortMark(guide, value);
  return (
    <div className="mkc">
      <p className="mkc-head"><b>{mark ? (guide.scale === 'bands' ? `Band ${mark}` : mark) : 'No whole mark yet'}</b><span>{looked && !changed ? 'You have given these marks.' : 'Our estimate, based only on the words. You decide.'}</span></p>
      {note && <p className="mkc-note">{note}</p>}
      <CriteriaFields {...{ guide, first, value, why }} disabled={busy} onChange={(name, mark) => setDraft((d) => ({ ...d, [name]: mark }))} />
      <button type="button" className="btn primary" disabled={busy || !guide.criteria.some((c) => typeof value[c.name] === 'number') || (looked && !changed)} onClick={() => void save()}>{busy ? 'Saving…' : 'Give these marks'}</button>
      {error && <p className="gdw-err" role="alert">{error}</p>}
    </div>
  );
}
