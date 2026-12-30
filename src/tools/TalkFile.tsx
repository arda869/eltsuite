import { useState } from 'react';
import { FileName } from '../components/FileName';
import { NSelect } from '../components/Select';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { FeedbackChoice } from '../feedback/FeedbackChoice';
import { useAuth } from '../lib/auth';
import { newSharedDoc, type SharedDoc } from '../lib/sharedDocs';
import { makingFile, useMakeFile } from '../lib/useMaking';
import { SpeakingActivity, TalkFeedback } from '../speaking/SpeakingActivity';
import type { ChoiceFeedback } from '../speaking/types';
import { TalkLook } from '../speaking/talk/TalkLook';
import { AREAS, LEVELS, TALK_SECONDS, noName, ownName, sayFromTalk, talkOf, type TalkContent, type ToolContent } from './model';
import { talkNode } from './nodes';
import { ToolPage } from './ToolPage';
import './tools.css';

// AI conversation: what happens, who they are, and what learners get back.

export type HalfProps = { d: SharedDoc; title: string; tool: ToolContent; canEdit: boolean; mine: boolean; onChange: (t: ToolContent) => void; onTitle: (t: string) => void; onRename?: (t: string) => Promise<unknown> };
/** The name, as in the bar. */
export function NameField({ title, onTitle, onRename, own }: Pick<HalfProps, 'title' | 'onTitle' | 'onRename'> & { /** The name to offer while it has none. */ own: () => string }) {
  return <div className="field"><span>Name</span><FileName className="tool-name" label="Name" value={title} suggest={noName(title) ? own : undefined} maxLength={120} disabled={!onRename} onType={onTitle} onSave={(name) => onRename?.(name)} /></div>;
}

/** An example of what comes back, for this choice: words that fit most situations, and the area when it is one of ours. */
const SAID: Record<string, Pick<ChoiceFeedback, 'well' | 'quotes' | 'fix' | 'next'>> = {
  '': { well: 'You say what you need clearly, and you are polite.', quotes: ['Could you say that again, please?', 'I’d like that one, please.'], fix: { said: 'Can you to help me?', better: 'Can you help me?', why: 'After “can”, the verb has no “to”.' }, next: 'Ask a question of your own before you finish.' },
  'Present perfect': { well: 'You use the present perfect well to talk about things you’ve done.', quotes: ['I’ve been there before.'], fix: { said: 'I have started last summer.', better: 'I started last summer.', why: 'You say when it happened, so use the past simple.' }, next: 'Tell your partner about something new you’ve done this year.' },
  'Giving examples': { well: 'Your example helps your partner understand you.', quotes: ['For example, last summer I went by train.'], fix: null, next: 'Give an example the next time you say what you like.' },
};
const sample = (t: TalkContent): ChoiceFeedback => {
  const f = t.feedback;
  const crit = Object.fromEntries((f.guide?.criteria ?? []).filter((c) => !c.teacher).map((c) => [c.name, Math.round(c.max * 0.66)]));
  return { ...f, crit, why: {}, ...((f.kind === 'areas' && SAID[f.areas[0]]) || SAID['']) };
};

export default function TalkFile({ d, title, tool, canEdit, onChange, onTitle, onRename }: HalfProps) {
  const t = talkOf(tool), set = (p: Partial<TalkContent>) => onChange({ ...tool, talk: { ...t, ...p } });
  const [back, setBack] = useState(false);
  const { user } = useAuth(), makeFile = useMakeFile();
  // The same name, level and situation. The teacher writes what learners record, as a situation has no sentences to say.
  const makeSay = async () => { if (user) await makeFile(makingFile('say'), () => newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'say', noName(title) ? '' : `${title} (pronunciation)`, d.path ?? '', { tool: { say: sayFromTalk(t) }, toOpen: true })); };
  const field = (label: string, key: 'learnerRole' | 'partnerRole', placeholder: string) => <label className="field"><span>{label}</span><input value={t[key]} maxLength={200} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} /></label>;
  const form = !canEdit ? null : <>
    <NameField {...{ title, onTitle, onRename }} own={() => ownName('talk', tool)} />
    <label className="field"><span>The situation</span><textarea rows={3} value={t.scenario} maxLength={1500} placeholder="You are in a café. Order something to eat and drink." onChange={(e) => set({ scenario: e.target.value })} /></label>
    <div className="xt-pair">{field('The learner is', 'learnerRole', 'A customer')}{field('The AI partner is', 'partnerRole', 'The waiter')}</div>
    <div className="xt-pair">
      <label className="field"><span>Level</span><NSelect aria-label="Level" value={t.level} onChange={(e) => set({ level: e.target.value })}>{LEVELS.map((x) => <option key={x}>{x}</option>)}</NSelect></label>
      <label className="field"><span>How long</span><NSelect aria-label="How long" value={String(t.seconds)} onChange={(e) => set({ seconds: Number(e.target.value) })}>{TALK_SECONDS.map((n) => <option key={n} value={n}>{n === 60 ? '1 minute' : `${n / 60} minutes`}</option>)}</NSelect></label>
    </div>
    <TalkLook value={t} set={set} />
  </>;
  const feedback = <>
    <FeedbackChoice headed kind="talk" areas={AREAS.talk} value={t.feedback} onChange={(next) => { set({ feedback: next }); setBack(true); }} />
    <p className="xt-say">AI suggests the feedback. You check each conversation before learners see anything.</p>
    <div className="xt-aside"><p>To give feedback on pronunciation, you need a recording. A pronunciation task has one.</p><button type="button" className="btn small-btn" onClick={() => void makeSay()}>Make a pronunciation task</button></div>
  </>;
  return (
    <ToolPage app="talk" d={d} task={form} feedback={feedback} back={back} setBack={setBack}>
      {back ? <article className="xt-task"><h3>{title}</h3><p>{t.scenario}</p><TalkFeedback value={sample(t)} example /></article>
        : <LocalActivityMode.Provider value={true}><SpeakingActivity teacher classId="" config={{ ...talkNode(title, t).attrs, id: '' } as never} /></LocalActivityMode.Provider>}
    </ToolPage>
  );
}
