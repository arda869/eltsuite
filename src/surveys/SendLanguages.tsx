import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { languageName, pairOf } from '../../functions/surveys/languages.js';
import { AccessRow } from '../components/ShareShell';
import { PersonFace } from '../components/avatars';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { db } from '../lib/firebase';
import { useGroupSets } from '../lib/groups';

// Which language people get a survey in, in the Send window: they choose, or one for everybody, or another one for a class, a
// group or a person. Each can be two languages together. People can still change it as they answer.

export type LangChoice = { start: string; of: Record<string, string> };
/** “English, with Turkish under it”. */
export const bothWords = (v: string) => { const [a, b] = pairOf(v); return b ? `${languageName(a)}, with ${languageName(b)} under it` : languageName(a); };
type Pick = { codes: string[]; value: string; first: string; label: string; disabled?: boolean; onPick: (v: string) => void };
/** One language, or the main one together with another. `first`: what nothing chosen means. */
export function PickLanguage({ codes, value, first, label, disabled, onPick }: Pick) {
  const [main, ...others] = codes, two = others.flatMap((c) => [`${main}+${c}`, `${c}+${main}`]);
  return (
    <NSelect className="s2-sel" aria-label={label} value={value} disabled={disabled} onChange={(e) => onPick(e.target.value)}>
      <option value="">{first}</option>
      {value === 'mixed' && <option value="mixed">Not all the same</option>}
      {[...codes, ...two, ...(value && value !== 'mixed' && !codes.includes(value) && !two.includes(value) ? [value] : [])].map((v) => <option key={v} value={v}>{bothWords(v)}</option>)}
    </NSelect>
  );
}

export function SendLanguages({ codes, choice, classes, people, busy, onChange }: { /** The languages that are ready, the main one first. */ codes: string[]; choice: LangChoice; classes: { id: string; name: string }[]; people: { id: string; name: string }[]; busy: boolean; onChange: (c: LangChoice) => void }) {
  const some = Object.keys(choice.of).length > 0, [more, setMore] = useState(some), [inside, setInside] = useState('');
  const put = (keys: string[], v: string) => { const of = { ...choice.of }; for (const k of keys) if (v) of[k] = v; else delete of[k]; onChange({ ...choice, of }); };
  const same = 'The same as everyone', square = <span className="s2-class"><UiIcon name="groups" size={18} /></span>;
  return (
    <section className="svsh-langs"><h3 className="wn-label">Languages</h3>
      <div className="svsh-row"><span>People see it in</span><PickLanguage codes={codes} value={choice.start} first="A language they choose" label="The language people see it in" disabled={busy} onPick={(start) => onChange({ ...choice, start })} /></div>
      <p className="hint">{choice.start ? 'It starts like this. People can still choose another language.' : 'It starts in the language of their phone or computer. People can choose another at any time.'}</p>
      {(classes.length > 0 || people.length > 0) && !more && <button type="button" className="s2-link" onClick={() => setMore(true)}>Choose for a class, a group or a person…</button>}
      {more && classes.map((c) => <div key={c.id}>
        <AccessRow face={square} name={c.name} right={<><PickLanguage codes={codes} value={choice.of[c.id] ?? ''} first={same} label={`Language for ${c.name}`} disabled={busy} onPick={(v) => put([c.id], v)} /><button type="button" className="btn small-btn" aria-expanded={inside === c.id} aria-label={`Groups and learners of ${c.name}`} onClick={() => setInside(inside === c.id ? '' : c.id)}>{inside === c.id ? 'Hide learners' : 'Learners'}</button></>} />
        {inside === c.id && <Inside classId={c.id} codes={codes} of={choice.of} busy={busy} put={put} />}
      </div>)}
      {more && people.map((p) => <AccessRow key={p.id} face={<PersonFace id={p.id} name={p.name} size={36} />} name={p.name} right={<PickLanguage codes={codes} value={choice.of['u:' + p.id] ?? ''} first={same} label={`Language for ${p.name}`} disabled={busy} onPick={(v) => put(['u:' + p.id], v)} />} />)}
    </section>
  );
}

/** The groups and learners of one class. A group's language goes to each learner in it now. */
function Inside({ classId, codes, of, busy, put }: { classId: string; codes: string[]; of: LangChoice['of']; busy: boolean; put: (keys: string[], v: string) => void }) {
  const [list, setList] = useState<{ uid: string; learnerId: string; name: string }[] | null>(null), [wrong, setWrong] = useState(false), sets = useGroupSets(classId);
  useEffect(() => { let on = true; getDocs(collection(db, 'classes', classId, 'members')).then((s) => on && setList(s.docs.map((d) => ({ uid: d.id, learnerId: String(d.get('learnerId') ?? d.id), name: String(d.get('displayName') ?? d.get('name') ?? 'A learner') })).sort((a, b) => a.name.localeCompare(b.name))), () => on && setWrong(true)); return () => void (on = false); }, [classId]);
  const by = useMemo(() => new Map((list ?? []).flatMap((x) => [[x.learnerId, x.uid], [x.uid, x.uid]])), [list]);
  if (wrong) return <p className="hint" role="alert">We couldn’t get this class’s learners. Check your connection, then open the list again.</p>;
  if (!list) return <p className="hint" role="status">One moment…</p>;
  if (!list.length) return <p className="hint">No learners yet. They appear here when they have joined the class.</p>;
  return (
    <div className="svsh-inside">
      {sets.flatMap((s) => s.groups.map((g) => { const keys = [...new Set(g.members.flatMap((m) => (by.has(m) ? ['u:' + by.get(m)] : [])))], now = new Set(keys.map((k) => of[k] ?? '')); return !keys.length ? null : <AccessRow key={s.id + g.id} face={<span className="s2-class"><UiIcon name="groups" size={18} /></span>} name={g.name} sub={s.name} right={<PickLanguage codes={codes} value={now.size > 1 ? 'mixed' : [...now][0]} first="The same as the class" label={`Language for ${g.name}, ${s.name}`} disabled={busy} onPick={(v) => v !== 'mixed' && put(keys, v)} />} />; }))}
      {list.map((x) => <AccessRow key={x.uid} face={<PersonFace id={x.learnerId} name={x.name} size={36} />} name={x.name} right={<PickLanguage codes={codes} value={of['u:' + x.uid] ?? ''} first="The same as the class" label={`Language for ${x.name}`} disabled={busy} onPick={(v) => put(['u:' + x.uid], v)} />} />)}
    </div>
  );
}
