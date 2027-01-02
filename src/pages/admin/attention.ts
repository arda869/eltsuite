import type { AiMonth, ModelClosing } from './AiWeek';
import { localDay } from '../../lib/days';
import { spaceOf } from '../../lib/plans';
import { libName, LIMITS, orgLimit, orgUsed, type Account, type Org, type OrgClass, type OrgInvite, type Teacher } from '../../lib/admin';
import { hasTeacher } from '../../../functions/orgs/no-teacher.js';
import { GB, daysSince, millis, plural } from './ui';

// What needs an admin's attention, worked out from what is already there: nothing extra is stored.

export type Attention = { k: string; n: number; title: string; text: string; go: { tab: string; f?: string }; act: string; low?: boolean };

export const WAIT_DAYS = 7;
const PRICES_WARN_DAYS = 21;
const names = (l: string[]) => (l.length <= 2 ? l.join(' and ') : `${l.slice(0, 2).join(', ')} and ${plural(l.length - 2, 'other')}`);

// A teacher's classes: the ones they own and the ones they co-teach.
export const teachesIn = (c: OrgClass, uid: string) => c.teacherId === uid || c.coTeachers?.[uid]?.role === 'co';
/** Its teacher left, and nobody else could take it. The admins choose one (OrgClasses.tsx). */
export const noTeacher = (c: OrgClass) => !hasTeacher(c);
export const teacherOf = (org: Org, c: OrgClass) => (noTeacher(c) ? 'No teacher' : org.teachers[c.teacherId]?.name || org.teachers[c.teacherId]?.email || 'A teacher');
export const orgGbOf = (org: Org, uid: string) => org.teachers[uid]?.gb ?? org.perTeacherGb ?? 1;
export const givenGb = (org: Org) => Object.keys(org.teachers).reduce((n, uid) => n + orgGbOf(org, uid), 0) + Object.values(org.drives ?? {}).reduce((n, d) => n + (d.quotaGb ?? 0), 0);
export const classEnded = (c: OrgClass) => c.status === 'active' && !!c.dates?.end && c.dates.end < localDay();

/** A report that nobody has answered comes first: somebody may need help. */
const reportsWait = (n: number): Attention[] => (n ? [{ k: 'reports', n, title: n === 1 ? 'report to answer' : 'reports to answer', text: 'Somebody reported a message, a person or a post.', go: { tab: 'reports' }, act: 'See reports' }] : []);

export function orgAttention(org: Org, classes: OrgClass[], accounts: Record<string, Account>, invites: OrgInvite[], reports = 0): Attention[] {
  const out: Attention[] = reportsWait(reports);
  const active = classes.filter((c) => c.status === 'active');
  const nameOf = (uid: string) => org.teachers[uid]?.name || org.teachers[uid]?.email || 'A teacher';
  const waiting = classes.filter(noTeacher);
  if (waiting.length) out.push({ k: 'noteacher', n: waiting.length, title: waiting.length === 1 ? 'class without a teacher' : 'classes without a teacher', text: `${names(waiting.map((c) => c.name))}. Choose who takes over.`, go: { tab: 'classes', f: 'noteacher' }, act: 'See classes' });
  const old = invites.filter((i) => i.status === 'pending' && daysSince(i.at) >= WAIT_DAYS);
  if (old.length) out.push({ k: 'invites', n: old.length, title: old.length === 1 ? 'invitation waiting more than a week' : 'invitations waiting more than a week', text: names(old.map((i) => i.name || i.email)), go: { tab: 'invites', f: 'old' }, act: 'See invitations' });
  const full = Object.keys(org.teachers).filter((uid) => accounts[uid]?.over || (accounts[uid]?.usedBytes ?? 0) >= orgGbOf(org, uid) * GB * 0.9);
  if (full.length) out.push({ k: 'space', n: full.length, title: full.length === 1 ? 'teacher nearly out of space' : 'teachers nearly out of space', text: `${names(full.map(nameOf))}. Give them more space, or ask them to delete some files.`, go: { tab: 'teachers', f: 'space' }, act: 'See teachers' });
  out.push(...limitsNear(org, invites.filter((i) => i.status === 'pending').length));
  const given = givenGb(org);
  if (given > org.limitGb) out.push({ k: 'given', n: given - org.limitGb, title: 'GB more shared out than the organisation has', text: `Teachers and ${libName(org)} have ${given} GB between them, but ${org.name} has ${org.limitGb} GB.`, go: { tab: 'space' }, act: 'Plan and space' });
  const idle = Object.keys(org.teachers).filter((uid) => !active.some((c) => teachesIn(c, uid)));
  if (idle.length) out.push({ k: 'idle', n: idle.length, title: idle.length === 1 ? 'teacher without a class' : 'teachers without a class', text: names(idle.map(nameOf)), go: { tab: 'teachers', f: 'noclass' }, act: 'See teachers' });
  const empty = active.filter((c) => !c.learnerCount);
  if (empty.length) out.push({ k: 'empty', n: empty.length, title: empty.length === 1 ? 'class without learners' : 'classes without learners', text: names(empty.map((c) => c.name)), go: { tab: 'classes', f: 'empty' }, act: 'See classes' });
  const ended = active.filter(classEnded);
  if (ended.length) out.push({ k: 'ended', n: ended.length, title: ended.length === 1 ? 'class past its finish date' : 'classes past their finish date', text: `${names(ended.map((c) => c.name))}. Their teachers can archive them.`, go: { tab: 'classes', f: 'ended' }, act: 'See classes', low: true });
  const lonely = org.adminEmails.filter((e) => !Object.values(org.teachers).some((t) => t.email.toLowerCase() === e));
  if (lonely.length) out.push({ k: 'admins', n: lonely.length, title: lonely.length === 1 ? 'admin not yet a teacher here' : 'admins not yet teachers here', text: names(lonely), go: { tab: 'admins' }, act: 'See admins', low: true });
  if (org.allow?.trainers && !Object.values(org.teachers).some((t) => t.trainer)) out.push({ k: 'trainers', n: 0, title: 'No teacher trainers yet', text: 'Teacher training classes need a trainer. Choose one in Teachers.', go: { tab: 'teachers' }, act: 'Choose trainers', low: true });
  return out;
}

/** “, and 1 invitation is waiting”. An invitation that waits has a place kept for it, here and where teachers are invited. */
export const andWaiting = (n: number) => (n ? `, and ${n === 1 ? '1 invitation is' : `${n} invitations are`} waiting` : '');
/** A limit that is full, or nearly: nine tenths used, or one place left. Its admins hear of it before their teachers do. */
export function limitsNear(org: Org, invited = 0): Attention[] {
  return LIMITS.flatMap(({ k, unit }) => {
    const limit = orgLimit(org, k), used = orgUsed(org, k), waits = k === 'teachers' ? invited : 0, taken = used + waits;
    if (!limit || (taken < limit * 0.9 && !(limit > 3 && limit - taken <= 1))) return [];
    const left = Math.max(0, limit - taken), one = left === 1 ? unit.replace(/(class)es$|s$/, '$1') : unit;
    const text = `${org.name} has ${k === 'callMinutes' ? 'used' : ''} ${used} of ${limit} ${unit}${k === 'callMinutes' ? ' this month' : ''}${andWaiting(waits)}. ${k === 'callMinutes' ? 'Without more, calls stop until the 1st.' : 'You can ask ELT Suite to raise the limit.'}`.replace('has  ', 'has ');
    return [{ k: `limit-${k}`, n: left, title: left ? `more ${one} before the limit` : `No room for more ${unit}`, text, go: { tab: 'space' }, act: 'See the limits' }];
  });
}

// Setting up a new organisation, step by step. Gone when every step is done.
export function orgSetup(org: Org, folders: number, invites: OrgInvite[]) {
  // The invitations that brought its first admins don't count: nobody else has been invited yet.
  const more = invites.some((i) => !org.adminEmails.includes(i.email.toLowerCase()) && !(i.admin && i.status === 'pending'));
  return [
    { k: 'teachers', done: Object.keys(org.teachers).length > 1 || more, label: 'Invite your teachers', tab: 'invites' },
    { k: 'brand', done: !!(org.brand?.logo || org.brand?.wide), label: 'Add your logo', tab: 'brand' },
    { k: 'rules', done: !!org.policy && Object.keys(org.policy).length > 0, label: 'Choose the rules for classes and learners', tab: 'rules' },
    { k: 'library', done: folders > 0, label: 'Make a folder in the organisation’s files', tab: 'library' },
  ];
}

export function limitGbOf(a: Account | undefined, orgs: Org[], uid: string) {
  const o = orgs.find((x) => x.id === a?.org);
  if (o) return orgGbOf(o, uid);
  return spaceOf(a);
}
// An account someone paused, and one whose teacher asked for it to go or a super admin deleted (it stays listed until it is gone).
export const beingDeleted = (a: Account | undefined) => !!a?.deletionRequested || !!a?.deleted;
export const isPaused = (a: Account | undefined) => !!a?.suspended && !beingDeleted(a);
export const usedOf = (a: Account | undefined, t?: Teacher) => a?.usedBytes ?? t?.usedBytes ?? 0;

export function superAttention(teachers: Teacher[], accounts: Record<string, Account>, orgs: Org[], classes: OrgClass[], invites: OrgInvite[], asking: { name: string; email: string }[] = [], aiMonth: AiMonth | null = null, aiPricesUntil: number | null = null, aiClosing: ModelClosing[] = [], errors = 0, problems = 0, reports = 0): Attention[] {
  const out: Attention[] = reportsWait(reports);
  // Our server stops most AI when nobody has checked what the AI companies charge by a set day. Told three weeks before.
  const days = aiPricesUntil === null ? Infinity : Math.ceil((aiPricesUntil - Date.now()) / 864e5);
  const stops = new Date(aiPricesUntil ?? 0).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  if (days <= 0) out.push({ k: 'aiprices', n: 0, title: 'Most AI has stopped until its prices are checked', text: `Our list of what the AI companies charge was good until ${stops}. Teachers can’t make tasks, lessons or pictures with AI until the prices are checked and a new day is set.`, go: { tab: 'ai' }, act: 'See AI' });
  else if (days <= PRICES_WARN_DAYS) out.push({ k: 'aiprices', n: days, title: `${days === 1 ? 'day' : 'days'} until most AI stops`, text: `On ${stops}, making tasks, lessons and pictures with AI stops for everyone unless our list of what the AI companies charge has been checked. Ask for the prices to be checked and a new day set.`, go: { tab: 'ai' }, act: 'See AI' });
  // An AI model in use that its company closes. Told a month before: which job, whether somebody chose the model, and what
  // our server does by itself.
  if (aiClosing.length) {
    const day = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const first = aiClosing[0], left = Math.max(0, Math.ceil(((first.closesAt ?? first.promisedUntil)! - Date.now()) / 864e5)), sure = first.closesAt !== null;
    const text = aiClosing.map((m) => {
      const mine = m.jobs.filter((j) => j.saved), jobs = names((mine.length ? mine : m.jobs).map((j) => `“${j.label}”`)), next = m.jobs[0].next;
      const chosen = mine.length ? `You chose it for ${jobs}. Choose another model there.` : `It’s used for ${jobs}.`;
      if (m.closesAt === null) return `${m.label} is only promised until ${day(m.promisedUntil!)}, and may stop after that. ${chosen}`;
      const gone = m.closesAt <= Date.now(), then = next ? `${m.stopsUsingAt! <= Date.now() ? 'We now use' : `From ${day(m.stopsUsingAt!)} we use`} ${next} instead.` : 'Choose another model for it before then, or it stops working.';
      return `${m.label} ${gone ? 'closed' : 'closes'} on ${day(m.closesAt)}. ${chosen} ${then}`;
    }).join(' ');
    out.push({ k: 'aiclosing', n: left, title: left ? `${left === 1 ? 'day' : 'days'} until an AI model ${sure ? 'closes' : 'may stop'}` : sure ? 'An AI model has closed' : 'An AI model may stop at any time', text, go: { tab: 'ai-routing' }, act: 'See AI models' });
  }
  // The month's limit of AI for all teachers together, from 80% (AiWeek.tsx).
  if (aiMonth?.out && aiMonth.on) out.push({ k: 'aimonth', n: 100, title: '% of this month’s AI limit is used', text: `Making things with AI has stopped for every teacher until ${aiMonth.starts}.`, go: { tab: 'ai' }, act: 'Raise the limit' });
  else if (aiMonth) out.push({ k: 'aimonth', n: aiMonth.percent, title: '% of this month’s AI limit is used', text: `When it runs out, making ${aiMonth.on ? 'things' : 'tasks, lessons and imports'} with AI stops for every teacher until ${aiMonth.starts}.`, go: { tab: 'ai' }, act: 'See the limit' });
  // Something broke for somebody, and nobody has answered it yet (Errors.tsx).
  if (errors) out.push({ k: 'errors', n: errors, title: errors === 1 ? 'error to fix' : 'errors to fix', text: 'Something broke for a teacher or a learner.', go: { tab: 'errors' }, act: 'See errors' });
  if (problems) out.push({ k: 'problems', n: problems, title: problems === 1 ? 'problem to answer' : 'problems to answer', text: 'A teacher told us that something went wrong.', go: { tab: 'problems' }, act: 'See problems' });
  // People who asked for an invitation on the public site, and have had no answer yet.
  if (asking.length) out.push({ k: 'asking', n: asking.length, title: asking.length === 1 ? 'person asked for an invitation' : 'people asked for an invitation', text: names(asking.map((r) => r.name || r.email)), go: { tab: 'codes' }, act: 'See invitations' });
  const nm = (t: Teacher) => t.name || t.email;
  const full = teachers.filter((t) => accounts[t.uid]?.over);
  if (full.length) out.push({ k: 'full', n: full.length, title: full.length === 1 ? 'account is full' : 'accounts are full', text: `${names(full.map(nm))} can’t add files until they have more space.`, go: { tab: 'teachers', f: 'full' }, act: 'See teachers' });
  const near = teachers.filter((t) => !accounts[t.uid]?.over && usedOf(accounts[t.uid], t) >= limitGbOf(accounts[t.uid], orgs, t.uid) * GB * 0.9);
  if (near.length) out.push({ k: 'near', n: near.length, title: near.length === 1 ? 'account nearly full' : 'accounts nearly full', text: names(near.map(nm)), go: { tab: 'teachers', f: 'near' }, act: 'See teachers' });
  const noAdmin = orgs.filter((o) => !o.adminEmails.length);
  if (noAdmin.length) out.push({ k: 'noadmin', n: noAdmin.length, title: noAdmin.length === 1 ? 'organisation without an admin' : 'organisations without an admin', text: names(noAdmin.map((o) => o.name)), go: { tab: 'orgs', f: 'noadmin' }, act: 'See organisations' });
  const over = orgs.filter((o) => givenGb(o) > o.limitGb);
  if (over.length) out.push({ k: 'over', n: over.length, title: over.length === 1 ? 'organisation has shared out more space than it has' : 'organisations have shared out more space than they have', text: names(over.map((o) => o.name)), go: { tab: 'orgs', f: 'over' }, act: 'See organisations' });
  const quiet = teachers.filter((t) => daysSince(t.createdAt) >= WAIT_DAYS && !classes.some((c) => c.status === 'active' && teachesIn(c, t.uid)));
  if (quiet.length) out.push({ k: 'quiet', n: quiet.length, title: quiet.length === 1 ? 'teacher without a class after a week' : 'teachers without a class after a week', text: names(quiet.map(nm)), go: { tab: 'teachers', f: 'noclass' }, act: 'See teachers', low: true });
  const old = invites.filter((i) => i.status === 'pending' && daysSince(i.at) >= WAIT_DAYS);
  if (old.length) out.push({ k: 'invites', n: old.length, title: old.length === 1 ? 'invitation waiting more than a week' : 'invitations waiting more than a week', text: names([...new Set(old.map((i) => i.orgName))]), go: { tab: 'orgs' }, act: 'See organisations', low: true });
  return out;
}

export const classMillis = (c: OrgClass) => millis(c.createdAt);
