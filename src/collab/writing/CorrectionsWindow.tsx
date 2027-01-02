import { byTouch } from '../../lib/touch';
import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Window } from '../../components/Window';
import { UiIcon } from '../../components/UiIcon';
import { spellingDefaults, type Spelling } from '../../spelling/model';
import { FROM_MAX, OWN_MAX, TO_MAX, type Corrections, type Own } from './settings';
import './writing.css';

// Tools → Automatic corrections: what is put right as you type, each with its own switch, and your own list.
const ROWS: { k: Exclude<keyof Corrections, 'own'>; label: string; note: string; teacher?: boolean }[] = [
  { k: 'quotes', label: 'Curly quotes and apostrophes', note: '"Hello" becomes “Hello”, and don\'t becomes don’t' },
  { k: 'dashes', label: 'Dashes', note: 'A hyphen between spaces becomes – and two hyphens become –' },
  { k: 'ellipsis', label: 'Three dots', note: '... becomes one character. A longer line of dots stays as it is' },
  { k: 'arrows', label: 'Arrows', note: '-> becomes → and => becomes ⇒' },
  { k: 'fractions', label: 'Fractions', note: '1/2 becomes ½' },
  { k: 'capitals', label: 'A capital at the start of a sentence', note: 'Not in lists or tables. Also i on its own', teacher: true },
];
export function CorrectionsWindow({ uid, teacher, value, save, onClose }: { uid: string; teacher: boolean; value: Corrections; save: (v: Corrections) => Promise<void>; onClose: () => void }) {
  const [own, setOwn] = useState<Own[]>(() => [...value.own, { from: '', to: '' }]), [problem, setProblem] = useState(''), [spelling, setSpelling] = useState<Spelling>(spellingDefaults);
  useEffect(() => onSnapshot(doc(db, 'users', uid), (s) => setSpelling({ ...spellingDefaults, ...(s.get('spelling') ?? {}) }), () => undefined), [uid]);
  const failed = () => setProblem('We couldn’t save that change. Check your connection and try again.');
  const set = (more: Partial<Corrections>) => { setProblem(''); void save({ ...value, ...more }).catch(failed); };
  const clean = (list: Own[]) => { const seen = new Set<string>(); return list.map((o) => ({ from: o.from.trim(), to: o.to.trim() })).filter((o) => o.from && o.to && o.from !== o.to && !seen.has(o.from.toLowerCase()) && !!seen.add(o.from.toLowerCase())); };
  const edit = (i: number, more: Partial<Own>) => setOwn((list) => { const next = list.map((o, k) => (k === i ? { ...o, ...more } : o)); return next[next.length - 1].from && next.length < OWN_MAX ? [...next, { from: '', to: '' }] : next; });
  const keep = (list = own) => { const next = clean(list); if (JSON.stringify(next) !== JSON.stringify(value.own)) set({ own: next }); };
  const twice = own.find((o, i) => o.from.trim() && own.findIndex((x) => x.from.trim().toLowerCase() === o.from.trim().toLowerCase()) !== i);
  return (
    <Window title="Automatic corrections" className="ac-win" onClose={() => { keep(); onClose(); }} actions={<button type="button" className="btn primary" onClick={() => { keep(); onClose(); }}>Done</button>}>
      <div className="ac-page">
        <p className="hint" style={{ margin: 0 }}>{byTouch() ? 'To undo a correction, choose Undo straight after it.' : 'To undo a correction, press Backspace straight after it.'} Nothing changes in phonemic text, gaps, web links, sentences that start with * or words you keep as written.</p>
        <ul className="ac-list">
          {ROWS.filter((r) => teacher || !r.teacher).map((r) => <li key={r.k}><label><span><b>{r.label}</b><small>{r.note}</small></span><input type="checkbox" className="switch" checked={value[r.k]} onChange={(e) => set({ [r.k]: e.target.checked })} /></label></li>)}
          {teacher && <li><label><span><b>Typos</b><small>{spelling.enabled ? 'teh becomes the. This setting applies everywhere in ELT Suite' : 'Turn on spell check in Settings to use this'}</small></span><input type="checkbox" className="switch" disabled={!spelling.enabled} checked={!!spelling.enabled && !!spelling.autocorrect} onChange={(e) => { const next = { ...spelling, autocorrect: e.target.checked }; setSpelling(next); void updateDoc(doc(db, 'users', uid), { spelling: next }).catch(failed); }} /></label></li>}
        </ul>
        {teacher && <section className="ac-own" aria-label="Your own replacements">
          <h3>Your own replacements</h3>
          <p className="hint">Type a short form and get the full words, such as <b>pps</b> for <b>past perfect simple</b>.</p>
          <div className="ac-row ac-head" aria-hidden="true"><span>When you type</span><span>Change it to</span><span /></div>
          {own.map((o, i) => (
            <div key={i} className="ac-row">
              <input value={o.from} maxLength={FROM_MAX} aria-label={`When you type, row ${i + 1}`} onChange={(e) => edit(i, { from: e.target.value })} onBlur={() => keep()} />
              <input value={o.to} maxLength={TO_MAX} aria-label={`Change it to, row ${i + 1}`} onChange={(e) => edit(i, { to: e.target.value })} onBlur={() => keep()} />
              {(o.from || o.to) ? <button type="button" className="btn ghost ac-x" aria-label={`Remove ${o.from || 'this row'}`} data-tip="Remove" onClick={() => { const next = own.filter((_, k) => k !== i); setOwn(next.length ? next : [{ from: '', to: '' }]); keep(next); }}><UiIcon name="close" size={16} /></button> : <span />}
            </div>
          ))}
          {twice && <p className="hint" role="status">“{twice.from.trim()}” is in the list twice. Only the first one is used.</p>}
        </section>}
        {problem && <p className="error" role="alert">{problem}</p>}
      </div>
    </Window>
  );
}
