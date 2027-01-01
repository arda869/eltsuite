import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { ask, tell } from '../lib/ask';
import type { Org } from '../lib/admin';
import type { ClassDoc } from '../lib/classes';
import { coverNote, coversOf, daysWords, endCover, setCover, useMoments, type Cover } from '../lib/cover';
import { localDay } from '../lib/days';
import { saidBy } from '../lib/leaveOrg';
import { serverNow } from '../lib/serverTime';
import { DateField } from './DateField';
import { Select } from './Select';
import { Window } from './Window';
import './cover-teachers.css';

type Covered = Pick<ClassDoc, 'id' | 'name' | 'teacherId' | 'coTeachers' | 'coverTeachers'>;

/** A class's cover teachers: who and when, with a way to add one, change the days and end it. In Class settings for its
 *  teacher, and on the class's page for an organisation's admins. */
export function CoverTeachers({ c, org }: { c: Covered; org: Org }) {
  const { user, profile } = useAuth(), byName = profile?.displayName || user?.displayName || '';
  const [open, setOpen] = useState<'' | 'new' | string>(''), [busy, setBusy] = useState('');
  const list = coversOf(c);
  useMoments(list.flatMap(([, x]) => [x.from, x.until]));
  const end = async (uid: string, x: Cover) => {
    if (!(await ask(`End ${x.name}’s cover of ${c.name}? ${x.name} won’t be able to open the class or its chats. What ${x.name} marked and wrote stays with the class. You can add them again later.`, { ok: 'End the cover' }))) return;
    setBusy(uid);
    try { await endCover(c.id, uid, byName); }
    catch (e) { console.error(e); void tell(saidBy(e) || `We couldn’t end ${x.name}’s cover. Check your connection and try again.`); }
    setBusy('');
  };
  return (
    <div className="cvr">
      {list.length > 0 && (
        <ul className="cvr-list" aria-label="Cover teachers">
          {list.map(([uid, x]) => (
            <li key={uid}>
              <span><strong>{x.name}</strong><span className="hint">Cover teacher, {daysWords(x.first, x.last)}{x.from > serverNow() ? '' : ' · on now'}</span></span>
              <span className="cvr-acts">
                <button type="button" className="btn small-btn" aria-label={`Change ${x.name}’s cover`} onClick={() => setOpen(uid)}>Change</button>
                <button type="button" className="btn small-btn" aria-label={`End ${x.name}’s cover`} disabled={busy === uid} onClick={() => void end(uid, x)}>{busy === uid ? 'Ending…' : 'End'}</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn small-btn" onClick={() => setOpen('new')}>Add a cover teacher</button>
      {open && <CoverWindow c={c} org={org} uid={open === 'new' ? '' : open} was={open === 'new' ? undefined : c.coverTeachers?.[open]} byName={byName} onClose={() => setOpen('')} />}
    </div>
  );
}

function CoverWindow({ c, org, uid, was, byName, onClose }: { c: Covered; org: Org; uid: string; was?: Cover; byName: string; onClose: () => void }) {
  const today = localDay();
  const [who, setWho] = useState(uid), [first, setFirst] = useState(was?.first ?? today), [last, setLast] = useState(was?.last ?? '');
  const [note, setNote] = useState<string | null>(uid ? null : ''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!uid) return;
    let live = true;
    // The note they have now. If it can't be read, saving would lose it, so the window says so and waits.
    void coverNote(c.id, uid).then((n) => { if (live) setNote(n); }, () => { if (live) setError('We couldn’t load the note. Close this window and try again.'); });
    return () => { live = false; };
  }, [c.id, uid]);
  // Those already in the class are listed too, or a name looked for would seem to be missing. They come last.
  const inClass = (k: string) => (k === c.teacherId || c.coTeachers?.[k]?.role === 'co' ? 'Already teaches this class' : c.coTeachers?.[k] ? 'Already in this class as a viewer' : c.coverTeachers?.[k] ? 'Already a cover teacher of this class' : '');
  const teachers = Object.entries(org.teachers).map(([v, t]) => ({ v, label: t.name || t.email, hint: inClass(v) || t.title, off: !!inClass(v) })).sort((a, b) => Number(a.off) - Number(b.off) || a.label.localeCompare(b.label));
  const wrong = !!first && !!last && last < first, name = was?.name ?? '';
  const save = async () => {
    if (busy || !who || !first || !last || wrong || note === null) return;
    setBusy(true); setError('');
    try { await setCover({ classId: c.id, uid: who, first, last, note, byName }); onClose(); }
    catch (e) {
      console.error(e);
      setError(saidBy(e) || `We couldn’t ${was ? 'save these days' : 'add the cover teacher'}. Check your connection and try again.`);
      setBusy(false);
    }
  };
  return (
    <Window size="sm" steady title={was ? `Change ${name}’s cover` : 'Add a cover teacher'} sub={c.name} outsideCloses={false} onClose={onClose} onSubmit={() => void save()}
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy || !who || !first || !last || wrong || note === null}>{busy ? 'Saving…' : was ? 'Save' : 'Add'}</button>
      </>}>
      <div className="cvr-form">
        <p className="hint">A cover teacher teaches the class on the days you choose: its lessons, its learners’ work and its chats. They can’t change its settings, see PINs or delete anything. When the last day ends, they can’t open the class.</p>
        {!was && (teachers.some((t) => !t.off) ? (
          <div className="field"><span>Teacher</span><Select value={who} search options={teachers} onChange={setWho} label="Teacher" placeholder="Choose a teacher" /></div>
        ) : <p>Everyone in {org.name} teaches this class already. Invite another teacher first.</p>)}
        <div className="cvr-days">
          <div className="field"><span>First day</span><DateField label="First day" quick="plan" value={first} min={was && was.first < today ? was.first : today} onChange={setFirst} /></div>
          <div className="field"><span>Last day</span><DateField label="Last day" quick="plan" value={last} min={first > today ? first : today} onChange={setLast} /></div>
        </div>
        <label className="field"><span>What should they know? (you can leave this empty)</span>
          <textarea rows={4} maxLength={1000} value={note ?? ''} disabled={note === null} onChange={(e) => setNote(e.target.value)} placeholder="For example: we’re on Unit 4. Mia needs large print." />
        </label>
      </div>
    </Window>
  );
}
