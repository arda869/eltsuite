// The Surveys app on the server: opening and closing, taking answers, and every result. The questions are written in the
// file (sharedDocs/{id}.survey); everything about answers is here, under the same id, and only this code writes it.
//
//  surveys/{id}                 what its maker's page follows: whether it is open, its rounds, who can answer, how many have.
//  surveys/{id}/forms/{round}   the questions as that round asks them, so a change in the file never moves an answer.
//  surveys/{id}/packs/{…}       answers, many to a record.
//  surveys/{id}/given/{…}       who has answered, apart from what they answered.
//  surveys/{id}/said/{…}        written answers that AI translated for their maker (said.js), by the words and not by who wrote them.
//  surveyDue/{id}               a survey with answers to translate, and when; server only. said-job.js does the work.
//  surveys/{id}/themes/{…}      the themes of a question's written answers: AI's suggestion, and what the maker checked.
//  surveys/{id}/views/{…}       results already worked out, until something new comes in.
//  surveyLimits/{…}             how often one connection asks. Never with an answer; deleted within a day.
// No browser reads anything but the first, and only the maker reads that (firestore.rules).
//
// Anonymous: an answer is kept with its round, the day and the class (or “link”), nothing else. It goes to a random place
// in a record it shares with others, so neither its place nor the record's own time says when it came. Who has answered is
// kept as a code only the server can make, in records of its own.
// While a round is open nobody is shown anything about its answers, and its counts are in surveys/{id}/private/r{n}, which
// no browser reads: a count that moves as somebody presses Send says who has answered. Closing the round (`closeUp`) lets
// every answer in at once and for good. It can't open again then, so there is never a before and an after to compare.
// Fewer than five people: nothing shows, ever, and it can't open again either: somebody told “fewer than five” could add
// answers they know until the results opened, and read the one they don't. Answers from a link, which anyone could send, never make up
// the five for people who signed in. results.js says what can then be seen.
//
// It uses nothing only Node has, so the tests in the browser run this same code.
import { HttpsError } from 'firebase-functions/v2/https';
import { cleanAnswers, dressed, forAnswerer, isWritten, questionsOf, readySurvey, refused, resultFor, sameAs, sameShape, surveyPolicy, themesAllowed } from './model.js';
export { surveyPolicy };
import { FEWEST, csv, fits, groupBy, groupedView, openView, peopleTable, textKey, themesIn, totalsTable, wholeView } from './results.js';
import { keptThemes, LEAST, plainAnswers } from './themes-core.js';
import { isLanguage, languageName, looksEnglish, pairOf, viewWords } from './languages.js';
import { inWords, mainOf, MOST_BYTES, readyWords, sizeOf, wordsForPage } from './translation.js';
import { fromKey, inTheirLanguage, waiting, withoutFewLanguages, writtenKeys } from './said.js';
import { MOST_COMPARED, aboutOf, boardForm, boardOf, needsOf, readBoard, sharedView, themedIn } from './board.js';
import { clearSurvey } from './clear.js';
import { placeNow } from './place.js';
import { hasTeacher } from '../orgs/no-teacher.js';
import { teachesNow } from '../learning/cover-rules.js';

const MINUTE = 60_000, DAY = 24 * 60 * MINUTE, WINDOW = 10 * MINUTE, SHARDS = 8;
export const MOST_ANSWERS = 5000; // in one round
export const MOST_ROUNDS = 24;
const MOST_PLACES = 40; // things in one class that ask it the same survey
export const MOST_BY_LINK = 1000; // in one day, for one survey
export const MOST_ASKED = { look: 1600, send: 400 }; // from one connection in ten minutes: a whole school can share one
const PACK = 250_000; // bytes of answers in one record; one more is at most as many again
const MOST_WORDS = 200; // written answers for one question in a view; the rest are asked for
const TOKEN = /^[A-Za-z0-9_-]{30,64}$/;

const fail = (code, message, reason) => { throw new HttpsError(code, message, reason ? { reason } : undefined); };
const isId = v => typeof v === 'string' && /^[\w-]{1,150}$/.test(v);
const line = (v, most = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : '');
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const hash = async x => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(x)));
const size = t => new TextEncoder().encode(t).length;
const bytes = n => crypto.getRandomValues(new Uint8Array(n));
const newToken = () => btoa(String.fromCharCode(...bytes(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const below = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const dayOf = now => new Date(now).toISOString().slice(0, 10);
const same = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

const at = (db, id, ...rest) => db.doc(['surveys', id, ...rest].join('/'));
const roundOf = s => s.rounds.at(-1);

// ------------------------------------------------------------------ an anonymous round while it is open

const SIDES = ['in', 'link'], sideOf = from => (from === 'link' ? 'link' : 'in');
const tallyAt = (db, id, n) => at(db, id, 'private', `r${n}`);
/** The counts of a round. One opened before they were kept apart starts from what it had, which its maker has seen. */
const tallyOf = r => ({ count: r.count, waiting: r.waiting, packs: r.packs, day: '', before: r.count, said: r.count, linkDay: '', linkN: 0 });
const HUSH = { count: 0, by: {}, waiting: { in: 0, link: 0 }, packs: 1, most: null, hidden: true };
const isQuiet = (s, r) => s.anonymous && !!r && !r.done;
/** The survey with the counts of its last round in it, for the server only, and as its maker's page may have it. */
const withCounts = (s, tally) => { const r = roundOf(s); return !isQuiet(s, r) || !tally ? s : { ...s, locked: s.locked || tally.count > 0, rounds: [...s.rounds.slice(0, -1), { ...r, count: tally.count, waiting: tally.waiting, packs: tally.packs }] }; };
const quietly = s => (!s.anonymous ? { ...s, rounds: s.rounds.map(({ hidden: _hidden, ...r }) => r) } : { ...s, rounds: s.rounds.map(r => (r.done ? r : { ...r, ...HUSH })) });
async function counted(db, id, s) { const r = roundOf(s ?? { rounds: [] }); return isQuiet(s ?? {}, r) ? withCounts(s, (await tallyAt(db, id, r.n).get()).data()) : s; }
/** An anonymous round is over: which of its answers count, once and for all.
 *  - Five people or more who signed in: everything, with the answers from the link.
 *  - Fewer, and five or more from the link: those only. Its maker could have sent them all, and would know the others by
 *    taking their own away.
 *  - A round whose results were already seen while it was open (as it worked before): what came since joins five or more at a
 *    time, or not at all. Two looks a person apart would show that person.
 *  - Fewer than five altogether: nothing, and nothing says how many. Asking again starts from nothing. */
export function closeUp(r, now) {
  const w = r.waiting, seen = r.batch.in + r.batch.link > 0, lets = seen ? SIDES.filter(k => w[k] >= FEWEST) : w.in >= FEWEST ? SIDES.filter(k => w[k] > 0) : w.link >= FEWEST ? ['link'] : [];
  const out = SIDES.filter(k => !lets.includes(k)), count = r.count - out.reduce((n, k) => n + w[k], 0), over = { ...r, open: false, closedAt: r.closedAt ?? (r.closesAt && r.closesAt <= now ? r.closesAt : now) };
  if (count < FEWEST) return { ...over, few: true, final: true };
  const { hidden: _hidden, few: _few, ...shown } = over, batch = { ...r.batch };
  for (const k of lets) batch[k]++;
  return { ...shown, done: true, final: true, batch, waiting: { in: 0, link: 0 }, count, by: {}, ...(seen ? (out.some(k => w[k]) ? { left: 'late' } : {}) : out.includes('in') ? { left: 'in' } : {}) };
}
const isOver = (r, now) => !r.done && !r.few && !isOpen(r, now);
const closed = (s, now) => (s.anonymous && s.rounds.some(r => isOver(r, now)) ? { ...s, rounds: s.rounds.map(r => (isOver(r, now) ? closeUp(r, now) : r)) } : s);
/** How many have answered, said once a day and only when it has moved by five people or more. */
const saidNow = (t, day) => { const before = t.day === day ? t.before : t.count; return before - t.said >= FEWEST ? before : t.said; };
/** That number for its maker, while the round is open: never one that says everybody they asked has answered. */
async function atLeast(db, id, s, r, now) {
  const t = (await tallyAt(db, id, r.n).get()).data(), said = t ? saidNow(t, dayOf(now)) : 0;
  if (said < FEWEST) return 0;
  if (s.link) return said;
  const [classes, org] = await Promise.all([Promise.all(s.classIds.map(c => db.collection(`classes/${c}/members`).limit(said + 1).get())), s.to.org ? db.doc(`orgs/${s.to.org}`).get() : null]);
  const asked = classes.reduce((n, c) => n + c.docs.length, 0) + Object.keys(s.to.people).length + Object.keys(org?.get('teachers') ?? {}).length, most = Math.min(said, asked - 1);
  return most < FEWEST ? 0 : most;
}
export const isOpen = (r, now) => !!r?.open && !(r.closesAt && now >= r.closesAt) && !(r.most && r.count >= r.most) && r.count < MOST_ANSWERS;

// ------------------------------------------------------------------ whose it is, and who may be asked

const goneFile = f => !f.exists || f.get('kind') !== 'survey' || Number(f.get('deletedAt')) > 0 || !!f.get('purgeRequestedAt') || !!f.get('purgingAt');
async function makerOf(db, uid) {
  const [account, profile] = await Promise.all([db.doc(`accounts/${uid}`).get(), db.doc(`users/${uid}`).get()]);
  const orgId = account.get('org'), org = isId(orgId) ? await db.doc(`orgs/${orgId}`).get() : null;
  return { ok: profile.get('role') === 'teacher' && account.get('suspended') !== true && account.get('deleted') !== true && account.get('deletionRequested') !== true, name: line(profile.get('displayName'), 80), orgId: org?.exists ? orgId : null, org: org?.exists ? org.data() : null };
}
async function deskOf(db, caller, id) {
  if (!caller?.uid) fail('unauthenticated', 'Sign in first.');
  if (caller.token?.proxyBy) fail('permission-denied', 'Leave the preview account first.');
  if (!isId(id)) fail('invalid-argument', 'Choose a survey.');
  const [file, state, me] = await Promise.all([db.doc(`sharedDocs/${id}`).get(), at(db, id).get(), makerOf(db, caller.uid)]);
  if (goneFile(file) || file.get('owner') !== caller.uid) fail('permission-denied', 'Only the teacher who made this survey can do this.');
  return { file, me, state: state.exists ? await counted(db, id, state.data()) : null };
}
const working = me => { if (!me.ok) fail('permission-denied', 'Your account is paused, so this can’t change just now.'); };
const teachesIt = (c, uid) => hasTeacher(c) && teachesNow(c, uid);
const fresh = (owner, id) => ({ owner, docId: id, anonymous: false, locked: false, rounds: [], to: { classes: {}, org: null, people: {} }, classIds: [], link: null, v: 0, seen: { n: 0, count: 0 } });
const newRound = (n, now, told) => ({ ...told, n, at: now, open: true, closesAt: null, most: null, count: 0, by: {}, waiting: { in: 0, link: 0 }, batch: { in: 0, link: 0 }, packs: 1, splits: [], final: false, form: 1, shape: 1, v: 0 });

/** The questions in the file, ready to be asked, or why they can't be yet. */
function readyFor(file, anonymous) {
  const def = readySurvey({ ...file.get('survey'), ...(anonymous === undefined ? {} : { anonymous }) });
  if (!questionsOf(def).length) fail('failed-precondition', 'Write at least one question first.', 'empty');
  const no = refused(def, file.get('title') ?? '');
  if (no.some(x => x.why === 'secret')) fail('failed-precondition', 'A survey can’t ask for passwords, codes or bank details. Change that question first.', 'secret');
  if (no.length) fail('failed-precondition', 'This survey is anonymous, so it can’t ask for a name, an email address or a phone number.', 'who');
  // The other languages go with it when their maker has checked them, and may ask for nothing the main one can't.
  const { langs: _langs, translate: _into, ...form } = def, say = readyWords(def, file.get('title') ?? '');
  for (const [code, words] of Object.entries(say)) if (refused(inWords(form, words), words.title ?? '').length) fail('failed-precondition', `The ${languageName(code)} version asks for something a survey can’t ask for. Change it in Languages first.`, 'secret');
  if (sizeOf(form) + sizeOf(say) > MOST_BYTES) fail('failed-precondition', 'This survey is too long to send in so many languages. Take a language away, or make two surveys.', 'size');
  return { form, kept: { def: JSON.stringify(form), ...(Object.keys(say).length ? { say: JSON.stringify(say) } : {}) } };
}
async function enoughIn(db, classId) {
  const people = (await db.collection(`classes/${classId}/members`).limit(FEWEST).get()).docs.length;
  if (people < FEWEST) fail('failed-precondition', 'This class has fewer than five learners, so an anonymous survey couldn’t keep them hidden. Ask with names instead.', 'small');
}
const forgetForms = id => { for (const m of [forms, says]) for (const k of m.keys()) if (k.startsWith(id + '/')) m.delete(k); };

// ------------------------------------------------------------------ the maker's desk

/** An anonymous round whose time is up is closed first, so nothing done here can open it again or look at it half way. */
const change = async (db, id, uid, fn, now = Date.now()) => db.runTransaction(async tx => {
  const s = await tx.get(at(db, id)), was = s.exists ? s.data() : fresh(uid, id), r = roundOf(was), quiet = isQuiet(was, r), tally = quiet ? await tx.get(tallyAt(db, id, r.n)) : null;
  const next = quietly(closed(await fn(structuredClone(closed(withCounts(was, tally?.data()), now)), tx), now));
  // Counts that were still in the survey itself are kept where nobody reads them.
  if (quiet && !tally.exists) tx.set(tally.ref, tallyOf(r));
  tx.set(at(db, id), { ...next, v: (was.v ?? 0) + 1 });
  // An anonymous round's written answers are translated once it is closed, whatever language they are in.
  if (next.rounds.some(x => x.done && x.tr && !was.rounds.find(y => y.n === x.n)?.done)) tx.set(dueAt(db, id), { at: now });
  return next;
});
const dueAt = (db, id) => db.doc(`surveyDue/${id}`);
/** People are told before they start that AI may sort what they write. Only a round that says so can be sorted by it. */
const tellsAi = (me, def) => themesAllowed(me.org) && questionsOf(def).some(isWritten);
/** The language AI puts written answers into, or null: people are told before they start, and only a round that says so is
 *  translated. Their maker has to have said yes to AI, and so do their organisation's admins. */
const saysInto = async (db, me, uid, file, def) => { const into = readySurvey(file.get('survey')).translate ?? 'en'; return into !== 'off' && themesAllowed(me.org) && writtenKeys(def).length > 0 && (await db.doc(`aiAgreements/${uid}`).get()).get('answer') === 'yes' ? into : null; };
const toldOf = async (db, me, uid, file, def) => { const tr = await saysInto(db, me, uid, file, def); return { ai: tellsAi(me, def), ...(tr ? { tr } : {}) }; };
const withRound = (s, patch) => ({ ...s, rounds: [...s.rounds.slice(0, -1), { ...roundOf(s), ...patch }] });

/** data: { do, id, … }. Every answer is the state of the survey, or what was asked for. */
export async function surveyDeskFor({ db, caller, data, now = Date.now() }) {
  const id = data?.id, todo = data?.do, { file, me, state } = await deskOf(db, caller, id), uid = caller.uid;
  if (todo === 'results') return results(db, id, state, data, now);
  if (todo === 'splits') return splits(db, id, state, data);
  if (todo === 'table') return table(db, id, state, data);
  if (todo === 'words') return words(db, id, state, data);
  if (todo === 'sheet') return sheet(db, id, state, data, file.get('title'));
  if (todo === 'themes') return themesOf(db, id, state, data);
  if (todo === 'answered') return whoAnswered(db, id, state, data);
  if (todo === 'form') { const r = pickRound(state, data.round); return { form: await formOf(db, id, r), say: await sayOf(db, id, r) }; }
  const told = async next => { await tellClasses(db, id, state, next, now); return next; };
  if (todo === 'stop') return told(await change(db, id, uid, s => (s.rounds.length && roundOf(s).open ? withRound(s, { open: false, closedAt: now }) : s), now));
  if (todo === 'link' && data.on === false) return change(db, id, uid, s => ({ ...s, link: null }));
  if (todo === 'board' && data.link === false && !data.people) return change(db, id, uid, s => ({ ...s, board: sharedNow(s, { link: null }) }));
  if (todo === 'drop') return dropAnswer(db, id, uid, data);
  working(me);
  if (todo === 'start') return told(await start(db, id, uid, file, me, now));
  if (todo === 'again') return told(await again(db, id, uid, file, me, now));
  if (todo === 'sort') return sortThemes(db, id, uid, state, data, now);
  // The answers have been looked at: what comes after them is new. Kept once, and only by its maker.
  if (todo === 'seen') { if (!state?.rounds.length) return state; return change(db, id, uid, s => { const r = roundOf(s); return { ...s, seen: { n: r.n, count: isQuiet(s, r) ? 0 : r.count, ...(isOpen(r, now) ? {} : { over: true }) } }; }, now); }
  if (todo === 'when') {
    const closesAt = data.closesAt ?? null, most = data.most ?? null;
    if (closesAt !== null && !(Number.isFinite(closesAt) && closesAt > now && closesAt < now + 2 * 366 * DAY)) fail('invalid-argument', 'Choose a day and time that is still to come.');
    if (most !== null && !(Number.isInteger(most) && most >= 1 && most <= MOST_ANSWERS)) fail('invalid-argument', `Choose a number from 1 to ${MOST_ANSWERS}.`);
    if (most !== null && state?.anonymous) fail('invalid-argument', 'An anonymous survey can’t close after a number of answers, because that would show who answered last. Choose a day and time.', 'anonymous');
    return change(db, id, uid, s => (s.rounds.length ? withRound(s, { closesAt, most }) : fail('failed-precondition', 'Open the survey first.')), now);
  }
  const limit = surveyPolicy(me.org);
  if (todo === 'board') return shareBoard(db, id, uid, me, limit, state, data, now, file.get('dash')?.round);
  if (todo === 'link') {
    if (me.org && limit !== 'anyone') fail('permission-denied', 'Your organisation doesn’t allow surveys for people outside it.', 'policy');
    if (!state?.rounds.length) fail('failed-precondition', 'Open the survey first.');
    return change(db, id, uid, s => ({ ...s, link: s.link ?? { token: newToken(), at: now, day: '', dayN: 0 } }));
  }
  if (todo === 'langs') return langsFor(db, id, uid, data, now);
  if (todo === 'into') return putInto(db, id, uid, state, data, now);
  if (todo === 'to') return told(await sendTo(db, id, uid, me, limit, data, now));
  return fail('invalid-argument', 'Choose what to do with this survey.');
}

/** Opens it. The questions are the ones in the file until somebody has answered; after that only their words can change. */
async function start(db, id, uid, file, me, now) {
  const told = await toldOf(db, me, uid, file, readyFor(file).form);
  const out = await change(db, id, uid, async (s, tx) => {
    const r = roundOf(s), { form: def, kept: keeps } = readyFor(file, s.locked ? s.anonymous : undefined);
    if (def.anonymous && !s.locked) for (const c of s.classIds) await enoughIn(db, c);
    if (!r) { tx.set(at(db, id, 'forms', '1'), keeps); return { ...s, anonymous: def.anonymous, rounds: [newRound(1, now, told)] }; }
    if (r.final && !isOpen(r, now)) fail('failed-precondition', 'This survey is anonymous and closed, so this round can’t open again. Choose Ask again to start a new round.', 'final');
    const ref = at(db, id, 'forms', String(r.n)), was = JSON.parse((await tx.get(ref)).get('def')), kept = sameShape(was, def), swaps = r.count === 0 || kept;
    if (swaps) tx.set(ref, keeps);
    const { few: _few, closedAt: _closedAt, ...had } = r, { tr: _tr, ...untold } = had, rest = r.count === 0 ? untold : had;
    return { ...withRound({ ...s, rounds: [...s.rounds.slice(0, -1), rest] }, { open: true, ...(r.count === 0 ? told : {}), ...(r.closesAt && r.closesAt <= now ? { closesAt: null } : {}), ...(r.most && r.count >= r.most ? { most: null } : {}), ...(swaps ? { form: r.form + 1, ...(kept ? {} : { shape: r.form + 1 }) } : {}) }), anonymous: s.locked ? s.anonymous : def.anonymous };
  }, now);
  forgetForms(id);
  return out;
}
/** The same survey again: a new round, with the questions as they are now. The one before it is over. */
async function again(db, id, uid, file, me, now) {
  const told = await toldOf(db, me, uid, file, readyFor(file).form);
  return change(db, id, uid, (s, tx) => {
    const r = roundOf(s);
    if (!r) fail('failed-precondition', 'Open the survey first.');
    if (r.count === 0 && !s.anonymous) fail('failed-precondition', 'Nobody has answered this round yet, so there is nothing to compare a new one with.');
    if (s.rounds.length >= MOST_ROUNDS) fail('resource-exhausted', `A survey can be asked ${MOST_ROUNDS} times. Make a copy of it to go on.`);
    tx.set(at(db, id, 'forms', String(r.n + 1)), readyFor(file, s.anonymous).kept);
    // A dashboard somebody was shown stays on the round it shows until its maker moves it: a new round starts empty.
    const share = boardShare(s), board = isShared(share) && !share.round ? { board: { ...share, round: file.get('dash')?.round ?? r.n } } : {};
    return { ...s, ...board, rounds: [...s.rounds.slice(0, -1), ...closed({ ...s, rounds: [{ ...r, open: false, closedAt: r.closedAt ?? now }] }, now).rounds, newRound(r.n + 1, now, told)] };
  }, now);
}
/** Which open surveys ask a class, so its learners' Home knows when to look (surveysFor). Nothing else is here: not who, not how many. */
async function tellClasses(db, id, was, next, now) {
  for (const c of new Set([...(was?.classIds ?? []), ...next.classIds])) {
    const ref = db.doc(`classes/${c}/live/surveys`), on = next.classIds.includes(c) && isOpen(roundOf(next), now);
    try {
      await db.runTransaction(async tx => {
        const s = await tx.get(ref), { [id]: had, ...rest } = (s.exists && s.get('open')) || {}, n = on ? roundOf(next).n : undefined;
        if (had !== n) tx.set(ref, { open: on ? { ...rest, [id]: n } : rest });
      });
    } catch (e) { console.error('A class wasn’t told about a survey', e?.code ?? e); }
  }
}
async function sendTo(db, id, uid, me, limit, data, now) {
  const classes = Array.isArray(data.classes) ? [...new Set(data.classes)] : null, people = Array.isArray(data.people) ? [...new Set(data.people)] : null;
  if ((classes && (classes.length > 40 || !classes.every(isId))) || (people && (people.length > 200 || !people.every(isId)))) fail('invalid-argument', 'Choose who to ask.');
  if (limit === 'class' && (people?.length || data.org === true)) fail('permission-denied', 'Your organisation allows surveys for classes only.', 'policy');
  // Asked through something in the class (place.js): it can answer while that is open. Asked from Share, it just can.
  const via = data.via ?? null, direct = Array.isArray(data.direct) ? data.direct : [];
  if (via && !(isId(via.classId) && isId(via.itemId) && classes?.includes(via.classId))) fail('invalid-argument', 'Choose who to ask.');
  const placed = (c, was, now) => {
    if (was && !was.via) return was;
    if (direct.includes(c)) return { name: now.name, at: was?.at ?? now.at };
    return via?.classId === c ? { ...(was ?? now), via: [...new Set([...(was?.via ?? []), via.itemId])].slice(-MOST_PLACES) } : was ?? now;
  };
  const names = {}, asked = {};
  for (const c of classes ?? []) {
    const cls = (await db.doc(`classes/${c}`).get()).data();
    if (!cls || cls.status !== 'active' || !teachesIt(cls, uid)) fail('permission-denied', 'You can only ask classes you teach.');
    names[c] = { name: line(cls.name), at: now };
  }
  if (data.org === true && !me.orgId) fail('failed-precondition', 'You aren’t in an organisation, so there are no colleagues to ask this way.');
  for (const p of people ?? []) {
    if (p === uid) continue;
    const [profile, account] = await Promise.all([db.doc(`users/${p}`).get(), db.doc(`accounts/${p}`).get()]);
    if (profile.get('role') !== 'teacher') fail('invalid-argument', 'You can only choose colleagues here. Ask learners through their class.');
    if (me.org && limit === 'org' && account.get('org') !== me.orgId) fail('permission-denied', 'Your organisation allows surveys for its own people only.', 'policy');
    asked[p] = line(profile.get('displayName'), 80);
  }
  return change(db, id, uid, async s => {
    const next = { classes: classes ? Object.fromEntries(Object.entries(names).map(([c, x]) => [c, placed(c, s.to.classes[c], x)])) : s.to.classes, people: people ? asked : s.to.people, org: data.org === true ? me.orgId : data.org === false ? null : s.to.org };
    if (s.anonymous) {
      for (const c of Object.keys(next.classes)) if (!s.to.classes[c]) await enoughIn(db, c);
      const few = Object.keys(next.people).length;
      if (people && few > 0 && few < FEWEST && !next.org) fail('failed-precondition', 'Choose at least five colleagues for an anonymous survey, or ask with names.', 'small');
    }
    return { ...s, to: next, classIds: Object.keys(next.classes) };
  });
}

// ------------------------------------------------------------------ reading answers

/** Which language people start in. data: { start: '' (they choose) or a language, or two together; of: { a class, or u:<somebody> } }. */
const isView = v => { const [a, b, c] = String(v).split('+'); return typeof v === 'string' && isLanguage(a) && (b === undefined || (isLanguage(b) && b !== a)) && c === undefined; };
async function langsFor(db, id, uid, data, now) {
  const start = data.start ?? '', of = data.of && typeof data.of === 'object' ? Object.entries(data.of) : [];
  if ((start !== '' && !isView(start)) || of.length > 400 || !of.every(([k, v]) => /^(u:)?[\w-]{1,150}$/.test(k) && isView(v))) fail('invalid-argument', 'Choose a language.');
  return change(db, id, uid, s => ({ ...s, langs: { start, of: Object.fromEntries(of) } }), now);
}
/** What written answers with names are read in from now on: another language, or as they were written. An anonymous round keeps
 *  the language it was closed with: two looks at one answer could say what it was written in. */
async function putInto(db, id, uid, state, data, now) {
  if (data.to !== 'off' && !isLanguage(data.to)) fail('invalid-argument', 'Choose a language.');
  if (!state?.rounds.length || state.anonymous) return state;
  const next = await change(db, id, uid, s => ({ ...s, into: data.to }), now);
  if (data.to !== 'off' && next.rounds.some(r => r.tr && r.count)) await dueAt(db, id).set({ at: now });
  return next;
}

const forms = new Map(), packs = new Map(), says = new Map(), saids = new Map();
const keep = (map, key, value, most) => { if (map.size >= most) map.delete(map.keys().next().value); map.set(key, value); return value; };
async function formOf(db, id, r) {
  const key = `${id}/${r.n}/${r.form}`;
  if (forms.has(key)) return forms.get(key);
  const got = await at(db, id, 'forms', String(r.n)).get();
  if (!got.exists) fail('not-found', 'We couldn’t find this round’s questions.');
  keep(says, key, JSON.parse(got.get('say') ?? '{}'), 60);
  return keep(forms, key, JSON.parse(got.get('def')), 200);
}
/** The same questions in the round's other languages: { code: { line: its words } }. */
async function sayOf(db, id, r) { const key = `${id}/${r.n}/${r.form}`; if (!says.has(key)) { forms.delete(key); await formOf(db, id, r); } return says.get(key) ?? {}; }
const pickRound = (s, n) => { const r = n === undefined ? s?.rounds.at(-1) : s?.rounds.find(x => x.n === n); if (!r) fail('failed-precondition', 'Nobody has been asked yet.', 'none'); return r; };
const batchOf = r => `b${r.batch.in}.${r.batch.link}`;
/** Everybody's answers in a round that may be counted now: none of an anonymous one until it is closed. */
async function rowsOf(db, id, s, r) {
  if (isQuiet(s, r)) return [];
  const v = s.anonymous ? batchOf(r) : `v${r.v}`, key = `${id}/${r.n}`, had = packs.get(key);
  if (had?.v === v) return had.rows;
  const docs = (await db.collection(`surveys/${id}/packs`).where('round', '==', r.n).get()).docs;
  const rows = docs.filter(d => !s.anonymous || d.get('batch') < r.batch[d.get('side')]).flatMap(d => JSON.parse(d.get('rows'))).map(({ a, ...x }) => ({ ...x, answers: a }));
  keep(packs, key, { v, rows }, 12);
  return rows;
}
/** The language a round's written answers are read in, or null: as they were written. */
const intoOf = (s, r) => (!r.tr ? null : s.anonymous ? r.tr : s.into === 'off' ? null : s.into ?? r.tr);
/** What AI has translated of a survey into a language: { an answer's key: { l, t? } or { f: tries } }. */
async function saidOf(db, id, s, to) {
  const key = `${id}/${to}`, had = saids.get(key);
  if (had?.v === (s.tv ?? 0)) return had.known;
  const docs = (await db.collection(`surveys/${id}/said`).where('to', '==', to).get()).docs, known = new Map(docs.flatMap(d => Object.entries(JSON.parse(d.get('rows')))));
  keep(saids, key, { v: s.tv ?? 0, known }, 12);
  return known;
}
/** Whose words AI may read: nobody's who turned AI off for themselves. */
async function mayRead(db, s, rows, has) {
  const said = new Map();
  if (!s.anonymous) { const uids = [...new Set(rows.flatMap(x => (x.u && has(x) ? [x.u] : [])))]; for (let i = 0; i < uids.length; i += 50) await Promise.all(uids.slice(i, i + 50).map(async u => said.set(u, (await db.doc(`aiAgreements/${u}`).get()).get('answer') === 'later'))); }
  return x => !x.x && !(x.u && said.get(x.u));
}
/** A round's answers as their maker reads them (said.js): in one language, or as they were written. */
async function readable(db, id, s, r, def) {
  const rows = await rowsOf(db, id, s, r), to = intoOf(s, r);
  if (!to) return { rows: s.anonymous && Object.keys(await sayOf(db, id, r)).length ? withoutFewLanguages(rows, def, x => x.l ?? mainOf(def)) : rows, held: [], waiting: 0, to: null };
  const known = await saidOf(db, id, s, to), keys = writtenKeys(def), unsure = x => keys.some(k => typeof x.answers[k] === 'string' && !(to === 'en' && looksEnglish(x.answers[k])) && !known.has(textKey(x.answers[k].trim())));
  return { ...inTheirLanguage(rows, def, { to, known, anonymous: s.anonymous, may: await mayRead(db, s, rows, unsure) }), to };
}
/** Beside the results: the language, how many answers wait for AI, and what stops it. */
async function saidLine(db, id, r, read) {
  if (!read.to) return {};
  const why = read.waiting ? (await dueAt(db, id).get()).get('why') : '';
  return { said: { to: read.to, waiting: read.waiting, ...(why ? { why } : {}) } };
}
const holdBack = (view, held) => { for (const k of held) { const [q, other] = k.split(':'), r = view?.questions?.[q]; if (r && other) { const { other: _o, otherFrom: _f, ...rest } = r; view.questions[q] = { ...rest, wait: true }; } else if (r && !r.few) view.questions[q] = { wait: true }; } return view; };
const tallyBy = (rows, of) => rows.reduce((n, x) => ({ ...n, [of(x)]: (n[of(x)] ?? 0) + 1 }), {});
const canSplit = (s, r) => !s.anonymous || (r.done === true && r.count >= 2 * FEWEST);

/** The round as it can be read now. One that is over, by hand or by its date, is closed for good before anybody looks. */
async function ready(db, id, s, n, now = Date.now()) {
  if (s && closed(s, now) !== s) s = await change(db, id, s.owner, x => x, now);
  const r = pickRound(s, n);
  return { s, r, def: await formOf(db, id, r) };
}
const cutWords = view => {
  for (const q of Object.values(view?.questions ?? {})) for (const [k, from] of [['texts', 'from'], ['other', 'otherFrom']]) if (q[k]?.length > MOST_WORDS) { q.more = q[k].length - MOST_WORDS; q[k] = q[k].slice(0, MOST_WORDS); if (q[from]) q[from] = q[from].slice(0, MOST_WORDS); }
  return view;
};
/** Whether anybody is asked by name or in a class, not only by the link. */
const asksSomebody = s => s.classIds.length > 0 || !!s.to?.org || Object.keys(s.to?.people ?? {}).length > 0;
/** What the maker sees of one round: everyone, or one way of splitting them. Worked out once, then kept until something changes. */
async function results(db, id, state, data, now = Date.now()) {
  const by = typeof data.by === 'string' ? data.by.slice(0, 100) : '', where = Array.isArray(data.where) ? data.where.slice(0, 6) : [];
  const { s, r, def } = await ready(db, id, state, data.round, now);
  const said = { round: r.n, anonymous: s.anonymous, count: isQuiet(s, r) ? 0 : r.count, ...(r.left && (r.left !== 'in' || asksSomebody(s)) ? { left: r.left } : {}), sigs: Object.fromEntries(questionsOf(def).map(q => [q.id, sameAs(q)])), form: def, langs: [mainOf(def), ...Object.keys(await sayOf(db, id, r)).filter(c => c !== mainOf(def))] };
  // The same people in every round, by who signed in to answer: answers from a link are nobody's in particular.
  const same = where.find(w => w?.by === 'rounds'), over = !same ? [] : [...new Set(Array.isArray(same.keys) ? same.keys.slice(0, MOST_COMPARED).map(Number) : [])].map(n => pickRound(s, n));
  if (s.anonymous && where.length) fail('invalid-argument', 'An anonymous survey is compared one way at a time.');
  if (isQuiet(s, r)) return { ...said, view: null, why: isOpen(r, now) ? 'open' : 'few', least: isOpen(r, now) ? await atLeast(db, id, s, r, now) : 0 };
  if (by && s.anonymous) {
    if (!canSplit(s, r)) return { ...said, view: null, why: 'few' };
    const rows = await rowsOf(db, id, s, r);
    if (!r.splits.includes(by)) {
      if (!fits(def, rows, by, r.splits)) return { ...said, view: null, why: 'small' };
      // Decided once more as it is written down, in case another page has just split it another way.
      const ok = await db.runTransaction(async tx => {
        const now = (await tx.get(at(db, id))).data(), x = now.rounds.find(y => y.n === r.n);
        if (x.splits.includes(by)) return true;
        if (batchOf(x) !== batchOf(r) || !x.done || !fits(def, rows, by, x.splits)) return false;
        tx.set(at(db, id), { ...now, rounds: now.rounds.map(y => (y === x ? { ...y, splits: [...y.splits, by] } : y)) });
        return true;
      });
      if (!ok) return { ...said, view: null, why: 'small' };
    }
  }
  const key = await hash(JSON.stringify([r.n, by, where])), themed = by ? [] : Object.entries(s.themed?.[r.n] ?? {}).filter(([, x]) => x === 'checked').map(([q]) => q), v = `${r.form}/${s.anonymous ? batchOf(r) : r.v}${over.map(x => `+${x.n}.${x.v}`).join('')}${themed.length ? `/${s.themeV}` : ''}${r.tr ? `/${intoOf(s, r)}.${s.tv ?? 0}` : ''}`, ref = at(db, id, 'views', key.slice(0, 40)), kept = await ref.get();
  const read = await readable(db, id, s, r, def), line = { ...await saidLine(db, id, r, read), ...(!s.anonymous && said.langs.length > 1 ? { spoken: tallyBy(read.rows, x => x.l ?? mainOf(def)) } : {}) };
  if (kept.exists && kept.get('v') === v) return { ...said, ...line, view: JSON.parse(kept.get('view')) };
  const { rows } = read;
  let view, some = rows;
  if (s.anonymous) view = by ? groupedView(def, rows, by) : cutWords(wholeView(def, rows));
  else {
    some = where.filter(w => w !== same).reduce((l, w) => narrow(def, l, w), rows);
    for (const x of over) if (x.n !== r.n) { const had = new Set((await rowsOf(db, id, s, x)).map(y => y.u)); some = some.filter(y => had.has(y.u)); }
    if (same) some = some.filter(y => y.u);
    const of = by && groupBy(def, by);
    if (by && !of) fail('invalid-argument', 'Choose what to compare.');
    view = of ? { groups: [...new Set(some.map(of))].filter(k => k !== '').sort().map(k => ({ key: k, ...cutWords(openView(def, some.filter(x => of(x) === k))) })) } : cutWords(openView(def, some));
  }
  holdBack(view, read.held);
  if (view) for (const q of themed) {
    const about = view.questions[q], kept = about?.texts && (await themeRef(db, id, r.n, q).get()).get('checked');
    if (kept) about.themes = themesIn(q, textsOf(some, q, s.anonymous), kept, s.anonymous);
  }
  const text = JSON.stringify(view);
  if (size(text) < 900_000) await ref.set({ v, round: r.n, view: text });
  return { ...said, ...line, view };
}
/** One filter of a survey with names: { by, keys } or { by: 'day', from, to }. */
function narrow(def, rows, w) {
  const of = groupBy(def, w?.by);
  if (!of) fail('invalid-argument', 'Choose what to filter by.');
  if (w.by === 'day') return rows.filter(r => (!w.from || of(r) >= w.from) && (!w.to || of(r) <= w.to));
  const keys = new Set(Array.isArray(w.keys) ? w.keys.map(String) : []);
  return rows.filter(r => keys.has(of(r)));
}
/** Which of these ways an anonymous round can still be split. */
async function splits(db, id, state, data) {
  const { s, r, def } = await ready(db, id, state, data.round), ask = (Array.isArray(data.ways) ? data.ways : []).filter(x => typeof x === 'string').slice(0, 200);
  if (!s.anonymous) return { ways: ask, used: [], over: true };
  const over = r.done === true, rows = canSplit(s, r) ? await rowsOf(db, id, s, r) : [];
  return { ways: ask.filter(by => r.splits.includes(by) || (rows.length > 0 && fits(def, rows, by, r.splits))), used: r.splits, over };
}
/** Who has answered this round, so only the others are reminded. With names only. */
async function whoAnswered(db, id, s, data) {
  withNames(s);
  const { r } = await ready(db, id, s, data.round);
  return { round: r.n, people: [...new Set((await rowsOf(db, id, s, r)).flatMap(x => x.u ?? []))] };
}
const withNames = s => { if (!s || s.anonymous) fail('permission-denied', 'This survey is anonymous, so nobody’s answers can be shown on their own.', 'anonymous'); };
async function table(db, id, s, data) {
  withNames(s);
  const { r, def } = await ready(db, id, s, data.round), { rows: read } = await readable(db, id, s, r, def), rows = [...read].sort((x, y) => y.t - x.t), several = Object.keys(await sayOf(db, id, r)).some(c => c !== mainOf(def)), from = Number.isInteger(data.from) && data.from > 0 ? data.from : 0;
  return { round: r.n, form: def, n: rows.length, rows: rows.slice(from, from + 200).map(x => ({ id: x.i, name: x.n ?? '', from: x.f, at: x.t, answers: x.answers, ...(several ? { lang: x.l ?? mainOf(def) } : {}) })) };
}
/** Written answers after the first few hundred. */
async function words(db, id, state, data) {
  const { s, r, def } = await ready(db, id, state, data.round), q = questionsOf(def).find(x => x.id === data.q), from = Number.isInteger(data.from) && data.from > 0 ? data.from : 0;
  const { rows } = await readable(db, id, s, r, def), got = q && (s.anonymous ? wholeView(def, rows) : openView(def, rows))?.questions[q.id], list = got?.texts ?? got?.other ?? [], was = got?.from ?? got?.otherFrom;
  return { texts: list.slice(from, from + 500), n: list.length, ...(was ? { from: was.slice(from, from + 500) } : {}) };
}
async function sheet(db, id, state, data, title) {
  const { s, r, def } = await ready(db, id, state, data.round), { rows, held, to } = await readable(db, id, s, r, def), into = to ? languageName(to) : '', several = Object.keys(await sayOf(db, id, r)).length > 0;
  if (s.anonymous) { const v = holdBack(wholeView(def, rows), held), all = v ? totalsTable(def, v, into) : []; return { title, rows: all, text: csv(all) }; }
  const place = f => s.to.classes[f]?.name ?? (f === 'link' ? 'Link' : f === 'people' ? 'Colleague' : 'A class'), list = [...rows].sort((x, y) => x.t - y.t);
  const all = peopleTable(def, list, { place, zone: typeof data.zone === 'string' ? data.zone.slice(0, 60) : '', into, langs: several ? x => viewWords(x.l ?? mainOf(def)) : null });
  return { title, rows: all, text: csv(all) };
}

// ------------------------------------------------------------------ themes

const themeRef = (db, id, n, q) => at(db, id, 'themes', `${n}_${q}`), // Each answer with what it is known by: the words as they were written, so a translation that comes later changes no theme. In
// an anonymous survey, the words its maker reads.
textsOf = (rows, q, anonymous) => rows.flatMap(x => { const t = x.answers[q], was = x.answers[fromKey(q)]; return typeof t === 'string' && t.trim() ? [[textKey(!anonymous && typeof was === 'string' ? was : t.trim()), t.trim()]] : []; });
/** One written question of a round, with every different answer and how many people wrote it. */
async function writtenIn(db, id, state, data) {
  const { s, r, def } = await ready(db, id, state, data.round), q = questionsOf(def).find(x => x.id === data.q && isWritten(x));
  if (isQuiet(s, r)) fail('failed-precondition', 'This survey is anonymous, so nobody can read the answers until it’s closed.', 'open');
  if (!q) fail('invalid-argument', 'Choose a question with written answers.');
  const { rows, held, to } = await readable(db, id, s, r, def), texts = textsOf(rows, q.id, s.anonymous), known = new Map(), words = new Map();
  if (held.includes(q.id)) fail('failed-precondition', 'AI is still translating these answers. You can sort them when they are ready.', 'wait');
  if (texts.length < FEWEST) fail('failed-precondition', 'Themes need at least five written answers.', 'few');
  for (const [k, t] of texts) { known.set(k, (known.get(k) ?? 0) + 1); words.set(k, t); }
  // In an order that says nothing about who wrote one or when.
  return { id, s, r, q, rows, to, known, words: new Map([...words].sort(([a], [b]) => (a < b ? -1 : 1))), least: LEAST(s.anonymous) };
}
/** For the window the maker checks them in. */
async function themesOf(db, id, state, data) {
  const { s, r, q, to, known, words } = await writtenIn(db, id, state, data), kept = (await themeRef(db, id, r.n, q.id).get()).data() ?? {};
  return { round: r.n, q: q.id, anonymous: s.anonymous, ...(to ? { to } : {}), draft: kept.draft ?? null, checked: kept.checked ?? null, answers: [...words].map(([k, t]) => ({ k, t, n: known.get(k) })) };
}
/** The maker's own themes, checked. Without any, the question has none again. */
async function sortThemes(db, id, uid, state, data, now) {
  const { s: seen, r, q, known } = await writtenIn(db, id, state, data), kept = keptThemes(data, known, seen.anonymous ? FEWEST : 1), ref = themeRef(db, id, r.n, q.id);
  return change(db, id, uid, (s, tx) => {
    const { [q.id]: _was, ...others } = s.themed?.[r.n] ?? {};
    if (kept.themes.length) tx.set(ref, { checked: { ...kept, at: now } }); else tx.delete(ref);
    return { ...s, themeV: (s.themeV ?? 0) + 1, themed: { ...s.themed, [r.n]: kept.themes.length ? { ...others, [q.id]: 'checked' } : others } };
  });
}
/** What AI may read of one question (themes.js), or why it can't. Never who wrote an answer, and nothing by somebody who has
 *  turned AI off for themselves. `names`: everybody whose name is taken out of the words. */
export async function forThemes({ db, caller, data }) {
  const id = data?.id, { me, state } = await deskOf(db, caller, id);
  working(me);
  if (!themesAllowed(me.org)) fail('permission-denied', 'Your organisation hasn’t turned on AI for survey answers. You can sort them yourself.', 'policy');
  const got = await writtenIn(db, id, state, data), { s, r, q, rows, words } = got;
  if (r.ai !== true) fail('failed-precondition', 'People weren’t told that AI may read their answers in this round, so it can’t. Sort them yourself, or ask again to start a new round.', 'untold');
  const may = await mayRead(db, s, rows, x => !!x.answers[q.id]), theirs = new Set(textsOf(rows.filter(may), q.id, s.anonymous).map(([k]) => k)), keyed = [...words].filter(([k]) => theirs.has(k)), texts = keyed.map(([, t]) => t);
  if (texts.length < FEWEST) fail('failed-precondition', 'There aren’t enough answers that AI may read. You can sort them yourself.', 'few');
  return { ...got, uid: caller.uid, question: q.prompt, texts, keyed, names: await namesIn(db, s, me, rows) };
}
/** Everybody whose name is taken out before AI reads anything. */
async function namesIn(db, s, me, rows) {
  const members = (await Promise.all(Object.keys(s.to.classes).map(c => db.collection(`classes/${c}/members`).get()))).flatMap(x => x.docs.map(d => d.get('name')));
  return [...new Set([...members, ...Object.values(s.to.people), me.name, ...rows.flatMap(x => x.n ?? [])])].filter(n => typeof n === 'string' && n);
}

// ------------------------------------------------------------------ written answers in one language (said-job.js)

const LEASE = 4 * MINUTE, NEXT = [10 * MINUTE, 60 * MINUTE, 6 * 60 * MINUTE];
/** The answers of one survey that AI should translate now, or null. One job works on a survey at a time. */
export async function takeDue(db, id, now = Date.now()) {
  const mine = await db.runTransaction(async tx => { const d = await tx.get(dueAt(db, id)); if (d.exists && d.get('until') > now) return false; tx.set(dueAt(db, id), { ...(d.exists ? d.data() : {}), at: d.exists ? d.get('at') : now, until: now + LEASE }); return true; });
  if (!mine) return null;
  const [state, file] = await Promise.all([at(db, id).get(), db.doc(`sharedDocs/${id}`).get()]), stop = async (why, later) => { if (why) await dueAt(db, id).set({ at: now + later, why }); else await dueAt(db, id).delete(); return null; };
  if (!state.exists || goneFile(file)) return stop();
  const s = await counted(db, id, state.data()), me = await makerOf(db, s.owner), rounds = s.rounds.filter(r => intoOf(s, r) && !isQuiet(s, r) && !r.few && r.count > 0);
  if (!rounds.length) return stop();
  if (!me.ok || !themesAllowed(me.org)) return stop('policy', DAY);
  if (!s.anonymous) await tidySaid(db, id);
  const texts = new Map(), everyone = []; let to = '', known = new Map();
  for (const r of rounds) {
    // One language at a time: the job asks again until nothing is left.
    if (texts.size && intoOf(s, r) !== to) continue;
    if (intoOf(s, r) !== to) { to = intoOf(s, r); known = await saidOf(db, id, s, to); }
    const def = await formOf(db, id, r), rows = await rowsOf(db, id, s, r), has = x => writtenKeys(def).some(k => x.answers[k]);
    everyone.push(...rows);
    for (const [k, t] of waiting(rows, def, to, known, await mayRead(db, s, rows, has))) texts.set(k, t);
  }
  if (!texts.size) return stop();
  return { id, owner: s.owner, to, texts, tries: Object.fromEntries([...texts.keys()].map(k => [k, known.get(k)?.f ?? 0])), clean: plainAnswers(await namesIn(db, s, me, everyone), 2000) };
}
/** Translations of words that nobody's answer has any more go too. */
async function tidySaid(db, id) {
  const docs = (await db.collection(`surveys/${id}/said`).get()).docs;
  if (!docs.length) return;
  const used = new Set((await db.collection(`surveys/${id}/packs`).get()).docs.flatMap(d => JSON.parse(d.get('rows')).flatMap(x => Object.values(x.a ?? {}).filter(t => typeof t === 'string').map(t => textKey(t.trim())))));
  for (const d of docs) { const rows = Object.entries(JSON.parse(d.get('rows'))), stay = rows.filter(([k]) => used.has(k)); if (stay.length === rows.length) continue; if (stay.length) await d.ref.set({ to: d.get('to'), rows: JSON.stringify(Object.fromEntries(stay)) }); else await d.ref.delete(); }
  for (const k of saids.keys()) if (k.startsWith(id + '/')) saids.delete(k);
}
const SAID = 400_000; // characters of translations in one record
/** What AI gave back, kept by the words alone. `more`: { an answer's key: { l, t? } or { f: tries } }. */
export async function keepSaid(db, id, to, more, now = Date.now()) {
  const owner = (await at(db, id).get()).get('owner');
  if (!owner || !Object.keys(more).length) return;
  await db.runTransaction(async tx => {
    const s = await tx.get(at(db, id)); if (!s.exists) return;
    const docs = (await tx.get(db.collection(`surveys/${id}/said`).where('to', '==', to))).docs, had = docs.find(d => d.get('rows').length < SAID), rows = had ? JSON.parse(had.get('rows')) : {}, others = docs.filter(d => d !== had && Object.keys(more).some(k => d.get('rows').includes(`"${k}"`)));
    for (const d of others) tx.set(d.ref, { to, rows: JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(d.get('rows'))).filter(([k]) => !(k in more)))) });
    tx.set(had?.ref ?? at(db, id, 'said', `${to}_${hex(bytes(6))}`), { to, rows: JSON.stringify({ ...rows, ...more }) });
    tx.set(at(db, id), { ...s.data(), tv: (s.get('tv') ?? 0) + 1 });
  });
  void now;
}
/** The work is over for now. `why`: what stopped it ('week' for the allowance, 'agree', 'failed'), and when it is tried again. */
export async function dueAgain(db, id, { why = '', tries = 0, now = Date.now(), later } = {}) {
  if (!why) return dueAt(db, id).delete();
  return dueAt(db, id).set({ at: now + (later ?? NEXT[Math.min(tries, NEXT.length - 1)]), why, tries: tries + 1 });
}
export const dueNow = async (db, now = Date.now()) => (await db.collection('surveyDue').where('at', '<=', now).limit(40).get()).docs.map(d => ({ id: d.id, tries: d.get('tries') ?? 0 }));
/** Its maker asks for the ones that couldn't be translated to be tried again. With names only: in an anonymous survey a new
 *  answer that appeared later would say that it wasn't in English. */
export async function tryAgain(db, caller, id) {
  const { me, state } = await deskOf(db, caller, id);
  working(me);
  if (!state || state.anonymous) return;
  const failed = [];
  for (const to of new Set(state.rounds.flatMap(r => intoOf(state, r) ?? []))) for (const [k, x] of await saidOf(db, id, state, to)) if (x.f) failed.push([to, k]);
  for (const to of new Set(failed.map(x => x[0]))) await keepSaid(db, id, to, Object.fromEntries(failed.filter(x => x[0] === to).map(([, k]) => [k, { f: 0 }])));
}
/** Whose survey it is, before the job is started from the page of its answers. */
export async function mayStart(db, caller, id) { const { me, state } = await deskOf(db, caller, id); working(me); return !!state?.rounds.some(r => intoOf(state, r)); }
/** AI's suggestion, for the maker to check. What they checked before stays as it is until they save again. */
export async function keepSuggestion(db, { id, uid, r, q, known }, { keys, ...found }, now = Date.now()) {
  // In people, as everywhere: two who wrote the same words are two.
  const count = l => l.reduce((a, k) => a + (known.get(k) ?? 0), 0), draft = { ...found, read: count(keys), all: count([...known.keys()]) };
  return change(db, id, uid, async (s, tx) => {
    const ref = themeRef(db, id, r.n, q.id), was = (await tx.get(ref)).data() ?? {};
    tx.set(ref, { ...was, draft: { ...draft, at: now } });
    return { ...s, themed: { ...s.themed, [r.n]: { ...s.themed?.[r.n], [q.id]: was.checked ? 'checked' : 'draft' } } };
  });
}

// ------------------------------------------------------------------ a dashboard for others

const boardShare = s => ({ link: null, people: {}, words: false, ...s?.board });
const isShared = b => !!b.link || Object.keys(b.people).length > 0;
/** The share as it is after a change. It shows one round, chosen when it is first shared, until its maker moves it. */
function sharedNow(s, more, start) {
  const next = { ...boardShare(s), ...more }, has = n => s.rounds.some(r => r.n === n);
  return { ...next, round: !isShared(next) ? null : has(next.round) ? next.round : has(start) ? start : roundOf(s)?.n ?? null };
}
/** Who can see the dashboard, to read only: colleagues, or anyone with its link. data: { people?, link?, words?, round? }. */
async function shareBoard(db, id, uid, me, limit, state, data, now, dashRound) {
  if (!state?.rounds.length) fail('failed-precondition', 'Ask somebody first. The dashboard fills as people answer.', 'none');
  if (data.link === true && me.org && limit !== 'anyone') fail('permission-denied', 'Your organisation doesn’t allow links for people outside it.', 'policy');
  if (data.round !== undefined && !state.rounds.some(r => r.n === data.round)) fail('invalid-argument', 'Choose a round.');
  const people = Array.isArray(data.people) ? [...new Set(data.people)] : null, asked = {};
  if (people && (people.length > 200 || !people.every(isId))) fail('invalid-argument', 'Choose who to share it with.');
  for (const p of people ?? []) {
    if (p === uid) continue;
    const [profile, account] = await Promise.all([db.doc(`users/${p}`).get(), db.doc(`accounts/${p}`).get()]);
    if (profile.get('role') !== 'teacher') fail('invalid-argument', 'You can share a dashboard with colleagues only.');
    if (me.org && limit !== 'anyone' && account.get('org') !== me.orgId) fail('permission-denied', 'Your organisation allows sharing with its own people only.', 'policy');
    asked[p] = line(profile.get('displayName'), 80);
  }
  return change(db, id, uid, s => {
    const was = boardShare(s);
    return { ...s, board: sharedNow(s, { link: data.link === true ? was.link ?? { token: newToken(), at: now } : data.link === false ? null : was.link, people: people ? asked : was.people, words: typeof data.words === 'boolean' ? data.words : was.words, ...(data.round !== undefined ? { round: data.round } : {}) }, dashRound) };
  });
}
/** The dashboard as somebody else sees it: the maker's own blocks, filters and comparison, and nothing they could change to
 *  see more. No names, no table of people, nothing about fewer than five people. */
async function boardFor(db, uid, data) {
  let id = null;
  if (data.token !== undefined) {
    if (typeof data.token !== 'string' || !TOKEN.test(data.token)) return shut('gone');
    const found = (await db.collection('surveys').where('board.link.token', '==', data.token).limit(1).get()).docs[0];
    if (!found || !same(found.get('board.link.token'), data.token)) return shut('gone');
    id = found.id;
  } else if (isId(data.id)) id = data.id;
  if (!id) return shut('gone');
  const [state, file] = await Promise.all([at(db, id).get(), db.doc(`sharedDocs/${id}`).get()]);
  if (!state.exists || goneFile(file) || !state.get('rounds').length) return shut('gone');
  let s = await counted(db, id, state.data());
  // Closed by its date: closed for good before anybody looks at it.
  if (closed(s, Date.now()) !== s) s = await change(db, id, s.owner, x => x);
  const me = await makerOf(db, s.owner), limit = surveyPolicy(me.org), share = boardShare(s);
  if (!me.ok) return shut('gone');
  if (data.token !== undefined) { if (me.org && limit !== 'anyone') return shut('gone'); }
  else {
    if (!uid) return shut('gone');
    const account = await db.doc(`accounts/${uid}`).get();
    if (uid === s.owner) return shut('yours');
    if (share.people[uid] === undefined || account.get('suspended') === true || (me.org && limit !== 'anyone' && account.get('org') !== me.orgId)) return shut('gone');
  }
  // The round it was shared with, and only the rounds before it to compare with.
  const shown = s.rounds.find(x => x.n === (share.round ?? file.get('dash')?.round)) ?? roundOf(s), rounds = s.rounds.filter(x => x.n <= shown.n), def = dressed(await formOf(db, id, shown), file.get('survey')), board = { ...boardOf(file.get('dash'), def, themedIn(s, shown.n)), round: shown.n }, needs = needsOf(board, rounds, s.anonymous), names = Object.fromEntries(Object.entries(s.to.classes).map(([c, x]) => [c, x.name]));
  const drawn = board.blocks.filter(b => b.kind === 'text' || aboutOf(def, b)), ids = new Set(drawn.flatMap(b => (b.kind === 'chart' ? [b.q] : [])));
  // Looking never decides anything: an anonymous round is only shown split the way its maker already split it.
  const may = needs.by && (!s.anonymous || s.rounds.find(x => x.n === needs.round).splits.includes(needs.by)), ask = more => results(db, id, s, { round: needs.round, where: needs.where, ...more });
  const main = await ask({}), split = may ? await ask({ by: needs.by }) : null, others = [];
  for (const n of needs.rounds) others.push(n === needs.round ? main : await results(db, id, s, { round: n, where: needs.where }));
  const full = readBoard({ main, split, others, by: board.compare === 'rounds' ? 'rounds' : may ? needs.by : '', rounds, names }), seen = v => sharedView(v, ids, share.words), all = seen(full.all);
  // With names, a small part goes by itself, so the parts and the whole are never both there to be taken from each other.
  const left = full.n - full.groups.reduce((n, g) => n + g.n, 0), small = full.compare === 'parts' && !s.anonymous && (full.groups.some(g => g.n < FEWEST) || (left > 0 && left < FEWEST)), groups = small ? [] : full.groups.flatMap(g => { const view = seen(g.view); return view ? [{ ...g, view }] : []; });
  // The same for one question that only a few in one part answered.
  if (full.compare === 'parts') for (const q of ids) if (groups.some(g => g.view.questions[q]?.few)) for (const g of groups) if (g.view.questions[q]) g.view.questions[q] = { few: true };
  const read = { ...full, ...(full.said ? { said: { to: full.said.to, waiting: 0, shared: true } } : {}), form: boardForm(def, ids), all, groups, ...(full.all && !all ? { why: 'few' } : {}), ...(small ? { compare: 'small' } : full.compare === 'rounds' && groups.length < 2 ? { compare: 'one' } : {}), changed: Object.fromEntries(Object.entries(full.changed).filter(([q]) => ids.has(q))) };
  return { open: true, about: { title: line(file.get('title'), 200), by: me.name, org: line(me.org?.name), logo: /^data:image\/(png|jpeg|webp);/.test(me.org?.brand?.logo ?? '') ? me.org.brand.logo : '', colour: def.colour ?? '', anonymous: s.anonymous }, board: { ...board, blocks: drawn, where: [] }, filtered: needs.where.length > 0, reading: read, rounds: rounds.map(({ n, at: t }) => ({ n, at: t })), round: { n: shown.n, of: s.rounds.length, at: shown.at, till: isOpen(shown, Date.now()) ? null : shown.closedAt ?? shown.closesAt ?? null } };
}

// ------------------------------------------------------------------ somebody answering

const shut = why => ({ open: false, why });
/** Which survey a page is about, and where this person's answer comes from. Null when it opens nothing for them. */
/** Whether a class can answer now. One asked from Share can; one asked through things in it can while one of them is open. Where
 *  a learner says they are is looked at too, so a copy of the lesson works, but only what is really there counts. */
async function placeTakes(db, s, id, classId, itemId, now) {
  const via = s.to.classes[classId]?.via;
  if (!via) return true;
  const root = db.doc(`classes/${classId}`), get = async (...at) => { const d = await root.collection(at[0]).doc(at[1]).get(); return d.exists ? { ...d.data(), id: d.id } : null; };
  for (const at of new Set([...(isId(itemId) ? [itemId] : []), ...[...via].reverse()])) {
    const item = await get('items', at);
    if (!item || item.hidden === true || item.locked === true) continue;
    const [topic, live, tasks] = await Promise.all([isId(item.topicId) ? get('topics', item.topicId) : null, get('live', 'state'), item.tool === 'survey' ? [] : root.collection('items').doc(at).collection('tasks').get().then(l => l.docs.map(d => d.data()))]);
    if (placeNow({ item, topic, live, tasks, survey: id, anonymous: s.anonymous, fewest: FEWEST, now }) === 'open') return true;
  }
  return false;
}
async function doorOf(db, uid, data, now) {
  let id = null, byLink = false;
  if (data?.token !== undefined) {
    if (typeof data.token !== 'string' || !TOKEN.test(data.token)) return null;
    const found = (await db.collection('surveys').where('link.token', '==', data.token).limit(1).get()).docs[0];
    if (!found || !same(found.get('link.token'), data.token)) return null;
    id = found.id; byLink = true;
  } else if (isId(data?.id)) id = data.id;
  if (!id) return null;
  const [state, file] = await Promise.all([at(db, id).get(), db.doc(`sharedDocs/${id}`).get()]);
  if (!state.exists || goneFile(file) || !state.get('rounds').length) return null;
  const s = await counted(db, id, state.data()), me = await makerOf(db, s.owner);
  if (!me.ok) return null;
  const limit = surveyPolicy(me.org), base = { id, s, file, maker: me };
  // Whoever has the link is nobody in particular, also when they are signed in: the answer never says who they are.
  if (byLink) return me.org && limit !== 'anyone' ? null : { ...base, from: 'link', key: null };
  if (!uid) return null;
  let waits = null; // a class of theirs that was asked, where it is closed for now
  for (const c of data.classId && s.to.classes[data.classId] ? [data.classId] : s.classIds) {
    const [cls, member] = await Promise.all([db.doc(`classes/${c}`).get(), db.doc(`classes/${c}/members/${uid}`).get()]);
    if (cls.exists && cls.get('status') === 'active' && member.exists && teachesIt(cls.data(), s.owner)) {
      const door = { ...base, from: c, key: uid, name: member.get('name'), look: cls.get('themeColor'), young: cls.get('lessonStyle') === 'young' };
      if (await placeTakes(db, s, id, c, data.itemId, now)) return door;
      waits ??= { ...door, paused: true };
    }
  }
  const account = await db.doc(`accounts/${uid}`).get();
  if (uid !== s.owner && account.get('suspended') !== true && limit !== 'class') {
    const mine = account.get('org');
    if (s.to.org && s.to.org === me.orgId && mine === me.orgId && me.org.teachers?.[uid]) return { ...base, from: 'people', key: uid };
    if (s.to.people[uid] !== undefined && (!me.org || limit !== 'org' || mine === me.orgId)) return { ...base, from: 'people', key: uid };
  }
  return uid === s.owner ? { ...base, from: 'maker', key: null } : waits;
}
/** Who has answered is kept under this. For an anonymous survey nobody can turn it back into a person without the key. */
async function receipt(db, id, r, who) {
  const ref = at(db, id, 'private', 'key');
  let key = (await ref.get()).get('k');
  if (!key) key = await db.runTransaction(async tx => { const g = await tx.get(ref); if (g.exists) return g.get('k'); const k = hex(bytes(32)); tx.set(ref, { k }); return k; });
  const code = await hash(`${key}|${r.n}|${who}`);
  return { code: code.slice(0, 32), ref: at(db, id, 'given', `${r.n}_${parseInt(code.slice(32, 34), 16) % SHARDS}`) };
}
async function limitFor(db, what, ip, now) {
  if (!ip) return;
  const ref = db.doc(`surveyLimits/${(await hash(`${what}|${dayOf(now)}|${ip}`)).slice(0, 40)}_${below(SHARDS)}`);
  await db.runTransaction(async tx => {
    const s = await tx.get(ref), on = s.exists && s.get('from') > now - WINDOW, count = on ? s.get('count') + 1 : 1;
    if (count > MOST_ASKED[what] / SHARDS) fail('resource-exhausted', 'Too many people are answering on this connection. Wait a few minutes, then try again.', 'busy');
    tx.set(ref, { from: on ? s.get('from') : now, count });
  });
}
const shutWhy = (r, now) => (r.open && r.closesAt && now >= r.closesAt ? 'date' : r.open && !isOpen(r, now) ? 'full' : 'closed');

/** data: { do: 'look' | 'send' | 'picture', token } for a link, or { id, classId? } for people who are signed in; { do: 'asked',
 *  classId } for everything their class is asked. */
export async function surveyDoorFor({ db, uid = null, data, ip = '', now = Date.now(), proxy = false }) {
  if (data?.do === 'look' || data?.do === 'picture') {
    if (data.token) await limitFor(db, 'look', ip, now);
    const door = await doorOf(db, uid, data, now);
    if (!door) return shut('gone');
    const { s, file, maker } = door, r = roundOf(s), def = dressed(await formOf(db, door.id, r), file.get('survey'));
    if (data.do === 'picture') {
      if (door.paused) return { data: null };
      const src = `media:${data.media}`;
      if (!isId(data.media) || !questionsOf(def).some(q => q.pictures?.some(p => p.src === src))) return { data: null };
      const got = (await db.doc(`sharedDocs/${door.id}/media/${data.media}`).get()).get('data');
      return { data: typeof got === 'string' && /^data:image\/(?!svg)/.test(got) ? got : null };
    }
    // Its other languages, the one this person starts in ('' when they choose), and whether AI translates what they write.
    const say = await sayOf(db, door.id, r), langs = [mainOf(def), ...Object.keys(say).filter(c => c !== mainOf(def))], has = v => (v && pairOf(v).every(c => c === undefined || langs.includes(c)) ? v : ''), start = has(s.langs?.of?.[`u:${door.key}`]) || has(s.langs?.of?.[door.from]) || has(s.langs?.start);
    const about = { langs, start, tr: !!r.tr, title: line(file.get('title'), 200), by: maker.name, org: line(maker.org?.name), logo: /^data:image\/(png|jpeg|webp);/.test(maker.org?.brand?.logo ?? '') ? maker.org.brand.logo : '', colour: def.colour ?? door.look ?? '', young: !!door.young, anonymous: s.anonymous, round: r.n, ai: r.ai === true, inClass: !['link', 'people', 'maker'].includes(door.from) };
    if (door.from === 'maker') return { ...shut('yours'), about };
    let mine = null;
    if (door.key) {
      const { code, ref } = await receipt(db, door.id, r, door.key), place = (await ref.get()).get(code);
      // A teacher looking at a learner's page isn't told whether that learner has answered.
      if (place && proxy && s.anonymous) return { ...shut('proxy'), about };
      if (place && (s.anonymous || door.paused || !isOpen(r, now))) return { ...shut('done'), about };
      if (place) { const p = await at(db, door.id, 'packs', place).get(); mine = JSON.parse(p.get('rows') ?? '[]').find(x => x.u === door.key)?.a ?? null; }
    }
    if (!isOpen(r, now)) return { ...shut(shutWhy(r, now)), about };
    if (door.paused) return { ...shut('paused'), about };
    return { open: true, about, form: r.form, survey: forAnswerer(def), ...(Object.keys(say).length ? { words: wordsForPage(say) } : {}), asksName: door.from === 'link' && !s.anonymous, ...(mine ? { mine } : {}) };
  }
  if (data?.do === 'board') {
    if (data.token) await limitFor(db, 'look', ip, now);
    return boardFor(db, uid, data);
  }
  if (data?.do === 'send') { if (proxy) fail('permission-denied', 'You are viewing someone else’s account, so you can look but not answer.', 'proxy'); return send(db, uid, data, ip, now); }
  if (data?.do === 'asked') return surveysFor(db, uid, data.classId, now, proxy);
  return fail('invalid-argument', 'We couldn’t open this survey. Reload the page.');
}

/** What a learner's class is asked now, however it was sent, and whether they have answered: only their own. */
async function surveysFor(db, uid, classId, now, proxy) {
  if (!uid || !isId(classId)) return { surveys: [] };
  const [cls, member] = await Promise.all([db.doc(`classes/${classId}`).get(), db.doc(`classes/${classId}/members/${uid}`).get()]), out = [];
  if (!cls.exists || cls.get('status') !== 'active' || !member.exists) return { surveys: out };
  for (const d of (await db.collection('surveys').where('classIds', 'array-contains', classId).limit(60).get()).docs) {
    const s = await counted(db, d.id, d.data()), r = roundOf(s), to = s.to.classes[classId];
    if (!r || !to || !teachesIt(cls.data(), s.owner)) continue;
    const [file, maker] = await Promise.all([db.doc(`sharedDocs/${d.id}`).get(), makerOf(db, s.owner)]);
    if (goneFile(file) || !maker.ok) continue;
    const { code, ref } = r.count && !(proxy && s.anonymous) ? await receipt(db, d.id, r, uid) : {}, done = !!code && !!(await ref.get()).get(code), open = isOpen(r, now) && await placeTakes(db, s, d.id, classId, undefined, now);
    if (done || open) out.push({ id: d.id, title: line(file.get('title'), 200), anonymous: s.anonymous, at: Math.max(to.at ?? 0, r.at), round: r.n, items: to.via ?? [], direct: !to.via, done, open });
  }
  return { surveys: out.sort((a, b) => b.at - a.at) };
}

async function send(db, uid, data, ip, now) {
  if (!data.answers || typeof data.answers !== 'object' || Array.isArray(data.answers) || size(JSON.stringify(data.answers)) > PACK) fail('invalid-argument', 'Check your answers and try again.');
  if (typeof data.once !== 'string' || !/^[\w-]{16,40}$/.test(data.once)) fail('invalid-argument', 'Reload the page and try again.');
  if (data.token) await limitFor(db, 'send', ip, now);
  const door = await doorOf(db, uid, data, now);
  if (!door || door.from === 'maker') fail('failed-precondition', 'This survey isn’t open any more, so we couldn’t send your answers.', 'closed');
  const { id } = door, seen = roundOf(door.s);
  const closed = why => fail('failed-precondition', 'This survey is closed, so we couldn’t send your answers.', why);
  if (!isOpen(seen, now)) closed(shutWhy(seen, now));
  if (door.paused) fail('failed-precondition', 'This survey is closed for now, so we couldn’t send your answers.', 'paused');
  // What they were told before they started is what happens to their answers.
  if (data.anonymous !== door.s.anonymous) fail('failed-precondition', 'This survey has changed since you opened it. Reload the page before you send your answers.', 'changed');
  // Only the words may have changed since they opened it: their answers still mean the same.
  if (data.round !== seen.n || !Number.isInteger(data.form) || data.form < (seen.shape ?? seen.form) || data.form > seen.form) fail('failed-precondition', 'This survey has changed since you opened it. Reload the page before you send your answers.', 'changed');
  const def = await formOf(db, id, seen), say = await sayOf(db, id, seen), { answers, missing } = cleanAnswers(def, data.answers), several = Object.keys(say).some(c => c !== mainOf(def));
  // The language they had it in, which is only ever one it was sent in.
  const lang = isView(data.lang) && pairOf(data.lang).every(c => c === undefined || c === mainOf(def) || say[c]) ? data.lang : mainOf(def);
  if (missing.length) fail('invalid-argument', 'Some questions still need an answer.', 'missing');
  if (!Object.keys(answers).length) fail('invalid-argument', 'Answer at least one question. Then press Send.', 'empty');
  let name = '';
  if (!door.s.anonymous) {
    name = line(door.from === 'link' ? data.name : door.name, 60) || (door.key ? line((await db.doc(`users/${door.key}`).get()).get('displayName'), 60) : '');
    if (!name) fail('invalid-argument', 'Type your name first.', 'name');
  }
  // Somebody who turned AI off for themselves: their words are never sent to it (forThemes). Nobody is shown this.
  const noAi = door.s.anonymous && !!door.key && (seen.ai === true || !!seen.tr) && (await db.doc(`aiAgreements/${door.key}`).get()).get('answer') === 'later';
  // Somebody with a link is known only by a number their page made up for this one answer, so sending twice counts once.
  const { code, ref } = await receipt(db, id, seen, door.key ?? `x:${data.once}`), result = resultFor(inWords(def, say[pairOf(lang)[0]]), answers), day = dayOf(now);
  return db.runTransaction(async tx => {
    const [live, given, tally] = await Promise.all([tx.get(at(db, id)), tx.get(ref), door.s.anonymous ? tx.get(tallyAt(db, id, seen.n)) : null]), had = live.data(), s = tally ? withCounts(had, tally.data()) : had, r = roundOf(s), place = given.get(code);
    if (r.n !== seen.n || r.form !== seen.form || s.anonymous !== door.s.anonymous) fail('failed-precondition', 'This survey has changed since you opened it. Reload the page before you send your answers.', 'changed');
    if (place && (s.anonymous || !door.key)) return { saved: true, already: true, result };
    if (!isOpen(r, now)) closed(shutWhy(r, now));
    if (door.from === 'link' && !s.link) closed('closed');
    // An anonymous answer changes nothing its maker can read, so the page can't show that somebody has just answered.
    const t = s.anonymous ? tally.data() ?? tallyOf(r) : null, linked = door.from !== 'link' ? 0 : (t ? (t.linkDay === day ? t.linkN : 0) : s.link.day === day ? s.link.dayN : 0) + 1;
    if (linked > MOST_BY_LINK) fail('resource-exhausted', 'This survey has had as many answers as it can take today. Try again tomorrow.');
    const l = several ? { l: lang } : {}, row = s.anonymous ? { f: door.from, d: day, a: answers, ...l, ...(noAi ? { x: 1 } : {}) } : { ...l, i: hex(bytes(8)), f: door.from, d: day, t: now, n: name, ...(door.key ? { u: door.key } : {}), a: answers };
    // Named answers that aren't in English are translated a little later. This never waits for that, and never fails because of it.
    const later = () => { if (!s.anonymous && intoOf(s, r) && (place || writtenKeys(def).some(k => answers[k] && !(intoOf(s, r) === 'en' && looksEnglish(answers[k]))))) tx.set(dueAt(db, id), { at: now }); };
    if (place) {
      const p = await tx.get(at(db, id, 'packs', place)), rows = JSON.parse(p.get('rows')), k = rows.findIndex(x => x.u === door.key);
      rows[k] = { ...row, i: rows[k]?.i ?? row.i };
      tx.set(at(db, id, 'packs', place), { ...p.data(), rows: JSON.stringify(rows) });
      tx.set(at(db, id), withRound(s, { v: r.v + 1 })); later();
      return { saved: true, changed: true, result };
    }
    const side = sideOf(door.from), start = `${r.n}_${side}${r.batch[side]}_`;
    let n = below(r.packs), made = r.packs, p = await tx.get(at(db, id, 'packs', start + n));
    if (p.exists && size(p.get('rows')) > PACK) { n = made++; p = null; }
    const pack = start + n, rows = p?.exists ? JSON.parse(p.get('rows')) : [];
    rows.splice(s.anonymous ? below(rows.length + 1) : rows.length, 0, row);
    tx.set(at(db, id, 'packs', pack), { round: r.n, side, batch: r.batch[side], rows: JSON.stringify(rows), ...(s.anonymous ? {} : { uids: [...new Set([...(p?.exists ? p.get('uids') ?? [] : []), ...(door.key ? [door.key] : [])])] }) });
    tx.set(ref, { ...(given.exists ? given.data() : {}), [code]: s.anonymous ? '1' : pack });
    if (t) tx.set(tally.ref, { ...t, count: r.count + 1, packs: made, waiting: { ...r.waiting, [side]: r.waiting[side] + 1 }, said: saidNow(t, day), before: t.day === day ? t.before : t.count, day, ...(linked ? { linkDay: day, linkN: linked } : {}) });
    else later();
    if (!t) tx.set(at(db, id), { ...withRound(s, { count: r.count + 1, packs: made, by: { ...r.by, [door.from]: (r.by[door.from] ?? 0) + 1 }, v: r.v + 1 }), locked: true, ...(linked ? { link: { ...s.link, day, dayN: linked } } : {}) });
    return { saved: true, result };
  });
}

// ------------------------------------------------------------------ taking answers away

/** Rows with names that go: `which` says which. The totals follow. */
async function dropRows(db, id, which) {
  const list = (await db.collection(`surveys/${id}/packs`).get()).docs;
  for (const d of list) await db.runTransaction(async tx => {
    const [live, p] = [await tx.get(at(db, id)), await tx.get(d.ref)];
    if (!live.exists || !p.exists || live.get('anonymous')) return;
    const rows = JSON.parse(p.get('rows')), stay = rows.filter(x => !which(x)), gone = rows.filter(which), s = live.data(), n = p.get('round');
    if (!gone.length) return;
    tx.set(d.ref, { ...p.data(), rows: JSON.stringify(stay), uids: [...new Set(stay.flatMap(x => x.u ?? []))] });
    tx.set(at(db, id), { ...s, rounds: s.rounds.map(r => { if (r.n !== n) return r; const by = { ...r.by }; for (const x of gone) by[x.f] = Math.max(0, (by[x.f] ?? 0) - 1); return { ...r, count: Math.max(0, r.count - gone.length), by, v: r.v + 1 }; }) });
  });
  // Results worked out with them in are not kept either.
  for (const v of (await db.collection(`surveys/${id}/views`).get()).docs) await v.ref.delete();
  for (const k of packs.keys()) if (k.startsWith(id + '/')) packs.delete(k);
  await tidySaid(db, id);
}
async function dropAnswer(db, id, uid, data) {
  const s = (await at(db, id).get()).data();
  withNames(s);
  if (!/^[a-f0-9]{16}$/.test(data.answer ?? '')) fail('invalid-argument', 'Choose an answer.');
  await dropRows(db, id, x => x.i === data.answer);
  return (await at(db, id).get()).data();
}
/** A teacher's account goes: their surveys, and what they answered with their name in other people's. */
export async function clearTeacherSurveys(db, uid) {
  for (const d of (await db.collection('surveys').where('owner', '==', uid).get()).docs) await clearSurvey(db, d.id);
  await clearPersonsAnswers(db, uid);
}
/** Somebody's account goes: what they answered with their name. An anonymous answer can't be found, by anyone. */
export async function clearPersonsAnswers(db, uid) {
  const ids = new Set((await db.collectionGroup('packs').where('uids', 'array-contains', uid).get()).docs.map(d => d.ref.path.split('/')[1]));
  for (const id of ids) await dropRows(db, id, x => x.u === uid);
}
/** A class is deleted for good: its learners' answers with names go, and it is no longer asked. */
export async function clearClassSurveys(db, classId) {
  for (const d of (await db.collection('surveys').where('classIds', 'array-contains', classId).get()).docs) {
    await dropRows(db, d.id, x => x.f === classId);
    await db.runTransaction(async tx => { const s = (await tx.get(d.ref)).data(); if (!s) return; const { [classId]: _gone, ...classes } = s.to.classes; tx.set(d.ref, { ...s, to: { ...s.to, classes }, classIds: Object.keys(classes) }); });
  }
}
/** Once a day: counts of who asked how often, and anything left of a survey whose file is gone. */
export async function tidySurveyRecords(db, now = Date.now()) {
  let limits = 0, gone = 0;
  for (const d of (await db.collection('surveyLimits').where('from', '<', now - DAY / 2).get()).docs) { await d.ref.delete(); limits++; }
  for (const d of (await db.collection('surveys').get()).docs) {
    if (!(await db.doc(`sharedDocs/${d.id}`).get()).exists) { await clearSurvey(db, d.id); gone++; continue; }
    // An anonymous round closes for good on its last day, and one opened before counts were kept apart keeps them apart now.
    if (d.get('anonymous') && d.get('rounds')?.some(r => !r.done && !r.few && (!r.hidden || !isOpen(r, now)))) await change(db, d.id, d.get('owner'), s => s, now);
    // Its classes' Home knows about it, also for one asked before Home was told, and forgets one whose last day has passed.
    if (d.get('classIds')?.length && roundOf(d.data())?.open) await tellClasses(db, d.id, null, d.data(), now);
  }
  return { limits, gone };
}
export { clearSurvey };
