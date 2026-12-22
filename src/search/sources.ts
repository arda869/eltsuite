import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useTeacherClasses } from '../lib/coteach';
import { useMyDocs, KIND_LABEL, type SharedDoc } from '../lib/sharedDocs';
import { useArchive } from '../lib/archive';
import { msgsCol, useChats, type Chat } from '../lib/chat';
import { SUITE_APPS } from '../components/AppGrid';
import { useOrgs, useSuper, useTeachers } from '../lib/admin';
import { useColleagues } from '../lib/sharing';
import { usePublishedHubResources } from '../resourceHub/usePublishedHubResources';
import { kvGet, kvSet } from './kv';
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
const modeKeys = (icon: string) => (icon === MODE_ICON.online ? 'online lesson' : icon === MODE_ICON.devices ? 'face-to-face f2f devices' : icon === MODE_ICON.f2f ? 'face-to-face f2f printouts paper' : icon === KIND_ICON.self ? 'self-practice homework practice' : undefined);
// Names an app had before, or goes by elsewhere: searching for one still finds it.
const OLD_NAMES: Record<string, string> = { design: 'Designer', collab: 'Document Documents Docs', files: 'Personal files Archive Resources library', resourcehub: 'Hub', video: 'Video studio', recordings: 'Recording Sound editor', development: 'Development Studio Coach', orgadmin: 'Organisation', timetable: 'Rooms Room Video rooms Video call Audio call Phone call someone Calendar Schedule' };
const DOC_ICON: Record<string, string> = { doc: 'collab', flash: 'cards', pd: 'reading', lesson: 'classes', pdf: 'pdf', design: 'design', game: 'games', file: 'archive' };
const GUIDE: [string, string][] = [['start', 'One place for all your teaching'], ['blend', 'Teach your way: choose your blend'], ['lessons', 'Lessons and tasks'], ['questions', 'Question types'], ['notation', 'Language notation'], ['live', 'Teaching live'], ['games', 'Games and activities'], ['progress', 'Marking and progress'], ['studio', 'Studio: record and edit sound'], ['print', 'PDFs, printing and worksheets'], ['files', 'My Files and their apps'], ['week', 'Timetable and video rooms'], ['share', 'Colleagues and Messages'], ['org', 'Running an organisation']];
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
  ['Calendar', '/settings#set-calendar', 'Timetable, calendar feed, time zone'],
  ['Picture quality and storage', '/settings#set-pictures-and-storage', 'Pictures, space, storage, quality'],
  ['Sound effects', '/settings#set-sound-effects', 'Your own sound effects'],
  ['Sound recordings', '/settings#set-sound-recordings', 'Accents, phonemic chart recordings, British, American'],
  ['Message settings', '/settings#set-messages', 'Notifications, emails, sounds, Enter to send'],
  ['Feature tips', '/settings#set-feature-tips', 'Tips about features, quiet hours'],
  ['Teacher’s Companion settings', '/settings#set-teacher-s-companion', 'What the Companion can read, coaching style'],
];
const SUPER_PAGES: [string, string, string][] = [['Overview', 'overview', 'Super Admin'], ['Teachers', 'teachers', 'All teachers'], ['Invitation codes', 'codes', 'Invite teachers'], ['Organisations', 'orgs', 'Schools'], ['AI cost intelligence', 'ai-costs', 'Costs credits'], ['AI usage and access', 'ai', 'Allowances'], ['Apps', 'apps', 'Turn apps on or off, recording online lessons'], ['Sounds for everyone', 'defaults', 'Game music, voices, recording limit'], ['Stock', 'stock', 'Stock pictures videos sounds music keys key API Pexels Pixabay safe search'], ['Activity', 'activity', 'What happened'], ['Super admins', 'supers', 'Who runs ELT Suite'], ['Brand kit', 'brand', 'Logo colours']];
const ORG_PAGES: [string, string, string][] = [['Overview', 'overview', ''], ['Activity', 'activity', ''], ['Teachers', 'teachers', ''], ['Invitations', 'invites', 'Invite teachers, invitation codes'], ['Admins', 'admins', ''], ['Classes', 'classes', ''], ['Library', 'library', 'Shared files'], ['Rules', 'rules', 'Policies, levels, learner emails, document links, recording lessons'], ['Branding', 'brand', 'Logo, colour'], ['Plan and limits', 'space', 'Space, limits, call minutes']];

type MsgRow = { id: string; at: number; text: string; name: string };
type MsgCache = { upTo: number; revision: number; hiddenBefore: number; rows: MsgRow[] };
const PER_CHAT = 3000;

async function chatMessages(me: string, c: Chat): Promise<MsgRow[]> {
  const key = `m:${me}:${c.id}`;
  const revision = c.searchRev ?? 0;
  const hiddenBefore = c.hidden?.[me] ?? 0;
  const previous = await kvGet<MsgCache>(key);
  // An edit or deletion can change an old message without moving lastAt. A cleared chat can
  // also reveal stale local text if its hidden marker is ignored. Refetch on either change.
  const cached = previous?.revision === revision && previous.hiddenBefore === hiddenBefore
    ? previous : { upTo: 0, revision, hiddenBefore, rows: [] };
  if (c.lastAt <= cached.upTo) return cached.rows;
  const since = cached.upTo;
  const snap = await getDocs(since ? query(msgsCol(c.id), where('at', '>', since), orderBy('at', 'asc'), limit(2000)) : query(msgsCol(c.id), orderBy('at', 'desc'), limit(1500)));
  const fresh = snap.docs.map((d) => { const x = d.data(); return { id: d.id, at: Number(x.at) || 0, text: x.deleted ? '' : String(x.text ?? x.share?.title ?? x.file?.title ?? ''), name: String(x.name ?? '') }; });
  const byId = new Map(cached.rows.map((r) => [r.id, r]));
  for (const r of fresh) byId.set(r.id, r);
  const rows = [...byId.values()].filter((r) => r.text && r.at > hiddenBefore).sort((a, b) => a.at - b.at).slice(-PER_CHAT);
  const upTo = Math.max(since, ...fresh.map((r) => r.at));
  void kvSet(key, { upTo, revision, hiddenBefore, rows });
  return rows;
}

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
      text = s.docs.sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))).map((x) => String(x.get('text') ?? '')).join('\n');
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
      for (const r of await chatMessages(me, c)) out.push({ key: `msg:${c.id}:${r.id}`, group: 'Messages', title: r.name ? `${r.name} in ${title}` : title, text: r.text, to: `/messages?c=${encodeURIComponent(c.id)}&m=${encodeURIComponent(r.id)}`, at: r.at, icon: 'message' });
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
  const mediaKey = (archive ?? []).filter((a) => (a.kind === 'audio' || a.kind === 'video') && !a.script?.length && a.home && !a.home.classId.startsWith('user:')).map((a) => a.id + ':' + (a.updatedAt || a.createdAt)).join();
  useEffect(() => {
    if (!active || !archive || !uid) return;
    let live = true;
    work('scripts', true);
    const next: Record<string, string> = {};
    const list = archive.filter((a) => (a.kind === 'audio' || a.kind === 'video') && !a.script?.length && a.home && !a.home.classId.startsWith('user:'));
    void each(list, 6, async (a) => {
      const key = `s:${a.id}`, u = a.updatedAt || a.createdAt;
      const cached = await kvGet<TextCache>(key);
      if (cached && cached.u === u) { next[a.id] = cached.text; return; }
      const d = await getDoc(doc(db, 'classes', a.home!.classId, 'mediaScripts', a.home!.mediaId)).catch(() => null);
      const text = ((d?.get('script') ?? []) as { text?: string }[]).map((l) => l.text ?? '').join(' ');
      next[a.id] = text;
      void kvSet(key, { u, text });
    }).then(async () => {
      const projects = await getDocs(collection(db, 'users', uid, 'videoProjects')).catch(() => null);
      const vids: Entry[] = (projects?.docs ?? []).map((p) => {
        const pr = p.get('project') as { title?: string; tracks?: { clips?: { text?: string; description?: string; name?: string }[] }[] } | undefined;
        const words = (pr?.tracks ?? []).flatMap((t) => t.clips ?? []).map((c) => [c.text, c.description, c.name].filter(Boolean).join(' ')).join('\n');
        return { key: 'vid:' + p.id, group: 'Files', title: pr?.title || 'Video', sub: 'Video editor', text: words, to: `/studio/video/${p.id}`, at: Number(p.get('updatedAt')) || undefined, icon: 'video' };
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

  const entries = useMemo(() => {
    const out: Entry[] = [];
    for (const a of SUITE_APPS) if (a.to && (teacher || !a.teacher)) out.push({ key: 'app:' + a.k, group: 'Apps', title: a.name, text: a.about, to: a.to, icon: a.k, keys: OLD_NAMES[a.k] });
    if (teacher) {
      out.push({ key: 'calls:history', group: 'Apps', title: 'Call history', text: 'Who came to your classes, meetings and calls, and for how long', sub: 'Timetable', to: '/timetable?history', icon: 'timetable', keys: 'Rooms attendance recent calls video call' });
      for (const [id, t] of GUIDE) out.push({ key: 'guide:' + id, group: 'Help', title: t, sub: 'Guide', to: `/guide#${id}`, icon: 'help' });
      for (const [t, to, about] of SETTINGS) out.push({ key: 'set:' + t, group: 'Settings', title: t, sub: t === 'Settings' ? about : 'Settings', keys: about, to, icon: 'settings' });
      for (const c of colleagues ?? []) out.push({ key: 'col:' + c.id, group: 'Colleagues', title: c.name, sub: [c.title, c.orgName].filter(Boolean).join(' · ') || 'Colleague', keys: ['colleague teacher', c.email].filter(Boolean).join(' '), to: `/colleagues?p=${encodeURIComponent(c.id)}`, icon: 'person' });
      if (isSuper) {
        for (const [t, tab, about] of SUPER_PAGES) out.push({ key: 'sa:' + tab, group: 'Admin', title: t, sub: 'Super Admin', keys: about, to: `/admin?tab=${tab}`, icon: 'lock' });
        for (const t of allTeachers ?? []) out.push({ key: 'sat:' + t.uid, group: 'Admin', title: t.name || t.email, sub: 'Teacher · Super Admin', keys: t.email, to: `/admin?tab=teachers&q=${encodeURIComponent(t.email || t.name)}`, icon: 'person' });
      }
      for (const o of adminOrgs ?? []) {
        for (const [t, tab, about] of ORG_PAGES) out.push({ key: `oa:${o.id}:${tab}`, group: 'Admin', title: t, sub: `${o.name} · Organisation admin`, keys: about, to: `/org-admin?org=${encodeURIComponent(o.id)}&tab=${tab}`, icon: 'groups' });
        for (const [tuid, t] of Object.entries(o.teachers)) out.push({ key: `oat:${o.id}:${tuid}`, group: 'Admin', title: t.name || t.email, sub: `Teacher at ${o.name}`, keys: [t.email, t.title].filter(Boolean).join(' '), to: `/org-admin?org=${encodeURIComponent(o.id)}&tab=teachers&q=${encodeURIComponent(t.email || t.name)}`, icon: 'person' });
      }
      for (const d of allDocs) out.push({ key: 'doc:' + d.id, group: 'Files', title: d.title || 'Untitled', sub: [KIND_LABEL[d.kind] ?? 'File', d.owner !== uid ? `from ${d.ownerName}` : '', d.path || d.folder || ''].filter(Boolean).join(' · '), text: [textOf[d.id], d.file?.name].filter(Boolean).join('\n'), to: `/doc/${d.id}`, at: ms(d.updatedAt) || ms(d.createdAt), icon: d.kind === 'lesson' ? lessonIcon(d, DOC_ICON.lesson) : DOC_ICON[d.kind] ?? 'archive', keys: d.kind === 'lesson' ? modeKeys(lessonIcon(d, '')) : undefined });
      for (const a of archive ?? []) if (!a.deletedAt) out.push({ key: 'arc:' + a.id, group: 'Files', title: a.name, sub: ['My Files', a.kind === 'audio' ? 'Recording' : a.kind, a.folder].filter(Boolean).join(' · '), text: [a.tags.join(' '), (a.script ?? []).map((l) => l.text).join(' '), scriptOf[a.id]].filter(Boolean).join('\n'), to: a.kind === 'audio' && a.home && !a.link ? `/studio/sound/${a.id}` : a.kind === 'video' && a.home && !a.link ? `/studio/video/file-${a.id}` : `/my-files?show=files&q=${encodeURIComponent(a.name)}`, at: a.updatedAt || a.createdAt, icon: a.kind === 'audio' ? 'recordings' : a.kind === 'video' ? 'video' : 'archive' });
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
      out.push({ key: 'chat:' + c.id, group: 'Chats', title: c.title || people.join(', ') || 'Chat', sub: c.kind === 'group' ? `${c.members.length} people` : 'Chat', text: people.join(', '), to: `/messages?c=${encodeURIComponent(c.id)}`, at: c.lastAt, icon: 'message' });
    }
    out.push(...msgEntries);
    return out.map(indexed);
  }, [teacher, allDocs, textOf, archive, scriptOf, videoEntries, hub.items, classEntries, switched, chats, msgEntries, me, uid, colleagues, isSuper, adminOrgs, allTeachers]);

  const status = busy.length ? `Still looking through your ${busy.join(', ')}…` : '';
  return { entries, status };
}
