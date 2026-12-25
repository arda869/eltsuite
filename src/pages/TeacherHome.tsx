import { PageFrame } from '../components/PageFrame';
import { isTrainerIn, useMyOrg } from '../lib/admin';
import { ask } from '../lib/ask';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { canTeachLive, modeOfItem } from '../lib/lessonMode';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { classDates, updateClass, type ClassDoc, type Item } from '../lib/classes';
import { isLive, liveRef, type LiveState } from '../lib/live';
import { theme } from '../lib/themes';
import { DELETE_AFTER_DAYS, purgeClass, restoreClass } from '../lib/deletion';
import { createDemoClass } from '../lib/demo';
import { CoverArt } from '../components/Covers';
import { Loader } from '../components/Loader';
import { acceptInvite, canEdit, declineInvite, emailKey, syncLiveTeachers, useInvites, useTeacherClasses } from '../lib/coteach';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { MoreButton } from '../components/MoreButton';
import { useClassCardMenu } from '../components/ClassCardMenu';
import type { MenuItem } from '../components/ContextMenu';
import './classes-home.css';
import { NewClassDialog } from '../components/NewClassDialog';
import { LearnerActivity } from '../components/LearnerActivity';
import { classNeeds, needsLabels, type NeedsAnswer } from '../lib/needs';
import { useOlderWaitingFlagged } from '../lib/waitingSync';

type ItemWithTime = Item & { createdAt?: { toMillis: () => number } };

// Lessons and live state for each class on the home screen.
export function useClassDetails(ids: string[]) {
  const [items, setItems] = useState<Record<string, ItemWithTime[]>>({});
  const [live, setLive] = useState<Record<string, LiveState | null>>({});
  const key = ids.join(',');
  useEffect(() => {
    const unsubs = ids.flatMap((id) => [
      onSnapshot(
        collection(db, 'classes', id, 'items'),
        (s) => setItems((m) => ({ ...m, [id]: s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ItemWithTime, 'id'>) })) })),
        () => {},
      ),
      onSnapshot(liveRef(id), (s) => setLive((m) => ({ ...m, [id]: s.exists() ? (s.data() as LiveState) : null })), () => {}),
    ]);
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return { items, live };
}

// Answers that wait for the teacher in each class (work to mark, corrections sent back),
// kept live so the counts change without a reload.
export function useClassWaiting(ids: string[]) {
  const [waiting, setWaiting] = useState<Record<string, NeedsAnswer[]>>({});
  const key = ids.join(',');
  useEffect(() => {
    const unsubs = ids.map((id) =>
      onSnapshot(
        query(collection(db, 'classes', id, 'answers'), where('waiting', '==', true)),
        (s) => setWaiting((m) => ({ ...m, [id]: s.docs.map((d) => d.data() as NeedsAnswer) })),
        () => setWaiting((m) => ({ ...m, [id]: [] })),
      ),
    );
    return () => unsubs.forEach((u) => u());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return waiting;
}

export function TeacherHome() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [demoStep, setDemoStep] = useState('');
  async function makeDemo() {
    if (!user) return;
    try {
      const { classId } = await createDemoClass(user.uid, setDemoStep);
      navigate(`/class/${classId}`);
    } catch (e) {
      console.error(e);
      setError('We couldn’t make the demo class. Try again in a moment.');
    } finally {
      setDemoStep('');
    }
  }

  const mine = useTeacherClasses(user?.uid);
  const myOrg = useMyOrg();
  const trainer = isTrainerIn(myOrg, user?.uid);
  const canCreate = myOrg?.policy?.createClasses !== false || trainer; // a teacher trainer makes training classes
  const classes = mine.classes;
  const invites = useInvites(user?.email);
  const [inviteMsg, setInviteMsg] = useState('');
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
    if (!(await ask(`Delete ${c.name} for good? Its lessons, learner accounts and answers go too. You can’t undo this.`))) return;
    setDeleteError('');
    setPurging(c.id);
    await purgeClass(c).catch((e) => { console.error(e); setDeleteError(`We couldn’t finish deleting ${c.name}. It’s still here. Check your connection and try again.`); });
    setPurging('');
  };
  const { items, live } = useClassDetails(active.map((c) => c.id));
  const waiting = useClassWaiting(active.map((c) => c.id));
  // Work from before the counts began is flagged once, in the classes I can mark.
  useOlderWaitingFlagged(active.filter((c) => c.teacherId === user?.uid || c.coTeachers?.[user?.uid ?? '']?.role === 'co').map((c) => c.id), items);

  const cardMenu = useClassCardMenu(active);
  const learners = active.reduce((n, c) => n + (c.learnerCount ?? 0), 0);
  const further: MenuItem[] = [
    ...(active.length > 0 && canCreate && !active.some((c) => c.name === 'Demo class') ? [{ label: 'Add a demo class', icon: 'plus', disabled: !!demoStep, onClick: () => void makeDemo() }] : []),
    ...(archived.length ? [{ label: `Archived classes (${archived.length})`, icon: 'archive', onClick: () => setShowArchived(true) }] : []),
    ...(deleted.length ? [{ label: `Recently deleted (${deleted.length})`, icon: 'trash', onClick: () => { setDeleteError(''); setShowDeleted(true); } }] : []),
  ];

  // The lesson to show at the top: one being taught now, otherwise the newest lesson.
  const liveClass = active.find((c) => isLive(live[c.id]));
  const featured = useMemo(() => {
    if (liveClass) {
      const it = items[liveClass.id]?.find((i) => i.id === live[liveClass.id]?.itemId);
      if (it) return { c: liveClass, item: it, isLive: true, at: 0 };
    }
    // The next scheduled lesson comes first.
    const now = Date.now();
    let next: { c: ClassDoc; item: ItemWithTime; at: number } | null = null;
    for (const c of active)
      for (const it of items[c.id] ?? []) {
        const at = it.type === 'lesson' ? it.schedule?.at : undefined;
        if (at && at > now - 3600000 && (!next || at < next.at)) next = { c, item: it, at };
      }
    if (next) return { c: next.c, item: next.item, isLive: false, at: next.at };
    let best: { c: ClassDoc; item: ItemWithTime; t: number } | null = null;
    for (const c of active)
      for (const it of items[c.id] ?? []) {
        if (it.type !== 'lesson') continue; // only lessons are taught live
        const t = it.createdAt?.toMillis?.() ?? 0;
        if (!best || t > best.t) best = { c, item: it, t };
      }
    return best ? { c: best.c, item: best.item, isLive: false, at: 0 } : null;
  }, [active, items, live, liveClass]);

  // The rest of today's scheduled lessons, after the one at the top.
  const laterToday = useMemo(() => {
    const end = new Date(); end.setHours(23, 59, 59, 999);
    const out: { c: ClassDoc; item: ItemWithTime; at: number }[] = [];
    for (const c of active)
      for (const it of items[c.id] ?? []) {
        const at = it.type === 'lesson' ? it.schedule?.at : undefined;
        if (at && at > Date.now() && at <= end.getTime() && !(featured && featured.c.id === c.id && featured.item.id === it.id)) out.push({ c, item: it, at });
      }
    return out.sort((a, b) => a.at - b.at).slice(0, 4);
  }, [active, items, featured]);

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
            </div>
            <div className="ch-acts">
              {further.length > 0 && <MoreButton label="More for Classes" items={() => further} />}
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
              {invites.map((c) => {
                const inv = c.invites?.[emailKey(user.email ?? '')];
                return (
                  <div key={c.id} className="row-between" style={{ gap: 10, flexWrap: 'wrap' }}>
                    <span>
                      <strong>{c.name}</strong> <span className="hint">· {inv?.by ?? 'A teacher'} invited you as {inv?.role === 'viewer' ? 'a viewer' : 'a co-teacher'}</span>
                    </span>
                    <span style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn small-btn" onClick={() => declineInvite(c, user.email ?? '').catch((e) => setInviteMsg((e as Error).message))}>
                        Decline
                      </button>
                      <button type="button" className="btn small-btn primary" onClick={() => acceptInvite(c, { uid: user.uid, email: user.email ?? '', name: user.displayName || user.email?.split('@')[0] || 'Teacher' }).catch((e) => setInviteMsg((e as Error).message))}>
                        Accept
                      </button>
                    </span>
                  </div>
                );
              })}
              {inviteMsg && <span className="error">{inviteMsg}</span>}
            </section>
          )}

          {featured && (
            <section className="ch-next" style={{ ['--accent' as string]: theme(featured.c.themeColor).accent, ['--accent-text' as string]: theme(featured.c.themeColor).text }} aria-label={featured.isLive ? 'Teaching now' : 'Next lesson'}>
              <div className="ch-next-main">
                <CoverArt cover={featured.c.cover} classId={featured.c.id} className="cw-cover-art" />
                <div className="ch-next-text">
                  <p className="ch-when">{featured.isLive ? <><span className="live-dot" aria-hidden="true" /> Teaching now</> : featured.at ? startsLabel(featured.at) : 'Latest lesson'}</p>
                  <h2>{featured.item.title}</h2>
                  <p className="ch-what">{featured.c.name}{featured.item.taskCount ? ` · ${featured.item.taskCount} ${featured.item.taskCount === 1 ? 'task' : 'tasks'}` : ''}{featured.item.hidden ? ' · hidden from learners' : ''}</p>
                  <div className="ch-next-acts">
                    {canEdit(featured.c, user?.uid) && (featured.isLive || canTeachLive(modeOfItem(featured.item))) && (
                      <Link className="btn primary" to={`/class/${featured.c.id}/lesson/${featured.item.id}?teach=1`}>
                        {featured.isLive ? 'Back to the lesson' : 'Teach live'}
                      </Link>
                    )}
                    {(!featured.isLive || !canEdit(featured.c, user?.uid)) && <Link className="btn" to={`/class/${featured.c.id}/lesson/${featured.item.id}`}>Open the lesson</Link>}
                    {featured.c.meeting?.url && <a className="btn" href={featured.c.meeting.url} target="_blank" rel="noopener noreferrer">Open the call</a>}
                  </div>
                </div>
              </div>
              {laterToday.length > 0 && (
                <ul className="ch-later" aria-label="Later today">
                  {laterToday.map(({ c, item, at }) => (
                    <li key={c.id + item.id}>
                      <Link to={`/class/${c.id}/lesson/${item.id}`} style={{ ['--accent' as string]: theme(c.themeColor).accent }}>
                        <b>{new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</b>
                        <span>{item.title}</span>
                        <small><i aria-hidden="true" />{c.name}</small>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {classes === null ? (
            <Loader label="Loading your classes" />
          ) : active.length === 0 ? (
            <div className="empty">
              <h2>{canCreate ? 'Make your first class' : 'Your classes are on their way'}</h2>
              <p>{canCreate ? 'A class holds your lessons, self-practice and learners. Add your learners’ names and each one gets a PIN. They sign in with the class code, their name and their PIN, so they don’t need an email.' : `${myOrg?.name} makes the classes for its teachers. They’ll appear here as soon as they’re ready.`}</p>
              {canCreate && <span style={{ display: 'flex', gap: 8 }}>
                <button className="btn primary" onClick={() => setCreating(true)}>
                  Make a class
                </button>
                <button className="btn" disabled={!!demoStep} onClick={makeDemo}>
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
                const lessons = list?.filter((i) => i.type === 'lesson').length;
                const teaching = isLive(live[c.id]);
                const next = nextLesson(list);
                const edits = canEdit(c, user?.uid);
                const needs = edits ? attention.filter((a) => a.classId === c.id) : [];
                const waits = !edits ? [] : needsLabels(classNeeds(waiting[c.id] ?? [], list ?? []));
                const shared = c.teacherId !== user?.uid;
                return (
                  <article key={c.id} {...cardMenu.card(c)} className="ch-card" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
                    <CoverArt cover={c.cover} classId={c.id} />
                    <div className="ch-card-text">
                      <h2><Link to={`/class/${c.id}`}>{c.name}</Link>{c.level && c.level !== c.name && <span>{c.level}</span>}</h2>
                      <p>{c.learnerCount ?? 0} {(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}{shared ? ` · shared with you${c.coTeachers?.[user?.uid ?? '']?.role === 'viewer' ? ' to look at' : ''}` : ''}{classDates(c) ? ` · ${classDates(c)}` : ''}</p>
                      <p className="ch-card-next">{teaching ? <b>Teaching now</b> : next ? <><b>{whenLabel(next.at)}</b> {next.title}</> : lessons === undefined ? 'One moment…' : lessons ? `${lessons} ${lessons === 1 ? 'lesson' : 'lessons'}, none planned` : 'No lessons yet'}</p>
                    </div>
                    {(waits.length > 0 || needs.length > 0) && <div className="ch-card-foot">
                      {waits.map((w) => (
                        <Link key={w.kind} to={`/class/${c.id}?tab=reports&view=mark`} className="cw-note wait" data-need={w.kind} aria-label={`${w.text} in ${c.name}`}>
                          {w.n} {w.label}
                        </Link>
                      ))}
                      {needs.map((a) => <Link key={a.title} to={a.to} className="btn small-btn" aria-label={`${a.title} to ${c.name}`}>{a.title}</Link>)}
                    </div>}
                  </article>
                );
              })}
            </div>
          )}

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
          {!archived.length && <p className="hint">No archived classes. A class you archive waits here.</p>}
          <ul className="th-bin">
            {archived.map((c) => (
              <li key={c.id}>
                <span><b><Link to={`/class/${c.id}`}>{c.name}</Link></b><span className="hint">{[c.level, `${c.learnerCount ?? 0} ${(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}`].filter(Boolean).join(' · ')}</span></span>
                {canEdit(c, user?.uid) && <button type="button" className="btn small-btn" aria-label={`Restore ${c.name}`} onClick={() => updateClass(c, { status: 'active' })}>Restore</button>}
              </li>
            ))}
          </ul>
        </Window>
      )}
      {showDeleted && (
        <Window title="Recently deleted" sub={`Classes stay here for ${DELETE_AFTER_DAYS} days. Then they go for good.`} onClose={() => setShowDeleted(false)}>
          {deleteError && <p className="error" role="alert">{deleteError}</p>}
          {!deleted.length && <p className="hint">No deleted classes. A class you delete waits here in case you want it back.</p>}
          <ul className="th-bin">
            {deleted.map((c) => (
              <li key={c.id}>
                <span>
                  <b>{c.name}</b>
                  <span className="hint" role={purging === c.id ? 'status' : undefined}>
                    {purging === c.id ? 'Deleting for good…' : daysLeft(c) ? `Goes for good in ${daysLeft(c)} ${daysLeft(c) === 1 ? 'day' : 'days'}` : 'Goes for good today'}
                  </span>
                </span>
                <button type="button" className="btn small-btn" aria-label={`Restore ${c.name}`} disabled={purging === c.id} onClick={() => void restoreClass(c).catch((e) => { console.error(e); setDeleteError(`We couldn’t restore ${c.name} just now. Check your connection and try again.`); })}>Restore</button>
                <button type="button" className="btn small-btn danger" aria-label={`Delete ${c.name} for good`} disabled={!!purging} onClick={() => void deleteNow(c)}>Delete for good</button>
              </li>
            ))}
          </ul>
        </Window>
      )}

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

// "Starts at 14:00 · in 25 minutes" today; otherwise the day and time.
function startsLabel(at: number) {
  const mins = Math.round((at - Date.now()) / 60000);
  const t = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (mins < 0) return `Started at ${t}`;
  if (mins < 60 && new Date(at).toDateString() === new Date().toDateString()) return `Starts at ${t} · in ${mins} ${mins === 1 ? 'minute' : 'minutes'}`;
  if (new Date(at).toDateString() === new Date().toDateString()) return `Starts at ${t} · today`;
  return whenLabel(at);
}

// A class's next scheduled lesson, if it has one.
function nextLesson(list?: ItemWithTime[]) {
  let best: { at: number; title: string } | null = null;
  for (const it of list ?? []) {
    const at = it.type === 'lesson' ? it.schedule?.at : undefined;
    if (at && at > Date.now() - 3600000 && (!best || at < best.at)) best = { at, title: it.title };
  }
  return best;
}

// "Today, 14:30", "Tomorrow, 09:00" or "Thu 30 Oct, 18:00".
function whenLabel(at: number) {
  const d = new Date(at);
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(new Date())) / 86400000);
  if (diff === 0) return 'Today, ' + t;
  if (diff === 1) return 'Tomorrow, ' + t;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' + t;
}
