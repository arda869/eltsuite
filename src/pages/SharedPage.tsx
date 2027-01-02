import { rightSay } from '../lib/rightSay';
import { PictureCredits } from '../components/PictureCredits';
import { creditedIn } from '../lib/pictureCredits';
import { CantOpen } from '../components/CantOpen';
import { PageFrame } from '../components/PageFrame';
import { classLine } from '../components/ClassPick';
import { DestinationPicker } from '../components/WorkWindows';
import { Window } from '../components/Window';
import { copySharedMaterial } from '../lib/copySharedMaterial';
import { copying as inPanel, NOT_COPIED, setJob } from '../lib/fileJobs';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { isLearnerEmail } from '../lib/learners';
import { allTeacherClasses, canEdit } from '../lib/coteach';
import type { ClassDoc } from '../lib/classes';
import { acceptColleague, copyLessonInto, copyTasksInto, readColleagueLink, readShare, nameInLink, rememberShare, shareTasks, type Share, type SharedTask } from '../lib/sharing';
import { addTask, tasksCol } from '../lib/tasks';
import { newCollab } from '../editor/CollabNode';
import { copyState } from '../collab/provider';
import { newId } from '../lib/tasks';
import { TopBar } from '../components/TopBar';
import { PhoneFoot, usePhone } from '../components/phone';
import { Loader } from '../components/Loader';
import { UiIcon } from '../components/UiIcon';
import { Avatar } from '../components/avatars';
import { InstrView } from '../editor/InstrEditor';
import './shared-page.css';
import { TaskRenderer } from '../components/TaskRenderer';
import { CollabDoc } from '../collab/CollabDoc';
import { MediaPlayer } from '../media/Player';
import { useImageSrc } from '../lib/imageSrc';
import { keyWithSame } from '../lib/keptPlaces';
import { questionIds, scoreTask, type AnswerKey } from '../lib/questions';
import type { Responses } from '../lib/tasks';

// A lesson, task, shared document or piece of media a colleague shared: read-only, with
// "Make my own copy". Opening a link signs you in first, then comes back here.

import { AFTER_SIGN_IN } from '../lib/afterSignIn';
import { useSignUpOpen } from '../lib/signup';
import { AskForInvitation } from '../public/AskInvitation';
import { afterCheck, buzz } from '../lib/buzz';
export { AFTER_SIGN_IN };

function SignInFirst({ what, from }: { what: string; /** An invitation from a colleague: their name, or '' when the link doesn’t say. */ from?: string }) {
  const navigate = useNavigate();
  // While sign-up is closed, a colleague without an account needs their invitation.
  const open = useSignUpOpen();
  const go = (to: string) => {
    try {
      sessionStorage.setItem(AFTER_SIGN_IN, window.location.pathname);
    } catch {
      /* fine */
    }
    navigate(to);
  };
  return (
    <div className="sp-empty">
      <UiIcon name={from === undefined ? 'lock' : 'groups'} size={26} />
      <h1 className="page-title">{from === undefined ? `Sign in to open ${what}` : `${from || 'A teacher'} invites you to be colleagues`}</h1>
      {from !== undefined && <p>Colleagues on ELT Suite can share lessons and files, and write to each other.</p>}
      {from === undefined && <p>This link is for teachers. If you’re a learner, ask your teacher for the learners’ link, or <Link to="/join">join your class</Link>.</p>}
      <p className="hint">Sign in and you’ll come straight back here{from === undefined ? '' : ' to accept'}.{open ? ' No account yet? You can make a free one on the next page.' : ''}</p>
      <span className="sp-ways">
        <button type="button" className="btn primary" onClick={() => go('/signin')}>Sign in</button>
        {!open && <button type="button" className="btn" onClick={() => go('/signin?invite')}>I have an invitation</button>}
      </span>
      {from !== undefined && !open && <p className="hint">No account yet? Teachers join by invitation for now. If your organisation uses ELT Suite, ask its admins for an invitation. If not, <AskForInvitation>ask us for one</AskForInvitation>. Then open this link again.</p>}
    </div>
  );
}

function Shell({ title = 'Shared with you', children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="shell">
      <TopBar title={title} />
      <PageFrame kind="read"><div className="sp">{children}</div></PageFrame>
    </div>
  );
}

/** A learner who opens a teacher's link. */
const ForTeachers = () => (
  <CantOpen account title="This link is for teachers" actions={<Link className="btn primary" to="/">Go to my class</Link>}>
    You can’t open the link as a learner. Ask your teacher for the learners’ link.
  </CantOpen>
);

export function SharedPage() {
  const { id = '' } = useParams(), phone = usePhone();
  const { user, ready } = useAuth();
  const [sh, setSh] = useState<Share | 'denied' | null | undefined>(undefined);
  const [tasks, setTasks] = useState<SharedTask[]>([]);
  const [cur, setCur] = useState(0);
  // “Make a copy” in Shared opens the page with the window that asks where.
  const [copying, setCopying] = useState(() => new URLSearchParams(location.search).has('copy'));
  const teacher = !!user && !user.isAnonymous && !isLearnerEmail(user.email);
  useEffect(() => {
    if (!teacher) return;
    readShare(id).then((s) => {
      setSh(s);
      if (s && s !== 'denied') {
        if (s.owner !== user!.uid) rememberShare(user!.uid, s);
        if (s.kind === 'lesson' || s.kind === 'task') shareTasks(id).then(setTasks, () => setTasks([]));
      }
    });
  }, [id, teacher]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ready) return <Loader label="Opening" />;
  if (user && !teacher) return <ForTeachers />;
  if (!teacher) return <Shell>{<SignInFirst what="something a colleague shared" />}</Shell>;
  if (sh === undefined) return <Shell>{<Loader label="Opening the shared file" />}</Shell>;
  if (sh === null || sh === 'denied')
    return (
      <CantOpen account={sh === 'denied'} title={sh === null ? 'This is no longer shared' : 'This isn’t shared with you'}
        actions={<Link className="btn primary" to="/my-files?show=shared">See what’s shared with you</Link>}>
        {sh === null ? 'The teacher has stopped sharing this page. If you made a copy, it’s still yours.' : 'Ask the teacher who sent the link to share it with you.'}
      </CantOpen>
    );
  const mine = sh.owner === user!.uid;
  const first = sh.ownerName.split(' ')[0];
  const copy = <button type="button" className="btn primary" onClick={() => setCopying(true)}>Make a copy</button>;
  return (
    <div className="shell wide classes-shell shv">
      <TopBar file app={sh.kind === 'doc' ? 'collab' : sh.kind === 'media' ? 'files' : 'lessons'} title={sh.title} path={[{ label: 'My Files', to: '/my-files' }, { label: 'Shared with me', to: '/my-files?show=shared' }]}>
        {!phone && <span className="lf-topbar-actions">{copy}</span>}
      </TopBar>
      <SharedContent sh={sh} tasks={tasks} cur={cur} setCur={setCur} side={
        <section className="shv-from">
          <Avatar k={sh.owner} name={sh.ownerName} size={40} />
          <div>
            <strong>{mine ? 'You shared this' : `${sh.ownerName} shared this`}</strong>
            <span>{sharedOn(sh)}</span>
          </div>
          <p>{mine ? 'This is what your colleagues see.' : `You can look round and try everything here. To ${sh.kind === 'media' ? 'use the file' : 'teach or edit'}, make a copy. ${first}’s original stays as it is.`}</p>
        </section>
      } />
      {phone && <PhoneFoot label="What you can do with it">{copy}</PhoneFoot>}
      {copying && <CopyOut sh={sh} tasks={tasks} onClose={() => setCopying(false)} />}
    </div>
  );
}

const sharedOn = (sh: Share) => new Date(sh.updated ?? sh.at ?? Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// What was shared, on its page or in a window over a chat: the lesson as a lesson looks, a document as a
// document looks. The tasks work as they do for learners: spin the wheel, fill the gaps, then check.
function SharedContent({ sh, tasks, cur, setCur, side }: { sh: Share; tasks: SharedTask[]; cur: number; setCur: (i: number) => void; side?: React.ReactNode }) {
  const { user } = useAuth();
  const shown = tasks.filter((t) => t.data.kind !== 'section');
  const t = shown[cur];
  if (sh.kind === 'doc')
    return (
      <div className="lesson-layout shv-page">
        <div className="center-col shv-doc">
          {sh.src.docKind === 'slides' ? <p className="hint">Slides are no longer part of ELT Suite.</p>
            : sh.src.docKey && user && <CollabDoc docKey={sh.src.docKey} title={sh.title} modes={['view']} me={{ uid: user.uid, name: user.displayName || 'Teacher' }} classId="" display="inline" canDownload onlyShown />}
        </div>
        {side && <aside className="shv-side">{side}</aside>}
      </div>
    );
  if (sh.kind === 'media')
    return (
      <div className="lesson-layout shv-page">
        <div className="center-col"><SharedMedia sh={sh} /></div>
        {side && <aside className="shv-side">{side}</aside>}
      </div>
    );
  return (
    <div className="lesson-layout shv-page">
      {sh.kind === 'lesson' && (
        <nav className="task-list" aria-label="Tasks">
          {tasks.map((x) => {
            if (x.data.kind === 'section') return <span key={x.id} className="section-label">{String(x.data.title || '')}</span>;
            const i = shown.indexOf(x);
            return (
              <div key={x.id} className={'task-row' + (i === cur ? ' on' : '')}>
                <button type="button" className="task-pick" aria-current={i === cur ? 'step' : undefined} onClick={() => setCur(i)}>
                  <span className="n">{i + 1}</span>
                  <span>{String(x.data.title || 'Untitled task')}</span>
                </button>
              </div>
            );
          })}
        </nav>
      )}
      <div className="center-col">
        <main className="task-frame" data-activity-number={cur + 1}>
          {t ? <PlayTask key={t.id} t={t} space={'share:' + sh.id} all={cur === shown.length - 1 ? shown : undefined} /> : <div className="frame-inner"><Loader label="Opening the tasks" /></div>}
        </main>
      </div>
      {(side || t?.notes?.text) && (
        <aside className="shv-side">
          {side}
          {t?.notes?.text && (
            <section className="shv-notes">
              <h2>Notes for this task</h2>
              <p>{String(t.notes.text)}</p>
            </section>
          )}
        </aside>
      )}
    </div>
  );
}

// One task to try: answer it like a learner, check, try again. Nothing is saved.
// all: on the last task, every task shared, for the credits of their pictures.
function PlayTask({ t, space, all }: { t: SharedTask; space: string; all?: SharedTask[] }) {
  const [responses, setResponses] = useState<Responses>({});
  const [checked, setChecked] = useState<AnswerKey | null>(null);
  const qs = questionIds(t.data.content ?? null);
  const key = keyWithSame(t.data.content, (t.key ?? {}) as AnswerKey);
  const score = checked ? scoreTask(qs, key, responses) : null;
  return (
    <div className="frame-inner">
      <div className="frame-head">
        <h1 className="task-title">{String(t.data.title || 'Untitled task')}</h1>
        <InstrView classId={space} doc={t.data.instrDoc} text={String(t.data.instructions ?? '')} />
      </div>
      <div className="frame-body">
        <div className="doc">
          <TaskRenderer content={t.data.content ?? null} responses={responses} onChange={(id, r) => !checked && setResponses((x) => ({ ...x, [id]: r }))} results={checked} classId={space} />
        </div>
        {all && <PictureCredits contents={creditedIn(all.map((x) => x.data))} />}
      </div>
      {qs.length > 0 && (
        <div className="shv-foot">
          {checked ? (
            <>
              <strong>{score!.total ? rightSay(score!.score, score!.total) : 'Done'}</strong>
              <button type="button" className="btn" onClick={() => (setChecked(null), setResponses({}))}>Try again</button>
            </>
          ) : (
            <>
              <span>{Object.keys(responses).length ? 'Only you see your answers.' : 'Answer as a learner. Only you see your answers.'}</span>
              <button type="button" className="btn" disabled={!Object.keys(responses).length} onClick={() => { const got = scoreTask(qs, key, responses); buzz(afterCheck(got)!); setChecked(key); }}>Check answers</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// A shared lesson or task in a window over the chat, to try out without leaving the messages.
export function SharedWindow({ id, onClose }: { id: string; onClose: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [sh, setSh] = useState<Share | 'denied' | null | undefined>(undefined);
  const [tasks, setTasks] = useState<SharedTask[]>([]);
  const [cur, setCur] = useState(0);
  const [copying, setCopying] = useState(false);
  useEffect(() => {
    readShare(id).then((s) => {
      setSh(s);
      if (s && s !== 'denied') {
        if (user && s.owner !== user.uid) rememberShare(user.uid, s);
        if (s.kind === 'lesson' || s.kind === 'task') shareTasks(id).then(setTasks, () => setTasks([]));
      }
    });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Window title={sh && sh !== 'denied' ? sh.title : 'Shared with you'} label="Shared with you" size="xl" steady className="sp-window" onClose={onClose} contained
      sub={sh && sh !== 'denied' ? `Shared by ${sh.owner === user?.uid ? 'you' : sh.ownerName}` : undefined}
      headActions={<button type="button" className="btn link small" onClick={() => navigate(`/s/${id}`)}>Open as a page</button>}
      actions={sh && sh !== 'denied' ? <><button type="button" className="btn" onClick={onClose}>Close</button><button type="button" className="btn primary" onClick={() => setCopying(true)}>Make a copy</button></> : undefined}
    >
        <div className="sp sp-in-window">
          {sh === undefined ? (
            <Loader label="Opening the shared file" />
          ) : sh === null || sh === 'denied' ? (
            <CantOpen part title={sh === null ? 'This is no longer shared' : 'This isn’t shared with you'}>{sh === null ? 'The teacher who shared it has stopped sharing it.' : 'Ask the teacher who sent it to share it with you.'}</CantOpen>
          ) : (
            <SharedContent sh={sh} tasks={tasks} cur={cur} setCur={setCur} />
          )}
        </div>
        {copying && sh && sh !== 'denied' && <CopyOut sh={sh} tasks={tasks} onClose={() => setCopying(false)} />}
    </Window>
  );
}

function SharedMedia({ sh }: { sh: Share }) {
  const a = sh.archive ?? {};
  const space = 'share:' + sh.id;
  const img = useImageSrc(a.home ? space : '', a.home ? 'media:' + a.home.mediaId : a.link ?? '');
  if (a.kind === 'image') return <div className="sp-media">{img ? <img src={img} alt="" /> : <span className="pic-wait" />}</div>;
  if (a.home) return <div className="sp-media wide"><MediaPlayer classId={space} mediaId={a.home.mediaId} title={a.name} /></div>;
  return (
    <div className="sp-media">
      <a href={a.link} target="_blank" rel="noreferrer">
        {a.link}
      </a>
    </div>
  );
}

// Where my copy goes: a class (for a lesson), a lesson (for a task or a document), or my archive.
function CopyOut({ sh, tasks, onClose }: { sh: Share; tasks: SharedTask[]; onClose: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  const [toClass, setToClass] = useState('');
  const [destination,setDestination] = useState<'files'|'class'>(sh.kind === 'media' ? 'files' : 'class');
  const [stage,setStage] = useState<'class'|'lesson'>('class');
  const [lessons, setLessons] = useState<{ id: string; title: string }[]>([]);
  const [toItem, setToItem] = useState('');
  const needLesson = sh.kind === 'task' || sh.kind === 'doc';
  useEffect(() => {
    if (!user || sh.kind === 'media') return;
    allTeacherClasses(user.uid).then((all) => {
      const list = all.filter((c) => c.status === 'active' && canEdit(c, user.uid)).sort((a, b) => a.name.localeCompare(b.name));
      setClasses(list);
      setToClass(list[0]?.id ?? '');
    });
  }, [user, sh.kind]);
  useEffect(() => {
    if (!needLesson || !toClass) return;
    getDocs(collection(db, 'classes', toClass, 'items')).then((s) => {
      const list = s.docs.map((d) => ({ id: d.id, title: String(d.data().title ?? 'Untitled'), order: Number(d.data().order ?? 0) })).sort((a, b) => a.order - b.order);
      setLessons(list);
      setToItem(list[0]?.id ?? '');
    });
  }, [needLesson, toClass]);
  // Makes the copy where it was asked for, and gives the address it opens at.
  async function make(at: (part: number) => void): Promise<string> {
      // Copy can be pressed before the tasks have been read: they are read first, so a copy is never an empty lesson.
      const all = tasks.length || sh.kind === 'media' || sh.kind === 'doc' ? tasks : await shareTasks(sh.id);
      if (destination !== 'class') return copySharedMaterial(sh, all, { uid: user!.uid, name: user!.displayName || 'Teacher' }, at);
      if (sh.kind === 'lesson') return `/class/${toClass}/lesson/${await copyLessonInto(sh, all, toClass, at)}`;
      if (sh.kind === 'task') return `/class/${toClass}/lesson/${toItem}?task=${await copyTasksInto(sh, all, toClass, toItem, at)}`;
      if (sh.kind === 'doc' && sh.src.docKey) {
        // A new task with a shared document that begins as a copy of this one.
        const key = newId();
        await Promise.all([copyState(sh.src.docKey, key), copyState(`${sh.src.docKey}~t`, `${key}~t`).catch(() => false)]);
        const block = newCollab();
        const ex = await getDocs(tasksCol(toClass, toItem));
        const order = ex.docs.reduce((m, d) => Math.max(m, Number(d.data().order ?? 0)), -1) + 1;
        const id = await addTask(toClass, toItem, order, 'task', { title: sh.title, instructions: '', content: { type: 'doc', content: [{ ...block, attrs: { ...block.attrs, docKey: key, kind: sh.src.docKind ?? 'doc', title: sh.title, scope: 'class' } }, { type: 'paragraph' }] } });
        return `/class/${toClass}/lesson/${toItem}?task=${id}`;
      }
      throw new Error('You can’t make a copy there.');
  }
  // The window closes at once, and the copy goes on in the panel at the bottom right. Open there leads to it.
  function go() {
    if (!user) return;
    const name = classes.find((c) => c.id === toClass)?.name ?? 'your class', lesson = lessons.find((l) => l.id === toItem)?.title ?? 'the lesson';
    const says = destination !== 'class' ? 'In My Files' : sh.kind === 'lesson' ? `In ${name}, hidden from learners until you show it` : `In “${lesson}”`;
    void inPanel(sh.title, make, (to, job) => setJob(job, { says, open: () => navigate(to) }), NOT_COPIED);
    onClose();
  }
  return (
    <Window title="Make a copy" label="Make a copy" onClose={onClose} size="md" steady className="wn-dest"
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={destination === 'class' && (!toClass || (needLesson && !toItem))} onClick={go}>Copy</button>
      </>}>
        <span className="hint">Your copy is yours to change. It includes copies of any shared documents.</span>
        <div className="library-task-list" role="group" aria-label="Copy destination"><button type="button" className="library-task-row" aria-pressed={destination === 'files'} onClick={() => setDestination('files')}><UiIcon name="folder" size={24}/><span><strong>My Files</strong><small>{sh.kind === 'media' ? 'Save the media to My Files.' : sh.kind === 'doc' ? 'You can edit this document and share it yourself.' : 'A lesson file to keep, edit and use in any class.'}</small></span><span aria-hidden="true">{destination === 'files' && <UiIcon name="check" size={16} />}</span></button>{sh.kind !== 'media' && <button type="button" className="library-task-row" aria-pressed={destination === 'class'} onClick={() => setDestination('class')}><UiIcon name="groups" size={24}/><span><strong>A class</strong><small>{sh.kind === 'lesson' ? 'Copy into a class. Learners can’t see the lesson until you show it.' : 'Add to a lesson in one of your classes.'}</small></span><span aria-hidden="true">{destination === 'class' && <UiIcon name="check" size={16} />}</span></button>}</div>
        {destination === 'class' && <DestinationPicker opens={stage === 'class' && needLesson} label={stage === 'class' ? 'Classes' : 'Lessons'} items={stage === 'class' ? classes.map(item => ({id:item.id,label:item.name,detail:classLine(item),cls:item})) : lessons.map(item => ({id:item.id,label:item.title,icon:'lessonDevices'}))} selected={stage === 'class' ? toClass : toItem} onSelect={id => {if(stage === 'class'){setToClass(id);if(needLesson)setStage('lesson');}else setToItem(id);}} breadcrumbs={stage === 'class' ? 'Your classes' : classes.find(item => item.id === toClass)?.name} onBack={stage === 'lesson' ? () => setStage('class') : undefined} empty={stage === 'class' ? 'Make a class first, or choose My Files.' : 'No lessons in this class yet.'}/>}
        <div className="destination-summary"><strong>{sh.title}</strong><br/>Copy to {destination === 'files' ? 'My Files' : `${classes.find(item => item.id === toClass)?.name || 'a class'}${needLesson ? ' / ' + (lessons.find(item => item.id === toItem)?.title || 'a lesson') : ''}`}. The original stays unchanged.</div>
    </Window>
  );
}

// /colleague/<token>: connect with the teacher who sent the link.
export function ColleagueJoin() {
  const { token = '' } = useParams();
  const { user, ready } = useAuth();
  const [from, setFrom] = useState<{ name: string; email?: string; from: string } | null | undefined>(undefined);
  const [state, setState] = useState<'' | 'busy' | 'done' | 'self' | 'org' | 'error'>('');
  const teacher = !!user && !user.isAnonymous && !isLearnerEmail(user.email);
  useEffect(() => {
    if (teacher) readColleagueLink(token).then(setFrom, () => setFrom(null));
  }, [token, teacher]);
  if (!ready) return <Loader label="Opening" />;
  if (user && !teacher) return <ForTeachers />;
  if (!teacher) return <Shell title="Invitation">{<SignInFirst what="this invitation" from={nameInLink(window.location.hash)} />}</Shell>;
  if (from === undefined) return <Shell title="Invitation">{<Loader label="Opening the invitation" />}</Shell>;
  if (from === null) return <CantOpen title="This invitation has ended" actions={<Link className="btn primary" to="/people">Go to People</Link>}>Ask your colleague for a new link.</CantOpen>;
  const accept = async () => {
    setState('busy');
    try {
      await acceptColleague(token, { uid: user!.uid, name: user!.displayName || 'A colleague', email: user!.email ?? '' });
      setState('done');
    } catch (e) {
      setState((e as Error).message === 'self' ? 'self' : (e as Error).message === 'org' ? 'org' : 'error');
    }
  };
  return (
    <Shell title="Invitation">
      <div className="sp-empty">
        <span className="sp-av">{from.name.trim().slice(0, 1).toUpperCase()}</span>
        {state === 'done' ? (
          <>
            <h1 className="page-title">You and {from.name.split(' ')[0]} are now colleagues</h1>
            <p className="hint">You can share lessons, tasks, documents and media with each other. You’ll find what they share in My Files, under Shared with me.</p>
            <Link className="btn primary" to="/people?show=colleagues">
              See my colleagues
            </Link>
          </>
        ) : (
          <>
            <h1 className="page-title">{from.name} invites you to be colleagues</h1>
            <p className="hint">Colleagues can share view-only copies of lessons, tasks, documents and media with each other. Nothing is shared until one of you chooses to share it.</p>
            {state === 'org' && <span className="error">Your organisation or theirs only allows colleagues from inside the organisation, so you can’t add each other.</span>}
            {state === 'error' && <span className="error">We couldn’t add you as colleagues. The link may have expired. Ask for a new one.</span>}
            <span style={{ display: 'flex', gap: 8 }}>
              <Link className="btn" to="/">
                Not now
              </Link>
              <button type="button" className="btn primary" disabled={state === 'busy'} onClick={accept}>
                {state === 'busy' ? 'Connecting…' : 'Accept'}
              </button>
            </span>
          </>
        )}
      </div>
    </Shell>
  );
}
