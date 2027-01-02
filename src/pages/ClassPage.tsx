import { siteOrigin } from '../lib/site';
import { linkRows } from '../lib/shareLink';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { fetchLessonPage, fetchNextPage } from '../lib/fetchAhead';
import { PageFrame } from '../components/PageFrame';
import { tr, useClassTerms } from '../lib/terms';
import { ask } from '../lib/ask';
import { useAppOn } from '../lib/admin';
import { messageClass } from '../lib/messageClass';
import { messageRules } from '../lib/classRules';
import { useMyClassChats } from '../messages/classChat/useClassChats';
import { ClassComing } from '../components/ClassComing';
import { Loader } from '../components/Loader';
import { sendKeptMarks } from '../lib/giveMarks';
import { sendKeptNotes } from '../lib/giveNotes';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useNavigationType, useParams, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { DELETE_AFTER_DAYS, restoreClass } from '../lib/deletion';
import { ClassInvite } from '../components/ClassInvite';
import { coverOver, endedCover } from '../lib/cover';
import { canEdit, emailKey, keepsClass, roleIn } from '../lib/coteach';
import { updateClass, type ClassDoc, type Item, type Topic } from '../lib/classes';
import { keepClassLangs } from '../lib/langs';
import type { Learner, MovedLearner } from '../lib/learners';
import { theme } from '../lib/themes';
import { TopBar } from '../components/TopBar';
import { LessonsTab } from '../components/LessonsTab';
import { MoreButton } from '../components/MoreButton';
import type { MenuItem } from '../components/ContextMenu';
import { InviteLearnersWindow } from '../components/InviteLearners';
import { joinClassVideo } from '../components/VideoCall';
import { noVideoUntil, startsAgain, VIDEO_USED } from '../lib/videoStop';
import { useOpenCall } from '../lib/calls';
import { usePhone } from '../lib/useMedia';
import { glide } from '../lib/touch';
import { useBackCloses } from '../lib/backStep';
import type { Inside } from '../components/PhoneClass';
import { UiIcon } from '../components/UiIcon';
import { DeletedLessons } from '../components/DeletedLessons';
import { DeleteClassDialog } from '../components/DeleteClassDialog';
import { useClassmates } from '../lib/learners';
import { LearnersTab } from '../components/LearnersTab';
import { ClassSettingsDialog } from '../components/ClassSettingsDialog';
import { DiscussionBoard } from '../components/Discussion';
import { Reports } from '../components/Reports';
import { ClassRecordings } from '../components/Recordings';
import { rememberPlace } from '../lib/phoneWay';
import { keepPlace, keepTab, lessonsInOrder } from '../notebook/lessons';
import { useAuth } from '../lib/auth';
import { ProblemButton } from '../components/ProblemWindow';
import { ClassMissing } from '../components/ClassMissing';
import { JoinProjector } from '../components/JoinProjector';
import { later } from '../components/later';
const AnnounceDialog = later(() => import('../components/AnnounceDialog').then((m) => m.AnnounceDialog));

// The notebook's editor is large: it loads when its tab opens.
const ClassNotebook = lazy(() => import('../notebook/ClassNotebook').then((m) => ({ default: m.ClassNotebook })));

type Tab = 'lessons' | 'learners' | 'notebook' | 'reports' | 'discussion';

// How many rows each list had when it last came whole, by who was looking. The database keeps a copy of them on the device,
// but can't say whether that copy is the whole list: when it has as many, it is, and a class opened again shows at once.
const wholeAt = new Map<string, number>();
function useCollection<T>(path: string[], ready: boolean) {
  const key = path.join('/');
  const [state, setState] = useState<{ key: string; rows: T[]; loaded: boolean; error: boolean }>(() => { const rows = ready ? lastKnown<T[]>(`rows ${key}`) : undefined; return { key, rows: rows ?? [], loaded: !!rows, error: false }; });
  useEffect(() => {
    if (!ready) return;
    return onSnapshot(
      collection(db, key),
      { includeMetadataChanges: true },
      (s) => {
        const mine = `${auth.currentUser?.uid ?? ''} ${key}`;
        if (!s.metadata.fromCache) wholeAt.set(mine, s.size);
        const rows = s.docs.map((d) => ({ id: d.id, ...d.data() }) as T), whole = !s.metadata.fromCache || !navigator.onLine || wholeAt.get(mine) === s.size;
        // Kept for the next time this class opens. Never the learners' PINs.
        if (whole && path.at(-1) !== 'secrets') keepKnown(`rows ${key}`, rows);
        setState((was) => ({ key, rows, loaded: whole || (was.key === key && was.loaded), error: false }));
      },
      (e) => { console.error(key, e); keepKnown(`rows ${key}`, undefined); setState((current) => ({ key, rows: current.key === key ? current.rows : [], loaded: false, error: true })); },
    );
  }, [key, ready]);
  return state.key === key ? state : { key, rows: [] as T[], loaded: false, error: false };
}

// Opened from the list on a phone, the class is known already: its name and its tabs are there at once.
const fromList = (id: string) => (document.documentElement.hasAttribute('data-phone') ? ['own', 'shared'].flatMap((of) => lastKnown<ClassDoc[]>(`classes ${of} ${auth.currentUser?.uid ?? ''}`) ?? []).find((c) => c.id === id) : undefined);

// On a phone the part a tab opens fades in where it stands.
function TabArrives({ tab }: { tab: string }) {
  const here = useRef<HTMLSpanElement>(null), was = useRef(tab);
  useLayoutEffect(() => {
    if (was.current === tab) return;
    was.current = tab;
    for (let el = here.current?.nextElementSibling; el; el = el.nextElementSibling) glide(el as HTMLElement, { from: { opacity: 0 }, to: { opacity: 1 } });
  }, [tab]);
  return <span ref={here} hidden />;
}

const tabIn = (at: URLSearchParams): Tab => { const t = at.get('tab'); return t === 'notebook' ? 'notebook' : t === 'discussion' || at.get('thread') ? 'discussion' : t === 'reports' ? 'reports' : t === 'portfolio' || t === 'learners' || at.get('learner') ? 'learners' : 'lessons'; };

export function ClassPage() {
  const { classId = '' } = useParams();
  useClassTerms(classId);
  useEffect(() => fetchNextPage(fetchLessonPage), []);
  const navigate = useNavigate();
  const [c, setC] = useState<ClassDoc | null | undefined>(() => lastKnown<ClassDoc>(`class ${classId}`) ?? fromList(classId));
  const roster = useClassmates(c?.classCode ?? undefined);
  const [params] = useSearchParams();
  const wanted = params.get('tab');
  // Portfolios live on each learner's page now: an old link to them opens the learners, and the
  // learner chosen opens at their portfolio.
  const [portfolio, setPortfolio] = useState(wanted === 'portfolio');
  const [tab, setTab] = useState<Tab>(() => tabIn(params));
  // Open the Learners tab with the names box ready (the Get started list, an empty class).
  // Search can open a notebook page of the class that is open already.
  const visit = useLocation().key;
  useEffect(() => { if (wanted === 'notebook') setTab('notebook'); }, [visit, wanted]);
  // Marks given without a connection, in a page closed since, go in now.
  useEffect(() => { void sendKeptMarks(); void sendKeptNotes(); }, []);
  const [addNow, setAddNow] = useState(params.get('add') === '1');
  const [learnerOpen, setLearnerOpen] = useState(params.get('learner') ?? '');
  const [thread, setThread] = useState<string | null>(params.get('thread'));
  const { user, profile } = useAuth();
  const [resultsItem, setResultsItem] = useState<Item | null>(null);
  const [inviting, setInviting] = useState(params.get('invite') === '1');
  const phone = usePhone();
  // On a phone a learner, one lesson's results and the like open over the tabs, with the arrow (and the phone's Back) to close them.
  const [inside, setInside] = useState<Inside | null>(null);
  const over: Inside | null = !phone ? null : tab === 'discussion' && thread ? { title: 'Discussion', under: 'Discussion', close: () => setThread(null) } : inside;
  const [cameFrom, setCameFrom] = useState<'learners' | 'reports'>('learners');
  // Classes, along the bottom, opens this tab again on this visit.
  const uid = useAuth().user?.uid ?? '', { search } = useLocation();
  useEffect(() => { if (phone) rememberPlace(uid, 'classes', `/class/${classId}${tab === 'lessons' ? '' : `?tab=${tab}`}`); }, [phone, uid, classId, tab, search]);
  // A phone's Back: a discussion to the list, another tab to the first one, then out of the class.
  useBackCloses(phone && tab !== 'lessons', () => setTab('lessons'));
  useBackCloses(!!over, () => over?.close());
  useEffect(() => { if (over) document.querySelector('.page-frame')?.scrollTo(0, 0), window.scrollTo(0, 0); }, [over?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  const call = useOpenCall();
  const [settings, setSettings] = useState(false);
  useMyClassChats(user?.uid, c && c.status === 'active' && !c.session && messageRules(c).chat ? c.id : undefined);
  const [deleting, setDeleting] = useState(false);
  const [announcing, setAnnouncing] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const [projectQr, setProjectQr] = useState(false);

  // The class, tried again a few times before giving up: right after signing in, or when the
  // connection drops, the first read can fail even though the class is there.
  const [why, setWhy] = useState<{ code: string; attempt: number }>({ code: '', attempt: 0 });
  const kept = useRef(false), how = useNavigationType(), opened = useRef(visit), [step, setStep] = useState(''), stepped = useRef('');
  // The browser's Back and Forward, on a computer: what was open at that step.
  useEffect(() => {
    if (phone || how !== 'POP' || opened.current === visit) return;
    const at = new URLSearchParams(window.location.search);
    setStep(visit); setTab(tabIn(at)); setPortfolio(at.get('tab') === 'portfolio'); setLearnerOpen(at.get('learner') ?? ''); setThread(at.get('thread'));
  }, [visit]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { opened.current = visit; }, [visit]);
  // What Back or Forward opened is in the link already. Written again, it would undo a second press that came meanwhile.
  useEffect(() => { if (stepped.current !== step) return void (stepped.current = step); if (!phone) keepTab(tab === 'learners' && portfolio ? 'portfolio' : tab, { learner: learnerOpen, thread }, kept.current ? (to) => navigate(to) : undefined), kept.current = true; else if (tab !== 'notebook') keepPlace(null, true); }, [phone, tab, portfolio, learnerOpen, thread, step]);
  useEffect(() => {
    let timer = 0;
    const stop = onSnapshot(
      doc(db, 'classes', classId),
      (s) => {
        if (s.exists()) return setC(keepKnown(`class ${classId}`, { id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) })), setWhy((w) => ({ ...w, code: '' }));
        if (s.metadata.fromCache) return; // wait for the server before saying it is gone
        keepKnown(`class ${classId}`, undefined);
        setWhy((w) => ({ ...w, code: 'deleted' }));
        setC(null);
      },
      (e: { code?: string }) => {
        console.error('class', classId, e);
        keepKnown(`class ${classId}`, undefined);
        if (why.attempt < 3) timer = window.setTimeout(() => setWhy((w) => ({ code: '', attempt: w.attempt + 1 })), 900 * (why.attempt + 1));
        else setWhy((w) => ({ ...w, code: e.code ?? 'error' })), setC(null);
      },
    );
    return () => (stop(), clearTimeout(timer));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, why.attempt]);

  // Their days as its cover teacher have ended: said by name, and nothing of the class is shown.
  const [covered, setCovered] = useState(''), coverDone = coverOver(c, user?.uid);
  useEffect(() => { if (coverDone) { keepKnown(`class ${classId}`, undefined); setCovered(c!.name); setC(null); } }, [coverDone]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (why.code === 'permission-denied' && user) void endedCover(classId, user.uid).then(setCovered); else if (c && !coverDone) setCovered(''); }, [why.code, classId, user?.uid, c, coverDone]);

  // Invited, but the invitation isn’t answered yet: the class opens by itself once it is accepted.
  const asked = !!c && !roleIn(c, user?.uid) && !!user?.email && !!c.invites?.[emailKey(user.email)];
  const ok = !!c && !asked;
  const edits = canEdit(c, user?.uid); // a colleague who can only look gets nothing they can’t do
  const keeps = keepsClass(c, user?.uid); // settings, PINs and who is in it: not for a cover teacher
  const topicState = useCollection<Topic>(['classes', classId, 'topics'], ok);
  const itemState = useCollection<Item>(['classes', classId, 'items'], ok);
  const learnerState = useCollection<Learner>(['classes', classId, 'learners'], ok);
  const moved = useCollection<MovedLearner>(['classes', classId, 'movedLearners'], ok).rows; // without it only their names are missing
  const secretState = useCollection<{ id: string; pin?: string; own?: boolean; kind?: string }>(['classes', classId, 'secrets'], ok && keeps);
  const topics = topicState.rows, items = itemState.rows, learners = learnerState.rows, secrets = secretState.rows;
  // One item's results, from the item itself (?item=).
  const wantsItem = params.get('item') ?? '', found = wantsItem ? items.find((i) => i.id === wantsItem) : undefined;
  useEffect(() => { if (found) setResultsItem((was) => was ?? found); }, [!!found]); // eslint-disable-line react-hooks/exhaustive-deps
  // A language a learner chose for themselves joins the class's, so its dictionary can have a translation in it.
  useEffect(() => { if (learnerState.loaded && c && canEdit(c, user?.uid)) void keepClassLangs(classId!, c.langs ?? [], learners).catch((e) => console.warn('The class’s languages were not saved', e)); }, [learnerState.loaded, learners, c?.langs?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const contentReady = topicState.loaded && itemState.loaded && learnerState.loaded && (tab !== 'learners' || !keeps || secretState.loaded);
  // A phone's row of tabs scrolls: the open one is brought into view.
  const tabRow = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = tabRow.current, on = row?.querySelector('.on');
    if (row && on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.clientWidth) / 2;
  }, [tab, contentReady, !!over]);
  const contentError = topicState.error || itemState.error || learnerState.error || (tab === 'learners' && secretState.error);
  const pins = Object.fromEntries(secrets.filter((s) => !s.own).map((s) => [s.id, s.pin ?? '']));
  const ownSecret = Object.fromEntries(secrets.filter((s) => s.own).map((s) => [s.id, s.kind === 'password' ? 'password' : 'PIN']));

  const t = theme(c?.themeColor);
  const style = { ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text };

  async function archive() {
    if (!c) return;
    if (!(await ask(`Archive ${c.name}? Its learners can read their lessons, work and feedback, but they can’t answer or hand in any more, and a test someone is writing stops. People can only read the class’s chats, under Past classes in People. Nothing is deleted, and you can restore the class later.`))) return;
    await updateClass(c, { status: 'archived' });
    navigate('/classes');
  }

  const appOn = useAppOn();
  const goLearners = (add = false) => { setAddNow(add); setLearnerOpen(''); setCameFrom('learners'); setTab('learners'); };
  const openLearner = (id: string) => { setLearnerOpen(id); if (!id && phone && cameFrom === 'reports') setTab('reports'); if (id) setCameFrom('learners'); };
  // Everything about the class that isn't one of its tabs. On a phone it sits in the bar, and
  // holds Invite learners too, so the class's name has room.
  const actions = (k: ClassDoc): MenuItem[] => [
    ...(phone ? [{ label: tr('Invite learners'), icon: 'person', onClick: () => setInviting(true) }, ...linkRows(`${siteOrigin()}/class/${k.id}`), 'sep' as const] : []),
    ...(keeps ? [{ label: 'Class settings', icon: 'settings', onClick: () => setSettings(true) }] : []),
    ...(edits ? [{ label: 'Send an announcement', icon: 'announce', onClick: () => setAnnouncing(true) }] : []),
    ...(appOn('messages') && k.status === 'active' && learners.length && messageRules(k).chat ? [{ label: 'Message the class', icon: 'message', onClick: () => void (user && messageClass(user, k).then((to) => to && navigate(to))) }] : []),
    k.video?.url
      ? { label: call?.classId === k.id ? 'You’re in the video room' : 'Start the video room', icon: 'video', disabled: call?.classId === k.id || k.video.paused || !!noVideoUntil(k), hint: noVideoUntil(k) ? `${VIDEO_USED}. ${startsAgain(noVideoUntil(k)!)}.` : k.video.paused ? 'Paused until next month' : undefined, onClick: () => void joinClassVideo(k, true) }
      : { label: 'Video room', icon: 'video', disabled: true, hint: 'On its way', onClick: () => {} },
    ...(k.meeting?.url ? [{ label: 'Open the meeting link', icon: 'link', onClick: () => void window.open(k.meeting!.url, '_blank', 'noopener,noreferrer') }] : []),
    ...(!keeps ? [] : ['sep' as const, { label: 'Recently deleted', icon: 'trash', onClick: () => setShowDeleted(true) }, k.status === 'active'
      ? { label: 'Archive class', icon: 'archive', hint: 'Keeps everything', onClick: () => void archive() }
      : { label: 'Restore class', icon: 'archive', onClick: () => void updateClass(k, { status: 'active' }) }]),
    ...(k.teacherId === user?.uid ? [{ label: 'Delete class', icon: 'trash', danger: true, onClick: () => setDeleting(true) }] : []),
  ];

  const tabs = (
    <nav ref={tabRow} className="tabs cw-tabs" aria-label="Class sections">
      {([['lessons', 'Lessons'], ['learners', tr('Learners')], ['notebook', phone ? 'Notebook' : 'Class notebook'], ['discussion', 'Discussion'], ['reports', 'Reports']] as const).map(([k, label]) => (
        <button key={k} type="button" className={tab === k ? 'on' : ''} aria-current={tab === k ? 'page' : undefined} onClick={() => (k === 'learners' ? goLearners() : k === 'reports' ? (setResultsItem(null), setTab(k)) : setTab(k))}>
          <span className="tab-w" data-w={label}>{label}</span>{k === 'learners' && !phone && <> <span className="count">{learners.length}</span></>}
        </button>
      ))}
    </nav>
  );

  // The hidden class of a lesson file taught live has no page of its own: its lesson has.
  if (c?.session) return <Navigate to={`/lesson-file/${encodeURIComponent(c.session.fileId)}/history`} replace />;
  return (
    <div className="shell classes-shell class-page" style={style}>
      <TopBar title={over?.title ?? c?.name ?? (c === null ? 'Class' : '…')} path={[{ label: 'Classes', to: '/classes' }, ...(over ? [{ label: over.under, to: `/class/${classId}` }] : [])]} onUp={over?.close} kicker={over ? <span className="suite-k">{over.under === over.title ? c?.name : `${c?.name} · ${over.under}`}</span> : undefined}>
        {c && !asked && phone && (!over || over.more) && <span className="cw-bar-more">{over ? <button type="button" className="icon-btn cw-more" aria-label={`More for ${over.title}`} aria-haspopup="dialog" onClick={over.more}><UiIcon name="more" size={18} /></button> : <MoreButton label="Class actions" items={() => actions(c)} />}</span>}
      </TopBar>

      {c === null && (covered ? (
        <ClassMissing title="Your days as cover teacher have ended" back={{ label: 'Back to your classes', to: '/classes' }}>{`What you marked and wrote stays with ${covered}.`}</ClassMissing>
      ) : (
        <ClassMissing title={why.code === 'deleted' ? 'We couldn’t find this class' : why.code === 'unavailable' ? 'We couldn’t reach the class' : 'This class can’t be opened'}
          detail={why.code === 'deleted' ? undefined : `Class ${classId} · ${why.code || 'unknown'}`} onRetry={why.code === 'deleted' ? undefined : () => (setC(undefined), setWhy({ code: '', attempt: 0 }))} back={{ label: 'Back to your classes', to: '/classes' }}>
          {why.code === 'deleted'
            ? 'It may have been deleted, or the link may be wrong.'
            : why.code === 'permission-denied'
              ? tr('Your account doesn’t have access to this class. Your days as its cover teacher may be over, you may have left its organisation, a co-teacher may have removed you, or the class may belong to another of your accounts.')
              : why.code === 'unavailable'
                ? 'Check your connection and try again.'
                : 'We couldn’t open it. Try again in a moment.'}
        </ClassMissing>
      ))}
      {c === undefined && <Loader full label="Opening the class" />}
      {c && projectQr && <JoinProjector className={c.name} classCode={c.classCode} classId={classId} onClose={() => setProjectQr(false)} />}
      {c && asked && <div className="class-missing"><h1 className="page-title">You’re invited to this class</h1><p className="hint">Accept the invitation to open the class here and in your Classes.</p><section className="invite-card" aria-label="Invitation"><ClassInvite c={c} onDecline={() => navigate('/classes')} /></section></div>}
      {c && !asked && !contentReady && !contentError && (phone ? <PageFrame kind="plain" className="cw-page"><ClassComing tabs={<div className="cw-top">{tabs}</div>} /></PageFrame> : <Loader full label="Opening the class" />)}
      {c && !asked && contentError && <div className="class-missing" role="alert"><h1 className="page-title">We couldn’t load the class content</h1><p>Check your connection and try again.</p><button type="button" className="btn" onClick={() => window.location.reload()}>Try again</button><ProblemButton /></div>}

      {c && contentReady && (
        <PageFrame kind="plain" className={'cw-page' + (tab === 'notebook' ? ' is-notebook' : '')}>
          <h1 className="sr-only">{over ? `${over.title}, ${c.name}` : c.name}</h1>
          <div className="cw-top" hidden={!!over}>
            {tabs}
            {!phone && (
              <div className="cw-acts">
                <button type="button" className="btn cw-code" aria-label={`Class code ${c.classCode}. How learners get in`} data-tip="How learners get in" onClick={() => setInviting(true)}>Class code <b>{c.classCode}</b></button>
                <MoreButton label="Class actions" items={() => actions(c)} />
              </div>
            )}
          </div>
          {c.status === 'deleted' && (
            <p className="cw-archived">This class was deleted, so learners can’t open it. We’ll delete it for good after {DELETE_AFTER_DAYS} days. {c.teacherId === user?.uid && <button type="button" className="btn link" onClick={() => void restoreClass(c)}>Restore class</button>}</p>
          )}
          {c.status === 'archived' && (
            <p className="cw-archived">This class is archived. {keeps && <button type="button" className="btn link" onClick={() => void updateClass(c, { status: 'active' })}>Restore class</button>}</p>
          )}

          {inviting && <InviteLearnersWindow c={c} learners={learners.length} onClose={() => setInviting(false)} onAdd={keeps ? () => (setInviting(false), goLearners(true)) : undefined} onQr={() => (setInviting(false), setProjectQr(true))} />}
          {showDeleted && <DeletedLessons classId={c.id} items={items} onClose={() => setShowDeleted(false)} />}
          {announcing && <AnnounceDialog classId={c.id} roster={roster} onClose={() => setAnnouncing(false)} />}
          {deleting && <DeleteClassDialog c={c} onClose={() => setDeleting(false)} onDeleted={() => navigate('/classes')} />}

          {phone && <TabArrives tab={tab} />}
          {tab === 'lessons' ? (
            <LessonsTab c={c} topics={topics} items={items} learners={learners} onTab={(t, add) => (t === 'learners' ? goLearners(add) : setTab(t))} onResults={(i) => { setResultsItem(i); setTab('reports'); window.scrollTo(0, 0); }} />
          ) : tab === 'learners' ? (
            <LearnersTab c={c} learners={learners} moved={moved} pins={pins} own={ownSecret} items={items} openId={learnerOpen} onOpen={openLearner} from={cameFrom === 'reports' ? 'Reports' : tr('Learners')} onInside={phone ? setInside : undefined} startAdding={addNow} portfolio={portfolio} onPortfolio={setPortfolio} />
          ) : tab === 'reports' ? (
            <>
              <Reports key={resultsItem?.id ?? 'all'} c={c} items={items} topics={topics} learners={learners} moved={moved} initialItem={resultsItem} start={params.get('view') === 'mark' && edits ? 'mark' : undefined} piece={params.get('piece') ?? ''} onLearner={(id) => (goLearners(), setLearnerOpen(id), setCameFrom('reports'))} onInside={phone ? setInside : undefined} />
              {!over && <ClassRecordings classId={c.id} />}
            </>
          ) : tab === 'discussion' ? (
            user && (
              <div className="disc-tab">
                <DiscussionBoard c={c} me={{ uid: user.uid, name: (user.displayName || 'Teacher').split(' ')[0], teacher: true, look: !edits }} people={[...learners.map((l) => ({ uid: l.authUid, name: l.displayName, learnerId: l.id })), { uid: user.uid, name: 'teacher' }]} open={thread} onOpen={setThread} />
              </div>
            )
          ) : (
            user && (
              <Suspense fallback={<Loader full label="Opening the notebook" />}>
                <ClassNotebook classId={c.id} me={{ uid: user.uid, name: profile?.displayName || user.displayName || 'Teacher', teacher: true }} lessons={lessonsInOrder(topics, items)} archived={c.status !== 'active'}
                  start={{ sid: params.get('section'), pid: params.get('page'), at: visit }} onPlace={(p) => keepPlace(p, true)} />
              </Suspense>
            )
          )}
        </PageFrame>
      )}

      {settings && c && keeps && <ClassSettingsDialog c={c} onClose={() => setSettings(false)} />}
    </div>
  );
}
