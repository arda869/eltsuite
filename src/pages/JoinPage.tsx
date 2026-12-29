import type { ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { PreviewPicture, type Preview } from '../components/JoinPreview';
import { SoundCheck } from '../components/SoundCheck';
import { NotesView } from '../editor/NotesEditor';
import '../components/join-page.css';

// The page before a call, for a class's link and for a call's or a meeting's: you on the left, what you are joining on the
// right. Every stage is this one layout, so nothing moves while somebody waits.

type Props = {
  p: Preview;
  name: string;
  kicker: string;
  title: string;
  when: string; // the day and time, and who with
  status: string;
  on: boolean;
  add?: () => void; // Add to your calendar
  act: ReactNode; // the name and Join, or what is happening instead
  after?: ReactNode; // under it
  notes?: JSONContent | null;
  foot?: string;
};
export function JoinPage({ p, name, kicker, title, when, status, on, add, act, after, notes, foot }: Props) {
  return (
    <div className="jp">
      <div className="jp-left">
        <PreviewPicture p={p} name={name} />
        <SoundCheck p={p} />
      </div>
      <div className="jp-right">
        <span className="kp-k">{kicker}</span>
        <h1>{title}</h1>
        <p className="jp-when">{when}</p>
        <div className={'jp-now' + (on ? ' on' : '')}>
          <i aria-hidden="true" />
          <span role="status">{status}</span>
          {add && <button type="button" className="btn small-btn" onClick={add}>Add to your calendar</button>}
        </div>
        {act}
        {after && <div className="jp-after">{after}</div>}
        {notes && <section className="jp-notes"><h2>Before you join</h2><NotesView doc={notes} text="" /></section>}
        {foot && <p className="jp-rec">{foot}</p>}
      </div>
    </div>
  );
}

/** A name and the button that joins. */
export function JoinForm({ name, setName, go, busy, error, fixed, onJoin }: { name: string; setName: (v: string) => void; go: string; busy?: boolean; error?: string; fixed?: boolean; onJoin: () => void }) {
  return (
    <form className="jp-act" onSubmit={(e) => (e.preventDefault(), name.trim() && !busy && onJoin())}>
      {error && <p className="jp-err" role="alert">{error}</p>}
      {fixed ? <p className="kp-as">You join as <b>{name}</b></p> : (
        <label className="field">
          <span>Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="The name others will see" autoComplete="name" />
        </label>
      )}
      <button type="submit" className="btn primary kp-go" disabled={!name.trim() || busy}>{busy ? 'One moment…' : go}</button>
    </form>
  );
}
/** What is happening, in the place of the form and the same size. */
export const JoinBox = ({ title, children, acts }: { title: string; children: ReactNode; acts?: ReactNode }) => (
  <div className="jp-box" role="status"><b>{title}</b><p>{children}</p>{acts && <span className="jp-acts">{acts}</span>}</div>
);

const KEY = 'll.guestName';
export const savedName = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const keepName = (name: string) => { try { localStorage.setItem(KEY, name); } catch { /* a private window */ } };
