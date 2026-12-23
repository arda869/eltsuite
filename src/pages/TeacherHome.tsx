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
import { acceptInvite, declineInvite, emailKey, syncLiveTeachers, useInvites, useTeacherClasses } from '../lib/coteach';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Window } from '../components/Window';
import { NewClassDialog } from '../components/NewClassDialog';
import { LearnerActivity } from '../components/LearnerActivity';
import { classNeeds, needsLabels, type NeedsAnswer } from '../lib/needs';
import { useOlderWaitingFlagged } from '../lib/waitingSync';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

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

  const learners = active.reduce((n, c) => n + (c.learnerCount ?? 0), 0);
  const firstName = (user?.displayName || user?.email?.split('@')[0] || '').split(' ')[0];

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
  const [copied, setCopied] = useState('');

  const attention = active.flatMap((c) => {
    const out: { title: string; sub: string; to: string; classId: string }[] = [];
    if (!c.learnerCount) out.push({ title: 'Add learners', sub: `${c.name} · no learners yet`, to: `/class/${c.id}`, classId: c.id });
    if (items[c.id] && items[c.id].length === 0) out.push({ title: 'Add a first lesson', sub: `${c.name} · no lessons yet`, to: `/class/${c.id}`, classId: c.id });
    return out;
  });

  return (
    <div className="shell classes-shell">
      <TopBar>
        <MainNav on="classes" />
      </TopBar>

      <PageFrame as="div" kind="plain" className="home">
        <main>
          <div className="th-head">
            <div className="th-hello">
              <h1 className="page-title">
                {greeting()}
                {firstName ? `, ${firstName}` : ''}
              </h1>
              <span className="sub">
                {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                {classes && active.length > 0 && ` · ${active.length} ${active.length === 1 ? 'class' : 'classes'} · ${learners} ${learners === 1 ? 'learner' : 'learners'}`}
              </span>
            </div>
            <div className="th-head-actions">
              {archived.length > 0 && (
                <button className="btn link small" onClick={() => setShowArchived((s) => !s)}>
                  {showArchived ? 'Hide archived classes' : `Archived classes (${archived.length})`}
                </button>
              )}
              {active.length > 0 && canCreate && !active.some((c) => c.name === 'Demo class') && (
                <button className="btn link small" disabled={!!demoStep} onClick={makeDemo}>
                  {demoStep ? demoStep + '…' : 'Add a demo class'}
                </button>
              )}
              {active.length > 0 && canCreate && (
                <button className="btn primary" onClick={() => setCreating(true)}>
                  Make a class
                </button>
              )}
            </div>
          </div>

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
            <div className="th-today">
              <section
                className="th-next"
                style={{ ['--accent' as string]: theme(featured.c.themeColor).accent, ['--accent-text' as string]: theme(featured.c.themeColor).text }}
                aria-label={featured.isLive ? 'Teaching now' : 'Up next'}
              >
                <span className="th-next-text">
                  <span className="eyebrow accent">
                    {featured.isLive ? <><span className="live-dot" aria-hidden="true" /> Teaching now</> : featured.at ? startsLabel(featured.at) : 'Latest lesson'}
                  </span>
                  <span className="th-next-title">{featured.c.name} · {featured.item.title}</span>
                  <span className="hint">
                    {featured.item.taskCount ? `${featured.item.taskCount} ${featured.item.taskCount === 1 ? 'task' : 'tasks'} · ` : ''}
                    {featured.item.hidden ? 'hidden from learners' : 'shown to learners'} · {featured.c.learnerCount ?? 0} {(featured.c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}
                  </span>
                </span>
                <span className="th-next-actions">
                  {featured.c.meeting?.url && (
                    <a className="btn" href={featured.c.meeting.url} target="_blank" rel="noopener noreferrer">
                      Open call
                    </a>
                  )}
                  <Link className="btn" to={`/class/${featured.c.id}`}>
                    Open class
                  </Link>
                  <Link className="btn" to={`/class/${featured.c.id}/lesson/${featured.item.id}`}>
                    Continue editing
                  </Link>
                  {(featured.isLive || canTeachLive(modeOfItem(featured.item))) && (
                    <Link className="btn th-teach" to={`/class/${featured.c.id}/lesson/${featured.item.id}?teach=1`}>
                      {featured.isLive ? 'Back to lesson' : 'Teach live'}
                    </Link>
                  )}
                </span>
              </section>
              {laterToday.length > 0 && (
                <section className="th-later" aria-label="Later today">
                  <span className="eyebrow">Later today</span>
                  {laterToday.map(({ c, item, at }) => (
                    <div key={c.id + item.id} className="th-later-row">
                      <span className="th-later-time">{new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</span>
                      <span className="th-later-text">
                        <b>{c.name} · {item.title}</b>
                        <span className="hint">{c.learnerCount ?? 0} {(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}</span>
                      </span>
                      <Link className="btn small-btn" to={`/class/${c.id}/lesson/${item.id}`}>Open</Link>
                    </div>
                  ))}
                </section>
              )}
            </div>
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
            <div className="classes">
              {active.map((c) => {
                const t = theme(c.themeColor);
                const list = items[c.id];
                const lessons = list?.filter((i) => i.type === 'lesson').length;
                const teaching = isLive(live[c.id]);
                const next = nextLesson(list);
                const needs = attention.filter((a) => a.classId === c.id);
                const waits = needsLabels(classNeeds(waiting[c.id] ?? [], list ?? []));
                const shared = c.teacherId !== user?.uid;
                return (
                  <div key={c.id} className="class-card has-cover" style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
                    <CoverArt cover={c.cover} classId={c.id} className="card-cover" />
                    <Link to={`/class/${c.id}`} className="name">
                      <span className="dot" style={{ background: t.accent }} />
                      {c.name}
                      <span className="level">{c.level}</span>
                    </Link>
                    <span className="meta">
                      {c.learnerCount ?? 0} {(c.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}
                      {teaching ? <> · <span style={{ color: t.text, fontWeight: 600 }}>Teaching now</span></> : next ? ` · ${whenLabel(next.at)} · ${next.title}` : lessons === undefined ? ' · Loading lessons…' : lessons ? ` · ${lessons} ${lessons === 1 ? 'lesson' : 'lessons'}` : ' · No lessons yet'}
                      {classDates(c) ? ` · ${classDates(c)}` : ''}
                    </span>
                    <span className="th-needs">
                      {waits.map((w) => (
                        <Link key={w.kind} to={`/class/${c.id}`} className="th-need wait" data-need={w.kind} aria-label={`${w.text} in ${c.name}`}>
                          <b>{w.n}</b> {w.label}
                        </Link>
                      ))}
                      {needs.map((a) => <Link key={a.title} to={a.to} className="th-need">{a.title}</Link>)}
                      {!waits.length && !needs.length && <span className="th-need calm">Nothing needs you</span>}
                    </span>
                    <span className="code">{shared ? (c.coTeachers?.[user?.uid ?? '']?.role === 'viewer' ? 'Viewer · shared with you' : 'Co-teacher · shared with you') : `Class code ${c.classCode}`}</span>
                    <span className="th-card-actions">
                      <Link className="btn small-btn" to={`/class/${c.id}`}>Open class</Link>
                      {!shared && <button type="button" className="btn small-btn link" onClick={() => void navigator.clipboard?.writeText(c.classCode).then(() => setCopied(c.id), () => {})}>{copied === c.id ? 'Code copied' : 'Copy the code'}</button>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {showArchived && archived.length > 0 && (
            <section style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="eyebrow" style={{ fontSize: 11 }}>
                Archived
              </span>
              {archived.map((c) => (
                <div key={c.id} className="row-between" style={{ maxWidth: 640 }}>
                  <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                    <Link to={`/class/${c.id}`} style={{ fontFamily: 'var(--serif)', fontSize: 14, textDecoration: 'none' }}>
                      {c.name}
                    </Link>
                    <span className="class-card-level">{c.level}</span>
                  </span>
                  <button className="btn small-btn" onClick={() => updateClass(c, { status: 'active' })}>
                    Restore
                  </button>
                </div>
              ))}
            </section>
          )}

          {deleted.length > 0 && (
            <button type="button" className="btn small-btn link th-deleted" onClick={() => { setDeleteError(''); setShowDeleted(true); }}>Recently deleted ({deleted.length})</button>
          )}
        </main>

        {active.length > 0 && (
          <aside className="attention" aria-label="Learner activity">
            <LearnerActivity classes={active} items={items} />
          </aside>
        )}
      </PageFrame>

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
