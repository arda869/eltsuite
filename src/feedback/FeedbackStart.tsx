import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChoiceWindow, type Choice } from '../components/ChoiceWindow';
import { IconTile } from '../components/AppGrid';
import { TOOL_COLOURS } from '../components/suiteIcons';
import type { FeedbackKind } from '../tools/model';
import type { ToolNews } from '../tools/news';
import type { MakeCard } from '../startPages/MakeRow';
import './feedback-start.css';

// The top of AI Language Feedback: what waits to be checked, as that is today's job, then Writing and Speaking. Speaking
// asks how learners will speak, as a conversation and a practice are made in different ways. Under it come the ready-made tasks and the list (AppFiles).

const HOW: Choice<'talk' | 'say'>[] = [
  { k: 'talk', name: 'A conversation', about: 'Learners talk with an AI partner in a situation you choose.', icon: 'aitalk' },
  { k: 'say', name: 'Pronunciation', about: 'Learners listen, practise and record. You give feedback on how they say the words.', icon: 'pronounce' },
];
/** The three ways to start, for the sheet that Make opens on a phone. */
export const feedbackWays = (onMake: (kind: FeedbackKind) => void): MakeCard[] => [{ k: 'write' as FeedbackKind, name: 'Writing', about: 'Learners write. AI suggests comments, and you check them first.', icon: 'writefeedback' as const }, ...HOW]
  .map((x) => ({ id: x.k, name: x.name, about: x.about, art: <IconTile icon={x.icon} colour={TOOL_COLOURS.feedback} size={48} />, onPick: () => onMake(x.k) }));
const WAITS: [FeedbackKind, string, string][] = [['write', 'text', 'texts'], ['talk', 'conversation', 'conversations'], ['say', 'recording', 'recordings']];
const listed = (all: string[]) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);

/** Each task with something to check, in the order of the list. */
type Waiting = { kind: FeedbackKind; waits: NonNullable<ToolNews['waits']> }[];
export type ToCheck = { /** The row above the cards has its place. */ row: boolean; /** Everything is counted. */ ready: boolean; all: number; words: string; to: string };

// The counts come a moment after the page, and nothing on it may move when they do. So this device remembers, for each
// person, whether something waited last time. If it did, the row has its place from the start and keeps it. If it didn't,
// what has come since stands beside All, Writing and Speaking, where there is always room; the next visit has the row.
const KEY = (uid: string) => `ll.toCheck.${uid}`;
const waitedLast = (uid: string) => { try { return localStorage.getItem(KEY(uid)) === '1'; } catch { return false; } };
export function useToCheck(uid: string, waiting: Waiting, ready: boolean): ToCheck {
  const [row] = useState(() => waitedLast(uid));
  const counts = WAITS.map(([kind, one, many]) => [waiting.filter((x) => x.kind === kind).reduce((n, x) => n + x.waits.n, 0), one, many] as const).filter(([n]) => n), all = counts.reduce((n, c) => n + c[0], 0);
  useEffect(() => {
    if (ready) try { if (all) localStorage.setItem(KEY(uid), '1'); else localStorage.removeItem(KEY(uid)); } catch { /* the next visit has them beside the choice */ }
  }, [uid, ready, all]);
  return { row, ready, all, words: listed(counts.map(([n, one, many]) => `${n} ${n === 1 ? one : many}`)), to: waiting[0]?.waits.to ?? '' };
}
/** What waits, when the row above the cards has no place this time. */
export const LateToCheck = ({ due }: { due: ToCheck }) => (!due.row && due.ready && due.all ? <Link className="btn fbs-late" to={due.to} title={due.words}>{due.all} to check</Link> : null);

export function FeedbackStart({ due, cards = true, onMake, onNear }: { due: ToCheck; /** Writing and Speaking. On a phone they are in the sheet that Make opens. */ cards?: boolean; onMake: (kind: FeedbackKind) => void; onNear?: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      {due.row && <section className="fbs-due" aria-labelledby="fbs-d" aria-busy={!due.ready}>
        <h2 id="fbs-d">To check</h2>
        <p className={due.ready && due.all ? '' : 'quiet'}>{!due.ready ? 'One moment…' : due.words || 'Nothing to check now.'}</p>
        {due.ready && due.all > 0 && <Link className="btn" to={due.to}>{due.all === 1 ? 'Check now' : 'Start checking'}</Link>}
      </section>}
      {cards && <div className="fbs" onPointerEnter={onNear} onFocus={onNear}>
        <section aria-labelledby="fbs-w"><IconTile className="fbs-pic" icon="writefeedback" colour={TOOL_COLOURS.feedback} size={96} />
          <div><h2 id="fbs-w">Writing</h2><p>Learners write. AI suggests comments, and you check them before learners see them.</p>
            <button type="button" className="btn primary" onClick={() => onMake('write')}>Make a writing task</button></div>
        </section>
        <section aria-labelledby="fbs-s"><IconTile className="fbs-pic" icon="aitalk" colour={TOOL_COLOURS.feedback} size={96} />
          <div><h2 id="fbs-s">Speaking</h2><p>Learners talk or record themselves. You give feedback on their language and pronunciation.</p>
            <button type="button" className="btn primary" aria-haspopup="dialog" onClick={() => setAsking(true)}>Make a speaking task</button></div>
        </section>
      </div>}
      {asking && <ChoiceWindow title="How will learners speak?" colour={TOOL_COLOURS.feedback} choices={HOW} onPick={(k) => { setAsking(false); onMake(k); }} onClose={() => setAsking(false)} />}
    </>
  );
}
