import { useState } from 'react';
import './files.css';
import { PasswordBox } from '../../components/PasswordBox';

/** Asks for the password of a Word file that has one. What is typed goes to `onOpen` and nowhere else. */
export function WordPassword({ busy, wrong, onOpen }: { busy: boolean; wrong: boolean; onOpen: (password: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <form className="wf-pass" onSubmit={(e) => { e.preventDefault(); if (value && !busy) onOpen(value); }}>
      <label className="field">
        <span>This file has a password</span>
        <PasswordBox label="This file has a password" wrong={wrong && !busy} take value={value} autoFocus autoComplete="off" spellCheck={false} aria-invalid={wrong} aria-describedby="wf-pass-say" onChange={(e) => setValue(e.target.value)} />
      </label>
      <button type="submit" className="btn" disabled={!value || busy}>{busy ? 'Opening…' : 'Open the file'}</button>
      <p id="wf-pass-say" className={wrong ? 'wf-wrong' : 'hint'} role={wrong ? 'alert' : undefined}>{wrong ? 'That password doesn’t open this file. Check it and try again.' : 'We use the password on this device to read the file, and we don’t keep it. Your Collab document won’t have a password.'}</p>
    </form>
  );
}
