import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useTeacherClasses } from '../lib/coteach';
import { useMyDocs, KIND_LABEL, type SharedDoc } from '../lib/sharedDocs';
import { useArchive } from '../lib/archive';
import { isImageFile, pictureOfDoc, pictureOfItem } from '../lib/pictures';
import { useChats } from '../lib/chat';
import { chatMessages } from './chatWords';
import { SUITE_APPS } from '../components/AppGrid';
import { useOrgs, useSuper, useTeachers } from '../lib/admin';
import { useColleagues } from '../lib/sharing';
import { usePublishedHubResources } from '../resourceHub/usePublishedHubResources';
import { kvGet, kvSet } from './kv';
import { letIn, pageWords } from '../notebook/words';
import { keptEdits } from '../pdf/edit/records';
import { scanEdits, textNow } from '../pdf/edit/scan';
import { classScriptText, needsClassScript } from '../lib/classScripts';
import { indexed, type Entry, type Indexed } from './engine';
import { MODE_ICON, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { isSelfPractice, KIND_ICON } from '../lib/itemKind';
import { onModeChange } from '../lib/lessonModeSwitch';

// Everything search looks through, for the person signed in. Names come from what the app already
// loads. The words inside messages and documents are kept in the browser (kv.ts) and topped up with
// only what is new since last time, so the first search is quick and later ones instant.

const ms = (t: unknown) => (t && typeof (t as { toMillis?: () => number }).toMillis === 'function' ? (t as { toMillis: () => number }).toMillis() : typeof t === 'number' ? t : 0);
// A lesson shows its type, and self-practice its book. The type's name also finds it (“face-to-face”,
// “self-practice”) without being shown.
const lessonIcon = (x: { type?: unknown; ltype?: unknown; mode?: unknown }, otherwise: string) => {
  const m = modeOfItem(x as { type?: string; ltype?: string; mode?: unknown });
  return m ? MODE_ICON[m] : isSelfPractice(x.type ?? x.ltype) ? KIND_ICON.self : otherwise;
};
const modeKeys = (icon: string) => (icon === MODE_ICON.online ? 'online lesson' : icon === MODE_ICON.devices ? 'face-to-face f2f devices' : icon === MODE_ICON.printouts ? 'face-to-face f2f printouts paper' : icon === KIND_ICON.self ? 'self-practice homework practice' : undefined);
// Names an app had before, or goes by elsewhere: searching for one still finds it.
const OLD_NAMES: Record<string, string> = { timetable: 'Rooms Room Video rooms Video call Audio call Phone call someone Calendar Schedule', collab: 'Document Documents Docs', files: 'Personal files Archive Resources library', resourcehub: 'Hub', minigames: 'Games Play Word bridge Pop-ups Maze run Hangman', media: 'Recordings Recording Sound editor Videos Video editor Video studio Record together', orgadmin: 'Organisation', people: 'Messages Colleagues chats' };
const DOC_ICON: Record<string, string> = { doc: 'collab', flash: 'cards', pd: 'reading', lesson: 'classes', pdf: 'pdf', game: 'games', minigame: 'minigames', file: 'archive' };
// Each setting, opening straight to its part of Settings.
const SETTINGS: [string, string, string][] = [
  ['Settings', '/settings', 'Your name, picture, password, appearance, notifications and more'],
  ['Change your name', '/settings#set-profile', 'Name profile rename'],
  ['Change your picture', '/settings#set-profile', 'Picture avatar photo profile'],
  ['Password', '/settings#set-sign-in-and-security', 'Add a password, change password, sign in, security'],
  ['Sign out', '/settings#set-account', 'Log out leave'],
  ['Delete my account', '/settings#set-account', 'Remove account close'],
  ['Appearance', '/settings#set-appearance-and-this-device', 'Light, dark, theme, device'],
  ['App and notifications', '/settings#set-appearance-and-this-device', 'Home screen, install, push notifications'],
  ['Keyboard shortcuts', '/settings#set-keyboard-shortcuts', 'Keys, change shortcuts, hotkeys'],
  ['Get started list', '/settings#set-home', 'Home checklist, show or hide'],
  ['Text toolbar', '/settings#set-text-toolbar', 'Formatting tools, toolbar order'],
  ['Spelling', '/settings#set-spelling', 'British, American, spelling rules for answers'],
  ['Calendar', '/settings#set-calendar', 'Calendar feed, time zone'],
  ['Picture quality and storage', '/settings#set-pictures-and-storage', 'Pictures, space, storage, quality'],
  ['Sound effects', '/settings#set-sound-effects', 'Your own sound effects'],
  ['Sound recordings', '/settings#set-sound-recordings', 'Accents, phonemic chart recordings, British, American'],
  ['Message settings', '/settings#set-messages', 'People, notifications, emails, sounds, Enter to send'],
  ['Feature tips', '/settings#set-feature-tips', 'Tips about features, quiet hours'],
];
const SUPER_PAGES: [string, string, string][] = [['Overview', 'overview', 'Super Admin'], ['Teachers', 'teachers', 'All teachers'], ['Invitation codes', 'codes', 'Invite teachers'], ['Organisations', 'orgs', 'Schools'], ['AI cost intelligence', 'ai-costs', 'Costs credits'], ['AI usage and access', 'ai', 'Allowances'], ['Apps', 'apps', 'Turn apps on or off, recording online lessons'], ['Sounds for everyone', 'defaults', 'Game music, voices, recording limit'], ['Stock', 'stock', 'Stock pictures videos sounds music keys key API Pexels Pixabay safe search'], ['Activity', 'activity', 'What happened'], ['Super admins', 'supers', 'Who runs ELT Suite'], ['Brand kit', 'brand', 'Logo colours']];
const ORG_PAGES: [string, string, string][] = [['Overview', 'overview', ''], ['Activity', 'activity', ''], ['Teachers', 'teachers', ''], ['Invitations', 'invites', 'Invite teachers, invitation codes'], ['Admins', 'admins', ''], ['Classes', 'classes', ''], ['Library', 'library', 'Shared files'], ['Rules', 'rules', 'Policies, levels, learner emails, document links, recording lessons'], ['Branding', 'brand', 'Logo'], ['Plan and limits', 'space', 'Space, limits, call minutes']];

type TextCache = { u: number; text: string };
const changedAt = (d: SharedDoc) => Math.max(ms(d.updatedAt), d.searchAt ?? 0);
async function docText(d: SharedDoc): Promise<string> {
  const u = changedAt(d);
  const key = `d:${d.id}`;
  const cached = await kvGet<TextCache>(key);
  if (cached && cached.u === u) return cached.text;
  let text = '';
  try {
    if (d.kind === 'pdf') {
      const s = await getDocs(collection(db, 'sharedDocs', d.id, 'ocr'));
      // Lines changed on a scanned page are found by their new words.
      const edits = s.empty ? [] : ((await keptEdits(d.id, null))?.edits ?? []);
      text = s.docs.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).map((x) => textNow(String(x.get('text') ?? ''), scanEdits(edits, Number(x.id.slice(1))))).join('\n');
    }
    const t = await getDoc(doc(db, 'sharedDocs', d.id, 'index', 'text'));
    if (t.exists()) text = [text, String(t.get('text') ?? '')].filter(Boolean).join('\n');
  } catch { /* no words for this one */ }
  void kvSet(key, { u, text: text.slice(0, 200_000) });
  return text;
}

// A few at a time, so a long list does not hold everything up.
async function each<T>(list: T[], n: number, f: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) await f(list[i++]).catch(() => {}); }));
}

export function useSearchIndex(active: boolean): { entries: Indexed[]; status: string } {
  const { user, profile } = useAuth();
  const teacher = profile?.role === 'teacher';
  const uid = user?.uid;
  // Colleagues, and the admin pages and people for those who run ELT Suite or an organisation.
  const colleagues = useColleagues(teacher ? uid : undefined);
  const isSuper = useSuper() === true;
  const adminOrgs = useOrgs(false, teacher ? user?.email : null);
  const allTeachers = useTeachers(isSuper);
  const me = profile?.role === 'learner' ? profile.learnerId : teacher ? uid : undefined;
  const { classes } = useTeacherClasses(active && teacher ? uid : undefined);
  const docs = useMyDocs(active && teacher ? uid : undefined);
  const archive = useArchive(active && teacher ? uid : undefined);
  const chats = useChats(active ? me : undefined);
  const hub = usePublishedHubResources();
  const [msgEntries, setMsgEntries] = useState<Entry[]>([]);
  const [textOf, setTextOf] = useState<Record<string, string>>({});
  const [classEntries, setClassEntries] = useState<Entry[]>([]);
  // A lesson switched online or face-to-face while search is open (or in another tab) shows its new
  // icon at once, without fetching every class again.
  const [switched, setSwitched] = useState<Record<string, LessonMode>>({});
  useEffect(() => onModeChange(({ at, mode }) => setSwitched((m) => ({ ...m, ['fileId' in at ? 'doc:' + at.fileId : `lesson:${at.classId}:${at.itemId}`]: mode }))), []);
  const [busy, setBusy] = useState<string[]>([]);
  const work = (k: string, on: boolean) => setBusy((b) => (on ? [...new Set([...b, k])] : b.filter((x) => x !== k)));

  // Messages: every chat's words.
  const chatKey = `${me ?? ''}|` + (chats ?? []).map((c) => c.id + ':' + c.lastAt + ':' + (c.searchRev ?? 0) + ':' + (c.hidden?.[me ?? ''] ?? 0)).join();
  const lastChats = useRef('');
  useEffect(() => {
    if (!active || !me || !chats || lastChats.current === chatKey) return;
    lastChats.current = chatKey;
    let live = true;
    work('messages', true);
    const out: Entry[] = [];
    void each(chats, 4, async (c) => {
      const title = c.title || Object.entries(c.names).filter(([k]) => k !== me).map(([, v]) => v).join(', ') || 'Chat';
      for (const r of await chatMessages(me, c)) out.push({ key: `msg:${c.id}:${r.id}`, group: 'Messages', title: r.name ? `${r.name} in ${title}` : title, text: r.text, to: `/people?c=${encodeURIComponent(c.id)}&m=${encodeURIComponent(r.id)}`, at: r.at, icon: 'message' });
    }).then(() => { if (live) { setMsgEntries(out); work('messages', false); } });
    return () => { live = false; work('messages', false); };
  }, [active, me, chatKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Words inside Collab documents and scanned PDFs.
  const allDocs = useMemo(() => [...(docs.mine ?? []), ...(docs.withMe ?? []).filter((d) => !docs.mine?.some((m) => m.id === d.id))], [docs.mine, docs.withMe]);
  const docKey = allDocs.filter((d) => d.kind === 'doc' || d.kind === 'pdf').map((d) => d.id + ':' + changedAt(d)).join();
  const lastDocs = useRef('');
  useEffect(() => {
    if (!active || !docs.mine || lastDocs.current === docKey) return;
    lastDocs.current = docKey;
    let live = true;
    work('documents', true);
    const next: Record<string, string> = {};
    void each(allDocs.filter((d) => d.kind === 'doc' || d.kind === 'pdf'), 6, async (d) => { next[d.id] = await docText(d); }).then(() => { if (live) { setTextOf(next); work('documents', false); } });
    return () => { live = false; work('documents', false); };
  }, [active, docKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scripts kept with a class's sound or video (mediaScripts), and the words in video projects.
  const [scriptOf, setScriptOf] = useState<Record<string, string>>({});
  const [videoEntries, setVideoEntries] = useState<Entry[]>([]);
  // Changes once the archive is read, even with no scripts to fetch, so video projects are always looked in.
  const mediaKey = archive ? 'read,' + archive.filter((a) => a.kind === 'video' || needsClassScript(a)).map((a) => a.id + ':' + (a.updatedAt || a.createdAt)).join() : '';
  useEffect(() => {
    if (!active || !archive || !uid) return;
    let live = true;
    work('scripts', true);
    const next: Record<string, string> = {};
    void each(archive.filter(needsClassScript), 6, async (a) => { next[a.id] = await classScriptText(a); }).then(async () => {
      const projects = await getDocs(collection(db, 'users', uid, 'videoProjects')).catch(() => null);
      const vids: Entry[] = (projects?.docs ?? []).flatMap((p) => {
        const pr = p.get('project') as { title?: string; tracks?: { clips?: { text?: string; description?: string; name?: string }[] }[] } | undefined;
        const words = (pr?.tracks ?? []).flatMap((t) => t.clips ?? []).map((c) => [c.text, c.description, c.name].filter(Boolean).join(' ')).join('\n');
        // A finished video and the project it is edited in are one thing: its captions find the video.
        const of = p.id.startsWith('file-') ? archive.find((a) => 'file-' + a.id === p.id) : undefined;
        if (of) { next[of.id] = [next[of.id], words].filter(Boolean).join('\n'); return []; }
        return { key: 'vid:' + p.id, group: 'Files' as const, title: pr?.title || 'Video', sub: 'Media Editor · Video', text: words, to: `/media/video/${p.id}`, at: Number(p.get('updatedAt')) || undefined, icon: 'video' };
      });
      if (live) { setScriptOf(next); setVideoEntries(vids); work('scripts', false); }
    });
    return () => { live = false; work('scripts', false); };
  }, [active, mediaKey, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Classes: their lessons and learners.
  const classKey = (classes ?? []).map((c) => c.id).join();
  useEffect(() => {
    if (!active || !classes) return;
    let live = true;
    work('classes', true);
    const out: Entry[] = [];
    void each(classes, 4, async (c) => {
      const cls = c as unknown as { id: string; name: string; level?: string; code?: string; status?: string };
      out.push({ key: 'class:' + c.id, group: 'Classes', title: cls.name || 'Class', sub: [cls.level, cls.status === 'archived' ? 'Archived' : ''].filter(Boolean).join(' · '), text: cls.code ? `Class code ${cls.code}` : '', to: `/class/${c.id}`, icon: 'classes' });
      const [items, learners, topics] = await Promise.all([
        getDocs(collection(db, 'classes', c.id, 'items')).catch(() => null),
        getDocs(collection(db, 'classes', c.id, 'learners')).catch(() => null),
        getDocs(collection(db, 'classes', c.id, 'topics')).catch(() => null),
      ]);
      const topicName = new Map((topics?.docs ?? []).map((t) => [t.id, String(t.get('name') ?? '')]));
      for (const t of topics?.docs ?? []) if (t.get('name')) out.push({ key: `topic:${c.id}:${t.id}`, group: 'Lessons', title: String(t.get('name')), sub: `Topic · ${cls.name}`, to: `/class/${c.id}`, icon: 'folder' });
      for (const it of items?.docs ?? []) {
        const x = it.data();
        if (x.deletedAt || x.kind === 'topic') continue;
        const outline = Array.isArray(x.lockedTaskOutlines) ? x.lockedTaskOutlines.map((o: { title?: string }) => o.title ?? '').join(' · ') : '';
        out.push({ key: `lesson:${c.id}:${it.id}`, group: 'Lessons', title: String(x.title || 'Lesson'), sub: [cls.name, topicName.get(x.topicId) ?? '', x.type && x.type !== 'lesson' ? String(x.type) : ''].filter(Boolean).join(' · '), text: outline, to: `/class/${c.id}/lesson/${it.id}`, at: Number(x.updatedAt) || Number(x.createdAt) || undefined, icon: lessonIcon(x, 'lesson'), keys: modeKeys(lessonIcon(x, 'lesson')) });
      }
      for (const l of learners?.docs ?? []) {
        const x = l.data();
        out.push({ key: `learner:${c.id}:${l.id}`, group: 'Learners', title: String(x.displayName || 'Learner'), sub: cls.name, keys: ['learner student pupil', x.email, x.realName].filter(Boolean).join(' '), to: `/class/${c.id}?learner=${encodeURIComponent(l.id)}`, icon: 'person' });
      }
    }).then(() => { if (live) { setClassEntries(out); work('classes', false); } });
    return () => { live = false; work('classes', false); };
  }, [active, classKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // The pages of class notebooks: a teacher's classes, or the learner's own class and what its teachers show.
  const [nbEntries, setNbEntries] = useState<Entry[]>([]);
  const ownClass = profile?.role === 'learner' ? profile.classId : '';
  const nbKey = teacher ? classKey : ownClass;
  useEffect(() => {
    if (!active || !nbKey) return;
    let live = true;
    work('class notebooks', true);
    const out: Entry[] = [];
    void each(nbKey.split(','), 4, async (c) => {
      const at = (name: string) => { const all = collection(db, 'classes', c, name); return getDocs(ownClass ? query(all, where('shown', '==', true)) : all); };
      const [pages, sections] = await Promise.all([at('nbPages'), at('nbSections')]);
      const named = new Map(sections.docs.map((s) => [s.id, String(s.get('title') ?? '')])), cls = classes?.find((x) => x.id === c)?.name;
      const here = pages.docs.filter((p) => !p.get('deletedAt'));
      if (here.length && uid) await letIn(c, uid);
      await each(here, 6, async (p) => {
        const sid = String(p.get('sid') ?? ''), words = await pageWords(c, p.id).catch(() => ({ notes: '', pictures: '' }));
        out.push({ key: `nb:${c}:${p.id}`, group: 'Class notebooks', title: String(p.get('title') || 'Untitled page'), sub: [cls, named.get(sid)].filter(Boolean).join(' · '), text: [words.notes, words.pictures].filter(Boolean).join('\n'), keys: 'class notebook notes page',
          to: `${ownClass ? '/notebook?' : `/class/${c}?tab=notebook&`}section=${encodeURIComponent(sid)}&page=${encodeURIComponent(p.id)}`, at: Number(p.get('at')) || undefined, icon: 'notebook' });
      });
    }).then(() => { if (live) { setNbEntries(out); work('class notebooks', false); } });
    return () => { live = false; work('class notebooks', false); };
  }, [active, nbKey, uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const entries = useMemo(() => {
    const out: Entry[] = [];
    for (const a of SUITE_APPS) if (a.to && (teacher ? !a.only : !a.teacher)) out.push({ key: 'app:' + a.k, group: 'Apps', title: a.name, text: a.about, to: a.to, icon: a.k, keys: OLD_NAMES[a.k] });
    if (teacher) {
      out.push({ key: 'calls:history', group: 'Apps', title: 'Call history', text: 'Who came to your classes, meetings and calls, and for how long', sub: 'Calendar', to: '/timetable?history', icon: 'timetable', keys: 'Rooms attendance recent calls video call' });
      for (const [t, to, about] of SETTINGS) out.push({ key: 'set:' + t, group: 'Settings', title: t, sub: t === 'Settings' ? about : 'Settings', keys: about, to, icon: 'settings' });
      for (const c of colleagues ?? []) out.push({ key: 'col:' + c.id, group: 'Colleagues', title: c.name, sub: [c.title, c.orgName].filter(Boolean).join(' · ') || 'Colleague', keys: ['colleague teacher', c.email].filter(Boolean).join(' '), to: `/people?p=${encodeURIComponent(c.id)}`, icon: 'person' });
      if (isSuper) {
        for (const [t, tab, about] of SUPER_PAGES) out.push({ key: 'sa:' + tab, group: 'Admin', title: t, sub: 'Super Admin', keys: about, to: `/admin?tab=${tab}`, icon: 'lock' });
        for (const t of allTeachers ?? []) out.push({ key: 'sat:' + t.uid, group: 'Admin', title: t.name || t.email, sub: 'Teacher · Super Admin', keys: t.email, to: `/admin?tab=teachers&q=${encodeURIComponent(t.email || t.name)}`, icon: 'person' });
      }
      for (const o of adminOrgs ?? []) {
        for (const [t, tab, about] of ORG_PAGES) out.push({ key: `oa:${o.id}:${tab}`, group: 'Admin', title: t, sub: `${o.name} · Organisation admin`, keys: about, to: `/org-admin?org=${encodeURIComponent(o.id)}&tab=${tab}`, icon: 'groups' });
        for (const [tuid, t] of Object.entries(o.teachers)) out.push({ key: `oat:${o.id}:${tuid}`, group: 'Admin', title: t.name || t.email, sub: `Teacher at ${o.name}`, keys: [t.email, t.title].filter(Boolean).join(' '), to: `/org-admin?org=${encodeURIComponent(o.id)}&tab=teachers&q=${encodeURIComponent(t.email || t.name)}`, icon: 'person' });
      }
      for (const d of allDocs) out.push({ key: 'doc:' + d.id, group: 'Files', title: d.title || 'Untitled', sub: [KIND_LABEL[d.kind] ?? 'File', d.owner !== uid ? `from ${d.ownerName}` : '', d.path || d.folder || ''].filter(Boolean).join(' · '), text: [textOf[d.id], d.file?.name].filter(Boolean).join('\n'), to: `/doc/${d.id}`, at: ms(d.updatedAt) || ms(d.createdAt), icon: d.kind === 'lesson' ? lessonIcon(d, DOC_ICON.lesson) : DOC_ICON[d.kind] ?? 'archive', keys: d.kind === 'lesson' ? modeKeys(lessonIcon(d, '')) : undefined, picture: isImageFile(d) ? pictureOfDoc(d) : undefined });
      for (const a of archive ?? []) if (!a.deletedAt) out.push({ key: 'arc:' + a.id, group: 'Files', title: a.name, sub: [...(a.kind === 'audio' ? ['Media Editor', 'Recording'] : a.kind === 'video' ? ['Media Editor', 'Video'] : ['My Files', 'Picture']), a.folder].filter(Boolean).join(' · '), text: [a.tags.join(' '), (a.script ?? []).map((l) => l.text).join(' '), scriptOf[a.id]].filter(Boolean).join('\n'), to: a.kind === 'audio' && a.home && !a.link ? `/media/recording/${a.id}` : a.kind === 'video' && a.home && !a.link ? `/media/video/file-${a.id}` : `/my-files?show=files&q=${encodeURIComponent(a.name)}`, at: a.updatedAt || a.createdAt, icon: a.kind === 'audio' ? 'recordings' : a.kind === 'video' ? 'video' : 'archive', picture: a.kind === 'image' ? pictureOfItem(a) : undefined });
      const hubList = (hub.items ?? []).filter((a) => a.status === 'ready');
      const seen = new Set<string>();
      for (const a of hubList) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        out.push({ key: 'hub:' + a.id, group: 'Resource Hub', title: a.title, sub: [a.level, `${a.minutes} min`, a.interaction].filter(Boolean).join(' · '), text: [a.summary, a.focus, a.tags.join(' '), a.worksheet.join(' ')].join('\n'), to: `/resource-hub?activity=${encodeURIComponent(a.id)}`, at: a.publishedAt, icon: 'resourcehub' });
      }
      out.push(...classEntries.map((e) => (switched[e.key] && e.icon !== 'lesson' ? { ...e, icon: MODE_ICON[switched[e.key]], keys: modeKeys(MODE_ICON[switched[e.key]]) } : e)), ...videoEntries);
    }
    for (const c of chats ?? []) {
      const people = Object.entries(c.names).filter(([k]) => k !== me).map(([, v]) => v);
      out.push({ key: 'chat:' + c.id, group: 'Chats', title: c.title || people.join(', ') || 'Chat', sub: c.kind === 'group' ? `${c.members.length} people` : 'Chat', text: people.join(', '), to: `/people?c=${encodeURIComponent(c.id)}`, at: c.lastAt, icon: 'message' });
    }
    out.push(...nbEntries, ...msgEntries);
    return out.map(indexed);
  }, [teacher, allDocs, textOf, archive, scriptOf, videoEntries, hub.items, classEntries, nbEntries, switched, chats, msgEntries, me, uid, colleagues, isSuper, adminOrgs, allTeachers]);

  const status = busy.length ? `Still looking through your ${busy.join(', ')}…` : '';
  return { entries, status };
}
