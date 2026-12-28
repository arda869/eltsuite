import { useState } from 'react';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { ask } from '../lib/ask';
import { useAuth } from '../lib/auth';
import { cleanGuide, isHeard, type Guide, type GuideKind } from '../../functions/ai/guides.js';
import { deleteGuide, saveGuide, type KeptGuide } from './guides';

// A guide of your own: its name, how the marks add up, and its criteria. A school's admins can make one for every teacher.

type Row = { name: string; max: number; looks: string };
const blank = (): Row => ({ name: '', max: 5, looks: '' });

export function GuideWindow({ kind, guide, org, admin, onSaved, onDeleted, onClose }: { kind: GuideKind; /** The one to change; none makes a new one. */ guide?: KeptGuide; org: string | null; admin: boolean; onSaved: (g: Guide) => void; onDeleted: (id: string) => void; onClose: () => void }) {
  const { user } = useAuth();
  const [name, setName] = useState(guide?.name ?? ''), [scale, setScale] = useState<Guide['scale']>(guide?.scale ?? 'points'), [school, setSchool] = useState(!!guide?.org);
  const [rows, setRows] = useState<Row[]>(guide ? guide.criteria.map((c) => ({ name: c.name, max: c.max, looks: c.looks })) : [blank(), blank(), blank()]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const set = (i: number, p: Partial<Row>) => setRows((l) => l.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const named = rows.filter((r) => r.name.trim()), twice = new Set(named.map((r) => r.name.trim().toLowerCase())).size < named.length;
  const save = async () => {
    const lack = !name.trim() ? 'Give the guide a name first.' : !named.length ? 'Name at least one criterion first.' : twice ? 'Give each criterion a different name.' : '';
    if (lack) return setError(lack);
    setBusy(true); setError('');
    try {
      const made = cleanGuide({ id: guide?.id ?? '', kind, name, scale, criteria: named.map((r) => ({ ...r, marks: guide?.criteria.find((c) => c.name === r.name.trim())?.marks ?? [] })) });
      const id = await saveGuide({ ...made, id: guide?.id, owner: school ? null : user!.uid, org: school ? org : null });
      onSaved({ ...made, id });
    } catch (e) { console.error(e); setError('We couldn’t save the guide. Check your connection and try again. Your words are still here.'); setBusy(false); }
  };
  const remove = async () => {
    if (!guide || !(await ask(`Delete “${guide.name}”? ${guide.org ? 'Teachers in your school' : 'You'} won’t be able to use it. Work you’ve already marked keeps its marks. You can’t undo this.`, { ok: 'Delete the guide', danger: true }))) return;
    setBusy(true);
    try { await deleteGuide(guide.id); onDeleted(guide.id); } catch { setError('We couldn’t delete the guide. Check your connection and try again.'); setBusy(false); }
  };
  return (
    <Window title={guide ? 'Change this guide' : 'Your own guide'} size="md" steady outsideCloses={false} onClose={onClose} closeDisabled={busy} bodyClassName="gdw"
      note={error ? <span className="gdw-err" role="alert">{error}</span> : undefined}
      actions={<>{guide && <button type="button" className="btn" disabled={busy} onClick={() => void remove()}>Delete the guide</button>}<button type="button" className="btn primary" disabled={busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <label className="field"><span>Name</span><input value={name} maxLength={80} placeholder={kind === 'write' ? 'Our B2 essay' : 'Our B2 speaking'} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>The mark is</span><NSelect value={scale} aria-label="The mark is" onChange={(e) => setScale(e.target.value as Guide['scale'])}><option value="points">The total of all the marks</option><option value="bands">A band: the average of the marks</option></NSelect></label>
      <div className="field"><span>Criteria</span>
        <ul className="gdw-rows">{rows.map((r, i) => <li key={i}>
          <label className="field"><span>Criterion {i + 1}</span><input value={r.name} maxLength={60} placeholder={['Ideas', 'Organisation', 'Language'][i] ?? ''} onChange={(e) => set(i, { name: e.target.value })} /></label>
          <label className="field"><span>Maximum mark</span><input type="number" min={1} max={20} value={r.max || ''} aria-label={`Maximum mark for criterion ${i + 1}`} onChange={(e) => set(i, { max: Math.min(20, Math.max(0, Math.round(Number(e.target.value)))) })} onBlur={() => !r.max && set(i, { max: 5 })} /></label>
          <button type="button" className="icon-btn" aria-label={`Remove criterion ${i + 1}`} disabled={rows.length < 2} onClick={() => setRows((l) => l.filter((_, j) => j !== i))}><UiIcon name="x" size={16} /></button>
          <label className="field gdw-looks"><span>Notes for marking</span><textarea rows={2} value={r.looks} maxLength={300} onChange={(e) => set(i, { looks: e.target.value })} /></label>
          {kind !== 'write' && isHeard(r.name) && <p className="hint gdw-looks">You mark this part yourself, because you need to hear the learner.</p>}
        </li>)}</ul>
        {rows.length < 8 && <button type="button" className="btn small-btn" onClick={() => setRows((l) => [...l, blank()])}><UiIcon name="plus" size={16} /> Add a criterion</button>}
      </div>
      {admin && org && !guide && <label className="check"><input type="checkbox" checked={school} onChange={(e) => setSchool(e.target.checked)} /> <span>For every teacher in your school</span></label>}
      <p className="hint">Learners see the criteria and their marks, but never your notes.</p>
    </Window>
  );
}
