import { useEffect, useState, type ReactNode } from 'react';
import { COMMANDS, comboOf, label, problemWith, resetKeys, setKey, setLetterKeys, useKeys, type Cmd, type CmdId } from '../lib/shortcuts';
import { choosingKey, isMac } from '../lib/keys';
import { openShortcuts } from './Shortcuts';

// Settings → Keyboard shortcuts: the switch for letters, the letters in the lists that G and N open, and the few
// combinations a teacher can choose. Press the new key; one that can't be used says why instead of being saved.
type Parts = { Row: (p: { title: string; hint?: string; children: ReactNode }) => JSX.Element; Toggle: (p: { on: boolean; onChange: (v: boolean) => void; label: string }) => JSX.Element };
const GROUPS: { group: Cmd['group']; title: string; about: string }[] = [
  { group: 'Go to', title: 'Go to…', about: 'Press G on a start page or a list, then one of these letters.' },
  { group: 'New', title: 'New…', about: 'Press N on a start page or a list, then one of these letters. Some pages add their own.' },
  { group: 'Everywhere', title: 'Everywhere', about: `Use ${isMac ? '⌘' : 'Ctrl'} or Alt with another key.` },
];
export function ShortcutSettings({ Row, Toggle }: Parts) {
  const { saved, letter, combo, letters } = useKeys();
  const [editing, setEditing] = useState<CmdId | null>(null);
  const [msg, setMsg] = useState('');
  const stop = () => { setEditing(null); setMsg(''); };
  useEffect(() => {
    if (!editing) return;
    const cmd = COMMANDS.find((c) => c.id === editing)!;
    choosingKey(true);
    const key = (e: KeyboardEvent) => {
      const c = comboOf(e);
      if (!c) return;
      if (c === 'Tab' || c === 'Shift+Tab') return stop();
      e.preventDefault();
      e.stopPropagation();
      if (c === 'Esc') return stop();
      const problem = problemWith(editing, c);
      if (problem) return setMsg(problem);
      void setKey(editing, cmd.group === 'Everywhere' ? c : `${cmd.group === 'New' ? 'N' : 'G'} ${c}`);
      stop();
    };
    window.addEventListener('keydown', key, true);
    return () => { choosingKey(false); window.removeEventListener('keydown', key, true); };
  }, [editing]);
  return (
    <div className="kys">
      <Row title="Letter shortcuts" hint={`Keys pressed alone, such as G, N and ?. Turn them off if you speak to type, or press keys by accident. Keys with ${isMac ? '⌘' : 'Ctrl'}, the arrows, Enter and Esc still work.`}>
        <Toggle label="Letter shortcuts" on={letters} onChange={(v) => void setLetterKeys(v)} />
      </Row>
      {GROUPS.map(({ group, title, about }) => (
        <section key={group} className="kys-group" aria-label={title}>
          <h3>{title}</h3>
          <p className="hint kys-about">{about}</p>
          {COMMANDS.filter((c) => c.group === group).map((c) => {
            const now = group === 'Everywhere' ? combo[c.id] ?? '' : letter[c.id], on = editing === c.id;
            return (
              <div key={c.id} className={'kys-row' + (on ? ' on' : '')}>
                <span className="kys-what">{c.label}</span>
                <span className="kys-keys" aria-live="polite">
                  {on ? <span className="kys-wait">{group === 'Everywhere' ? 'Press the keys…' : 'Press a letter…'}</span> : now ? <><kbd>{label(now)}</kbd>{group !== 'Everywhere' && combo[c.id] && <> or <kbd>{label(combo[c.id]!)}</kbd></>}</> : <span className="hint">No key</span>}
                  {saved[c.id] && !on && <span className="kys-mine">Yours</span>}
                </span>
                <span className="kys-btns">
                  {on ? <button type="button" className="btn small-btn" onClick={stop}>Cancel</button> : <>
                    <button type="button" className="btn small-btn" aria-label={`Change the key: ${c.label}`} onClick={() => { setEditing(c.id); setMsg(''); }}>Change</button>
                    {saved[c.id] && <button type="button" className="btn small-btn link" aria-label={`Restore our key: ${c.label}`} onClick={() => void setKey(c.id, null)}>Reset</button>}
                  </>}
                </span>
                {on && msg && <p className="kys-msg" role="alert">{msg}</p>}
              </div>
            );
          })}
        </section>
      ))}
      <span className="kys-foot">
        <button type="button" className="btn small-btn" onClick={() => openShortcuts()}>See every shortcut</button>
        {Object.keys(saved).length > 0 && <button type="button" className="btn small-btn" onClick={() => void resetKeys()}>Reset all shortcuts</button>}
      </span>
    </div>
  );
}
