import type { JSONContent, NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useEditorClass } from './context';
import { speakingCall } from '../speaking/api';
import { SpeakingActivity } from '../speaking/SpeakingActivity';
import type { SpeakingConfig } from '../speaking/types';
import { Window } from '../components/Window';
import { cleanFeedback, feedbackLine, feedbackMissing, newFeedback } from '../../functions/ai/feedback-choice.js';
import { FeedbackChoice } from '../feedback/FeedbackChoice';
import { SavedFiles } from '../tools/SavedFiles';
import { TalkLook } from '../speaking/talk/TalkLook';
import { AREAS, talkOf } from '../tools/model';
import { talkFocus, talkNode } from '../tools/nodes';
import { PFold, PHint, PRich, PRow, PRows, PSelect } from './ElementPanel';
import { useJustAdded } from './AtRest';
import { RichAttrField } from './RichAttrField';
import { shiftRichList, withRichWords } from './richWords';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const inClass = (classId?: string) => !!classId && !classId.includes(':');

/** A new AI conversation starts from what is around it: the task's words, the class's level and the lesson's own
 * focus for feedback. A teacher's change ends that (contextSeeded). It works on the item that is chosen; the level also
 * on one just added, whose settings are open before it is chosen. */
export function useSpeakingStart(p: NodeViewProps) {
  const { node, selected, updateAttributes } = p, added = useJustAdded(p, !!node.attrs.contextSeeded);
  const { classId, lessonId, taskContext, taskTitle } = useEditorClass(), a = node.attrs as SpeakingConfig;
  const on = selected && inClass(classId), shared = useRef<string | null>(null);
  const now = useRef(node.attrs); now.current = node.attrs;
  const levelOn = (selected || added) && inClass(classId);
  useEffect(() => {
    if (!levelOn) return;
    return onSnapshot(doc(db, 'classes', classId!), (s) => {
      const level = s.data()?.level, at = now.current as SpeakingConfig;
      if (at.contextSeeded && LEVELS.includes(level) && !at.lessonId) updateAttributes({ level, lessonId: lessonId || '' });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelOn, classId, lessonId]);
  useEffect(() => {
    if (!on || !lessonId) return;
    return onSnapshot(doc(db, 'classes', classId!, 'items', lessonId), (s) => {
      const focus = String(s.data()?.speakingFocus || ''), before = shared.current, at = now.current as SpeakingConfig;
      shared.current = focus;
      // Words the teacher is typing here stay: only the lesson's own words follow the lesson.
      if (focus && !at.feedback && at.focus !== focus && (at.contextSeeded || (at.feedbackMode === 'lesson' && (before === null || at.focus === before)))) updateAttributes({ focus, feedbackMode: 'lesson', richWords: withRichWords(now.current, 'focus', null) });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, classId, lessonId]);
  useEffect(() => {
    if (selected && a.contextSeeded && !a.contextApplied) updateAttributes({ contextApplied: true, scenario: [taskContext, a.scenario].filter(Boolean).join('\n\n').slice(0, 1500), ...(taskTitle ? { title: taskTitle.slice(0, 120) } : {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, a.contextSeeded, a.contextApplied, taskContext, taskTitle]);
}

// What learners start with, to tell whether what the class has is what the teacher sees here.
const same = (a: SpeakingConfig) => JSON.stringify([a.title, a.scenario, a.learnerRole, a.partnerRole, a.level, a.seconds, a.feedbackMode || 'task', cleanFeedback(a.feedback) ?? '', a.feedbackMode === 'learner' ? (a.focusOptions ?? []).map((x) => x.trim()) : (a.focus ?? '').trim(), a.bubbles === true, a.partner ?? '']);
/** What is still to write before learners can start, in words; '' when it is ready. */
const missing = (a: SpeakingConfig) => (!a.title?.trim() ? 'Write a title first.' : !a.scenario?.trim() ? 'Write the situation first.' : !a.learnerRole?.trim() || !a.partnerRole?.trim() ? 'Say who the two people are first.'
  : a.feedback ? feedbackMissing(a.feedback)
  : a.feedbackMode === 'learner' ? (!a.focusOptions?.length || a.focusOptions.some((x) => !x.trim()) || new Set(a.focusOptions.map((x) => x.trim().toLowerCase())).size < a.focusOptions.length ? 'Give learners a different choice in each box first.' : '')
  : !a.focus?.trim() ? 'Choose a topic for the feedback first.' : '');

/** An AI conversation's settings, at the right. They keep themselves: once learners can start, a change reaches them too. */
export function SpeakingSettings({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const { classId, classmates, lessonId } = useEditorClass(), a = attrs as unknown as SpeakingConfig, real = inClass(classId);
  const [kept, setKept] = useState<SpeakingConfig & { enabled?: boolean } | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''), [open, setOpen] = useState<'try' | 'class' | 'saved' | null>(null);
  const change = (patch: Partial<SpeakingConfig> & { richWords?: Record<string, JSONContent> | null }) => update({ ...patch, contextSeeded: false });
  const words = (field: 'title' | 'scenario' | 'learnerRole' | 'partnerRole' | 'focus', label: string, max: number, placeholder: string) =>
    <PRich label={label} field={field} attrs={attrs} update={update} text={String(a[field] ?? '')} placeholder={placeholder} set={(w, richWords) => change({ [field]: w.slice(0, max), richWords })} />;

  useEffect(() => (real && a.id ? onSnapshot(doc(db, 'classes', classId!, 'speakingActivities', a.id), (s) => setKept(s.exists() ? (s.data() as SpeakingConfig & { enabled?: boolean }) : null), () => setKept(null)) : undefined), [real, classId, a.id]);
  const send = async (enabled: boolean) => {
    if (!real) return;
    try { await speakingCall({ action: 'configure', classId, activityId: a.id, config: { ...a, lessonId: lessonId || a.lessonId || '' }, enabled }); setError(''); }
    catch { setError('We couldn’t send your message to your learners. Check your connection and try again. Your words are still here.'); }
  };
  const turn = async (enabled: boolean) => { setBusy(true); await send(enabled); setBusy(false); };
  // A change goes to learners a moment after the last key, or as soon as the teacher chooses something else.
  const mine = same(a), lack = missing(a), sent = useRef(''), later = useRef<(() => void) | null>(null);
  const behind = real && !lack && !a.contextSeeded && (kept ? same(kept) !== mine : a.feedbackMode === 'lesson');
  useEffect(() => {
    if (!behind || sent.current === mine) { later.current = null; return; }
    const go = () => { later.current = null; sent.current = mine; void send(kept?.enabled === true); };
    later.current = go;
    const t = window.setTimeout(go, 1200);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [behind, mine]);
  useEffect(() => () => later.current?.(), []);

  const choice = cleanFeedback(a.feedback), mode = a.feedbackMode || 'task', options = a.focusOptions ?? [], on = kept?.enabled === true;
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <button type="button" className="btn small-btn el-wide" onClick={() => setOpen('saved')}>Use one of my conversations…</button>
        {words('title', 'Title', 120, 'Planning a day out')}
        {words('scenario', 'The situation', 1500, 'You and a friend are planning an afternoon out. Agree where to go and when to meet.')}
        {words('learnerRole', 'The learner is', 200, 'A friend making plans')}
        {words('partnerRole', 'The AI partner is', 200, 'A friend with different ideas')}
        <div className="el-two">
          <PSelect label="Level" aria="Speaking level" value={a.level} options={LEVELS.map((l) => [l, l] as const)} set={(level) => change({ level })} />
          <PSelect label="Time" aria="Speaking time" value={a.seconds} options={[60, 120, 180, 240, 300].map((n) => [n, n === 60 ? '1 minute' : `${n / 60} minutes`] as const)} set={(seconds) => change({ seconds })} />
        </div>
        <TalkLook value={a} set={change} />
      </div></section>
      {choice ? <PFold title="Feedback" now={feedbackLine(choice)}><FeedbackChoice kind="talk" areas={AREAS.talk} value={choice} onChange={(feedback) => change({ feedback, focus: talkFocus(feedback), feedbackMode: 'task', richWords: withRichWords(attrs, 'focus', null) })} /></PFold>
      : <PFold title="Feedback" now={mode === 'learner' ? 'Learners choose' : mode === 'lesson' ? 'The lesson’s focus' : 'On this task'}>
        <PSelect label="Who chooses what it is about?" aria="Feedback focus source" value={mode} options={[...(lessonId || mode === 'lesson' ? [['lesson', 'The same for the whole lesson']] as const : []), ['task', 'You, for this task'], ['learner', 'Each learner']]} set={(v) => change({ feedbackMode: v as SpeakingConfig['feedbackMode'], lessonId: lessonId || '' })} />
        {mode === 'learner' ? (
          <PRows label="Learners choose one before they start" add="Add a choice" full={options.length >= 4} onAdd={() => change({ focusOptions: [...options, ''] })}>
            {options.map((option, i) => (
              <PRow key={i} n={i + 1} name="choice" fixed={options.length <= 1} onRemove={() => change({ focusOptions: options.filter((_, j) => j !== i), richWords: shiftRichList(attrs.richWords, 'focusOptions', i, -1) })}>
                <RichAttrField className="el-field-box" attrs={attrs} field={`focusOptions.${i}`} update={update} label={`Feedback choice ${i + 1}`} text={option} placeholder="Giving reasons" set={(w, richWords) => change({ focusOptions: options.map((s, j) => (j === i ? w.slice(0, 300) : s)), richWords })} />
              </PRow>
            ))}
          </PRows>
        ) : words('focus', 'Topic of the feedback', 1000, 'Ask when you don’t understand: “Could you explain…?”')}
        {mode === 'lesson' && <PHint>Every AI conversation in this lesson uses these words.</PHint>}
        <button type="button" className="btn small-btn el-wide" onClick={() => change({ feedback: newFeedback(), focus: talkFocus(newFeedback()), feedbackMode: 'task', richWords: withRichWords(attrs, 'focus', null) })}>Choose the feedback learners get</button>
      </PFold>}
      <section className="el-sec speak-class" aria-label="In class"><div className="el-sec-body">
        {!real ? <PHint>Add this lesson to a class first. Then your learners can talk to the partner.</PHint> : on ? (
          <>
            <p className="speak-on"><b>Learners can start</b><button type="button" className="btn small-btn" disabled={busy} onClick={() => void turn(false)}>Pause</button></p>
            <div className="el-two">
              <button type="button" className="btn small-btn" onClick={() => setOpen('try')}>Try it</button>
              <button type="button" className="btn small-btn" onClick={() => setOpen('class')}>See learners</button>
            </div>
          </>
        ) : (
          <>
            <button type="button" className="btn primary small-btn el-wide" disabled={busy || !!lack} onClick={() => void turn(true)}>{kept ? 'Let learners start again' : 'Let learners start'}</button>
            <PHint>{lack || 'Each learner talks to the partner alone, on their own device.'}</PHint>
            {kept && <button type="button" className="btn small-btn el-wide" onClick={() => setOpen('class')}>See learners</button>}
          </>
        )}
        {error && <p className="el-hint" role="alert">{error}</p>}
      </div></section>
      {open === 'saved' && <SavedFiles kinds={['talk']} title="Your conversations" onClose={() => setOpen(null)} onPick={(d) => { setOpen(null); const { id: _id, ...take } = talkNode(d.title, talkOf(d.tool)).attrs; update({ ...take, richWords: null, contextSeeded: false }); }} />}
      {open && open !== 'saved' && classId && (
        <Window title={open === 'try' ? 'Try it' : 'Your learners'} label={open === 'try' ? 'Try the AI conversation' : 'Your learners’ conversations'} steady size="lg" className="speak-window" onClose={() => setOpen(null)}>
          <SpeakingActivity config={a} classId={classId} preview={open === 'try'} teacher={open === 'class'} classmates={classmates} />
        </Window>
      )}
    </>
  );
}
