import { saidOr } from '../lib/saidOr';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { doc, getDoc, onSnapshot, updateDoc } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { AiButton } from '../components/AiMark';
import { AnswerMarkup } from '../components/AnswerMarkup';
import { PageFrame } from '../components/PageFrame';
import { TopBar } from '../components/TopBar';
import { CheckQueue, type CheckRow } from '../feedback/CheckQueue';
import { CheckText, useEdit } from '../feedback/CheckFields';
import { ClassMistakes } from '../feedback/ClassMistakes';
import { CriteriaFields } from '../feedback/CriteriaMarks';
import { TaskList, shortMark } from '../feedback/Given';
import { checkRef, markOpened, useChecks, type FeedbackCheck } from '../feedback/checks';
import { sentMistakes } from '../feedback/sent';
import { givenOf, joinFeedback } from '../feedback/written';
import { cleanFeedback, feedbackLine, type FeedbackChoice } from '../../functions/ai/feedback-choice.js';
import { markOutOf, wholeMark } from '../../functions/ai/guides.js';
import { lengthOf, shortNote, taskTip, type TaskCheck } from '../../functions/ai/task-check.js';
import type { WritingDraft, WritingMark } from '../../functions/ai/writing-feedback.js';
import { leaveUndo, showUndo } from '../components/UndoToast';
import { DEFAULT_CODES, addAnnotation, removeAnnotation, removeMark, useAnnotations, type Annotation, type Code } from '../lib/annotations';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { giveMark } from '../lib/giveMarks';
import { useLearners } from '../lib/learners';
import { groupOf, namesOf } from '../lib/markWork';
import { groupKey, isMarked } from '../lib/needs';
import { bodyRef } from '../lib/privateBodyRef';
import { textOf } from '../lib/questions';
import { useClassAnswers } from '../lib/reports';
import { notesNow, versionOf, versionsOf } from '../lib/versions';
import { taskRef, type AnswerDoc, type Mark } from '../lib/tasks';
import { draftWriting } from '../tools/writingApi';
import { MainNav } from './ColleaguesPage';

// Reading a class's writing, one text after another. AI can make a first draft of the feedback; the teacher sees it, changes
// it and sends it. What they send is the comment, the codes and the marks lessons have always had.

type MyMark = Omit<WritingMark, 'id'> & { id: string; kind?: 'comment' | 'highlight' };
type Edit = { well?: string; next?: string; tip?: string; marks?: MyMark[]; crit?: Record<string, number | null>; rest?: WritingDraft['rest'] };
type Check = FeedbackCheck<WritingDraft, Edit>;
type Asked = { prompt: string; minWords: number; choice: FeedbackChoice };
type Text = { id: string; uid: string; uids: string[]; name: string; who: string; text: string; answer: AnswerDoc; mark?: Mark; check?: Check; /** Where feedback on this version, not sent yet, is kept. */ own: string };
const blank = (choice: FeedbackChoice, text: string, min: number): WritingDraft => ({ ...choice, text, well: '', next: '', tip: null, task: { parts: [], tip: '', length: lengthOf(text, min) }, marks: [], rest: [], forTeacher: '', first: {}, crit: {} });
const refused = (message: string) => Object.assign(new Error(message), { code: 'functions/invalid-argument' });
const find = (n: JSONContent | null | undefined, id: string): JSONContent | null => (!n ? null : n.attrs?.id === id ? n : n.content?.map((c) => find(c, id)).find(Boolean) ?? null);

/** What learners read before they write: the words above their writing. */
function above(n: JSONContent | null | undefined, id: string): string {
  const out: string[] = []; let done = false;
  const walk = (x: JSONContent) => { if (done) return; if (x.attrs?.id === id) { done = true; return; } if (x.type === 'paragraph' || x.type === 'heading') { const t = (x.content ?? []).map((c) => c.text ?? '').join('').trim(); if (t) out.push(t); } else x.content?.forEach(walk); };
  if (n) walk(n);
  return out.join('\n').slice(0, 1500);
}
/** Everything the learner will be given for one text, from the draft and what the teacher changed. */
export function outcome(d: WritingDraft, e: Edit) {
  const crit = { ...d.crit, ...e.crit };
  return { well: e.well ?? d.well, next: e.next ?? d.next, tip: e.tip ?? d.tip ?? taskTip(d.task), marks: e.marks ?? (d.marks as MyMark[]), rest: e.rest ?? d.rest, crit, mark: d.kind === 'mark' && d.guide ? wholeMark(d.guide, crit) : null };
}
function rowOf(t: Text, choice: FeedbackChoice, min: number): CheckRow {
  const c = t.check, o = c && outcome(c.draft, c.edit ?? {}), given = isMarked(t.mark), len = lengthOf(t.text, min), gave = givenOf(t.mark);
  const lacks = (task?: TaskCheck) => (task?.parts ?? []).filter((p) => p.done !== 'yes').slice(0, 2).map((p) => `${p.done === 'no' ? 'Not there' : p.done === 'look' ? 'Have a look' : 'Partly there'}: ${p.asks}`);
  const short = len.state === 'ok' ? [] : [`${len.words} of ${len.min} words`];
  return {
    id: t.id, uid: t.uid, name: t.name, state: given ? 'given' : c ? 'waiting' : 'none', opened: !!c?.opened,
    reasons: given ? [] : [...short, ...(c ? lacks(c.draft.task) : [])],
    mark: choice.guide && (given ? t.mark?.crit : o?.crit) ? shortMark(choice.guide, given ? t.mark?.crit ?? {} : o!.crit) : undefined,
    brief: gave && !c ? <span>{gave.well}</span> : o ? <><span>{o.well}</span><span>{o.next}</span></> : <q>{t.text.slice(0, 110)}{t.text.length > 110 ? '…' : ''}</q>,
  };
}

export default function ReadWriting() {
  const { classId = '', itemId = '', taskId = '', qid = '' } = useParams(), [params, setParams] = useSearchParams(), { user } = useAuth();
  const [c, setC] = useState<ClassDoc | null>(null), [task, setTask] = useState<{ title: string; node: Asked | null } | null>(null), [failed, setFailed] = useState(false);
  const learners = useLearners(classId), answers = useClassAnswers(classId), { checks, failed: noChecks } = useChecks<WritingDraft, Edit>(classId, `write_${taskId}_${qid}`), notes = useAnnotations(classId, taskId, { teacher: true });
  useEffect(() => (classId ? onSnapshot(doc(db, 'classes', classId), (s) => setC(s.exists() ? ({ id: s.id, ...s.data() } as ClassDoc) : null), () => setFailed(true)) : undefined), [classId]);
  useEffect(() => {
    let on = true;
    void (async () => {
      const t = (await getDoc(taskRef(classId, itemId, taskId))).data() as { title?: string; content?: JSONContent; restricted?: boolean } | undefined;
      const content = (t?.restricted ? ((await getDoc(bodyRef(classId, itemId, taskId))).data()?.content as JSONContent | undefined) : undefined) ?? t?.content, a = find(content, qid)?.attrs, choice = cleanFeedback(a?.getsBack);
      if (on) setTask({ title: t?.title ?? '', node: a && choice ? { prompt: above(content, qid), minWords: Number(a.minWords) || 0, choice } : null });
    })().catch((e) => { console.error(e); if (on) setFailed(true); });
    return () => { on = false; };
  }, [classId, itemId, taskId, qid]);
  const texts = useMemo<Text[]>(() => {
    const seen = new Set<string>(), all = learners ?? [];
    return answers.filter((a) => a.taskId === taskId && a.itemId === itemId && a.checked && textOf(a.responses?.[qid]).trim()).flatMap((a) => {
      const l = all.find((x) => x.authUid === a.learnerUid), group = groupOf(answers, a, all), key = group && groupKey(a);
      if (!l || (key && seen.has(key))) return [];
      if (key) seen.add(key);
      const text = textOf(a.responses?.[qid]), check = (checks ?? []).find((x) => x.uid === a.learnerUid);
      // A draft about words the learner has changed since is no use.
      return [{ id: a.learnerUid, uid: a.learnerUid, uids: group ? group.people.map((p) => p.authUid!) : [a.learnerUid], name: group?.name ?? l.displayName, who: group ? namesOf(group) : l.displayName.split(' ')[0], text, answer: a, mark: a.marks?.[qid], check: check?.draft.text === text ? check : undefined, own: a.learnerUid + (versionOf(a, qid) || '') }];
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [answers, learners, checks, taskId, itemId, qid]);
  const open = params.get('of'), now = texts.find((t) => t.id === open), node = task?.node;
  const { edit, change, flush, failed: unsaved } = useEdit<Edit>(classId, now?.check?.id ?? null, now?.check?.edit),
    // Feedback written with no first draft is kept on this device until it is sent.
    ownAt = `ll.reading.${taskId}.${qid}`, [own, keepOwn] = useState<Record<string, Edit>>(() => { try { return JSON.parse(localStorage.getItem(ownAt) ?? '{}') ?? {}; } catch { return {}; } });
  const setOwn = (id: string, next: Edit | null) => keepOwn((o) => { const all = { ...o }; if (next) all[id] = { ...all[id], ...next }; else delete all[id]; try { localStorage.setItem(ownAt, JSON.stringify(all)); } catch { /* it stays on the page */ } return all; });
  useEffect(() => { if (now?.check && !now.check.opened) void markOpened(classId, now.check.id); }, [now?.check?.id, now?.check?.opened, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [asking, setAsking] = useState<{ done: number; of: number } | null>(null), [error, setError] = useState('');
  const ask = async (list: Text[]) => {
    const left = [...list]; let done = 0, last: Error | null = null;
    setError(''); setAsking({ done, of: list.length });
    const worker = async () => { for (let t = left.shift(); t; t = left.shift()) { try { await draftWriting({ classId, itemId, taskId, qid, learnerUid: t.uid }); } catch (e) { last = e as Error; if ((e as { code?: string }).code === 'functions/resource-exhausted') left.length = 0; } setAsking({ done: ++done, of: list.length }); } };
    await Promise.all([worker(), worker(), worker()]);
    setAsking(null); if (last) setError(saidOr(last, 'We couldn’t make some of the first drafts. Try again, or write the feedback yourself.'));
  };
  const go = (id: string | null) => { void flush(); setParams(id ? { of: id } : {}, { replace: !!open && !!id }); };
  const send = async (ids: string[]) => {
    await flush();
    const jobs = ids.map((id) => {
      const t = texts.find((x) => x.id === id)!, d = t.check?.draft ?? blank(node!.choice, t.text, node!.minWords), o = outcome(d, id === now?.id ? (t.check ? edit : own[t.own] ?? {}) : t.check?.edit ?? {});
      if (!o.well.trim() || !o.next.trim()) throw refused('Write what went well and one thing to try next first.');
      if (d.kind === 'mark' && o.mark === null) throw refused('Choose a mark for each criterion first.');
      return { t, d, o };
    });
    for (const { t, d, o } of jobs) {
      const comment = joinFeedback(o), was = t.answer.marks?.[qid] ?? null;
      const mark: Mark = d.kind === 'mark' ? { score: o.mark, max: markOutOf(d.guide!), crit: o.crit, comment } : { score: null, comment, given: true };
      // Sent before: the marks that came with it make way for these.
      await Promise.all(notes.filter((n) => n.check && n.qid === qid && t.uids.includes(n.learnerUid ?? '') && notesNow([n], t.answer, qid).length).map((n) => removeAnnotation(classId, n.id)));
      const me = { by: user!.uid, name: user!.displayName ?? 'Teacher', at: Date.now(), teacher: true };
      for (const uid of t.uids) await Promise.all(o.marks.flatMap((m) => (m.kind ? [{ kind: m.kind, code: undefined }] : m.codes.map((code) => ({ kind: 'code' as const, code }))).map(({ kind, code }, i) => addAnnotation(classId, { taskId, target: 'answer', qid, learnerUid: uid, start: m.start, end: m.end, quote: m.quote, kind, ...(code ? { code } : {}), visibility: 'private', check: true, replies: m.why && !i ? [{ ...me, text: m.why }] : [] }, itemId))));
      await giveMark(t.uids.map((learnerUid) => ({ classId, itemId, taskId, learnerUid, qid, mark, was: answers.find((a) => a.taskId === taskId && a.learnerUid === learnerUid)?.marks?.[qid] ?? was, about: t.who, version: versionOf(t.answer, qid) })));
      if (t.check) await updateDoc(checkRef(classId, t.check.id), { state: 'given', givenAt: Date.now() });
      else setOwn(t.own, null);
    }
  };
  if (task && !node) return <Navigate to={`/class/${classId}/lesson/${itemId}?task=${taskId}`} replace />;
  const codes = c?.codes?.length ? c.codes : DEFAULT_CODES, none = texts.filter((t) => !t.check && !isMarked(t.mark));
  // For the next lesson: what learners were sent, on the newest text that has been sent back. Nothing that is still here.
  const summed = texts.flatMap((t) => {
    const mine = notes.filter((n) => n.qid === qid && n.learnerUid === t.uid), sent = isMarked(t.mark) ? { text: t.text, notes: notesNow(mine, t.answer, qid) } : versionsOf(t.answer, qid, mine).filter((v) => isMarked(v.mark)).map((v) => ({ text: textOf(v.response), notes: v.notes })).at(-1);
    return sent ? [{ uid: t.uid, name: t.name, mistakes: sentMistakes(sent.text, sent.notes, codes, [...(t.check?.edit?.marks ?? []), ...(t.check?.draft.marks ?? [])]) }] : [];
  });
  return (
    <div className="shell k-check">
      <TopBar app="feedback" title={task?.title || 'Texts to check'} path={c ? [{ label: c.name, to: `/class/${classId}` }] : [{ label: 'AI Language Feedback', to: '/language-feedback' }]}><MainNav on="" /></TopBar>
      <PageFrame kind="plain" label="Texts to check">
        {failed || noChecks ? <p role="alert">We couldn’t load the texts. Check your connection and open this page again.</p>
          : !node || !checks || !learners ? <p role="status">One moment…</p>
          : <CheckQueue rows={texts.map((t) => rowOf(t, node.choice, node.minWords))} one="text" many="texts" open={now ? open : null} onOpen={go} onSend={send} own
              tools={none.length > 0 && <div className="wfr-ask">
                <AiButton type="button" className="btn" disabled={!!asking} onClick={() => void ask(none)}>{asking ? `Reading ${Math.min(asking.done + 1, asking.of)} of ${asking.of}…` : none.length === 1 ? 'Get a first draft' : `Get a first draft for ${none.length} texts`}</AiButton>
                <p>What learners get: {feedbackLine(node.choice)}. You check each one before you send it.{node.choice.kind === 'mark' && ' Marks from AI are estimates.'}</p>
                {error && <p role="alert">{error}</p>}
              </div>}
              aside={summed.length > 0 ? <ClassMistakes rows={summed} many="texts" onOpen={go} /> : undefined}>
              {now && <OneText key={now.id + (now.check?.at ?? '')} t={now} node={node} title={task?.title ?? ''} codes={codes} classId={classId} edit={now.check ? edit : own[now.own] ?? {}} unsaved={unsaved} busy={!!asking} error={error} onAsk={() => void ask([now])}
                change={(p) => (now.check ? change(p) : setOwn(now.own, p))} others={notesNow(notes, now.answer, qid).filter((n) => !n.check && n.qid === qid && n.learnerUid === now.uid)} />}
            </CheckQueue>}
      </PageFrame>
    </div>
  );
}

function OneText({ t, node, title, codes, classId, edit, change, unsaved, busy, error, onAsk, others }: { t: Text; node: Asked; title: string; codes: Code[]; classId: string; edit: Edit; change: (p: Partial<Edit>) => void; unsaved: boolean; busy: boolean; error: string; onAsk: () => void; /** Marks put on this text from the marking window. */ others: Annotation[] }) {
  const d = t.check?.draft ?? blank(node.choice, t.text, node.minWords), o = outcome(d, edit), first = t.name.split(' ')[0], guide = d.kind === 'mark' ? d.guide : null;
  const [picked, setPicked] = useState<string | null>(null), paper = useRef<HTMLDivElement>(null), [top, setTop] = useState(0), mark = o.marks.find((m) => m.id === picked);
  const anns = [...o.marks.flatMap((m): Annotation[] => (m.kind ? [{ kind: m.kind, code: undefined }] : m.codes.map((code) => ({ kind: 'code' as const, code }))).map(({ kind, code }, i) => ({ id: `${m.id}|${i}`, taskId: '', target: 'answer', start: m.start, end: m.end, quote: m.quote, kind, code, visibility: 'private', replies: m.why ? [{ by: 'teacher', name: 'You', text: m.why, at: 0, teacher: true }] : [] }))), ...others];
  const pick = (id: string) => {
    if (others.some((n) => n.id === id)) return;
    const at = (document.activeElement as HTMLElement | null)?.closest('.am-code')?.getBoundingClientRect(), box = paper.current?.getBoundingClientRect();
    if (at && box) setTop(at.bottom - box.top + 8);
    setPicked(id.split('|')[0]);
  };
  const put = (id: string, p: Partial<MyMark>) => change({ marks: o.marks.map((m) => (m.id === id ? { ...m, ...p } : m)) }), latest = useRef({ marks: o.marks, change });
  latest.current = { marks: o.marks, change };
  // Its Undo is for this text only.
  useEffect(() => leaveUndo, []);
  const off = (id: string) => {
    setPicked(null);
    const sent = others.find((n) => n.id === id), one = o.marks.find((m) => m.id === id.split('|')[0]);
    if (sent) return removeMark(classId, sent);
    if (!one) return;
    change({ marks: o.marks.filter((m) => m !== one) });
    showUndo(`Deleted the ${one.kind ?? 'mark'}.`, () => { const { marks, change } = latest.current; change({ marks: [...marks.filter((m) => m.id !== one.id), one].sort((x, y) => x.start - y.start) }); }, true);
  };
  const short = shortNote(d.task), whole = guide ? shortMark(guide, o.crit) : '';
  return (
    <div className="chw">
      <section className="chw-left" aria-label={`${t.name}’s text`}>
        <div className="wfr-task"><small>{t.name}</small><br /><b>{title}</b>{node.prompt && <p>{node.prompt}</p>}{node.minWords > 0 && <small>Write at least {node.minWords} words.</small>}</div>
        <div className="wfr" ref={paper}>
          <AnswerMarkup text={t.text} anns={anns} codes={codes} editable of={`${t.id}:read`} onPick={pick} onRemove={off}
            onAdd={(a) => { const id = 'n' + Date.now(); change({ marks: [...o.marks, { id, start: a.start, end: a.end, quote: a.quote, codes: a.kind === 'code' && a.code ? [a.code] : [], fix: '', why: a.comment ?? '', ...(a.kind === 'comment' || a.kind === 'highlight' ? { kind: a.kind } : {}) }].sort((x, y) => x.start - y.start) }); }} />
          {mark && <div className="wfr-mark" role="dialog" aria-label={`The mark on “${mark.quote}”`} style={{ top }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setPicked(null); } }}>
            <p>{mark.quote}{mark.fix && ` › ${mark.fix}`}</p>
            {!mark.kind && <div className="wfr-codes" role="group" aria-label="Code">{codes.map((x) => <button key={x.code} type="button" title={x.meaning} aria-label={x.meaning} aria-pressed={mark.codes.includes(x.code)} onClick={() => { const next = mark.codes.includes(x.code) ? mark.codes.filter((y) => y !== x.code) : [...mark.codes, x.code]; if (next.length) put(mark.id, { codes: next }); }}>{x.code}</button>)}</div>}
            <CheckText hint={mark.fix ? `${first} doesn’t see the correction.` : undefined} label={`Comment for ${first}`} rows={1} max={400} value={mark.why} onChange={(why) => put(mark.id, { why })} />
            <footer><button type="button" className="btn small-btn" onClick={() => off(mark.id)}>Remove the mark</button><button type="button" className="btn small-btn primary" autoFocus onClick={() => setPicked(null)}>Done</button></footer>
          </div>}
        </div>
      </section>
      <div className="chw-side">
        <TaskList task={d.task} />
        {guide && <section className="mkc">
          <p className="mkc-head"><b>{whole ? (guide.scale === 'bands' ? `Band ${whole}` : whole) : 'No whole mark yet'}</b><span>{guide.name}. {t.check ? 'The mark is our estimate. You decide.' : 'Choose a mark for each criterion.'}</span></p>
          {short && <p className="mkc-note">{short}</p>}
          <CriteriaFields guide={guide} first={d.first ?? {}} value={o.crit} why={d.why} proof={d.proof} onChange={(name, m) => change({ crit: { ...edit.crit, [name]: m } })} />
        </section>}
        <section className="chw-to">
          <h2>To {t.uids.length > 1 ? t.name : first}</h2>
          {t.uids.length > 1 && <p>{t.who} get the same feedback.</p>}
          {t.check ? <p>{isMarked(t.mark) ? 'You’ve sent this feedback. You can still change it and send it again.' : 'This is a first draft from AI. Change anything you like. Your learner only sees the feedback when you press Send.'}</p>
            : <><p>Write your own feedback, or start from a first draft.</p><AiButton type="button" className="btn" disabled={busy} onClick={onAsk}>{busy ? 'Reading…' : 'Get a first draft'}</AiButton>{error && <p role="alert">{error}</p>}</>}
          <CheckText label="What went well" value={o.well} onChange={(well) => change({ well })} />
          <CheckText label="Try this next" value={o.next} onChange={(next) => change({ next })} />
          <CheckText label="The task" rows={1} max={300} value={o.tip} onChange={(tip) => change({ tip })} hint="You can leave this box empty." />
          {unsaved && <p role="alert">We couldn’t save your changes. They’re still here, and they’ll be included when you send the feedback.</p>}
        </section>
        {(d.forTeacher || o.rest.length > 0) && <section className="chw-you">
          <h2>For you</h2><p>{first} never sees this.</p>
          {d.forTeacher && <p>{d.forTeacher}</p>}
          {o.rest.length > 0 && <><h3>Noticed but not sent: {o.rest.length}</h3><ul>{o.rest.map((r) => <li key={r.start}><span>“{r.quote}” › {r.fix}</span><button type="button" className="btn link small" onClick={() => change({ rest: o.rest.filter((x) => x !== r), marks: [...o.marks, { id: 'r' + r.start, start: r.start, end: r.end, quote: r.quote, codes: r.code ? [r.code] : [], fix: r.fix, why: r.why || (r.code ? '' : `Better: ${r.fix}`), ...(r.code ? {} : { kind: 'comment' as const }) }].sort((x, y) => x.start - y.start) })}>Mark it too</button></li>)}</ul></>}
        </section>}
      </div>
    </div>
  );
}
