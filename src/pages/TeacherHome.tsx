import { coverUntil } from '../lib/cover';
import { fetchClassPage, fetchNextPage } from '../lib/fetchAhead';
import { useNewHere } from '../lib/shortcuts';
import { PageFrame } from '../components/PageFrame';
import { asHandedIn, type Versioned } from '../lib/versions';
import { isTrainerIn, useAppOn, useMyOrg } from '../lib/admin';
import { ask } from '../lib/ask';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { canTeachLive, modeOfItem } from '../lib/lessonMode';
import { db } from '../lib/firebase';
import { allKnown, keepKnown } from '../lib/lastKnown';
import { useAuth } from '../lib/auth';
import { classDates, isDemo, updateClass, type ClassDoc, type Item } from '../lib/classes';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { theme } from '../lib/themes';
import { DELETE_AFTER_DAYS, purgeClass, restoreClass } from '../lib/deletion';
import { useDemoClass } from '../lib/useDemoClass';
import { CoverArt } from '../components/Covers';
import { ClassInvite } from '../components/ClassInvite';
import { canEdit, keepsClass, syncLiveTeachers, useInvites, useTeacherClasses } from '../lib/coteach';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { MoreButton } from '../components/MoreButton';
import { useClassCardMenu } from '../components/ClassCardMenu';
import type { MenuItem } from '../components/ContextMenu';
import './classes-home.css';
import { JoinClassWindow } from './JoinClassWindow';
import { LearningCards } from '../components/LearningCards';
import { useLearning } from '../lib/learning';
import { NewClassDialog } from '../components/NewClassDialog';
import { LearnerActivity } from '../components/LearnerActivity';
import { countWords } from '../lib/classList';
import { dayAndTime, dayDiff, time } from '../lib/days';
import { comingUp, FROM_LIST, suggested, useClassTopics, useTeacherSessionsState, whenNext, type Coming } from '../lib/sessions';
import { NextBanner, NextComing } from '../components/NextBanner';
import { useWaitingChecks, waitingWords } from '../feedback/checks';
import { classNeeds, needsLabels, type NeedsAnswer } from '../lib/needs';
import { usePhone } from '../lib/useMedia';
import { useOlderWaitingFlagged, useSavedWorkFlagged } from '../lib/waitingSync';

type ItemWithTime = Item & { createdAt?: { toMillis: () => number } };

// Lessons and live state for each class on the home screen.
export function useClassDetails(ids: string[]) {
  const [items, setItems] = useState<Record<string, ItemWithTime[]>>(() => allKnown('items', ids));
  const [live, setLive] = useState<Record<string, LiveState | null>>(() => allKnown('live', ids));
  const key = ids.join(',');
  useEffect(() => {
    setItems((m) => ({ ...allKnown<ItemWithTime[]>('items', ids), ...m }));
    setLive((m) => ({ ...allKnown<LiveState | null>('live', ids), ...m }));
    const unsubs = ids.flatMap((id) => [
      onSnapshot(
        collection(db, 'classes', id, 'items'),
        (s) => { const list = keepKnown(`items ${id}`, s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ItemWithTime, 'id'>) }))); setItems((m) => ({ ...m, [id]: list })); },
        () => { keepKnown(`items ${id}`, undefined); },
      ),
      onSnapshot(liveRef(id), (s) => { const now = keepKnown(`live ${id}`, s.exists() ? (s.data() as LiveState) : null); setLive((m) => ({ ...m, [id]: now })); }, () => { keepKnown(`live ${id}`, undefined); }),
    ]);
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { items, live };
}

// Answers that wait for the teacher in each class (work to mark, corrections sent back),
// kept live so the counts change without a reload.
export function useClassWaiting(ids: string[]) {
  const [waiting, setWaiting] = useState<Record<string, NeedsAnswer[]>>(() => allKnown('waiting', ids));
  const key = ids.join(',');
  useEffect(() => {
    setWaiting((m) => ({ ...allKnown<NeedsAnswer[]>('waiting', ids), ...m }));
    const unsubs = ids.map((id) =>
      onSnapshot(
        query(collection(db, 'classes', id, 'answers'), where('waiting', '==', true)),
        (s) => { const list = keepKnown(`waiting ${id}`, s.docs.map((d) => asHandedIn(d.data() as NeedsAnswer & Versioned))); setWaiting((m) => ({ ...m, [id]: list })); },
        () => { keepKnown(`waiting ${id}`, undefined); setWaiting((m) => ({ ...m, [id]: [] })); },
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return waiting;
}

export function TeacherHome() {
  const { user } = useAuth();
  useEffect(() => fetchNextPage(fetchClassPage), []);
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const { step: demoStep, make: makeDemo } = useDemoClass(setError);

  const mine = useTeacherClasses(user?.uid);
  const myOrg = useMyOrg();
  const trainer = isTrainerIn(myOrg, user?.uid);
  const canCreate = myOrg?.policy?.createClasses !== false || trainer; // a teacher trainer makes training classes
  // Joining as a learner: from the button, from + on a phone, or from a class's link (/classes?join=KTR-482).
  const [params, setParams] = useSearchParams(), given = params.get('join');
  const [joining, setJoining] = useState(false);
  const closeJoin = () => { setJoining(false); if (given !== null) setParams((p) => { p.delete('join'); return p; }, { replace: true }); };
  const learning = useLearning(user?.uid) ?? [];
  useNewHere([...(canCreate ? [{ label: 'Class', letter: 'C', icon: 'classes', run: () => setCreating(true) }] : []), { label: 'Join a class', letter: 'J', icon: 'person', run: () => setJoining(true) }]);
  const classes = mine.classes;
  const invites = useInvites(user?.email);
  // Learners see their teacher's name in Messages.
  useEffect(() => {
    const n = user?.displayName;
    if (!n) return;
    for (const c of classes ?? []) if (c.teacherId === user?.uid && (c as ClassDoc & { teacherName?: string }).teacherName !== n) updateDoc(doc(db, 'classes', c.id), { teacherName: n }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify((classes ?? []).map((c) => c.id))]);
  // Keep the live database in step with the co-teacher list for the classes I own.
  useEffect(() => {
    for (const c of classes ?? []) if (c.teacherId === user?.uid && c.coTeachers && Object.keys(c.coTeachers).length) void syncLiveTeachers(c).catch((error) => console.error('Could not sync live classroom access', error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify((classes ?? []).map((c) => [c.id, c.coTeachers ?? null]))]);

  const byNewest = (a: ClassDoc, b: ClassDoc) => (b.createdAt?.toMillis?.() ?? Date.now()) - (a.createdAt?.toMillis?.() ?? Date.now());
  const active = useMemo(() => (classes ?? []).filter((c) => c.status === 'active').sort(byNewest), [classes]);
  const archived = useMemo(() => (classes ?? []).filter((c) => c.status === 'archived').sort(byNewest), [classes]);
  const deleted = useMemo(() => (classes ?? []).filter((c) => c.status === 'deleted'), [classes]);
  const daysLeft = (c: ClassDoc) => Math.max(0, DELETE_AFTER_DAYS - Math.floor((Date.now() - (c.deletedAt?.toMillis?.() ?? Date.now())) / 86400000));
  const [purging, setPurging] = useState('');
  // Classes deleted more than 30 days ago are removed for good.
  useEffect(() => {
    const due = deleted.filter((c) => daysLeft(c) === 0 && c.deletedAt);
    if (!due.length || purging) return;
    (async () => {
      for (const c of due) {
        setPurging(c.id);
        // The teacher didn’t ask for this just now, so a failure waits quietly for the next visit.
        await purgeClass(c).catch(console.error);
      }
      setPurging('');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deleted.length]);
  const deleteNow = async (c: ClassDoc) => {
    if (!(await ask(`Delete ${c.name} for good? Its lessons, learner accounts, answers and chats will be deleted too. You can’t undo this.`))) return;
    setDeleteError('');
    setPurging(c.id);
    await purgeClass(c).catch((e) => { console.error(e); setDeleteError(`We couldn’t finish deleting ${c.name}. It’s still here. Check your connection and try again.`); });
    setPurging('');
  };
  const { items, live } = useClassDetails(active.map((c) => c.id));
  const waiting = useClassWaiting(active.map((c) => c.id)), checks = useWaitingChecks(active.filter((c) => canEdit(c, user?.uid)).map((c) => c.id));
  useSavedWorkFlagged(active.filter((c) => canEdit(c, user?.uid)).map((c) => c.id), items);
  // Work from before the counts began is flagged once, in the classes I can mark.
  useOlderWaitingFlagged(active.filter((c) => canEdit(c, user?.uid)).map((c) => c.id), items);

  const cardMenu = useClassCardMenu(active);
  const learners = active.reduce((n, c) => n + (c.learnerCount ?? 0), 0);
  const further: MenuItem[] = [
    ...(active.length > 0 && canCreate && !active.some(isDemo) ? [{ label: 'Add a demo class', icon: 'plus', disabled: !!demoStep, onClick: () => void makeDemo() }] : []),
    ...(archived.length ? [{ label: `Archived classes (${archived.length})`, icon: 'archive', onClick: () => setShowArchived(true) }] : []),
    ...(deleted.length ? [{ label: `Recently deleted (${deleted.length})`, icon: 'trash', onClick: () => { setDeleteError(''); setShowDeleted(true); } }] : []),
  ];

  // What comes next in the classes: the same list as Home, the calendar and each class's page. Null until all of it is in.
  const { sessions, loaded } = useTeacherSessionsState(user?.uid, active.map((c) => c.id)), withCalendar = useAppOn()('timetable');
  const coming = useMemo(() => {
    if (!active.every((c) => items[c.id]) || (withCalendar && !loaded)) return null;
    return comingUp(withCalendar ? sessions.filter((s) => s.kind === 'class') : [], Object.fromEntries(active.map((c) => [c.id, items[c.id]]))).filter((x) => active.some((c) => c.id === x.classId));
  }, [active, items, sessions, loaded, withCalendar]);
  const topics = useClassTopics(coming?.[0] && !coming[0].item ? coming[0].classId : undefined);
  // The lesson to show at the top: one being taught now, then the next, otherwise the newest.
  const liveClass = active.find((c) => isLive(live[c.id]));
  const featured = useMemo((): { c: ClassDoc; item?: ItemWithTime; next?: Coming<ItemWithTime>; isLive: boolean } | null => {
    if (liveClass) {
      const it = items[liveClass.id]?.find((i) => i.id === live[liveClass.id]?.itemId);
      if (it) return { c: liveClass, item: it, isLive: true };
    }
    if (coming === null) return null;
    const next = coming[0];
    if (next) {
      const c = active.find((x) => x.id === next.classId)!;
      return { c, item: next.item ?? (topics ? suggested(items[c.id], topics) : undefined), next, isLive: false };
    }
    let best: { c: ClassDoc; item: ItemWithTime; t: number } | null = null;
    for (const c of active)
      for (const it of items[c.id] ?? []) {
        if (it.type !== 'lesson') continue; // only lessons are taught live
        const t = it.createdAt?.toMillis?.() ?? 0;
        if (!best || t > best.t) best = { c, item: it, t };
      }
    return best ? { c: best.c, item: best.item, isLive: false } : null;
  }, [active, items, live, liveClass, coming, topics]);

  const phone = usePhone(), starts = !!featured?.item && canTeachLive(modeOfItem(featured.item)) && !phone; // a phone opens lessons, and starts none
  // Its room is kept until it is known, so the classes under it don't drop when it comes.
  const nextComing = !featured && (classes === null ? !mine.error : active.length > 0 && coming === null) || !!featured?.next && !featured.item && !featured.next.item && !topics;

  // The rest of today, after the one at the top.
  const laterToday = (coming ?? []).filter((x) => x !== featured?.next && !(featured?.isLive && x.item?.id === featured.item?.id) && dayDiff(Date.now(), x.at) === 0 && x.at > Date.now()).slice(0, 4);

  const attention = active.flatMap((c) => {
    const out: { title: string; sub: string; to: string; classId: string }[] = [];
    if (!c.learnerCount) out.push({ title: 'Add learners', sub: `${c.name} · no learners yet`, to: `/class/${c.id}?tab=learners&add=1`, classId: c.id });
    if (items[c.id] && items[c.id].length === 0) out.push({ title: 'Add a lesson', sub: `${c.name} · no lessons yet`, to: `/class/${c.id}`, classId: c.id });
    return out;
  });

  return (
    <div className="shell classes-shell">
      <TopBar>
        <MainNav on="classes" />
      </TopBar>

      <PageFrame as="div" kind="plain" className="home ch">
        <main>
          <div className="ch-head">
            <div>
              <h1 className="page-title">Classes</h1>
              {classes && active.length > 0 && <p>{active.length} {active.length === 1 ? 'class' : 'classes'} · {learners} {learners === 1 ? 'learner' : 'learners'}</p>}
              {classes && active.length > 0 && !canCreate && <p>{myOrg?.name} makes the classes for its teachers. Ask one of its admins when you need a new one.</p>}
            </div>
            <div className="ch-acts">
              {further.length > 0 && <MoreButton label="More for Classes" items={() => further} />}
              {classes && <button type="button" className="btn" onClick={() => setJoining(true)}>Join a class</button>}
              {active.length > 0 && canCreate && (
                <button className="btn primary" onClick={() => setCreating(true)}>
                  <UiIcon name="plus" size={16} /> Make a class
                </button>
              )}
            </div>
          </div>
          {demoStep && <p className="hint" role="status">{demoStep}…</p>}

          {error && <span className="error">{error}</span>}
          {mine.error && (
            <span className="load-error">
              {mine.error} Check your connection, then
              <button type="button" className="btn small" onClick={mine.retry}>
                Try again
              </button>
            </span>
          )}

          {invites.length > 0 && user && (
            <section className="invite-card" aria-label="Invitations">
              <span className="eyebrow" style={{ fontSize: 11 }}>
                You’re invited
              </span>
              {invites.map((c) => <ClassInvite key={c.id} c={c} />)}
            </section>
          )}

          {nextComing ? <NextComing /> : featured && (
            <NextBanner c={featured.c} live={featured.isLive} when={featured.isLive ? 'Teaching now' : featured.next ? whenNext(featured.next) : 'Latest lesson'} title={featured.item?.title ?? featured.c.name}
              what={[featured.item ? featured.c.name : 'No lesson yet', featured.next && !featured.next.item && featured.item && FROM_LIST, featured.item?.taskCount && `${featured.item.taskCount} ${featured.item.taskCount === 1 ? 'task' : 'tasks'}`, featured.item?.hidden && 'hidden from learners'].filter(Boolean).join(' · ')}
              acts={<>
                {featured.item && canEdit(featured.c, user?.uid) && (featured.isLive || starts) && (
                  <Link className="btn primary" to={`/class/${featured.c.id}/lesson/${featured.item.id}?teach=1`}>
                    {featured.isLive ? 'Back to the lesson' : 'Teach live'}
                  </Link>
                )}
                {!featured.item ? <Link className="btn primary" to={`/class/${featured.c.id}`}>Open the class</Link>
                  : (!featured.isLive || !canEdit(featured.c, user?.uid)) && <Link className={'btn' + (starts || !canEdit(featured.c, user?.uid) ? '' : ' primary')} to={`/class/${featured.c.id}/lesson/${featured.item.id}`}>Open the lesson</Link>}
                {featured.c.meeting?.url && <a className="btn" href={featured.c.meeting.url} target="_blank" rel="noopener noreferrer">Open the call</a>}
              </>}>
              {laterToday.length > 0 && (
                <ul className="ch-later" aria-label="Later today">
                  {laterToday.map((x) => {
                    const c = active.find((k) => k.id === x.classId)!;
                    return (
                      <li key={x.key}>
                        <Link to={x.item ? `/class/${c.id}/lesson/${x.item.id}` : `/class/${c.id}`} style={{ ['--accent' as string]: theme(c.themeColor).accent }}>
                          <b>{time(x.at)}</b>
                          <span>{x.item?.title ?? 'No lesson yet'}</span>
                          <small><i aria-hidden="true" />{c.name}</small>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </NextBanner>
          )}

          {learning.length > 0 && classes !== null && <h2 className="ch-part">Teaching</h2>}
          {classes === null ? (
            <div className="ch-grid" role="status" aria-label="Loading your classes">
              {[0, 1, 2].map((n) => <div key={n} className="ch-card is-coming" aria-hidden="true"><span className="cover" /><div className="ch-card-text"><h2><i /></h2><p><i /></p><p className="ch-card-next"><i /></p></div></div>)}
            </div>
          ) : active.length === 0 ? (
            <div className="empty">
              <h2>{canCreate ? 'Make your first class' : 'Your classes are on their way'}</h2>
              <p>{canCreate ? 'Your lessons, self-practice and learners are all in your class. Add your learners’ names and each one gets a PIN. They sign in with the class code, their name and their PIN, so they don’t need an email address.' : `${myOrg?.name} makes the classes for its teachers. Yours will be here when they’re ready.`}</p>
              {canCreate && <span style={{ display: 'flex', gap: 8 }}>
                <button className="btn primary" onClick={() => setCreating(true)}>
                  Make a class
                </button>
                <button className="btn" disabled={!!demoStep} onClick={() => void makeDemo()}>
                  {demoStep ? demoStep + '…' : 'Try a demo class'}
                </button>
              </span>}
              <span className="hint">The demo class has 6 learners and a sample lesson that uses every question type.</span>
            </div>
          ) : (
            <div className="ch-grid">
              {active.map((c) => {
                const t = theme(c.themeColor);
                const list = items[c.id];
                const teaching = isLive(live[c.id]);
                const next = coming?.find((x) => x.classId === c.id);
                const edits = canEdit(c, user?.uid);
                const needs = edits ? attention.filter((a) => a.classId === c.id) : [];
                const waits = !edits ? [] : needsLabels(classNeeds(waiting[c.id] ?? [], list ?? []));
                const toCheck = checks[c.id] ?? [];
                const shared = c.teacherId !== user?.uid;
                return (
                  <article key={c.id} {...cardMenu.card(c)} className="ch-card" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
                    <CoverArt cover={c.cover} classId={c.id} />
                    <div className="ch-card-text">
                      <h2><Link to={`/class/${c.id}`}>{c.name}</Link>{c.level && c.level !== c.name && <span>{c.level}</span>}</h2>
                      <p>{c.learnerCount ?? 0} {(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}{coverUntil(c, user?.uid) ? ` · ${coverUntil(c, user?.uid)}` : shared ? ` · shared with you${c.coTeachers?.[user?.uid ?? '']?.role === 'viewer' ? ' (view only)' : ''}` : ''}{classDates(c) ? ` · ${classDates(c)}` : ''}</p>
                      <p className="ch-card-next">{teaching ? <b>Teaching now</b> : next ? <><b>{dayAndTime(next.at)}</b> {next.item?.title ?? 'No lesson yet'}</> : !list ? 'One moment…' : countWords(list)}</p>
                    </div>
                    {(waits.length > 0 || needs.length > 0 || toCheck.length > 0) && <div className="ch-card-foot">
                      {waits.map((w) => (
                        <Link key={w.kind} to={`/class/${c.id}${w.kind === 'exams' ? '' : '?tab=reports&view=mark'}`} className="cw-note wait" data-need={w.kind} aria-label={`${w.text} in ${c.name}`}>
                          {w.n} {w.label}
                        </Link>
                      ))}
                      {toCheck.map((w) => <Link key={w.key} to={w.link} className="cw-note wait" data-need="check" aria-label={`${waitingWords(w.n)} in ${c.name}: ${w.title}`}>{waitingWords(w.n)}</Link>)}
                      {needs.map((a) => <Link key={a.title} to={a.to} className="btn small-btn" aria-label={`${a.title} to ${c.name}`}>{a.title}</Link>)}
                    </div>}
                  </article>
                );
              })}
            </div>
          )}
          {learning.length > 0 && classes !== null && <>
            <h2 className="ch-part">Learning</h2>
            <LearningCards classes={learning} />
          </>}

        </main>

        {active.length > 0 && (
          <aside className="attention" aria-label="Learner activity">
            <LearnerActivity classes={active} items={items} />
          </aside>
        )}
      </PageFrame>
      {cardMenu.window}

      {showArchived && (
        <Window title="Archived classes" sub="They keep their lessons and learners. Restore one to teach it again." steady onClose={() => setShowArchived(false)}>
          {!archived.length && <p className="hint">No archived classes. When you archive a class, you’ll find it here.</p>}
          <ul className="th-bin">
            {archived.map((c) => (
              <li key={c.id}>
                <span><b><Link to={`/class/${c.id}`}>{c.name}</Link></b><span className="hint">{[c.level, `${c.learnerCount ?? 0} ${(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}`].filter(Boolean).join(' · ')}</span></span>
                {keepsClass(c, user?.uid) && <button type="button" className="btn small-btn" aria-label={`Restore ${c.name}`} onClick={() => updateClass(c, { status: 'active' })}>Restore</button>}
              </li>
            ))}
          </ul>
        </Window>
      )}
      {showDeleted && (
        <Window title="Recently deleted" sub={`Classes stay here for ${DELETE_AFTER_DAYS} days, then we delete them for good.`} onClose={() => setShowDeleted(false)}>
          {deleteError && <p className="error" role="alert">{deleteError}</p>}
          {!deleted.length && <p className="hint">No deleted classes. If you delete a class, you can restore it here.</p>}
          <ul className="th-bin">
            {deleted.map((c) => (
              <li key={c.id}>
                <span>
                  <b>{c.name}</b>
                  <span className="hint" role={purging === c.id ? 'status' : undefined}>
                    {purging === c.id ? 'Deleting for good…' : daysLeft(c) ? `Deleted for good in ${daysLeft(c)} ${daysLeft(c) === 1 ? 'day' : 'days'}` : 'Deleted for good today'}
                  </span>
                </span>
                <button type="button" className="btn small-btn" aria-label={`Restore ${c.name}`} disabled={purging === c.id} onClick={() => void restoreClass(c).catch((e) => { console.error(e); setDeleteError(`We couldn’t restore ${c.name}. Check your connection and try again.`); })}>Restore</button>
                <button type="button" className="btn small-btn danger" aria-label={`Delete ${c.name} for good`} disabled={!!purging} onClick={() => void deleteNow(c)}>Delete for good</button>
              </li>
            ))}
          </ul>
        </Window>
      )}

      {(joining || given !== null) && classes && <JoinClassWindow classes={classes} given={given ?? ''} onClose={closeJoin} />}
      {creating && user && (
        <NewClassDialog
          teacherId={user.uid}
          onClose={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false);
            navigate(`/class/${id}`);
          }}
        />
      )}
    </div>
  );
}
