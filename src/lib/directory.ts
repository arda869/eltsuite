import { coveringNow } from './cover';
import { teacherSaid } from './teacherName';
import { serverNow } from './serverTime';
import { keepKnown, lastKnown } from './lastKnown';
import { hasTeacher } from '../../functions/orgs/no-teacher.js';
import { currentOrg } from './admin';
import { shownName, type MessagingMode } from './classes';
import { CLASS_SHUT } from '../messages/classChat/shut';
import { messageRules, shutState, type MessageRules, type Shown } from './classRules';
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { db } from './firebase';
import { knowNames } from '../spelling/keptWords';
import { useAuth } from './auth';
import { allTeacherClasses } from './coteach';
import type { ClassDoc } from './classes';
import type { Person } from './chat';

// Who I can write to, in groups: my colleagues and the learners and teachers of each class
// (for a teacher); my classmates and teachers (for a learner).

export type Directory = { me: Person; groups: { id: string; label: string; people: Person[] }[]; loading?: boolean; error?: string; retry?: () => void; learnerElements?: boolean; mode?: MessagingMode; /** For a learner: their class has ended, so there is nobody to write to. */ over?: boolean; /** For a learner: what their class allows. */ rules?: MessageRules; /** For a learner: the organisation their class belongs to. */ orgId?: string; nameFor?: (key: string, name: string) => string };

// Keep the most recent completed list while navigating between apps and share dialogs.
// Every opening still refreshes it, so changes to a class or colleague are picked up.
const teacherDirectoryCache = new Map<string, { groups: Directory['groups']; at: number }>();

export function useDirectory(): Directory | null {
  const { user, profile } = useAuth();
  const known = `directory ${profile?.role === 'learner' ? profile.classId : ''}`;
  const [dir, setDir] = useState<Directory | null>(() => lastKnown(known) ?? null);
  // The typo fixer leaves the names of the people you write to alone.
  useEffect(() => { if (dir && !dir.loading) keepKnown(known, dir); }, [dir]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (dir) knowNames([dir.me, ...dir.groups.flatMap((g) => g.people)]); }, [dir]);
  const [attempt, setAttempt] = useState(0);
  // The learners of a class that was archived or deleted here leave with it.
  useEffect(() => {
    const again = () => { teacherDirectoryCache.clear(); keepKnown(known, undefined); setAttempt((a) => a + 1); };
    window.addEventListener(CLASS_SHUT, again);
    return () => window.removeEventListener(CLASS_SHUT, again);
  }, [known]);
  useEffect(() => {
    setDir(lastKnown<Directory>(known) ?? null);
    if (!user || !profile) return;
    let dead = false;
    (async () => {
      if (profile.role === 'learner') {
        const c = await getDoc(doc(db, 'classes', profile.classId)).catch(() => null);
        const cd = c?.data() as (ClassDoc & { teacherName?: string }) | undefined;
        // Names as the class shows them to learners; who learners may write to.
        const me: Person = { key: profile.learnerId, name: shownName(profile.displayName, profile.learnerId, cd), role: 'learner', classId: profile.classId };
        const shown = cd?.org ? (await getDoc(doc(db, 'orgs', cd.org, 'shown', 'messages')).catch(() => null))?.data() as Shown | undefined : undefined;
        const rules = messageRules(cd, shown), over = cd?.status === 'archived', mode: MessagingMode = rules.on && !over ? rules.who : 'off';
        const teachers: Person[] = cd ? [...(hasTeacher(cd) ? [{ key: cd.teacherId, name: cd.teacherName || 'Your teacher', role: 'teacher' as const }] : []), ...Object.entries(cd.coTeachers ?? {}).filter(([, t]) => t.role === 'co').map(([k, t]) => ({ key: k, name: t.name || 'Teacher', role: 'teacher' as const })), ...coveringNow(cd, serverNow()).map(([k, t]) => ({ key: k, name: t.name, role: 'teacher' as const, until: t.until }))] : [];
        const code = cd?.classCode ? await getDoc(doc(db, 'classCodes', cd.classCode)).catch(() => null) : null;
        const roster = ((code?.data()?.roster ?? []) as { id: string; name: string }[]).filter((r) => r.id !== me.key).sort((a, b) => a.name.localeCompare(b.name));
        if (!dead)
          setDir({
            me,
            learnerElements: !rules.no.includes('questions'),
            rules,
            mode,
            ...(over ? { over } : {}),
            ...(cd?.org ? { orgId: cd.org } : {}),
            nameFor: (k, n) => shownName(n, k, cd),
            groups:
              mode === 'off' || shutState(cd)
                ? []
                : [
                    { id: 'teachers', label: 'Teachers', people: teachers },
                    ...(mode === 'free' ? [{ id: profile.classId, label: cd?.name ? `${cd.name} · classmates` : 'Classmates', people: roster.map((r) => ({ key: r.id, name: shownName(r.name, r.id, cd), role: 'learner' as const, classId: profile.classId })) }] : []),
                  ],
          });
        return;
      }
      const me: Person = { key: user.uid, name: teacherSaid(user), role: 'teacher' };
      // Existing chats can open as soon as we know who the teacher is. The contact list
      // takes longer because it includes every class roster.
      const cached = teacherDirectoryCache.get(user.uid);
      const freshCache = cached && Date.now() - cached.at < 5 * 60 * 1000;
      if (!dead) setDir({ me, groups: freshCache ? cached.groups : [], loading: true });
      const groups = new Map<string, Directory['groups'][number]>(freshCache ? cached.groups.map((g) => [g.id, g]) : []);
      let classOrder: string[] = freshCache ? cached.groups.filter((g) => g.id !== 'colleagues').map((g) => g.id) : [];
      // Each class answers on its own: the page is told of several together, and of nothing when it has them all already.
      let soon = 0;
      const publish = (loading: boolean, error?: string) => {
        if (!loading) return (window.clearTimeout(soon), tell(false, error));
        if (!freshCache && !soon) soon = window.setTimeout(() => { soon = 0; tell(true); }, 150);
      };
      const tell = (loading: boolean, error?: string) => {
        if (dead) return;
        const ordered = ['colleagues', ...classOrder].map((id) => groups.get(id)).filter((g): g is Directory['groups'][number] => !!g);
        setDir({ me, groups: ordered, loading, ...(error ? { error, retry: () => setAttempt((a) => a + 1) } : {}) });
        if (!loading && !error) teacherDirectoryCache.set(user.uid, { groups: ordered, at: Date.now() });
      };
      const colleaguesPromise = getDocs(collection(db, 'users', user.uid, 'colleagues')).then((cols) => {
        groups.set('colleagues', { id: 'colleagues', label: 'Colleagues', people: cols.docs.map((d) => ({ key: d.id, name: String(d.data().name ?? 'Colleague'), role: 'teacher' as const })).sort((a, b) => a.name.localeCompare(b.name)) });
        publish(true);
      }).catch(() => { /* Class contacts can still load. */ });
      let classError = false;
      try {
        const classes = (await allTeacherClasses(user.uid)).filter((c) => c.status === 'active').sort((a, b) => a.name.localeCompare(b.name));
        classOrder = classes.map((c) => c.id);
        for (const c of classes) {
          const co = Object.entries(c.coTeachers ?? {}).filter(([k]) => k !== user.uid).map(([k, t]) => ({ key: k, name: t.name || 'Teacher', role: 'teacher' as const })).concat(coveringNow(c, serverNow()).filter(([k]) => k !== user.uid).map(([k, t]) => ({ key: k, name: t.name, role: 'teacher' as const })));
          const owner = c.teacherId !== user.uid && hasTeacher(c) ? [{ key: c.teacherId, name: (c as ClassDoc & { teacherName?: string }).teacherName || 'Class teacher', role: 'teacher' as const }] : [];
          groups.set(c.id, { id: c.id, label: c.name, people: [...owner, ...co] });
        }
        publish(true);
        await Promise.all(classes.map(async (c) => {
          const ls = await getDocs(collection(db, 'classes', c.id, 'learners')).catch(() => null);
          if (!ls) { classError = true; return; }
          const group = groups.get(c.id);
          if (!group) return;
          groups.set(c.id, { ...group, people: [...group.people.filter((p) => p.role === 'teacher'), ...ls.docs.map((d) => ({ key: d.id, name: String(d.data().displayName ?? 'Learner'), role: 'learner' as const, classId: c.id, authUid: typeof d.data().authUid === 'string' ? d.data().authUid as string : undefined , ...(c.messaging?.mode === 'off' ? { quiet: true as const } : {}) })).sort((a, b) => a.name.localeCompare(b.name))] });
          publish(true);
        }));
      } catch { classError = true; }
      await colleaguesPromise;
      publish(false, classError ? 'We couldn’t load some people from your classes.' : undefined);
    })();
    return () => {
      dead = true;
    };
  }, [user, profile, attempt]);
  return dir;
}

// Who someone is, in a few words: a teacher (with their job title, in your organisation), or a
// learner and their class.
export function whoLine(dir: Directory | null | undefined, key: string | undefined, role?: 'teacher' | 'learner'): string {
  if (!key) return '';
  const all = dir?.groups.flatMap((g) => g.people.map((p) => ({ p, g }))) ?? [];
  const hit = all.find((x) => x.p.key === key);
  const r = role ?? hit?.p.role;
  if (r === 'teacher') {
    const title = currentOrg()?.teachers?.[key]?.title?.trim();
    return title ? `Teacher · ${title}` : 'Teacher';
  }
  const cls = all.find((x) => x.p.key === key && x.p.classId && x.g.id !== 'colleagues')?.g.label.replace(/ · classmates$/, '');
  return cls && cls !== 'Classmates' ? `Learner · ${cls}` : 'Learner';
}
