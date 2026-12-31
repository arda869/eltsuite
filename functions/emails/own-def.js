// The owner's own emails (Super Admin → Emails → Your emails): what one can say, when it goes, and the examples to start from.
// ownEmails/{id} holds the plan; the words of each email of a series are a template like every other (emailTemplates/own-{id}-{step}).
//
//   plan   { who: Group, when: When, steps: Step[] }
//   When   { k: 'now' } | { k: 'at', at } | { k: 'event', e: event, n?: days }
//   Step   { id, n, u: 'hour' | 'day' | 'week', still: boolean, only?: Group }    waits n of u first; still: only if “Who gets it” is
//                                                                             still true; only: filters of this email alone
import { SITE } from '../notifications/email-layout.js';
import { cleanGroup, needsOf, saysGroup, span } from './filters.js';
import { runsOf } from './render.js';

export const MOST_STEPS = 8, ROUND_MINUTES = 15;
/** ours: the most that goes out in a day, to everyone together. A teacher gets one of them in 24 hours at most. */
export const MOST_A_DAY = 500, APART = 864e5;
export const EVENTS = [
  { k: 'joined', label: 'A teacher joins ELT Suite', says: 'a teacher joins' },
  { k: 'noClass', label: 'A teacher hasn’t made a class after some days', says: 'a teacher hasn’t made a class', days: true },
  { k: 'firstClass', label: 'A teacher makes their first class', says: 'a teacher makes their first class' },
  { k: 'newClass', label: 'A teacher makes a new class', says: 'a teacher makes a new class' },
  { k: 'firstLearner', label: 'A teacher’s first learner joins', says: 'a teacher’s first learner joins' },
  { k: 'firstLive', label: 'A teacher finishes their first live lesson', says: 'a teacher finishes their first live lesson' },
  { k: 'quiet', label: 'A teacher hasn’t opened ELT Suite for some days', says: 'a teacher hasn’t opened ELT Suite', days: true },
];
export const EVENT = Object.fromEntries(EVENTS.map((e) => [e.k, e]));
const STEP = /^[a-z0-9]{1,16}$/;
export const OWN_KEY = /^own-([a-zA-Z0-9]{1,24})-([a-z0-9]{1,16})$/;
export const wordsKey = (id, step) => `own-${id}-${step}`;

export function cleanPlan(p, no, { draft = false } = {}) {
  const who = cleanGroup(p?.who, no, { draft }), w = p?.when ?? {};
  let when = { k: 'now' };
  if (w.k === 'at') { const at = Math.floor(Number(w.at)); if (!(at > 0 && at < 4e12) && !draft) return no('Choose a day and a time.'); when = { k: 'at', at: at > 0 && at < 4e12 ? at : 0 }; }
  if (w.k === 'event') {
    const e = Object.hasOwn(EVENT, w.e ?? '') ? EVENT[w.e] : no('Choose what starts this email.');
    const n = Math.floor(Number(w.n));
    if (e.days && !(n >= 1 && n <= 365) && !draft) return no('Write a number of days from 1 to 365.');
    when = { k: 'event', e: e.k, ...(e.days ? { n: Math.min(365, Math.max(1, n || 1)) } : {}) };
  }
  const list = Array.isArray(p?.steps) ? p.steps : [];
  if (!list.length || list.length > MOST_STEPS) return no(`A series can have up to ${MOST_STEPS} emails.`);
  const seen = new Set();
  const steps = list.map((s) => {
    if (!STEP.test(s?.id ?? '') || seen.has(s.id)) return no('We couldn’t read this series. Open the page again.');
    seen.add(s.id);
    const n = Math.floor(Number(s.n) || 0), u = ['hour', 'day', 'week'].includes(s.u) ? s.u : 'day';
    const only = s.only?.of?.length ? cleanGroup(s.only, no, { draft }) : null;
    return { id: s.id, n: Math.min(365, Math.max(0, n)), u, still: s.still !== false, ...(only ? { only } : {}) };
  });
  return { who, when, steps };
}
export const planNeeds = (p) => new Set([...needsOf(p.who), ...p.steps.flatMap((s) => [...needsOf(s.only)])]);

/** “When a teacher joins: wait 3 days, then send “Make your first class” if they still have no classes.” One line for each part. */
export function saysPlan(plan, { names = {}, titles = {}, day = (t) => new Date(t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) } = {}) {
  const who = saysGroup(plan.who, names), w = plan.when, e = EVENT[w.e];
  const start = w.k === 'event' ? `When ${e.says}${e.days ? ` ${e.k === 'quiet' ? 'for' : 'after'} ${span(w.n, 'day')}` : ''}${who ? `, and they ${who}` : ''}` : `${w.k === 'at' ? (w.at ? `On ${day(w.at)}` : 'At a time you choose') : 'Once, when you start it'}, to ${who ? `teachers who ${who}` : 'every teacher'}`;
  return [start, ...plan.steps.map((s, i) => {
    const only = [i || s.n ? (s.still && who ? 'this is still true' : '') : '', s.only ? `they ${saysGroup(s.only, names)}` : ''].filter(Boolean).join(', and ');
    const wait = s.n ? `wait ${span(s.n, s.u)}, then ` : i ? 'then ' : '', line = `${wait}send “${titles[s.id] || 'an email with no subject yet'}”${only ? `, only if ${only}` : ''}`;
    return line[0].toUpperCase() + line.slice(1);
  })];
}

// ------------------------------------------------------------------ the words

let n = 0;
const block = (type, more) => ({ id: 'o' + ++n, type, ...more }), said = (type) => (text) => block(type, { runs: runsOf(text) });
const heading = said('heading'), text = said('text'), button = (words, l) => block('button', { runs: runsOf(words), l });
const foot = () => block('footer', { runs: runsOf('You get this because ELT Suite news and tips is on in your Settings. [Stop these emails](stop).') });
const words = (subject, preview, ...blocks) => ({ subject: runsOf(subject), preview: runsOf(preview), blocks: [...blocks, foot()] });

const LINKS = { classes: `${SITE}/classes`, files: `${SITE}/my-files`, hub: `${SITE}/resource-hub`, settings: `${SITE}/settings`, home: SITE };
export const linksFor = (stop) => ({ ...LINKS, stop });
const stop = `${SITE}/news/stop?u=example&k=example`;
/** Every email the owner makes is this kind of email. It can't go without its link to stop. */
export const ownDef = (key, name = 'Your email') => ({
  key, group: 'own', name, about: 'Goes only to teachers who switched on “ELT Suite news and tips” in Settings.', own: true,
  chips: [{ k: 'firstName', label: 'First name' }, { k: 'orgName', label: 'Organisation' }, { k: 'className', label: 'Newest class' }, { k: 'classes', label: 'Number of classes' }, { k: 'learners', label: 'Number of learners' }],
  links: [{ k: 'classes', label: 'Classes' }, { k: 'files', label: 'My Files' }, { k: 'hub', label: 'Resource Hub' }, { k: 'settings', label: 'Settings' }, { k: 'home', label: 'ELT Suite' }, { k: 'stop', label: 'Stop these emails' }],
  facts: [{ k: 'hasClass', yes: 'they have a class', no: 'they have no classes' }, { k: 'inOrg', yes: 'they’re in an organisation', no: 'they aren’t in an organisation' }],
  must: [{ l: 'stop' }],
  original: BLANK,
  examples: [
    { name: 'A teacher with a class', values: { firstName: 'Maya', orgName: 'Harbour English', className: 'B1 Evening', classes: '2', learners: '18' }, facts: { hasClass: true, inOrg: true }, links: linksFor(stop) },
    { name: 'A new teacher', values: { firstName: 'Sam', orgName: '', className: '', classes: '0', learners: '0' }, facts: { hasClass: false, inOrg: false }, links: linksFor(stop) },
  ],
});
export const BLANK = words('', '', heading(''), text('Hello {firstName|there},'), text(''));

const rule = (f, op, more = {}) => ({ f, op, ...more }), all = (...of) => ({ q: 'all', of }), NONE = rule('classes', 'is', { n: 0 });
/** Three to look at and change. Each is switched off, and its words are a draft. */
export const SAMPLES = [
  {
    id: 'example1', name: 'Your first class',
    plan: { who: all(NONE), when: { k: 'event', e: 'joined' }, steps: [{ id: 'a', n: 3, u: 'day', still: true }, { id: 'b', n: 7, u: 'day', still: true }] },
    words: {
      a: words('Make your first class', 'It takes about a minute.', heading('Make your first class'), text('Hello {firstName|there},'), text('A class is where your lessons, your learners and their work live together. Give it a name and a level, and you have a code to share.'), button('Make a class', 'classes'), text('You don’t need your learners yet. You can plan the first lesson before anyone joins.')),
      b: words('Try a ready-made lesson', 'Pick one, change it and teach it.', heading('Start with a lesson that’s ready'), text('Hello {firstName|there},'), text('If you’d like to see how a lesson works first, open the Resource Hub. Choose a lesson, copy it and change anything you like.'), button('Open the Resource Hub', 'hub')),
    },
  },
  {
    id: 'example2', name: 'Your first live lesson',
    plan: { who: all(rule('taught', 'no'), rule('learners', 'least', { n: 1 })), when: { k: 'event', e: 'firstClass' }, steps: [{ id: 'a', n: 2, u: 'day', still: true }] },
    words: { a: words('Teach {className|your class} live', 'Every learner’s screen follows yours.', heading('Teach your first lesson live'), text('Hello {firstName|there},'), text('Open a lesson in {className|your class} and press Teach live. Your learners see each task when you do, and you see their answers as they write.'), button('Open your classes', 'classes')) },
  },
  {
    id: 'example3', name: 'News for everyone',
    plan: { who: all(), when: { k: 'now' }, steps: [{ id: 'a', n: 0, u: 'day', still: true }] },
    words: { a: words('What’s new in ELT Suite', 'A few things you can try this week.', heading('What’s new in ELT Suite'), text('Hello {firstName|there},'), text('Write what’s new here, one idea in each paragraph.'), button('Open ELT Suite', 'home')) },
  },
];
