import { useEffect, useState } from 'react';
import { doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { clearWords, dropWord, keepWord, plainWord, useKeptWords } from './keptWords';
import { VARIANTS, spellingDefaults, type Spelling } from './model';

// Your own spelling: the English you write in, spell check, and typo fixes as you type.
export function SpellingSettings({ uid, learner = false }: { uid: string; learner?: boolean }) {
  const [value, setValue] = useState<Spelling>(spellingDefaults);
  const [status, setStatus] = useState('');
  useEffect(() => onSnapshot(doc(db, 'users', uid), (s) => setValue(s.get('spelling') ?? spellingDefaults)), [uid]);
  const v = { ...spellingDefaults, ...value };
  const save = (next: Spelling) => {
    setValue(next);
    setStatus('');
    void updateDoc(doc(db, 'users', uid), { spelling: next })
      .catch(() => setStatus('We couldn’t save that. Check your connection and try again.'));
  };
  return (
    <>
      <div className="set-row">
        <span className="set-row-t">
          <b>English</b>
          <span className="hint">Spelling to use for your own writing</span>
        </span>
        <span className="set-row-c">
          <NSelect className="set-select" aria-label="English variant" value={v.variant} onChange={(e) => save({ ...value, variant: e.target.value as Spelling['variant'] })}>
            {Object.entries(VARIANTS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </NSelect>
        </span>
      </div>
      <label className="set-row">
        <span className="set-row-t">
          <b>Spell check</b>
          <span className="hint">Underlines words that may be wrong. For suggestions, use the Spelling button while you write.</span>
        </span>
        <span className="set-row-c">
          <input type="checkbox" className="switch" checked={v.enabled} onChange={(e) => save({ ...value, enabled: e.target.checked })} />
        </span>
      </label>
      <label className="set-row">
        <span className="set-row-t">
          <b>Fix typos as you type</b>
          <span className="hint">{!v.enabled ? 'Turn on spell check to use this' : learner ? 'In your messages, “teh” becomes “the”. Press Backspace to put your word back. In your answers, only a few common typos are fixed.' : 'For example, “teh” becomes “the”. Press Backspace straight after to put your word back.'}</span>
        </span>
        <span className="set-row-c">
          <input type="checkbox" className="switch" checked={v.enabled && v.autocorrect} disabled={!v.enabled} onChange={(e) => save({ ...value, autocorrect: e.target.checked })} />
        </span>
      </label>
      {v.enabled && v.autocorrect && <KeptWords uid={uid} />}
      {!learner && <p className="hint set-foot-note">Each class has its own spelling settings for learners’ answers, in Class settings.</p>}
      {status && <p role="alert" className="hint set-foot-note">{status}</p>}
    </>
  );
}

// The words the fixer leaves alone for this person: put back after a fix, ignored, or added here.
function KeptWords({ uid }: { uid: string }) {
  const words = useKeptWords(uid), [word, setWord] = useState(''), [said, setSaid] = useState('');
  const add = () => { const w = word.trim(); if (!plainWord(w)) return; keepWord(w); setWord(''); setSaid(`“${w}” is on the list.`); };
  return (
    <div className="kept-words" role="group" aria-label="Words we leave alone">
      <span className="set-row-t">
        <b>Words we leave alone</b>
        <span className="hint">{words.length ? 'We never change or underline these. They’re kept on this device.' : 'When you put a word back or ignore its underline, it goes here and we never change it again. You can add your own too. They’re kept on this device.'}</span>
      </span>
      {words.length > 0 && <ul>{words.map((w) => <li key={w}><span>{w}</span><button type="button" aria-label={`Remove ${w}`} data-tip="Remove" onClick={() => { dropWord(w); setSaid(`“${w}” is off the list.`); }}><UiIcon name="close" size={14} /></button></li>)}</ul>}
      <form onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input value={word} maxLength={60} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-label="Add a word" placeholder="Add a word" onChange={(e) => setWord(e.target.value)} />
        <button type="submit" className="btn small-btn" disabled={!word.trim()}>Add</button>
        {words.length > 0 && <button type="button" className="btn small-btn ghost" onClick={() => { clearWords(); setSaid('The list is empty.'); }}>Clear the list</button>}
      </form>
      <span className="sr-only" role="status">{said}</span>
    </div>
  );
}
