import { forOthers } from '../lib/lessonWork';
import { plural } from '../lib/count';
import { PHONE } from '../lib/useMedia';
import { LESSON_GAME_ENTRIES, MINI_ENTRIES } from './miniEntries';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useTeacherClasses } from '../lib/coteach';
import { useMyDocs, KIND_LABEL, type SharedDoc } from '../lib/sharedDocs';
import { useArchive } from '../lib/archive';
import { isImageFile, pictureOfDoc, pictureOfItem } from '../lib/pictures';
import { chatTitle, isSelf, useEveryChat } from '../lib/chat';
import { chatMessages } from './chatWords';
import { SUITE_APPS, switchOf } from '../components/AppGrid';
import { libName, opensCantonese, useAppOn, useOrgs, useSuper, useTeachers } from '../lib/admin';
import { useColleagues } from '../lib/sharing';
import { usePublishedHubResources } from '../resourceHub/usePublishedHubResources';
import { kvGet, kvSet } from './kv';
import { fillSome, wordsOfLesson, type Lesson } from './lessonIndex';
import { asText } from './lessonWords';
import { FILE_LESSON } from '../lib/tasks';
import { letIn, pageWords } from '../notebook/words';
import { keptEdits } from '../pdf/edit/records';
import { scanEdits, textNow } from '../pdf/edit/scan';
import { classScriptText, needsClassScript } from '../lib/classScripts';
import { indexed, type Entry, type Indexed } from './engine';
import { learnersOpenIt, MODE_ICON, modeOfItem, type LessonMode } from '../lib/lessonMode';
import { groupOf, isAlone, isSelfPractice, KIND_ICON, kindLabel, kindOfItem } from '../lib/itemKind';
import { onModeChange } from '../lib/lessonModeSwitch';
import type { FileKind } from '../components/FileIcon';
import { appOfKind } from '../lib/kindApp';
import { useThreads } from '../lib/discussion';
import { useLearning } from '../lib/learning';
import { learningPath } from '../lib/learningTab';
import { canBuzz } from '../lib/buzz';

// Everything search looks through, for the person signed in. Names come from what the app already
// loads. The words inside messages and documents are kept in the browser (kv.ts) and topped up with
// only what is new since last time, so the first search is quick and later ones instant.

const ms = (t: unknown) => (t && typeof (t as { toMillis?: () => number }).toMillis === 'function' ? (t as { toMillis: () => number }).toMillis() : typeof t === 'number' ? t : 0);
// A lesson shows its type, and self-practice its book. The type's name also finds it (“face-to-face”,
// “self-practice”) without being shown.
const lessonIcon = (x: { type?: unknown; ltype?: unknown; mode?: unknown; tool?: unknown }, otherwise: string) => {
  const m = modeOfItem(x as { type?: string; ltype?: string; mode?: unknown });
  return m ? MODE_ICON[m] : isSelfPractice(x.type ?? x.ltype) ? KIND_ICON[kindOfItem(x)] : otherwise;
};
const modeKeys = (icon: string) => (icon === MODE_ICON.online ? 'online lesson' : icon === MODE_ICON.devices ? 'face-to-face f2f devices' : icon === MODE_ICON.printouts ? 'face-to-face f2f printouts paper' : icon === KIND_ICON.self ? 'self-practice homework practice' : undefined);
// Names an app had before, or goes by elsewhere: searching for one still finds it.
const OLD_NAMES: Record<string, string> = { feedback: 'Writing feedback Speaking feedback Pronunciation feedback AI conversation', timetable: 'Timetable Rooms Room Video rooms Video call Audio call Phone call someone Calendar Schedule', collab: 'Document Documents Docs', files: 'Personal files Archive Resources library', resourcehub: 'Hub', surveys: 'Survey look Questionnaire Form Poll Feedback Needs analysis Dashboard Theme Design', minigames: 'Games Play Word bridge Pop-ups Maze run Hangman Top prize Double up Double or nothing Quiz', media: 'Recordings Recording Sound editor Videos Video editor Video studio Record together', orgadmin: 'Organisation', people: 'Messages Colleagues chats' };
const DOC_ICON: Record<string, string> = { map: 'files', chart: 'files', talk: 'feedback', write: 'feedback', say: 'feedback', doc: 'collab', flash: 'cards', pd: 'reading', lesson: 'classes', pdf: 'pdf', game: 'games', minigame: 'minigames', survey: 'surveys', file: 'archive' };
// Each setting, opening straight to its part of Settings.
const SETTINGS: [string, string, string][] = [
  ['Settings', '/settings', 'Your name, picture, password, appearance, notifications and more'],
  ['Change your name', '/settings#set-profile', 'Name profile rename'],
  ['Change your picture', '/settings#set-profile', 'Picture avatar photo profile'],
  ['Your profile', '/settings#set-group-you', 'About me, languages, teaching since, what colleagues see'],
  ['Plan and usage', '/settings#set-group-plan', 'My plan, usage, limits, space, storage, video, AI this week, how much AI is left, allowance, percent'],
  ['Password', '/settings#set-sign-in-and-security', 'Add a password, change password, sign in, security'],
  ['Sign out', '/settings#set-account', 'Log out leave'],
  ['Join an organisation', '/settings#set-account', 'Invitation code, school, admin'],
  ['Blocked people', '/settings#set-messages', 'Block, unblock, messages'],
  ['AI and my work', '/settings#set-ai', 'Agree to AI, permission, privacy, turn AI off'],
  ['Download my work', '/settings#set-account', 'Export everything backup zip save copy archived classes marks'],
  ['Delete my account', '/settings#set-account', 'Remove account close'],
  ['Appearance', '/settings#set-appearance-and-this-device', 'Light mode, dark mode, night mode, theme, device'],
  ...(canBuzz() ? [['Vibration', '/settings#set-appearance-and-this-device', 'Vibrate, haptics, buzz, phone'] as [string, string, string]] : []),
  ['Add ELT Suite to your home screen', '/settings#set-appearance-and-this-device', 'App install device phone'],
  ['Text size and reading', '/settings#set-text-size-and-reading', 'Larger text, bigger letters, big writing, clearer font, dyslexia, line focus, high contrast, letter spacing, line spacing, accessibility'],
  ...(typeof window !== 'undefined' && window.matchMedia(PHONE).matches ? [] : [['Keyboard shortcuts', '/settings#set-keyboard-shortcuts', 'Keys, change shortcuts, hotkeys'] as [string, string, string]]),
  ['Ways to start a blank lesson', '/settings#set-editing', 'Editing, lesson ideas, show or hide'],
  ['Get started list', '/settings#set-home', 'Home checklist, show or hide'],
  ['Text toolbar', '/settings#set-text-toolbar', 'Formatting tools, toolbar order'],
  ['Spelling', '/settings#set-spelling', 'British, American, spelling rules for answers'],
  ['Calendar', '/settings#set-calendar', 'Calendar feed, time zone, public holidays, country'],
  ['Picture quality', '/settings#set-pictures', 'Pictures, quality, size'],
  ['Sound effects', '/settings#set-sounds', 'Your own sound effects'],
  ['Sound recordings', '/settings#set-sounds', 'Accents, phonemic chart recordings, British, American'],
  ['Schwa', '/settings#set-schwa', 'Tips, help, assistant, speaks first, hide, turn off, bar'],
  ['Notifications', '/settings#set-messages', 'Turn on, turn off, push notifications, messages, this device'],
  ['Read receipts', '/settings#set-messages', 'Messages, seen, read, ticks'],
  ['Enter to send', '/settings#set-messages', 'Message settings, new line'],
  ['Message sounds', '/settings#set-messages', 'Message settings, chime'],
  ['ELT Suite news and tips', '/settings#set-emails-from-elt-suite', 'Emails, newsletter, unsubscribe, marketing, stop emails'],
  ['Email me about unread messages', '/settings#set-messages', 'Message settings, notifications, emails'],
];
const SUPER_PAGES: [string, string, string][] = [['Overview', 'overview', 'Super Admin'], ['Teachers', 'teachers', 'All teachers'], ['Invitation codes', 'codes', 'Invite teachers'], ['Organisations', 'orgs', 'Schools'], ['Reports', 'reports', 'Reported messages, words we don’t allow'], ['Errors', 'errors', 'What broke for teachers and learners, faults bugs alerts'], ['AI costs', 'ai-costs', 'Costs credits cost intelligence'], ['AI models', 'ai-routing', 'AI routing lab models providers'], ['AI keys', 'ai-keys', 'API key keys Claude Anthropic OpenAI ChatGPT Google Gemini ElevenLabs DeepSeek Runway Microsoft Azure Speech region pronunciation'], ['AI usage and access', 'ai', 'Allowances weekly allowance percent'], ['Use of video', 'video-use', 'Group and one-to-one hours, and what they cost'], ['Apps', 'apps', 'Turn apps on or off, recording online lessons'], ['Sounds for everyone', 'defaults', 'Voice samples, sound effects, recording limit'], ['Keys', 'keys', 'GIF GIPHY key API Stock pictures videos Pexels Pixabay safe search'], ['Payments', 'payments', 'Paddle prices sandbox live webhook subscriptions'], ['Activity', 'activity', 'What happened'], ['Emails', 'emails', 'Email templates, your emails, send an email to teachers, series, news'], ['Super admins', 'supers', 'Who runs ELT Suite'], ['Brand kit', 'brand', 'Logo colours']];
const ORG_PAGES: [string, string, string][] = [['Overview', 'overview', ''], ['Activity', 'activity', ''], ['Teachers', 'teachers', ''], ['Invitations', 'invites', 'Invite teachers, invitation codes'], ['Reports', 'reports', 'Reported messages, posts and people'], ['Admins', 'admins', ''], ['Classes', 'classes', ''], ['Library', 'library', 'Shared files'], ['Rules', 'rules', 'Policies, levels, learner emails, document links, recording lessons'], ['Branding', 'brand', 'Logo'], ['Plan and limits', 'space', 'Space, limits, call minutes']];

type TextCache = { u: number; text: string };
const changedAt = (d: SharedDoc) => Math.max(ms(d.updatedAt), d.searchAt ?? 0);
async function docText(d: SharedDoc): Promise<string> {
  const u = changedAt(d);
  const key = `d:${d.id}`;
  const cached = await kvGet<TextCache>(key);
  if (cached && cached.u === u) return cached.text;
  // A survey is found by its questions in every language, never by what people answered.
  if (d.kind === 'survey') return d.survey ? [d.survey.intro, ...d.survey.sections.flatMap((s) => [s.title, s.text, ...s.questions.flatMap((q) => [q.prompt, ...(q.options ?? []), ...(q.rows ?? [])])]), ...(d.survey.langs ?? []).flatMap((l) => Object.entries(l.words).flatMap(([k, w]) => (k.startsWith('w.') ? [] : [w[1]])))].filter(Boolean).join('\n') : '';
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
  const chats = useEveryChat(active ? me : undefined);
  const hub = usePublishedHubResources();
  const appOn = useAppOn();
  const [msgEntries, setMsgEntries] = useState<Entry[]>([]);
  const [textOf, setTextOf] = useState<Record<string, string>>({});
  const [classEntries, setClassEntries] = useState<Entry[]>([]);
  const learning = useLearning(active && teacher ? uid : undefined);
  const learningEntries = useMemo(() => (learning ?? []).map((c): Entry => ({ key: 'learning:' + c.id, group: 'Classes', title: c.name, sub: 'Learning', text: '', keys: `learner ${c.teacherName}`, to: learningPath(c.id), icon: 'classes' })), [learning]);
  // A lesson switched online or face-to-face while search is open (or in another tab) shows its new
  // icon at once, without fetching every class again.
  const [switched, setSwitched] = useState<Record<string, LessonMode>>({});
  useEffect(() => onModeChange(({ at, mode }) => setSwitched((m) => ({ ...m, ['fileId' in at ? 'doc:' + at.fileId : `lesson:${at.classId}:${at.itemId}`]: mode }))), []);
  const [busy, setBusy] = useState<string[]>([]);
  const work = (k: string, on: boolean) => setBusy((b) => (on ? [...new Set([...b, k])] : b.filter((x) => x !== k)));

  // Messages: every chat's words.
  const chatKey = `${me ?? ''}|` + (chats ?? []).map((c) => c.id + ':' + c.lastAt + ':' + (c.voiceAt ?? 0) + ':' + (c.searchRev ?? 0) + ':' + (c.hidden?.[me ?? ''] ?? 0) + (c.shut ? ':past' : '')).join();
  const lastChats = useRef('');
  useEffect(() => {
    if (!active || !me || !chats || lastChats.current === chatKey) return;
    lastChats.current = chatKey;
    let live = true, found = false;
    work('messages', true);
    const out: Entry[] = [];
    void each(chats, 4, async (c) => {
      const title = chatTitle(c, me);
      // With one other person, their name says it all; what I wrote says so.
      const from = (name: string) => isSelf(c) ? 'Notes to self' : c.kind === 'dm' ? (name === c.names[me] ? `You to ${title}` : title) : name ? `${name} in ${title}` : title;
      for (const r of await chatMessages(me, c)) out.push({ key: `msg:${c.id}:${r.id}`, group: 'Messages', title: from(r.name), ...(c.shut ? { sub: 'Past class' } : {}), text: r.text, to: `/people?c=${encodeURIComponent(c.id)}&m=${encodeURIComponent(r.id)}`, at: r.at, icon: 'message' });
    }).then(() => { if (live) { found = true; setMsgEntries(out); work('messages', false); } });
    // Stopped before the words came: they are still to be fetched.
    return () => { live = false; if (!found) lastChats.current = ''; work('messages', false); };
  }, [active, me, chatKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Words inside Collab documents and scanned PDFs.
  const allDocs = useMemo(() => [...(docs.mine ?? []), ...(docs.withMe ?? []).filter((d) => !docs.mine?.some((m) => m.id === d.id))], [docs.mine, docs.withMe]);
  const docKey = allDocs.filter((d) => d.kind === 'doc' || d.kind === 'pdf').map((d) => d.id + ':' + changedAt(d)).join();
  const lastDocs = useRef('');
  useEffect(() => {
    if (!active || !docs.mine || lastDocs.current === docKey) return;
    lastDocs.current = docKey;
    let live = true, found = false;
    work('documents', true);
    const next: Record<string, string> = {};
    void each(allDocs.filter((d) => d.kind === 'doc' || d.kind === 'pdf'), 6, async (d) => { next[d.id] = await docText(d); }).then(() => { if (live) { found = true; setTextOf(next); work('documents', false); } });
    return () => { live = false; if (!found) lastDocs.current = ''; work('documents', false); };
  }, [active, docKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Words inside lessons: the ones in classes, and lesson files. Teachers only, as where the words are kept.
  const [classLessons, setClassLessons] = useState<Lesson[] | null>(null);
  const [lessonText, setLessonText] = useState<Record<string, { text: string; places: string[] }>>({});
  const lessons = useMemo(() => {
    const files = allDocs.filter((d) => d.kind === 'lesson').map((d): Lesson => ({ key: 'doc:' + d.id, classId: FILE_LESSON + d.id, itemId: d.id, said: d.searchAt ?? 0, at: ms(d.updatedAt) || ms(d.createdAt) }));
    return teacher && uid && docs.mine && classLessons ? [...classLessons, ...files] : null;
  }, [teacher, uid, !!docs.mine, allDocs, classLessons]); // eslint-disable-line react-hooks/exhaustive-deps
  const lessonKey = lessons?.map((l) => `${l.key}:${l.said || l.at}`).join();
  const lastLessons = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!active || !lessons || !uid || lastLessons.current === lessonKey) return;
    lastLessons.current = lessonKey;
    let live = true, found = false;
    work('lessons', true);
    const next: typeof lessonText = {}, none: Lesson[] = [];
    void each(lessons, 6, async (l) => { const w = await wordsOfLesson(l).catch(() => []); if (w) next[l.key] = asText(w); else none.push(l); }).then(() => {
      if (!live) return;
      found = true;
      setLessonText(next);
      work('lessons', false);
      // Lessons from before their words were kept: a few at a time, after everything else, and nobody waits for them.
      void fillSome(uid, none, (l, w) => { if (live) setLessonText((t) => ({ ...t, [l.key]: asText(w) })); }, () => live);
    });
    return () => { live = false; if (!found) lastLessons.current = undefined; work('lessons', false); };
  }, [active, lessonKey, uid]); // eslint-disable-line react-hooks/exhaustive-deps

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
        return { key: 'vid:' + p.id, group: 'Files' as const, title: pr?.title || 'Video', sub: 'Media Editor · Video', text: words, to: `/media/video/${p.id}`, at: ms(p.get('updatedAt')) || undefined, icon: 'video', file: { kind: 'video' as const } };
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
    const out: Entry[] = [], inClasses: Lesson[] = [];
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
        if (x.type !== 'material' && x.type !== 'flashcards') inClasses.push({ key: `lesson:${c.id}:${it.id}`, classId: c.id, itemId: it.id, said: Number(x.searchAt) || 0, at: Math.max(x.worked?.at ?? 0, ms(x.updatedAt)) || ms(x.createdAt) });
        out.push({ key: `lesson:${c.id}:${it.id}`, group: 'Lessons', title: String(x.title || 'Lesson'), sub: [cls.name, topicName.get(x.topicId) ?? '', groupOf(x) === 'lesson' && !isAlone(x) ? '' : kindLabel(x)].filter(Boolean).join(' · '), text: outline, to: `/class/${c.id}/lesson/${it.id}`, at: Math.max(x.worked?.at ?? 0, ms(x.updatedAt)) || ms(x.createdAt) || undefined, icon: lessonIcon(x, 'lesson'), file: { kind: 'lesson', sub: modeOfItem(x) ?? String(x.type ?? '') }, keys: modeKeys(lessonIcon(x, 'lesson')) });
      }
      for (const l of learners?.docs ?? []) {
        const x = l.data();
        out.push({ key: `learner:${c.id}:${l.id}`, group: 'Learners', title: String(x.displayName || 'Learner'), sub: cls.name, keys: ['learner student pupil', x.email, x.realName].filter(Boolean).join(' '), to: `/class/${c.id}?learner=${encodeURIComponent(l.id)}`, icon: 'person' });
      }
    }).then(() => { if (live) { setClassEntries(out); setClassLessons(inClasses); work('classes', false); } });
    return () => { live = false; work('classes', false); };
  }, [active, classKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // A learner's own lessons and practice, as they are on their Home, and the discussions they can read.
  const learnerClass = active && profile?.role === 'learner' ? profile.classId : '', learnerId = profile?.role === 'learner' ? profile.learnerId : undefined;
  const threads = useThreads(learnerClass, learnerClass && uid ? { uid, name: '', teacher: false } : null);
  useEffect(() => {
    if (!learnerClass) return;
    let live = true;
    work('lessons', true);
    void Promise.all(['items', 'topics'].map((name) => getDocs(query(collection(db, 'classes', learnerClass, name), where('hidden', '==', false))))).then(([items, topics]) => {
      const topic = new Map(topics.docs.map((t) => [t.id, t.data()]));
      const out = items.docs.flatMap((it): Entry[] => {
        const x = it.data(), under = x.topicId ? topic.get(x.topicId) : undefined;
        if (x.deletedAt || (x.topicId && !under) || forOthers({ ...x, id: it.id }, learnerId)) return [];
        // A lesson on paper, or one that is locked, doesn't open: Home says so beside it.
        const opens = !x.locked && !under?.locked && learnersOpenIt(modeOfItem(x));
        const icon = lessonIcon(x, 'lesson');
        return [{ key: `lesson:${learnerClass}:${it.id}`, group: 'Lessons', title: String(x.title || 'Lesson'), sub: String(under?.name ?? ''), to: opens ? `/learn/${it.id}` : '/', at: ms(x.updatedAt) || ms(x.createdAt) || undefined, icon, file: { kind: 'lesson', sub: modeOfItem(x) ?? String(x.type ?? '') }, keys: modeKeys(icon) }];
      });
      if (live) setClassEntries(out);
    }).catch(() => {}).finally(() => { if (live) work('lessons', false); });
    return () => { live = false; work('lessons', false); };
  }, [learnerClass, learnerId]); // eslint-disable-line react-hooks/exhaustive-deps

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
    // What is in an app that is off for this teacher isn't found either (components/AppGate).
    const has = (...apps: string[]) => !teacher || apps.some((k) => appOn(k));
    if (teacher && has('minigames')) out.push(...MINI_ENTRIES, ...LESSON_GAME_ENTRIES);
    for (const a of SUITE_APPS) if (a.to && (teacher ? a.only === 'owner' ? opensCantonese(auth.currentUser?.email) : !a.only && (a.k === 'people' ? has('messages', 'colleagues') : has(switchOf(a.k))) : !a.teacher)) out.push({ key: 'app:' + a.k, group: 'Apps', title: a.name, text: a.about, to: a.to, icon: a.k, keys: OLD_NAMES[a.k] });
    if (teacher) {
      if (has('timetable')) out.push({ key: 'calls:history', group: 'Apps', title: 'Call history', text: 'Who came to your classes, meetings and calls, and for how long', sub: 'Calendar', to: '/timetable?history', icon: 'timetable', keys: 'Rooms attendance recent calls video call' });
      for (const [t, to, about] of SETTINGS) out.push({ key: 'set:' + t, group: 'Settings', title: t, sub: t === 'Settings' ? about : 'Settings', keys: about, to, icon: 'settings' });
      for (const c of has('colleagues') ? colleagues ?? [] : []) out.push({ key: 'col:' + c.id, group: 'Colleagues', title: c.name, sub: [c.title, c.orgName].filter(Boolean).join(' · ') || 'Colleague', keys: ['colleague teacher', c.email].filter(Boolean).join(' '), to: `/people?p=${encodeURIComponent(c.id)}`, icon: 'person' });
      if (isSuper) {
        for (const [t, tab, about] of SUPER_PAGES) out.push({ key: 'sa:' + tab, group: 'Admin', title: t, sub: 'Super Admin', keys: about, to: `/admin?tab=${tab}`, icon: 'lock' });
        for (const t of allTeachers ?? []) out.push({ key: 'sat:' + t.uid, group: 'Admin', title: t.name || t.email, sub: 'Teacher · Super Admin', keys: t.email, to: `/admin?tab=teachers&q=${encodeURIComponent(t.email || t.name)}`, icon: 'person' });
      }
      for (const o of adminOrgs ?? []) {
        for (const [t, tab, about] of ORG_PAGES) out.push({ key: `oa:${o.id}:${tab}`, group: 'Admin', title: tab === 'library' ? libName(o) : t, sub: `${o.name} · Organisation admin`, keys: tab === 'library' ? `Library ${about}` : about, to: `/org-admin?org=${encodeURIComponent(o.id)}&tab=${tab}`, icon: 'groups' });
        for (const [tuid, t] of Object.entries(o.teachers)) out.push({ key: `oat:${o.id}:${tuid}`, group: 'Admin', title: t.name || t.email, sub: `Teacher at ${o.name}`, keys: [t.email, t.title].filter(Boolean).join(' '), to: `/org-admin?org=${encodeURIComponent(o.id)}&tab=teachers&q=${encodeURIComponent(t.email || t.name)}`, icon: 'person' });
      }
      for (const d of allDocs) if (has('files', appOfKind(d.kind))) out.push({ key: 'doc:' + d.id, group: 'Files', title: d.title || 'Untitled', sub: [KIND_LABEL[d.kind] ?? 'File', d.owner !== uid ? `from ${d.ownerName}` : '', d.path || d.folder || ''].filter(Boolean).join(' · '), text: [textOf[d.id], lessonText['doc:' + d.id]?.text, d.file?.name].filter(Boolean).join('\n'), places: lessonText['doc:' + d.id]?.places, to: `/doc/${d.id}`, at: ms(d.updatedAt) || ms(d.createdAt), icon: d.kind === 'lesson' ? lessonIcon(d, DOC_ICON.lesson) : DOC_ICON[d.kind] ?? 'archive', file: { kind: d.kind as FileKind, sub: d.kind === 'lesson' ? modeOfItem(d) ?? d.ltype : undefined }, keys: d.kind === 'lesson' ? modeKeys(lessonIcon(d, '')) : undefined, picture: isImageFile(d) ? pictureOfDoc(d) : undefined });
      for (const a of archive ?? []) if (!a.deletedAt && has('files', a.kind === 'image' ? 'files' : 'media')) out.push({ key: 'arc:' + a.id, group: 'Files', title: a.name, sub: [...(a.kind === 'audio' ? ['Media Editor', 'Recording'] : a.kind === 'video' ? ['Media Editor', 'Video'] : ['My Files', 'Picture']), a.folder].filter(Boolean).join(' · '), text: [a.tags.join(' '), (a.script ?? []).map((l) => l.text).join(' '), scriptOf[a.id]].filter(Boolean).join('\n'), to: a.kind === 'audio' && a.home && !a.link ? `/media/recording/${a.id}` : a.kind === 'video' && a.home && !a.link ? `/media/video/file-${a.id}` : `/my-files?show=files&q=${encodeURIComponent(a.name)}`, at: a.updatedAt || a.createdAt, icon: a.kind === 'audio' ? 'recordings' : a.kind === 'video' ? 'video' : 'archive', file: { kind: a.kind as FileKind }, picture: a.kind === 'image' ? pictureOfItem(a) : undefined });
      const hubList = has('resourcehub') ? (hub.items ?? []).filter((a) => a.status === 'ready') : [];
      const seen = new Set<string>();
      for (const a of hubList) {
        if (seen.has(a.id)) continue;
        seen.add(a.id);
        out.push({ key: 'hub:' + a.id, group: 'Resource Hub', title: a.title, sub: [a.level, `${a.minutes} min`, a.interaction].filter(Boolean).join(' · '), text: [a.summary, a.focus, a.tags.join(' '), a.worksheet.join(' ')].join('\n'), to: `/resource-hub?activity=${encodeURIComponent(a.id)}`, at: a.publishedAt, icon: 'resourcehub' });
      }
      if (has('classes')) out.push(...learningEntries);
      out.push(...(has('classes') ? classEntries : []).map((e) => (lessonText[e.key] ? { ...e, text: [lessonText[e.key].text, e.text].filter(Boolean).join('\n'), places: lessonText[e.key].places } : e)).map((e) => (switched[e.key] && e.icon !== 'lesson' ? { ...e, icon: MODE_ICON[switched[e.key]], file: { kind: 'lesson' as const, sub: switched[e.key] }, keys: modeKeys(MODE_ICON[switched[e.key]]) } : e)), ...(has('files', 'media') ? videoEntries : []));
    } else {
      out.push(...classEntries);
      for (const t of threads) if (t.approved && !t.hidden) out.push({ key: 'thread:' + t.id, group: 'Discussions', title: t.title, text: t.body, to: `/discuss/${t.id}`, at: t.lastAt, icon: 'discussion' });
    }
    for (const c of has('messages') ? chats ?? [] : []) {
      const people = Object.entries(c.names).filter(([k]) => k !== me).map(([, v]) => v);
      out.push({ key: 'chat:' + c.id, group: 'Chats', title: chatTitle(c, me ?? ''), sub: c.shut ? 'Past class' : c.kind === 'group' ? plural(c.members.length, 'person', 'people') : 'Chat', text: [...people, c.shut?.name].filter(Boolean).join(', '), to: `/people?c=${encodeURIComponent(c.id)}`, at: c.lastAt, icon: 'message' });
    }
    out.push(...(has('classes') ? nbEntries : []), ...(has('messages') ? msgEntries : []));
    return out.map(indexed);
  }, [teacher, allDocs, textOf, lessonText, archive, scriptOf, videoEntries, hub.items, classEntries, learningEntries, nbEntries, switched, chats, msgEntries, me, uid, colleagues, isSuper, adminOrgs, allTeachers, threads, appOn]);

  const status = busy.length ? `Still looking through your ${busy.join(', ')}…` : '';
  return { entries, status };
}
