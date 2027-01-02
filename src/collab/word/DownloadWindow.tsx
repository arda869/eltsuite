import { useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { Window } from '../../components/Window';
import type { Thread } from '../Comments';
import './files.css';
import { PasswordBox } from '../../components/PasswordBox';

export type Review = { comments: number; suggestions: number };
export type FileChoice = { kind: 'word' | 'pdf'; keep: boolean; password: string };

/** What a Word file of this document could keep: its open comments and its suggestions. */
export function reviewIn(doc: JSONContent, threads: Record<string, Thread>): Review {
  const ids = new Set<string>(); let suggestions = 0, last = '';
  const walk = (n: JSONContent) => {
    const s = n.marks?.find((m) => m.type === 'suggestIns' || m.type === 'suggestDel'), key = s ? s.type + s.attrs?.by : '';
    if (n.type === 'text' || !n.content) { if (key && key !== last) suggestions++; last = key; }
    for (const m of n.marks ?? []) if (m.type === 'comment' && threads[m.attrs?.id] && !threads[m.attrs!.id].resolved) ids.add(m.attrs!.id);
    for (const c of n.content ?? []) walk(c);
    if (n.type === 'paragraph' || n.type === 'heading') last = '';
  };
  walk(doc);
  return { comments: ids.size, suggestions };
}
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const reviewWords = (r: Review) => [r.comments ? count(r.comments, 'comment', 'comments') : '', r.suggestions ? count(r.suggestions, 'suggestion', 'suggestions') : ''].filter(Boolean).join(' and ');

/** Downloading a document: what the file keeps, and a password for it. The password goes to `onDownload` only. */
export function DownloadWindow({ start, review, keepFirst, onDownload, onClose }: { start: 'word' | 'pdf'; review: Review | null; keepFirst: boolean; onDownload: (c: FileChoice) => Promise<void>; onClose: () => void }) {
  const [kind, setKind] = useState(start), [keep, setKeep] = useState(!!review && keepFirst), [password, setPassword] = useState(''), [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const go = async () => {
    if (busy) return;
    if (password !== again) return setError('The two passwords aren’t the same. Type them again.');
    setError(''); setBusy(true);
    try { await onDownload({ kind, keep: keep && kind === 'word' && !!review, password }); onClose(); }
    catch { setError('We couldn’t make the file. Try again. Your document is still here.'); setBusy(false); }
  };
  const pick = (name: string, on: boolean, set: () => void, title: string, about?: string, disabled?: boolean) => (
    <label className={'cc-opt' + (on ? ' on' : '')}>
      <input type="radio" name={name} checked={on} disabled={disabled} onChange={set} />
      <span><b>{title}</b>{about && <span className="hint">{about}</span>}</span>
    </label>
  );
  return (
    <Window title="Download" size="sm" className="wf-win" onClose={onClose} closeDisabled={busy} onSubmit={() => void go()}
      actions={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Making the file…' : 'Download'}</button></>}>
      <fieldset className="cc wf-two"><legend>The file</legend>
        {pick('wf-kind', kind === 'word', () => setKind('word'), 'Word document')}
        {pick('wf-kind', kind === 'pdf', () => setKind('pdf'), 'PDF')}
      </fieldset>
      {review && <fieldset className="cc"><legend>Comments and suggestions</legend>
        {pick('wf-keep', keep && kind === 'word', () => setKeep(true), 'Keep them', kind === 'pdf' ? 'Only a Word document can keep comments and suggestions.' : `${reviewWords(review)}. Anyone who opens the file can read them.`, kind === 'pdf')}
        {pick('wf-keep', !keep || kind === 'pdf', () => setKeep(false), 'A clean copy', 'No comments, and every suggestion accepted.')}
      </fieldset>}
      <fieldset className="wf-lock"><legend>Password (optional)</legend>
        <label className="field"><span>Password</span><PasswordBox label="Password" value={password} autoComplete="new-password" maxLength={120} onChange={(e) => { setPassword(e.target.value); setError(''); }} /></label>
        <label className="field"><span>The same again</span><PasswordBox label="The same again" value={again} autoComplete="new-password" maxLength={120} aria-invalid={!!error && password !== again} onChange={(e) => { setAgain(e.target.value); setError(''); }} /></label>
        <p className={error ? 'wf-wrong' : 'hint'} role={error ? 'alert' : undefined}>{error || 'No one can open the file without the password. We don’t keep it, so we can’t find it for you later.'}</p>
      </fieldset>
    </Window>
  );
}
