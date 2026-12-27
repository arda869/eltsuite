import { ClassSelect } from '../../components/ClassPick';
import type { ReactNode } from 'react';
import { AiExamples } from '../../ai/kit';
import { NSelect } from '../../components/Select';
import { UiIcon } from '../../components/UiIcon';
import type { ClassDoc, Item } from '../../lib/classes';
import { whenKept, type KeptMake } from '../draftStore';
import { Field } from './bits';
import { AGE_GROUPS, anyone, COURSE_TYPES, LEVELS, whoIn, type Who } from './useWho';

// Step 1, for a listening and for a song: what it is about and who it is for. Or their own words, pasted or typed.
const EXAMPLES = {
  listening: ['A customer returns a faulty phone', 'Friends plan their Saturday', 'Two colleagues move a meeting'],
  song: ['Daily routines', 'Food we like', 'Friends and family'],
};
export function Topic({ kind, topic, onTopic, own, onOwn, who, onWho, classes, kept, onCarry, onForget, disabled }: {
  kind: 'listening' | 'song'; topic: string; onTopic: (t: string) => void; own: string | null; onOwn: (t: string | null) => void;
  who: Who; onWho: (w: Who) => void; classes: ClassDoc[]; kept: KeptMake[]; onCarry: (m: KeptMake) => void; onForget: (m: KeptMake) => void; disabled: boolean;
}) {
  const song = kind === 'song';
  return <>
    {kept.slice(0, 3).map((m) => <div className="mks-kept" key={m.id}>
      <button type="button" className="btn" disabled={disabled} onClick={() => onCarry(m)}><UiIcon name={song ? 'music' : 'announce'} size={16} /><span><b>Carry on with “{m.title || (song ? 'your song' : 'your listening')}”</b><small>Kept {whenKept(m.at)}</small></span></button>
      <button type="button" className="btn mks-ic" disabled={disabled} aria-label={`Delete “${m.title}”`} data-tip="Delete" onClick={() => onForget(m)}><UiIcon name="trash" size={16} /></button>
    </div>)}
    {own === null ? <>
      <h3 className="mks-q" id={kind + '-about'} tabIndex={-1}>What is it about?</h3>
      <textarea className="mks-topic" aria-labelledby={kind + '-about'} value={topic} maxLength={2000} disabled={disabled} placeholder={song ? 'Things we did at the weekend, with the past simple.' : 'A hotel guest asks reception about breakfast and the wifi.'} onChange={(e) => onTopic(e.target.value)} />
      <AiExamples examples={EXAMPLES[kind]} disabled={disabled} onPick={onTopic} />
      <WhoFor who={who} onWho={onWho} classes={classes} song={song} disabled={disabled} />
    </> : <>
      <h3 className="mks-q" id={kind + '-own'} tabIndex={-1}>{song ? 'Your lyrics' : 'Your script'}</h3>
      <textarea className="mks-topic is-long" aria-labelledby={kind + '-own'} aria-describedby={kind + '-how'} autoFocus value={own} maxLength={song ? 6000 : 60000} disabled={disabled} placeholder={song ? 'Every morning, here we go…' : 'Alex: I was going to— no, hang on. Friday works.\nSam: Friday? Um… yes, I think so.'} onChange={(e) => onOwn(e.target.value)} />
      <p className="mks-hint" id={kind + '-how'}>{song ? 'Write every word you want to hear, with the lines that repeat.' : 'One line each. Start a line with a name to say who speaks, like “Alex: Hello”.'}</p>
    </>}
    <button type="button" className="mks-link" disabled={disabled} onClick={() => onOwn(own === null ? '' : null)}>{own === null ? (song ? 'I have my own lyrics' : 'I have my own script') : 'Write it with AI'}</button>
  </>;
}

function WhoFor({ who, onWho, classes, song, disabled }: { who: Who; onWho: (w: Who) => void; classes: ClassDoc[]; song: boolean; disabled: boolean }) {
  const picked = classes.find((c) => c.id === who.classId), known = !who.classId || !!picked;
  return <div className="mks-row">
    <Field label="Who is it for?"><ClassSelect label="Who is it for?" disabled={disabled} classes={classes} last={classes.length ? 'Not for a class' : 'Any learners'} caption={known && who.classId ? [picked?.name, picked?.level].filter(Boolean).join(' · ') : undefined} value={known ? who.classId : ''} onChange={(id) => { const c = classes.find((x) => x.id === id); onWho(c ? whoIn(c) : { ...anyone, level: who.level, ageGroup: who.ageGroup, courseType: who.courseType }); }} /></Field>
    {!who.classId && <>
      <LevelField who={who} onWho={onWho} song={song} disabled={disabled} />
      <Field label="Age group"><NSelect aria-label="Age group" disabled={disabled} value={who.ageGroup} onChange={(e) => onWho({ ...who, ageGroup: e.target.value })}>{AGE_GROUPS.filter((a) => !song || a !== 'Mixed ages').map((a) => <option key={a}>{a}</option>)}</NSelect></Field>
    </>}
  </div>;
}
const LevelField = ({ who, onWho, song, disabled }: { who: Who; onWho: (w: Who) => void; song: boolean; disabled: boolean }) => (
  <Field label="Level"><NSelect aria-label="Level" disabled={disabled} value={!song && who.level === 'Pre-A1' ? 'A1' : who.level} onChange={(e) => onWho({ ...who, level: e.target.value })}>{(song ? ['Pre-A1', ...LEVELS] : LEVELS).map((l) => <option key={l}>{l}</option>)}</NSelect></Field>
);

/** More about who it is for, in More settings: a class's level and lesson, or a course. */
export function MoreWho({ who, onWho, lessons, song, disabled, problem, children }: { who: Who; onWho: (w: Who) => void; lessons: Item[] | null; song: boolean; disabled: boolean; problem?: string; children?: ReactNode }) {
  return <>
    {who.classId ? <>
      <LevelField who={who} onWho={onWho} song={song} disabled={disabled} />
      <Field label="Lesson"><NSelect aria-label="Lesson" disabled={disabled || !lessons?.length} value={lessons?.some((l) => l.id === who.lessonId) ? who.lessonId : ''} onChange={(e) => onWho({ ...who, lessonId: e.target.value })}>
        <option value="">{lessons === null ? 'One moment…' : lessons.length ? 'Any lesson' : 'No lessons yet'}</option>
        {lessons?.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
      </NSelect></Field>
      {problem && <p className="mks-hint" role="alert">{problem}</p>}
    </> : !song && <Field label="Course"><NSelect aria-label="Course" disabled={disabled} value={who.courseType} onChange={(e) => onWho({ ...who, courseType: e.target.value })}>{COURSE_TYPES.map((t) => <option key={t}>{t}</option>)}</NSelect></Field>}
    {children}
  </>;
}
