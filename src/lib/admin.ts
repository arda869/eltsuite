import { siteOrigin } from './site';
import { useEffect, useState } from 'react';
import { notSession } from './classes';
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { auth, db } from './firebase';
import { useAuth } from './auth';
import { OWNER_EMAIL } from './phonAudio';
import { aiWithPlan, type AiGrant } from '../../functions/ai/access.js';
import { ORG_PLANS, PLANS, TEACHER_PLANS, planOf, spaceAfter, spaceOf, type Plan } from './plans';

// Running ELT Suite: every teacher's account (plan, space, paused or not, which apps they have),
// organisations with their own admins, and switches for the apps. Only the app's owner changes
// these; an organisation's admins see their organisation.

export { ORG_PLANS, PLANS, TEACHER_PLANS, planOf, type Plan };
export type Account = {
  teacherTrainer?: boolean; // Super Admin grant for independent teacher-training courses.
  over?: boolean; // over its space, as measured by scripts/space.mjs
  usedBytes?: number;
  lessonBytes?: number; // what the teacher's lessons take, as measured
  plan?: Plan; limitGb?: number; /** What they pay for, noted by the server (functions/payments/plans.js). */ paidPlan?: { plan: Plan; was?: Plan; set?: Plan }; suspended?: boolean; deletionRequested?: boolean; deleted?: boolean; org?: string | null; features?: Record<string, boolean>; name?: string; email?: string; note?: string };
// logo: the square mark, for small places; wide: the long logo, for worksheets and invitations.
export type Brand = { color?: string; logo?: string; wide?: string };
// A logo as a PNG data URL, transparency kept, no bigger than max on its longest side.
export async function logoToData(f: Blob, max: number): Promise<string> {
  const bmp = await createImageBitmap(f);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const png = c.toDataURL('image/png');
  // A photo-like logo can be large as a PNG: then a JPEG on white.
  if (png.length < 220_000) return png;
  const g = c.getContext('2d')!;
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
// What an organisation decides for its teachers and their classes.
export type NameChoice = 'first' | 'initial' | 'full' | 'nick';
export type EmailChoice = 'off' | 'optional' | 'required';
export const NAME_CHOICES: { v: NameChoice; label: string }[] = [
  { v: 'first', label: 'First name only' },
  { v: 'initial', label: 'First name and initial' },
  { v: 'full', label: 'Full name' },
  { v: 'nick', label: 'A nickname the teacher gives' },
];
export const EMAIL_CHOICES: { v: EmailChoice; label: string }[] = [
  { v: 'off', label: 'Not collected' },
  { v: 'optional', label: 'Optional' },
  { v: 'required', label: 'Required' },
];
// What teachers in an organisation may choose; every choice when the organisation leaves it open.
export const nameChoicesOf = (p?: OrgPolicy | null): NameChoice[] => (p?.nameChoices?.length ? p.nameChoices : p?.names ? [p.names] : NAME_CHOICES.map((c) => c.v));
export const emailChoicesOf = (p?: OrgPolicy | null): EmailChoice[] => (p?.emailChoices?.length ? p.emailChoices : p?.learnerEmails ? [p.learnerEmails === 'none' ? 'off' : p.learnerEmails] : EMAIL_CHOICES.map((c) => c.v));
// The settings a new class in the organisation starts with.
export function classDefaults(p?: OrgPolicy | null) {
  const n = nameChoicesOf(p);
  const e = emailChoicesOf(p);
  return { ...(n.length < NAME_CHOICES.length ? { profile: { names: n.includes('full') ? 'full' : n[0] } } : {}), ...(e.length < EMAIL_CHOICES.length ? { accounts: { email: e.includes('optional') ? 'optional' : e[0] } } : {}) };
}
type MessagePolicy = import('../../functions/messaging/class-rules.js').MessagePolicy;
export type OrgPolicy = {
  surveys?: 'class' | 'org' | 'anyone'; // who a survey may be sent to, and its dashboard shown to; without it, as for document links
  surveyThemes?: boolean; // AI may sort what people write in a survey into themes (off until turned on)
  docLinks?: 'anyone' | 'org'; // maximum audience for links to collaborative documents
  levels?: { cefr?: boolean; custom?: string[] }; // the levels classes can have: CEFR, the organisation's own, or both
  createClasses?: boolean; // false: admins make the classes for their teachers
  seeEmails?: boolean; // whether teachers see their learners' emails
  learnerEmails?: 'none' | 'optional' | 'required'; // learners join with a PIN, and an email when asked for
  names?: 'full' | 'first' | 'initial'; // older: one way names show; now nameChoices
  nameChoices?: NameChoice[]; // the ways of showing learners' names teachers may choose from (none: all)
  emailChoices?: EmailChoice[]; // the learner-email settings teachers may choose from (none: all)
  apps?: Record<string, boolean>; // apps on or off for its teachers
  profiles?: boolean; // teachers are asked for a profile their colleagues see
  profileFields?: ProfileField[]; // what the profile asks for, in order
  stock?: boolean; // false: its teachers can't search stock pictures (functions/stock/search.js checks it too)
  externalTrainees?: boolean; // teacher trainers may add teachers from outside the organisation to training classes
  recordLessons?: boolean; // teachers may record online lessons (off until turned on, and only once a super admin has turned recording on)
  messages?: MessagePolicy; // the most its teachers can choose for messages in their classes (functions/messaging/class-rules.js)
  discussions?: { on?: boolean }; // false: no class has discussions
  voiceNotes?: boolean; // false: its teachers and learners can't send voice notes; older ones still play
  voiceWords?: boolean; // false: what is said in a voice note isn't written down, so no voice goes to the transcription service
  recordCallMedia?: boolean; // false: call attendance keeps who joined and when, but not microphone or camera
};
export type Org = { id: string; name: string; plan: Plan; limitGb: number; adminEmails: string[]; teachers: Record<string, { name: string; email: string; title?: string; gb?: number; trainer?: boolean; invite?: string; tags?: string[] }>; tags?: Record<string, { name: string }>; perTeacherGb?: number; drives?: Record<string, { name: string; quotaGb: number; access?: DriveAccess }>; brand?: Brand; libraryName?: string; ttForms?: Record<string, { id: string; name: string; about?: string; fields: { id: string; label: string; kind: 'short' | 'long' | 'rating' | 'check'; hint?: string }[] }>; outside?: 'anyone' | 'org'; policy?: OrgPolicy; allow?: { trainers?: boolean; apps?: Record<string, boolean> }; limits?: OrgLimits; usage?: OrgUsage; createdAt?: unknown }; // allow: what the owner lets the organisation turn on
// What a super admin lets an organisation have (a limit that is not set: no limit), and what it uses.
// The database rules keep it within them (see firestore.rules, orgHasRoom and countedIn).
export type LimitKey = 'teachers' | 'classes' | 'learners' | 'callMinutes';
export type OrgLimits = Partial<Record<LimitKey, number>>;
export type OrgUsage = { classes?: number; learners?: number; callMinutes?: number; recordedMinutes?: number; month?: string; bytes?: number; at?: number };
export type Teacher = { uid: string; name: string; email: string; avatar?: string; createdAt?: number; usedBytes?: number }; // usedBytes: what their files take, as their app last measured

export const APP_KEYS: { k: string; name: string }[] = [
  { k: 'classes', name: 'Classes' },
  { k: 'files', name: 'My Files' },
  { k: 'messages', name: 'Messages' },
  { k: 'colleagues', name: 'Colleagues' },
];

const orgOf = (id: string, d: Record<string, unknown>): Org => {
  const x = d as Partial<Org>;
  return { ...x, id, name: x.name ?? 'Organisation', plan: x.plan ?? 'school', limitGb: x.limitGb ?? 50, adminEmails: x.adminEmails ?? [], teachers: x.teachers ?? {} } as Org;
};
const lower = (s?: string | null) => (s ?? '').trim().toLowerCase();
// The levels a class can have here: the organisation's choice, or CEFR.
export const CEFR = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export function levelsFor(o: Org | null | undefined): string[] {
  const l = o?.policy?.levels;
  const list = [...(l?.cefr === false ? [] : CEFR), ...(l?.custom ?? [])];
  return list.length ? [...list, 'Mixed'] : [...CEFR, 'Mixed'];
}
// The organisation library's name: the admins' choice, or the organisation's name.
export const libDefault = (o: Org) => `${o.name} Files`;
export const libName = (o: Org | null | undefined) => (o ? o.libraryName?.trim() || libDefault(o) : 'Organisation Files');
export const isOwnerEmail = (e?: string | null) => lower(e) === OWNER_EMAIL;
/** Cantonese is for the owner's two accounts. The second opens nothing else of the owner's (functions/cantonese/owner.js, firestore.rules). */
export const opensCantonese = (e?: string | null) => isOwnerEmail(e) || lower(e) === 'arda@eltsuite.com';

// Super admins: the owner, always, and every account a super admin has made one
// (superAdmins/{email}, by a verified email). They run all of ELT Suite, as the owner does.
export type SuperAdmin = { email: string; name?: string; by?: string; byName?: string; at?: number };
export function useSuper(): boolean | null {
  const { user } = useAuth();
  const email = lower(user?.email);
  const verified = (user as { emailVerified?: boolean } | null)?.emailVerified !== false;
  const [on, setOn] = useState<{ email: string; v: boolean } | null>(null);
  useEffect(() => {
    if (!email || isOwnerEmail(email) || !verified || email.endsWith('@learners.lesson-lit.firebaseapp.com')) return;
    return onSnapshot(
      doc(db, 'superAdmins', email),
      (s) => setOn({ email, v: s.exists() }),
      () => setOn({ email, v: false }),
    );
  }, [email, verified]);
  if (!user) return false;
  if (isOwnerEmail(email)) return true;
  if (!email || !verified) return false;
  return on?.email === email ? on.v : null;
}
export function useSuperAdmins(on: boolean) {
  const [list, setList] = useState<SuperAdmin[] | null>(null);
  useEffect(() => {
    if (!on) return;
    return onSnapshot(
      collection(db, 'superAdmins'),
      (s) => setList(s.docs.map((d) => ({ ...(d.data() as SuperAdmin), email: d.id })).sort((a, b) => a.email.localeCompare(b.email))),
      () => setList([]),
    );
  }, [on]);
  return list;
}
export const addSuperAdmin = (email: string, name: string, me: { uid: string; name: string }) =>
  setDoc(doc(db, 'superAdmins', lower(email)), { name: name.trim().slice(0, 80), by: me.uid, byName: me.name.slice(0, 80), at: Date.now() });
export const removeSuperAdmin = (email: string) => deleteDoc(doc(db, 'superAdmins', lower(email)));


// This account's own settings: its plan, its space and whether it is paused.
export function useAccount(uid?: string) {
  const [a, setA] = useState<Account | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'accounts', uid),
      (s) => setA((s.data() as Account) ?? {}),
      () => setA({}),
    );
  }, [uid]);
  return a;
}
export const limitBytes = (a: Account | null) => spaceOf(a) * 1024 * 1024 * 1024;

// The switches for everyone; null until they have loaded.
function useFeatureDoc() {
  const [f, setF] = useState<Record<string, boolean> | null>(null);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'admin', 'features'),
        (s) => setF(((s.data() ?? {}) as { apps?: Record<string, boolean> }).apps ?? {}),
        () => setF({}),
      ),
    [],
  );
  return f;
}
const NO_FEATURES: Record<string, boolean> = {};
export const useFeatures = () => useFeatureDoc() ?? NO_FEATURES;
// Apps still early: off for everyone unless a super admin turns them on, for a teacher, an organisation
// or everyone.
export const EARLY_APPS = new Set<string>();
export const appDefault = (k: string) => !EARLY_APPS.has(k);

// Which switch decides for a teacher, and what it says. The owner's switch for one teacher decides first; then
// what the owner allows the organisation, then what the organisation allows its teachers; otherwise the switch
// for everyone. The pages (AppGate), the apps grid, search and Super Admin all ask this one.
export type AppSwitch = { on: boolean; from: 'teacher' | 'org' | 'everyone' };
export function appSwitch(k: string, x: { features?: Record<string, boolean>; org?: Pick<Org, 'allow' | 'policy'> | null; everyone?: Record<string, boolean> | null }): AppSwitch {
  if (x.features?.[k] !== undefined) return { on: x.features[k], from: 'teacher' };
  if (x.org?.allow?.apps?.[k] === false || x.org?.policy?.apps?.[k] === false) return { on: false, from: 'org' };
  if (x.org?.allow?.apps?.[k] === true) return { on: true, from: 'org' };
  return { on: x.everyone?.[k] ?? appDefault(k), from: 'everyone' };
}

// The same for the person signed in. `ready` is false until every switch has loaded.
export function useAppSwitches() {
  const { user } = useAuth();
  const acc = useAccount(user?.uid);
  const everyone = useFeatureDoc();
  const org = useMyOrg();
  const isSuper = useSuper();
  return {
    ready: !!acc && !!everyone && isSuper !== null && (!acc.org || !!org),
    org,
    of: (k: string): AppSwitch => (isSuper ? { on: true, from: 'teacher' } : appSwitch(k, { features: acc?.features, org, everyone })),
  };
}
export function useAppOn() {
  const { of } = useAppSwitches();
  return (k: string) => of(k).on;
}
// One teacher's own switch for an app; null takes it away, so the usual one counts again.
export const setTeacherApp = (t: Teacher, k: string, on: boolean | null) => setDoc(doc(db, 'accounts', t.uid), { features: { [k]: on ?? deleteField() }, name: t.name, email: t.email }, { merge: true });
export const setFeature = (k: string, on: boolean) => setDoc(doc(db, 'admin', 'features'), { apps: { [k]: on } }, { merge: true });

// ------------------------------------------------------------------ the owner's lists
export function useTeachers(on: boolean) {
  const [list, setList] = useState<Teacher[] | null>(null);
  useEffect(() => {
    if (!on) return;
    return onSnapshot(
      query(collection(db, 'users'), where('role', '==', 'teacher')),
      (s) => setList(s.docs.map((d) => ({ uid: d.id, name: String(d.data().displayName ?? ''), email: String(d.data().email ?? ''), avatar: d.data().avatar as string | undefined, createdAt: d.data().createdAt?.toMillis?.(), usedBytes: Number(d.data().space?.bytes ?? 0) || undefined })).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))),
      () => setList([]),
    );
  }, [on]);
  return list;
}
export function useAccounts(on: boolean) {
  const [m, setM] = useState<Record<string, Account>>({});
  useEffect(() => {
    if (!on) return;
    return onSnapshot(
      collection(db, 'accounts'),
      (s) => setM(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Account]))),
      () => setM({}),
    );
  }, [on]);
  return m;
}
// A teacher's classes and the learners in them.
export async function classCount(uid: string) {
  const s = await getDocs(query(collection(db, 'classes'), where('teacherId', '==', uid))).catch(() => null);
  const live = s ? s.docs.filter((d) => d.data().status !== 'deleted' && notSession(d.data())) : [];
  return { classes: live.length, learners: live.reduce((n, d) => n + Number(d.data().learnerCount ?? 0), 0) };
}
// Each teacher's app notes how much space their files take, for Super Admin to see.
let lastSpace = -1;
export function noteSpace(uid: string, bytes: number) {
  if (!uid || bytes < 0 || Math.abs(bytes - lastSpace) < Math.max(50_000, lastSpace * 0.01)) return;
  lastSpace = bytes;
  void updateDoc(doc(db, 'users', uid), { space: { bytes, at: Date.now() } }).catch(() => {});
}
export const saveAccount = (t: Teacher, p: Partial<Account>) => setDoc(doc(db, 'accounts', t.uid), { ...p, name: t.name, email: t.email }, { merge: true });

// A plan for a teacher on their own: what it gives, up and down, except what was set by hand (spaceAfter, functions/ai/access.js).
// Given a plan with AI, a teacher whose AI was off has it on.
export async function savePlan(t: Teacher, a: Account | undefined, plan: Plan, by: string) {
  const ai = aiWithPlan((await getDoc(doc(db, 'aiPilot', t.uid))).data() as AiGrant | undefined, plan), b = writeBatch(db);
  b.set(doc(db, 'accounts', t.uid), { plan, limitGb: spaceAfter(a, plan) ?? deleteField(), name: t.name, email: t.email }, { merge: true });
  if (ai) b.set(doc(db, 'aiPilot', t.uid), { ...ai, updatedBy: by, updatedAt: serverTimestamp() });
  await b.commit();
}
// null: the plan's amount again.
export const saveSpace = (t: Teacher, gb: number | null) => saveAccount(t, { limitGb: gb ?? deleteField() } as unknown as Partial<Account>);

// Organisations: the owner sees all; an admin sees the ones they run.
export function useOrgs(owner: boolean, email?: string | null) {
  const [list, setList] = useState<Org[] | null>(null);
  useEffect(() => {
    if (!email) return;
    const q = owner ? collection(db, 'orgs') : query(collection(db, 'orgs'), where('adminEmails', 'array-contains', lower(email)));
    return onSnapshot(
      q,
      (s) => setList(s.docs.map((d) => orgOf(d.id, d.data())).sort((a, b) => a.name.localeCompare(b.name))),
      () => setList([]),
    );
  }, [owner, email]);
  return list;
}
export const newOrg = (name: string) => addDoc(collection(db, 'orgs'), { name: name.trim(), plan: 'school', limitGb: 50, adminEmails: [], teachers: {}, createdAt: serverTimestamp() });
export const saveOrg = (id: string, p: Partial<Omit<Org, 'id'>>) => updateDoc(doc(db, 'orgs', id), p);
export const addOrgAdmin = (o: Org, email: string) => updateDoc(doc(db, 'orgs', o.id), { adminEmails: [...new Set([...o.adminEmails, lower(email)])] });
export const removeOrgAdmin = (o: Org, email: string) => updateDoc(doc(db, 'orgs', o.id), { adminEmails: o.adminEmails.filter((e) => e !== email) });
/** The organisation this teacher is one of the teachers of. Taking them out of it is lib/leaveOrg.ts. */
export const orgWith = (uid: string, orgId: string | null | undefined, orgs: Org[]) => orgs.find((o) => o.id === orgId && !!o.teachers[uid]) ?? null;
// A teacher in an organisation takes its plan and space. This is for a teacher who isn't in one.
export async function setTeacherOrg(t: Teacher, org: Org | null) {
  if (org?.teachers[t.uid]) return; // already there: their job title, tags and space stay
  if (org) await updateDoc(doc(db, 'orgs', org.id), { [`teachers.${t.uid}`]: { name: t.name, email: t.email } });
  await saveAccount(t, org ? { org: org.id, plan: org.plan, limitGb: org.limitGb } : await onTheirOwn(t.uid));
}
// Out of an organisation: its plan and space stay with it. Nothing is deleted: a teacher over the free plan's
// space keeps every file and can't add more until there is room (scripts/space.mjs, useSpaceLimit).
// A plan they pay for themselves is theirs (functions/payments/plans.js, ownPlan).
const onTheirOwn = async (uid: string) => {
  const paid = ((await getDoc(doc(db, 'accounts', uid))).data() as Account | undefined)?.paidPlan?.plan;
  return { org: null, plan: paid ?? 'free', limitGb: deleteField(), ...(paid ? { paidPlan: { plan: paid, was: 'free', set: paid } } : {}) } as unknown as Partial<Account>;
};
export const removeOrg = async (o: Org) => {
  await Promise.all(Object.keys(o.teachers).map(async (uid) => setDoc(doc(db, 'accounts', uid), await onTheirOwn(uid), { merge: true })));
  const { deleteDoc } = await import('firebase/firestore');
  // Its codes and the invitations still waiting would lead nowhere: codes are turned off, invitations taken back.
  const [codes, waiting] = await Promise.all(['inviteCodes', 'orgInvites'].map((k) => getDocs(query(collection(db, k), where('org', '==', o.id)))));
  await Promise.all([...codes.docs.filter((d) => !d.data().off).map((d) => updateDoc(d.ref, { off: true })), ...waiting.docs.filter((d) => d.data().status === 'pending').map((d) => deleteDoc(d.ref))]);
  await deleteDoc(doc(db, 'orgs', o.id));
};

// The organisation this teacher belongs to, for its branding and rules.
export function useMyOrg() {
  const { user } = useAuth();
  const acc = useAccount(user?.uid);
  const [o, setO] = useState<Org | null>(null);
  useEffect(() => {
    if (!acc?.org) { rememberOrg(null); setO(null); return; }
    return onSnapshot(
      doc(db, 'orgs', acc.org),
      (s) => {
        const v = s.exists() ? orgOf(s.id, s.data()) : null;
        rememberOrg(v);
        setO(v);
      },
      () => setO(null),
    );
  }, [acc?.org]);
  return o;
}
let myOrgCache: Org | null = null;
export const rememberOrg = (o: Org | null) => void (myOrgCache = o);
export const currentOrg = () => myOrgCache;
export const saveBrand = (o: Org, brand: Brand) => updateDoc(doc(db, 'orgs', o.id), { brand });
export const saveOutside = (o: Org, outside: 'anyone' | 'org') => updateDoc(doc(db, 'orgs', o.id), { outside });
// Keys set to undefined are dropped, so a setting can go back to the teacher.
export const savePolicy = (o: Org, p: OrgPolicy) => updateDoc(doc(db, 'orgs', o.id), { policy: JSON.parse(JSON.stringify({ ...(o.policy ?? {}), ...p })) });
// Learners can't read their organisation, only this one line of it (firestore.rules), so both are saved together.
export const saveTalk = (o: Org, x: Pick<OrgPolicy, 'messages' | 'discussions' | 'voiceNotes'>) => {
  const p = { ...(o.policy ?? {}), ...x }, b = writeBatch(db);
  b.update(doc(db, 'orgs', o.id), Object.fromEntries(Object.entries(x).map(([k, v]) => ['policy.' + k, v])));
  b.set(doc(db, 'orgs', o.id, 'shown', 'messages'), { name: o.name, voiceNotes: p.voiceNotes !== false, messages: p.messages ?? {}, discussions: p.discussions ?? {} });
  return b.commit();
};

// The organisation's shared drives: folders its admins keep. Each drive says who can edit,
// comment, view or not see it: everyone, teachers with a tag, or one teacher. A folder follows its
// drive unless it has its own say.
export type DriveRole = 'edit' | 'comment' | 'view' | 'none';
export type DriveAccess = { all: DriveRole; tags?: Record<string, DriveRole>; people: Record<string, DriveRole> };
export type DriveFolder = { id: string; owner?: string; name: string; org: string; drive?: string; access: DriveAccess; own?: boolean; memberIds: string[] };
export const DRIVE_ROLES: { v: DriveRole; label: string }[] = [
  { v: 'edit', label: 'Can edit' },
  { v: 'comment', label: 'Can comment' },
  { v: 'view', label: 'Can view' },
  { v: 'none', label: 'Hidden' },
];
const RANK: Record<DriveRole, number> = { none: 0, view: 1, comment: 2, edit: 3 };
// One teacher's role: their own setting first, then the best their tags give, then everyone's.
export function roleFor(access: DriveAccess, uid: string, tags: string[] = []): DriveRole {
  if (access.people?.[uid]) return access.people[uid];
  const byTag = tags.map((t) => access.tags?.[t]).filter((r): r is DriveRole => !!r);
  if (byTag.length) return byTag.sort((a, b) => RANK[b] - RANK[a])[0];
  return access.all;
}
export const driveAccessOf = (org: Org, drive = 'main'): DriveAccess => org.drives?.[drive]?.access ?? { all: 'view', tags: {}, people: {} };
export function useDrive(org?: Org | null) {
  const [list, setList] = useState<DriveFolder[] | null>(null);
  useEffect(() => {
    if (!org) return;
    return onSnapshot(
      query(collection(db, 'sharedFolders'), where('org', '==', org.id)),
      (s) => setList(s.docs.map((d) => { const x = d.data() as Omit<DriveFolder, 'id'>; return { ...x, access: x.access ?? { all: 'view', people: {} }, id: d.id }; })),
      () => setList([]),
    );
  }, [org?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
const membersFor = (org: Org, access: DriveAccess, owner: string) => {
  const members: Record<string, { role: Exclude<DriveRole, 'none'>; name: string; kind: 'teacher' }> = {};
  for (const [uid, t] of Object.entries(org.teachers)) {
    if (uid === owner) continue;
    const r = roleFor(access, uid, t.tags);
    if (r !== 'none') members[uid] = { role: r, name: t.name || t.email, kind: 'teacher' };
  }
  return { members, memberIds: Object.keys(members) };
};
const accessOfFolder = (org: Org, f: { drive?: string; access: DriveAccess; own?: boolean }) => (f.own ? f.access : driveAccessOf(org, f.drive));
export async function newDriveFolder(org: Org, me: { uid: string }, name: string, all: DriveRole | 'drive' = 'drive', drive = 'main') {
  const own = all !== 'drive';
  const access: DriveAccess = own ? { all, tags: {}, people: {} } : driveAccessOf(org, drive);
  await addDoc(collection(db, 'sharedFolders'), { owner: me.uid, ownerName: org.name, name: name.trim() || 'Folder', org: org.id, drive, access, own, ...membersFor(org, access, me.uid), createdAt: serverTimestamp() });
}
type FolderLike = { id: string; drive?: string; access: DriveAccess; own?: boolean; owner?: string };
// The files in a folder have the same people as the folder, so a hidden folder hides its files too.
async function filesFollow(folderId: string, m: ReturnType<typeof membersFor>) {
  const files = await getDocs(query(collection(db, 'sharedDocs'), where('folder', '==', folderId))).catch(() => null);
  // Each is noted as given by the folder, so a file moved out of it leaves them behind (folderAccess.ts).
  const members = Object.fromEntries(Object.entries(m.members).map(([uid, x]) => [uid, { ...x, viaFolder: folderId }]));
  await Promise.all((files?.docs ?? []).map((d) => updateDoc(d.ref, { members, memberIds: m.memberIds }).catch(() => {})));
}
export async function saveDriveAccess(org: Org, f: FolderLike, me: { uid: string }, access: DriveAccess, own = true) {
  const m = membersFor(org, own ? access : driveAccessOf(org, f.drive), f.owner ?? me.uid);
  await updateDoc(doc(db, 'sharedFolders', f.id), { access, own, ...m });
  await filesFollow(f.id, m);
}
// After tags, teachers or a drive's access change: every folder's people again.
export async function syncDrive(org: Org, folders: (FolderLike & { owner?: string; memberIds: string[] })[]) {
  await Promise.all(
    folders.map((f) => {
      const next = membersFor(org, accessOfFolder(org, f), f.owner ?? '');
      if (next.memberIds.sort().join() === [...f.memberIds].sort().join() && !f.own) return Promise.resolve();
      return updateDoc(doc(db, 'sharedFolders', f.id), next).then(() => filesFollow(f.id, next)).catch(() => {});
    }),
  );
}
// Tags: groups of teachers, for drive access.
export const saveTags = (o: Org, tags: Record<string, { name: string }>) => updateDoc(doc(db, 'orgs', o.id), { tags });
export const setTeacherTags = (o: Org, uid: string, tags: string[]) => updateDoc(doc(db, 'orgs', o.id), { [`teachers.${uid}.tags`]: tags });
export const setJobTitle = (o: Org, uid: string, title: string) => updateDoc(doc(db, 'orgs', o.id), { [`teachers.${uid}.title`]: title.trim() });
// A teacher trainer makes teacher training classes, with the organisation's teachers in them.
export const setTrainer = (o: Org, uid: string, on: boolean) => updateDoc(doc(db, 'orgs', o.id), { [`teachers.${uid}.trainer`]: on });
export const isTrainerIn = (o: Org | null, uid?: string) => !!o && !!uid && !!o.allow?.trainers && !!o.teachers[uid]?.trainer;

// Teachers in an organisation are colleagues of each other, always: each teacher's app writes
// its own side, with the organisation and the job title.
export function useOrgColleagues() {
  const { user, profile } = useAuth();
  const org = useMyOrg();
  useEffect(() => {
    rememberOrg(org);
    if (!org || !user || profile?.role !== 'teacher') return;
    // The teacher's picture, where the organisation's admins and colleagues can see it.
    const pic = profile.avatar ?? '';
    const picKey = `${org.id}:${user.uid}:${pic}`;
    if (sentPic !== picKey) {
      sentPic = picKey;
      void setDoc(doc(db, 'teacherProfiles', user.uid), { org: org.id, avatar: pic }, { merge: true }).catch(() => {});
    }
    void (async () => {
      const mine = await getDocs(collection(db, 'users', user.uid, 'colleagues')).catch(() => null);
      const have = new Map((mine?.docs ?? []).map((d) => [d.id, d.data()]));
      await Promise.all(
        Object.entries(org.teachers)
          .filter(([uid]) => uid !== user.uid)
          .filter(([uid, t]) => have.get(uid)?.org !== org.id || (have.get(uid)?.title ?? '') !== (t.title ?? ''))
          .map(([uid, t]) => setDoc(doc(db, 'users', user.uid, 'colleagues', uid), { name: t.name || t.email, org: org.id, orgName: org.name, title: t.title ?? '', at: (have.get(uid)?.at as number) ?? Date.now() }, { merge: true }).catch(() => {})),
      );
    })();
  }, [org, user, profile?.role, profile?.avatar]);
  return org;
}
let sentPic = '';

// The pictures of an organisation's teachers, by uid.
export function useOrgPictures(org: Org | null) {
  const [pics, setPics] = useState<Record<string, string>>({});
  const ids = org ? Object.keys(org.teachers).sort().join() : '';
  useEffect(() => {
    if (!ids) return;
    let dead = false;
    void Promise.all(ids.split(',').map((uid) => getDoc(doc(db, 'teacherProfiles', uid)).then((d) => [uid, String(d.data()?.avatar ?? '')] as const).catch(() => [uid, ''] as const))).then((all) => !dead && setPics(Object.fromEntries(all.filter(([, a]) => a))));
    return () => void (dead = true);
  }, [ids]);
  return pics;
}

// A teacher's profile for their organisation.
// A teacher's profile: answers by field id. The organisation's admins choose the fields.
export type TeacherProfile = { org?: string; avatar?: string; fields?: Record<string, string>; about?: string; hobbies?: string; languages?: string; teaching?: string };
export type ProfileField = { id: string; label: string; icon: string; kind: 'short' | 'long' | 'list'; on: boolean; custom?: boolean };
export const DEFAULT_PROFILE_FIELDS: ProfileField[] = [
  { id: 'about', label: 'About me', icon: 'quote', kind: 'long', on: true },
  { id: 'teaching', label: 'Teaching since', icon: 'calendar', kind: 'short', on: true },
  { id: 'languages', label: 'Languages I speak', icon: 'globe', kind: 'list', on: true },
  { id: 'hobbies', label: 'Hobbies and interests', icon: 'heart', kind: 'list', on: true },
  { id: 'love', label: 'What I love teaching', icon: 'star', kind: 'list', on: false },
  { id: 'qualifications', label: 'Qualifications', icon: 'cap', kind: 'list', on: false },
  { id: 'from', label: 'Where I am from', icon: 'pin', kind: 'short', on: false },
  { id: 'fun', label: 'A fun fact', icon: 'lightbulb', kind: 'short', on: false },
];
export const profileFieldsOf = (p?: OrgPolicy | null): ProfileField[] => {
  const mine = p?.profileFields ?? [];
  // Fields the app adds later still show, switched off, for the admins to choose.
  return [...mine, ...DEFAULT_PROFILE_FIELDS.filter((d) => !mine.some((m) => m.id === d.id)).map((d) => (mine.length ? { ...d, on: false } : d))];
};
export const answerOf = (t: TeacherProfile | null | undefined, id: string) => t?.fields?.[id] ?? (t as Record<string, string> | null | undefined)?.[id] ?? '';
export function useTeacherProfile(uid?: string) {
  const [p, setP] = useState<TeacherProfile | null | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'teacherProfiles', uid),
      (s) => setP(s.exists() ? (s.data() as TeacherProfile) : null),
      () => setP(null),
    );
  }, [uid]);
  return p;
}
export const saveTeacherProfile = (uid: string, p: TeacherProfile) => setDoc(doc(db, 'teacherProfiles', uid), p, { merge: true });
export const saveProfileAnswer = (uid: string, org: string, id: string, v: string) => setDoc(doc(db, 'teacherProfiles', uid), { org, fields: { [id]: v.trim().slice(0, 1200) } }, { merge: true });

// How much space a teacher has: their organisation decides for its teachers, otherwise their plan.
export function useSpaceLimit() {
  const { user } = useAuth();
  const acc = useAccount(user?.uid);
  const org = useMyOrg();
  const gb = org ? org.teachers[user?.uid ?? '']?.gb ?? org.perTeacherGb ?? 1 : spaceOf(acc);
  return { bytes: gb * 1024 * 1024 * 1024, gb, org: org?.name };
}
export const saveDrives = (o: Org, drives: NonNullable<Org['drives']>) => updateDoc(doc(db, 'orgs', o.id), { drives });
export const savePerTeacher = (o: Org, gb: number) => updateDoc(doc(db, 'orgs', o.id), { perTeacherGb: gb });
export const setTeacherGb = (o: Org, uid: string, gb: number | null) => updateDoc(doc(db, 'orgs', o.id), { [`teachers.${uid}.gb`]: gb === null ? deleteField() : gb });
// Space used by the files in a drive's folders.
export async function driveUse(folderIds: string[]) {
  let n = 0;
  for (const id of folderIds) {
    const s = await getDocs(query(collection(db, 'sharedDocs'), where('folder', '==', id))).catch(() => null);
    s?.docs.forEach((d) => (n += Number(d.data().size ?? 0)));
  }
  return n;
}
// Deleting a library folder: its files leave the library and go to the recycle bin of the admin who made
// it, for 30 days. Lessons teachers copied are their own. Files belong to that admin, so only they can.
const driveFiles = (f: DriveFolder) => getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', f.owner ?? ''), where('folder', '==', f.id))).then((s) => s.docs.filter((d) => !d.data().deletedAt));
export const countDriveFiles = async (list: DriveFolder[]) => (await Promise.all(list.map(driveFiles))).reduce((n, l) => n + l.length, 0);
export async function deleteDriveFolder(f: DriveFolder) {
  for (const d of await driveFiles(f)) await updateDoc(d.ref, { deletedAt: Date.now(), folder: deleteField(), members: {}, memberIds: [], updatedAt: serverTimestamp() });
  await deleteDoc(doc(db, 'sharedFolders', f.id));
}

// ------------------------------------------------------------------ invitations
// An admin adds teachers by name and email; each gets an email (scripts/mail.mjs) with a link to
// /invite/{id}: to finish a new account, or, with an account already, to say yes or no.
export type OrgInvite = { id: string; org: string; orgName: string; color?: string; logo?: string; email: string; name: string; title?: string; admin?: boolean; by: string; byName: string; at: number; status: 'pending' | 'accepted' | 'declined'; mailed?: number; existing?: boolean; uid?: string; answeredAt?: number };
export const ADMIN_CAN = [
  'Which apps you have, and how much space',
  'Whether you make your own classes, or they make them for you',
  'Class settings for learners: email addresses, and how names are shown',
  'Whether you can add colleagues from outside the organisation',
  'Which shared folders you can view or change',
  'Your job title, and whether you’re a teacher trainer',
];
export const ADMIN_SEE = 'Your name, email, job title, your profile, if they ask for one, and your class lists. They can add learners to your classes, and see, change and print their PINs. They can’t see your lessons, files or messages unless you share them.';

type InviteRow = { name: string; email: string; title?: string; admin?: boolean };
const invitation = (o: Org, r: InviteRow, by: { uid: string; name: string }) => ({ org: o.id, orgName: o.name, logo: o.brand?.wide || o.brand?.logo || '', email: lower(r.email), name: r.name.trim(), title: (r.title ?? '').trim(), ...(r.admin ? { admin: true } : {}), by: by.uid, byName: by.name, at: Date.now(), status: 'pending' });
export async function inviteTeachers(o: Org, rows: InviteRow[], by: { uid: string; name: string }) {
  let n = 0;
  // One invitation for each person: somebody whose invitation is still waiting isn't sent another.
  const waiting = new Set((await getDocs(query(collection(db, 'orgInvites'), where('org', '==', o.id)))).docs.filter((d) => d.data().status === 'pending').map((d) => lower(String(d.data().email ?? ''))));
  for (const r of rows) {
    const email = r.email.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || waiting.has(email)) continue;
    waiting.add(email);
    await addDoc(collection(db, 'orgInvites'), invitation(o, r, by));
    n++;
  }
  return n;
}
export function useOrgInvites(o: Org | null) {
  const [list, setList] = useState<OrgInvite[]>([]);
  useEffect(() => {
    if (!o) return;
    return onSnapshot(
      query(collection(db, 'orgInvites'), where('org', '==', o.id)),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrgInvite, 'id'>) })).sort((a, b) => b.at - a.at)),
      () => setList([]),
    );
  }, [o?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
/** A waiting invitation with another name or address: the old one goes, and its link with it, as a new one is sent. False when it has been answered. */
export async function changeInvite(o: Org, old: OrgInvite, row: InviteRow, by: { uid: string; name: string }) {
  const { runTransaction } = await import('firebase/firestore');
  return runTransaction(db, async (tx) => {
    const ref = doc(db, 'orgInvites', old.id), now = await tx.get(ref);
    if (now.data()?.status !== 'pending') return false;
    tx.delete(ref);
    tx.set(doc(collection(db, 'orgInvites')), invitation(o, row, by));
    return true;
  });
}
export const cancelInvite = async (id: string) => (await import('firebase/firestore')).deleteDoc(doc(db, 'orgInvites', id));
// Somebody invited as a teacher becomes an admin too when they say yes (super admins only, firestore.rules).
export const inviteAsAdmin = (id: string) => updateDoc(doc(db, 'orgInvites', id), { admin: true });
export const resendInvite = (id: string) => updateDoc(doc(db, 'orgInvites', id), { mailed: deleteField() });
export const inviteLink = (id: string) => `${siteOrigin()}/invite/${id}`;
export function useInvite(id?: string) {
  const [inv, setInv] = useState<OrgInvite | null | undefined>(undefined);
  useEffect(() => {
    if (!id) return;
    return onSnapshot(
      doc(db, 'orgInvites', id),
      (s) => setInv(s.exists() ? { id: s.id, ...(s.data() as Omit<OrgInvite, 'id'>) } : null),
      () => setInv(null),
    );
  }, [id]);
  return inv;
}
// The organisation a teacher is in now, read afresh. null: none, or one that has been removed.
export async function orgNow(uid: string): Promise<Org | null> {
  const id = (await getDoc(doc(db, 'accounts', uid))).data()?.org as string | undefined;
  if (!id) return null;
  try {
    const s = await getDoc(doc(db, 'orgs', id));
    return s.exists() ? orgOf(s.id, s.data()) : null;
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') return null;
    throw e;
  }
}
export const onlyAdmin = (o: Org, email: string) => o.adminEmails.includes(lower(email)) && o.adminEmails.length < 2;
// Saying yes: the teacher adds themselves to the organisation, as the invitation allows. A teacher is in one
// organisation at a time, so from another one (from) the server does it all: out of that one and its classes, into this one.
export async function acceptInvite(inv: OrgInvite, me: { uid: string; name: string; email: string }, from?: Org | null) {
  if (from && from.id !== inv.org && from.teachers[me.uid]) return void (await (await import('./leaveOrg')).leaveOrg({ org: from.id, uid: me.uid, to: inv.org, invite: inv.id, byName: me.name }));
  const b = writeBatch(db);
  const { arrayUnion } = await import('firebase/firestore');
  // An invitation as an admin also makes them one of the organisation's admins.
  b.update(doc(db, 'orgs', inv.org), { [`teachers.${me.uid}`]: { name: me.name || inv.name, email: me.email.toLowerCase(), ...(inv.title ? { title: inv.title } : {}), invite: inv.id }, ...(inv.admin ? { adminEmails: arrayUnion(me.email.toLowerCase()) } : {}) });
  b.set(doc(db, 'accounts', me.uid), { org: inv.org, invite: inv.id }, { merge: true });
  b.update(doc(db, 'orgInvites', inv.id), { status: 'accepted', uid: me.uid, answeredAt: Date.now() });
  await b.commit();
}
export const declineInvite = (inv: OrgInvite, uid: string) => updateDoc(doc(db, 'orgInvites', inv.id), { status: 'declined', uid, answeredAt: Date.now() });

// ------------------------------------------------------------------ for the admin pages
// Every app a switch can turn on or off. People has two switches: its chats, and its colleagues. APP_KEYS above is the older list.
export const APP_LIST: { k: string; name: string; about: string }[] = [
  { k: 'classes', name: 'Classes', about: 'Classes, lessons, self-practice and live teaching' },
  { k: 'lessons', name: 'Lessons', about: 'Every lesson a teacher makes, in one list' },
  { k: 'timetable', name: 'Calendar', about: 'Classes and meetings, video rooms and calls' },
  { k: 'files', name: 'My Files', about: 'Lessons, documents, flashcards and reading' },
  { k: 'collab', name: 'Collab', about: 'Documents teachers write together' },
  { k: 'pdf', name: 'PDF', about: 'PDFs to write on, alone or together' },
  { k: 'media', name: 'Media Editor', about: 'Recordings and videos for lessons' },
  { k: 'resourcehub', name: 'Resource Hub', about: 'Activities and worksheets, ready to use or print' },
  { k: 'minigames', name: 'Minigames', about: 'Word games with a teacher’s own words' },
  { k: 'surveys', name: 'Surveys', about: 'Questions for learners, colleagues or anyone with a link' },
  { k: 'messages', name: 'Chats in People', about: 'Messages with learners and other teachers' },
  { k: 'colleagues', name: 'Colleagues in People', about: 'The teachers they work with, and what they share' },
  { k: 'schwa', name: 'Schwa', about: 'The guide in the bar that says where things are' },
];
// A list of apps in words, as teachers see them: chats and colleagues are one app, People, while both are there.
export const appNames = (list: { k: string; name: string }[]) => {
  const both = ['messages', 'colleagues'].every((k) => list.some((a) => a.k === k));
  return list.filter((a) => !both || a.k !== 'colleagues').map((a) => (both && a.k === 'messages' ? 'People' : a.name)).join(', ');
};

export type OrgClass = ClassDocLike & { id: string };
type ClassDocLike = { teacherId: string; name: string; level: string; classCode: string; status: 'active' | 'archived' | 'deleted' | 'session'; learnerCount?: number; kind?: 'language' | 'training'; org?: string | null; dates?: { start?: string | null; end?: string | null }; coTeachers?: Record<string, { role: 'co' | 'viewer'; email: string; name: string }>; coverTeachers?: import('./cover').Covers; createdAt?: { toMillis?: () => number } };
const classOf = (id: string, d: Record<string, unknown>) => ({ id, ...(d as ClassDocLike) }) as OrgClass;
// An organisation's classes, live: active and archived, not the deleted ones.
export function useOrgClasses(org?: Org | null) {
  const [list, setList] = useState<OrgClass[] | null>(null);
  useEffect(() => {
    if (!org) return;
    return onSnapshot(
      query(collection(db, 'classes'), where('org', '==', org.id)),
      (s) => setList(s.docs.map((d) => classOf(d.id, d.data())).filter((c) => c.status !== 'deleted' && notSession(c)).sort((a, b) => a.name.localeCompare(b.name))),
      () => setList([]),
    );
  }, [org?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
// Every class in ELT Suite, for the owner.
export function useAllClasses(on: boolean) {
  const [list, setList] = useState<OrgClass[] | null>(null);
  useEffect(() => {
    if (!on) return;
    return onSnapshot(
      collection(db, 'classes'),
      (s) => setList(s.docs.map((d) => classOf(d.id, d.data())).filter((c) => c.status !== 'deleted' && notSession(c))),
      () => setList([]),
    );
  }, [on]);
  return list;
}
// The accounts of an organisation's teachers: what their files take.
export function useOrgAccounts(org?: Org | null) {
  const [m, setM] = useState<Record<string, Account>>({});
  useEffect(() => {
    if (!org) return;
    return onSnapshot(
      query(collection(db, 'accounts'), where('org', '==', org.id)),
      (s) => setM(Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Account]))),
      () => setM({}),
    );
  }, [org?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return m;
}
// Every invitation, for the owner.
export function useAllInvites(on: boolean) {
  const [list, setList] = useState<OrgInvite[]>([]);
  useEffect(() => {
    if (!on) return;
    return onSnapshot(
      collection(db, 'orgInvites'),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrgInvite, 'id'>) }))),
      () => setList([]),
    );
  }, [on]);
  return list;
}

// What the organisation's admins changed, and who: orgs/{id}/log. Entries are added, never changed.
export type OrgLogEntry = { id: string; by: string; byName: string; at: number; what: string; detail?: string };
export async function logOrg(orgId: string, me: { uid: string; name: string }, what: string, detail = '') {
  await addDoc(collection(db, 'orgs', orgId, 'log'), { by: me.uid, byName: me.name.slice(0, 80), at: Date.now(), what: what.slice(0, 200), detail: detail.slice(0, 400) }).catch(() => {});
}
export function useOrgLog(org?: Org | null) {
  const [list, setList] = useState<OrgLogEntry[] | null>(null);
  useEffect(() => {
    if (!org) return;
    return onSnapshot(
      collection(db, 'orgs', org.id, 'log'),
      (s) => setList(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OrgLogEntry, 'id'>) })).sort((a, b) => b.at - a.at)),
      () => setList([]),
    );
  }, [org?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return list;
}
// The super admins' note on a teacher (teacherNotes/{uid}), which only they can read. Older notes are still on the
// account, which the teacher can read: they show until there is a new one, and nothing moves or clears them here.
export const saveAccountNote = (t: Teacher, note: string) => setDoc(doc(db, 'teacherNotes', t.uid), { note: note.trim().slice(0, 5000), by: auth.currentUser?.uid ?? '', at: serverTimestamp() });
/** The note on a teacher: undefined while it loads, null when it can't be read. */
export function useAccountNote(uid: string, older?: string) {
  const [saved, setSaved] = useState<{ uid: string; note: string | null | undefined } | null>(null);
  useEffect(() => onSnapshot(doc(db, 'teacherNotes', uid), (s) => setSaved({ uid, note: s.exists() ? String(s.data().note ?? '') : undefined }), () => setSaved({ uid, note: null })), [uid]);
  return saved?.uid !== uid ? undefined : saved.note === undefined ? older ?? '' : saved.note;
}

// ------------------------------------------------------------------ an organisation's limits
export const LIMITS: { k: LimitKey; label: string; unit: string; about: string }[] = [
  { k: 'teachers', label: 'Teachers', unit: 'teachers', about: 'Teachers in the organisation, including its admins who teach.' },
  { k: 'classes', label: 'Classes', unit: 'classes', about: 'Classes made in the organisation, open or archived.' },
  { k: 'learners', label: 'Learners', unit: 'learners', about: 'Learner accounts across its classes.' },
  { k: 'callMinutes', label: 'Call minutes a month', unit: 'minutes', about: 'Video and audio calls, live lesson video and recorded minutes, counted from the 1st of each month.' },
];
// What an organisation uses now, for each limit (teachers are counted from its list; the rest by
// scripts/space.mjs every 15 minutes, and counted up at once as classes and learners are added).
export function orgUsed(o: Org, k: LimitKey) {
  if (k === 'teachers') return Object.keys(o.teachers).length;
  if (k === 'callMinutes') return o.usage?.month === thisMonth() ? Math.round(o.usage?.callMinutes ?? 0) : 0;
  return o.usage?.[k] ?? 0;
}
export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const orgLimit = (o: Org | null | undefined, k: LimitKey) => (o?.limits && typeof o.limits[k] === 'number' ? (o.limits[k] as number) : null);
// Room for one more: true when there is no limit.
export const orgHasRoom = (o: Org | null | undefined, k: LimitKey) => {
  const l = orgLimit(o, k);
  return !o || l === null || orgUsed(o, k) < l;
};
// `to`: who reads it. A teacher asks an admin, an admin asks ELT Suite, a super admin raises it.
export const limitMessage = (o: Org, k: LimitKey, to: 'teacher' | 'admin' | 'super' = 'teacher') => {
  const l = orgLimit(o, k) ?? 0;
  const what = LIMITS.find((x) => x.k === k)!;
  if (k !== 'callMinutes' && to !== 'teacher') return `${o.name} has ${orgUsed(o, k)} ${orgUsed(o, k) === 1 ? what.unit.replace(/(class)es$|s$/, '$1') : what.unit} and its limit is ${l}. ${to === 'super' ? 'Raise the limit in Plan and limits.' : k === 'teachers' ? 'Ask ELT Suite for more, or remove a teacher first.' : 'Ask ELT Suite for more.'}`;
  return k === 'callMinutes'
    ? `${o.name} has used its ${l} call minutes for this month. Calls open again on the 1st, or when ELT Suite raises the limit.`
    : `${o.name} has reached its limit of ${l} ${what.unit}. Ask an admin of ${o.name} to raise it with ELT Suite.`;
};
// A super admin sets them; an empty one means no limit.
/** `now`: what there is today. Only what has a limit is counted as it is added, so a new limit starts from that, not from the last recount. */
export function saveOrgLimits(o: Org, limits: OrgLimits, now?: { classes: number; learners: number }) {
  const clean: OrgLimits = {};
  for (const { k } of LIMITS) {
    const v = limits[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) clean[k] = Math.round(v);
  }
  const start = now ? Object.fromEntries((['classes', 'learners'] as const).filter((k) => clean[k] !== undefined && orgLimit(o, k) === null).map((k) => [`usage.${k}`, now[k]])) : {};
  return updateDoc(doc(db, 'orgs', o.id), { limits: clean, ...start });
}
