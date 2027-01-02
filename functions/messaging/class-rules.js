// What messages and discussions are like in a class: what its teachers chose (classes/{id}.messaging and .discussion),
// inside what its organisation allows (orgs/{id}.policy.messages and .discussions). The one place that works it out: the
// app and our server both use it, and firestore.rules says the same (test/class-rules-access.mjs keeps the two in step).
// Nothing saved means what classes had before these settings: everybody can write, at any time.

/** What a message can have in it besides words and emoji. */
export const KINDS = ['pictures', 'gifs', 'voice', 'questions', 'files', 'links'];
/** What a discussion post can have in it besides words and emoji. */
export const POST_KINDS = ['pictures', 'links'];
/** Who learners can message and call, from the fewest people to the most. */
export const WHO = ['teacher', 'groups', 'free'];
export const CALLS = ['off', 'teachers', 'free'];
/** Files from learners are off until a teacher turns them on. */
const NOT_AT_FIRST = ['files'];

const least = (order, a, b) => order[Math.min(...[a, b].map((x) => { const i = order.indexOf(x); return i < 0 ? order.length - 1 : i; }))];
const some = (...lists) => KINDS.filter((k) => lists.some((l) => Array.isArray(l) && l.includes(k)));

/** Whom learners can call at most: never somebody they can't write to, so without a class chat, or with messages to teachers
 *  only, it is their teachers. In a class of under 13s it is never more than their teachers, whatever the teacher or the school chose. Their teacher can also choose nobody. */
export const mostCalls = (r) => (!r.young && r.chat && r.who !== 'teacher' ? 'free' : 'teachers');
/** A class of under 13s: its teacher's answer, or the class's profile where there is none. */
export const young = (c) => c?.ages === 'under13' || (!c?.ages && c?.learningProfile?.ageGroup === 'Young learners');
/** The class's messages. `org` is the organisation's policy, or none. */
export function messageRules(c, org) {
  const m = c?.messaging ?? {}, o = org?.messages ?? {}, mode = m.mode ?? 'free', on = mode !== 'off' && o.on !== false;
  const who = least(WHO, mode === 'off' ? m.was : mode, o.who);
  const chat = on && m.chat !== false && o.chats !== false;
  const kids = young(c);
  return {
    on,
    chat,
    young: kids,
    shown: m.chat !== false && o.chats !== false, // learners see the class chat, also to read it while messages are off
    write: m.write === 'teachers' ? 'teachers' : 'all',
    lesson: ['teachers', 'off'].includes(m.lesson) ? m.lesson : 'all',
    who,
    calls: on ? least(CALLS, least(CALLS, m.calls ?? 'free', o.calls), mostCalls({ young: kids, chat, who })) : 'off',
    no: some(m.no ?? NOT_AT_FIRST, o.no, m.learnerElements === false ? ['questions'] : [], org?.voiceNotes === false ? ['voice'] : []),
    hours: [m.hours, o.hours].filter(isHours),
  };
}
/** The class's discussions. */
export function discussionRules(c, org) {
  const d = c?.discussion ?? {};
  return { on: d.on !== false && org?.discussions?.on !== false, starts: d.learnersStart !== false, approval: d.approval === true, replies: d.replies !== false, no: POST_KINDS.filter((k) => d.no?.includes?.(k)), hours: [d.hours].filter(isHours) };
}

// ---- How a new class starts. Its teacher says how old the learners are, and can change every setting afterwards.
export const AGES = ['under13', 'teens', 'adults'];
/** The same ages, in the words the class's profile uses for AI, songs and the Resource Hub. */
export const AGE_GROUP = { under13: 'Young learners', teens: 'Teenagers', adults: 'Adults' };
const YOUNGEST = ['Young learners', 'Teenagers', 'Mixed ages', 'Adults'];
/** The class's profile, always for the youngest age its teacher has given: AI never treats a class of children as adults. */
export function classProfile(c) {
  const p = c?.learningProfile, all = [AGE_GROUP[c?.ages], p?.ageGroup].filter(Boolean), age = YOUNGEST.find((g) => all.includes(g)) ?? all[0];
  return age ? { ...p, ageGroup: age } : p ?? null;
}
/** The same, from a record read on our server. */
export const profileOf = (cls) => classProfile({ ages: cls?.get('ages'), learningProfile: cls?.get('learningProfile') });
const STARTS = {
  under13: { messaging: { mode: 'teacher', chat: true, write: 'teachers', lesson: 'teachers', calls: 'teachers', no: ['pictures', 'gifs', 'voice', 'questions', 'files', 'links'] }, discussion: { on: true, learnersStart: false, replies: false, no: ['pictures', 'links'] } },
  teens: { messaging: { mode: 'groups', chat: true, write: 'all', lesson: 'all', calls: 'free', no: ['files'] }, discussion: { on: true, learnersStart: true, replies: true, no: [] } },
  adults: { messaging: { mode: 'free', chat: true, write: 'all', lesson: 'all', calls: 'free', no: ['files'] }, discussion: { on: true, learnersStart: true, replies: true, no: [] } },
};
/** The settings a class for these ages starts with, never more than its organisation allows. */
export function startFor(ages, org) {
  const { messaging: m, discussion } = STARTS[ages], r = messageRules({ messaging: m }, org);
  return { messaging: { ...m, mode: r.who, calls: least(CALLS, m.calls, org?.messages?.calls), no: r.no, learnerElements: !r.no.includes('questions') }, discussion };
}

// ---- Times. A class's times are in the time zone of whoever chose them. The clock goes with them: for each year, how
// many minutes ahead of UTC that place is, and when that changes. So the rules, our server and every page agree.
const MIN = 60_000, DAY = 1440;
const isHours = (h) => !!h && Number.isInteger(h.from) && Number.isInteger(h.to) && h.from < h.to;
const clocks = new Map();
const clockIn = (tz) => clocks.get(tz) ?? clocks.set(tz, new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })).get(tz);
const offsetAt = (tz, at) => {
  const p = Object.fromEntries(clockIn(tz).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at / MIN) * MIN) / MIN);
};
/** { "2026": [minutes, change, minutes, change, minutes] }: five values, so the rules never have to look twice. */
export function clockFor(tz, year, years = 10) {
  const y = {};
  for (let i = year; i < year + years; i++) {
    const end = Date.UTC(i + 1, 0, 1), list = [offsetAt(tz, Date.UTC(i, 0, 1))];
    for (let at = Date.UTC(i, 0, 1); at < end && list.length < 5; at += DAY * MIN) {
      const was = list.at(-1);
      if (offsetAt(tz, at + DAY * MIN) === was) continue;
      let low = at, high = at + DAY * MIN; // the minute it changes
      while (high - low > MIN) { const half = low + Math.floor((high - low) / 2 / MIN) * MIN; if (offsetAt(tz, half) === was) low = half; else high = half; }
      if (high < end) list.push(high, offsetAt(tz, high));
    }
    while (list.length < 5) list.push(end, list.at(-1));
    y[i] = list;
  }
  return y;
}
/** Times to save: `from` and `to` in minutes after midnight, in this time zone. */
export const hoursIn = (from, to, tz, now = Date.now()) => ({ from, to, tz, y: clockFor(tz, new Date(now).getUTCFullYear()) });
const aheadBy = (h, at) => { const l = h.y?.[new Date(at).getUTCFullYear()]; return Array.isArray(l) ? (at < l[1] ? l[0] : at < l[3] ? l[2] : l[4]) : null; };
const openIn = (h, at) => { const by = aheadBy(h, at); if (by === null) return true; const m = Math.floor(at / MIN + by) % DAY; return m >= h.from && m < h.to; };
export const isOpen = (hours, at) => hours.every((h) => openIn(h, at));
/** When it next opens, or null when it is open now (or never opens: two sets of times with nothing in common). */
export function opensAt(hours, at) {
  if (isOpen(hours, at)) return null;
  const starts = hours.flatMap((h) => [0, 1, 2].map((d) => { const by = aheadBy(h, at) ?? 0, day = Math.floor((at / MIN + by) / DAY) + d; return (day * DAY + h.from - by) * MIN; }));
  return starts.filter((x) => x > at && isOpen(hours, x)).sort((a, b) => a - b)[0] ?? null;
}

// ---- What is in a message, or a post
const LINK = /https?:\/\/|\bwww\./i;
const PICTURE_LINK = /https?:\/\/\S+\.(png|jpe?g|gif|webp|svg)(\?\S*)?/gi;
const GIF = /^https:\/\/([\w-]+\.)*(giphy\.com|tenor\.com|googleusercontent\.com)\//i;
/** The kinds in a message: { text, content, blocks, voice, att }. */
export function kindsIn(m) {
  const found = new Set();
  if (m?.voice) found.add('voice');
  if (m?.att) found.add('files');
  if (m?.blocks > 0) found.add('questions');
  if (LINK.test(m?.text ?? '')) found.add('links');
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.type === 'picture') found.add(GIF.test(n.attrs?.src ?? '') || (m.text === 'GIF' && /^https?:/.test(n.attrs?.src ?? '')) ? 'gifs' : 'pictures');
    if (n.type === 'text' && n.marks?.some((k) => k.type === 'link')) found.add('links');
    n.content?.forEach?.(walk);
  };
  walk(m?.content);
  return KINDS.filter((k) => found.has(k));
}
export function kindsInPost(text) {
  const t = String(text ?? ''), rest = t.replace(PICTURE_LINK, '');
  return POST_KINDS.filter((k) => (k === 'pictures' ? rest !== t : LINK.test(rest)));
}

// ---- Whether a learner can write
/** The chat every class has: only our server makes one, looks after who is in it, and signs it so. */
export const CLASS_CHAT = 'class';
export const isClassChat = (chat) => chat?.createdBy === CLASS_CHAT;
/** A teacher and a learner are both in it: what a deleted or changed message said is kept for reports (kept.js). firestore.rules says the same (keepsCopies). */
export const teacherAndLearner = (chat, asked = false) => { const r = Object.values(chat?.roles ?? {}); return r.includes('learner') && (asked || r.includes('teacher')); };
/** A chat between a teacher and a learner. Nobody can delete one for the other person: deleting it takes it off your own
 *  list, and what was said stays for a report. firestore.rules says the same (twoSides). `asked`: a teacher asks, whatever the chat says of them. */
export const bothKeep = (chat, asked = false) => { const r = Object.values(chat?.roles ?? {}); return chat?.kind === 'dm' && r.includes('learner') && (asked || r.includes('teacher')); };
/** What an archived or deleted class does to its chats: people can only read them, until the class is
 *  restored. '' for a class people are in; 'gone' when the class itself was erased. */
export const shutState = (c) => (!c ? 'gone' : c.status === 'archived' || c.status === 'deleted' ? c.status : '');
/** Why a learner can't write in this chat now, or '' when they can.
 *  off: messages are off. who: not with these people. teachers: only teachers write here. lesson: the chat is off in
 *  this lesson. hours: outside the times. `live`: who can write in the online lesson being taught now, or none. */
export function whyNot(r, chat, { now, live } = {}) {
  if (chat.members.length === 1) return '';
  if (!r.on) return 'off';
  if (isClassChat(chat)) {
    if (!r.chat) return 'off';
    if (live) return live === 'all' ? '' : live === 'off' ? 'lesson' : 'teachers';
    if (r.write === 'teachers') return 'teachers';
  } else if (chat.kind === 'group' ? r.who === 'teacher' : r.who !== 'free' && !Object.values(chat.roles ?? {}).includes('teacher')) return 'who';
  return isOpen(r.hours, now) ? '' : 'hours';
}
export const withTeacher = (chat) => chat.kind === 'dm' && Object.values(chat.roles ?? {}).includes('teacher');
/** Whether a learner can start a call here. */
export const mayCall = (r, chat) => r.on && !isClassChat(chat) && ((r.calls === 'free' && (chat.kind === 'group' || r.who === 'free' || withTeacher(chat))) || (r.calls === 'teachers' && withTeacher(chat)));
/** Whether a learner can join the call that is on here. In a class of under 13s, a teacher started it or is one of its two people. */
export const mayJoin = (r, chat) => !r.young || withTeacher(chat) || chat.roles?.[chat.call?.by] === 'teacher';
