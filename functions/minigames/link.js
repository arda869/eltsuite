// A minigame's own link (/g/<code>), for anyone, without an account: a player types a nickname, plays, and their
// score goes to the teacher. The server makes the code, checks it each time and never hands over more than the
// game itself: its name, its words, how it is played, and the recordings those words use, one at a time.
//
// miniShares/{id}  one for each game that has had a link: where the game is, whose it is, and its code (null when off).
// miniPlays/{id}   one finished game: nickname, score, time and the words missed. Deleted after 30 days.
// Only this file writes either; the teacher whose link it is reads them (firestore.rules). They are never marks.
import { createHash, randomInt } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { cleanName } from '../quiz/engine.js';
import { isCode, newCode } from '../media/lesson-code.js';
import { topicLetsIn } from '../learning/assessment.js';
import { MOST_ITEMS, forGuest, gameIn, isId, saysOf, text } from './play.js';
import { itemKey, pieces, sayItem } from '../speech/say-text.js';
import { accountGone } from '../media/public-media.js';
import { teachesIn } from '../media/places.js';

const MINUTE = 60 * 1000, DAY = 24 * 60 * MINUTE;
export const KEEP_MS = 30 * DAY;
export const MAX_PLAYS = 1000; // kept for one game at a time
const WINDOW_MS = 10 * MINUTE;
const SHARDS = 8;
// A whole school can share one address, so these are for several classes at once, and still stop a script.
export const MOST = { open: 800, finish: 800 };
export const MOST_SOUNDS = 4000;
const MOST_SOUND_BYTES = 900 * 1024;

const fail = (code, message) => { throw new HttpsError(code, message); };
const gone = () => new HttpsError('not-found', 'We couldn’t find this game. Ask your teacher for a new link.');
const hash = text => createHash('sha256').update(text).digest('hex');

// ------------------------------------------------------------------ where a game is

/** A game's place: a file of its own ({docId}), or in a task of a class lesson ({classId, itemId, taskId, gameId})
 *  or of a lesson file ({docId, taskId, gameId}). */
export function placeOf(data) {
  const { docId, classId, itemId, taskId, gameId } = data || {};
  if (isId(docId) && !taskId && !gameId && !classId) return { docId };
  if (isId(docId) && isId(taskId) && isId(gameId) && !classId) return { docId, taskId, gameId };
  if ([classId, itemId, taskId, gameId].every(isId) && !docId) return { classId, itemId, taskId, gameId };
  return fail('invalid-argument', 'Choose a game.');
}
export const keyOf = p => [p.classId ? 'class' : 'doc', p.classId ?? p.docId, p.itemId, p.taskId, p.gameId].filter(Boolean).join('/');
export const shareId = place => hash(keyOf(place)).slice(0, 40);
// A lesson file keeps its recordings and pictures with its owner's (mediaCol in src/lib/media.ts), and only its owner has a link.
const mediaOf = share => (share.classId ? `classes/${share.classId}/media` : share.taskId ? `users/${share.owner}/media` : `sharedDocs/${share.docId}/media`);

/** The game as it is now, and whether learners may have it: null when it is gone. */
async function read(db, place) {
  if (place.classId) {
    const cls = db.doc(`classes/${place.classId}`), item = cls.collection('items').doc(place.itemId), task = item.collection('tasks').doc(place.taskId);
    const [c, i, t] = await Promise.all([cls.get(), item.get(), task.get()]);
    if (!c.exists || c.get('status') === 'deleted' || !i.exists || !t.exists) return null;
    const content = t.get('restricted') ? (await task.collection('private').doc('body').get()).get('content') : t.get('content');
    const game = gameIn(content, place.gameId);
    return game && { game, title: game.title || t.get('title') || '', owner: c.get('teacherId'), look: c.get('lessonStyle') === 'young' ? 'young' : 'adult', teaches: uid => teachesIn(c.data(), uid), locked: !!(i.get('locked') || t.get('locked')) || !await topicLetsIn(cls, i) };
  }
  const file = await db.doc(`sharedDocs/${place.docId}`).get();
  if (!file.exists || Number(file.get('deletedAt')) > 0 || file.get('purgeRequestedAt') || file.get('purgingAt')) return null;
  const owner = file.get('owner'), teaches = uid => uid === owner;
  if (!place.taskId) return file.get('kind') === 'minigame' && file.get('mini') ? { game: file.get('mini'), title: file.get('title') || '', owner, teaches, locked: false } : null;
  const task = await db.doc(`sharedDocs/${place.docId}/tasks/${place.taskId}`).get();
  const game = task.exists && gameIn(task.get('content'), place.gameId);
  return game ? { game, title: game.title || task.get('title') || '', owner, teaches, locked: false } : null;
}

// ------------------------------------------------------------------ the teacher

const shut = async (db, uid) => (await accountGone(db, uid)) || (await db.doc(`accounts/${uid}`).get()).get('suspended') === true;

/** on: the game's link, made once and then the same one. off: it stops at once, and its code never works again.
 *  clear: every result goes. Whoever may change the game's link sees only their own. */
export async function minigameLinkService(db, auth, data, now = Date.now()) {
  if (!auth?.uid) fail('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) fail('permission-denied', 'Leave the preview account to change a game’s link.');
  const place = placeOf(data), id = shareId(place), ref = db.doc(`miniShares/${id}`), uid = auth.uid;
  const saved = await ref.get();
  const mine = saved.exists && saved.get('owner') === uid;
  if (data.action === 'off' || data.action === 'clear') {
    // It works after the game has gone too.
    if (!saved.exists) return { code: null };
    if (!mine) fail('permission-denied', 'Only the teacher who turned this link on can change it.');
    if (data.action === 'off') await ref.update({ code: null, offAt: now });
    else await dropPlays(db, 'share', id);
    return { code: data.action === 'off' ? null : saved.get('code') };
  }
  if (data.action !== 'on') fail('invalid-argument', 'Choose what to do with the link.');
  const [here, profile, closed] = await Promise.all([read(db, place), db.doc(`users/${uid}`).get(), shut(db, uid)]);
  if (!here || closed || profile.get('role') !== 'teacher' || !here.teaches(uid)) fail('permission-denied', 'Only a teacher whose game this is can share it with a link.');
  if (!forGuest(here.game, '').items.length) fail('failed-precondition', 'Add some words first.');
  const code = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    // A colleague of the class who prints the same lesson has the link that is already on.
    if (s.exists && s.get('code') && (s.get('owner') === uid || here.teaches(s.get('owner')))) return s.get('code');
    const fresh = newCode();
    tx.set(ref, { ...place, key: keyOf(place), owner: uid, code: fresh, at: now });
    return fresh;
  });
  return { code };
}

/** The link of a game that is about to be printed in a lesson's QR code (functions/media/lesson-code.js, which has checked who
 *  asks). `teacher`: whoever prints it, or '' for a learner, who never turns on again a link that a teacher turned off. */
export async function makeGameLink(db, place, cls, teacher, now = Date.now()) {
  const ref = db.doc(`miniShares/${shareId(place)}`);
  await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    if (s.exists && (s.get('code') ? teachesIn(cls, s.get('owner')) : !teacher)) return;
    tx.set(ref, { ...place, key: keyOf(place), owner: teacher || cls.teacherId, code: newCode(), at: now });
  });
}
export const gameLinkNow = async (db, place) => (await db.doc(`miniShares/${shareId(place)}`).get()).get('code') ?? null;

// ------------------------------------------------------------------ the player

// One count for each address, spread over a few documents so a class that arrives together isn't held up.
async function limit(db, what, ip, now) {
  if (!ip) return;
  const ref = db.doc(`miniLimits/${hash(`${what}|${ip}`).slice(0, 40)}_${randomInt(SHARDS)}`);
  await db.runTransaction(async tx => {
    const s = await tx.get(ref), same = s.exists && s.get('from') > now - WINDOW_MS, count = same ? s.get('count') + 1 : 1;
    if (count > MOST[what] / SHARDS) fail('resource-exhausted', 'Too many people are playing on this connection. Wait a few minutes, then try again.');
    tx.set(ref, { from: same ? s.get('from') : now, count });
  });
}
// Recordings are asked for one by one and need a code that works, so each server counts them for itself.
const heard = new Map();
export function limitSounds(ip, now) {
  if (!ip) return;
  if (heard.size > 5000) heard.clear();
  const was = heard.get(ip), same = was && was.from > now - WINDOW_MS, count = same ? was.count + 1 : 1;
  heard.set(ip, { from: same ? was.from : now, count });
  if (count > MOST_SOUNDS) fail('resource-exhausted', 'Too many people are playing on this connection. Wait a few minutes, then try again.');
}

/** The game a code opens now. Off, deleted, in the bin, or its teacher gone: it isn't here. */
async function openOne(db, code) {
  if (!isCode(code)) throw gone();
  const found = await db.collection('miniShares').where('code', '==', code).limit(1).get();
  if (found.empty) throw gone();
  const share = found.docs[0], s = share.data();
  const here = await read(db, placeOf(s));
  if (!here || !here.teaches(s.owner)) throw gone();
  for (const uid of new Set([here.owner, s.owner])) if (await shut(db, uid)) throw gone();
  if (here.locked) fail('failed-precondition', 'Your teacher hasn’t opened this yet.');
  return { id: share.id, share: s, play: forGuest(here.game, here.title, here.look) };
}

/** For the AI voice: whose link it is, and the words this game says (say-text.js), which are all a player can have. */
export async function guestGame(db, code, ip, now = Date.now()) {
  limitSounds(ip, now);
  const { share, play } = await openOne(db, code);
  return { owner: share.owner, says: new Set(saysOf(play).flatMap(x => pieces(x.text).map(text => sayItem({ ...x, text }))).filter(Boolean).map(itemKey)) };
}

const whole = (value, most) => (Number.isFinite(value) ? Math.max(0, Math.min(most, Math.round(value))) : 0);
/** A result, made small and plain: only this game's words can be missed. */
export function cleanResult(result, play) {
  if (!result || typeof result !== 'object') return fail('invalid-argument', 'This game has no score to send.');
  // A missed one is told by its name: a sentence without its other ways, an answer without the wrong ones.
  const words = new Set(play.items.flatMap(i => [i.w, ...i.w.split(/\s*[|/]\s*/), ...i.w.split(/\s*,\s*/).map(x => x.replace(/^\*/, ''))]).filter(Boolean)), total = whole(result.total, play.items.length * 4);
  return {
    score: whole(result.score, 1_000_000), right: Math.min(total, whole(result.right, play.items.length * 4)), total, seconds: whole(result.seconds, 6 * 60 * 60),
    missed: [...new Set((Array.isArray(result.missed) ? result.missed.slice(0, 200) : []).map(w => text(w, 600)).filter(w => words.has(w)))].slice(0, MOST_ITEMS),
  };
}

export async function minigamePlayService(db, data, ip, now = Date.now()) {
  const { action, code } = data || {};
  if (action === 'open') {
    if (!isCode(code)) throw gone();
    await limit(db, 'open', ip, now);
    return (await openOne(db, code)).play;
  }
  if (action === 'sound') {
    if (!isId(data.id)) throw gone();
    limitSounds(ip, now);
    const { share, play } = await openOne(db, code);
    // A recording or a picture this game uses, and nothing else the class or the file keeps.
    const heardHere = play.sounds?.some(s => s.audioId === data.id), seenHere = play.items.some(i => i.p?.includes(`media:${data.id}`) || i.cp?.includes(`media:${data.id}`));
    if (!heardHere && !seenHere) throw gone();
    const media = await db.doc(`${mediaOf(share)}/${data.id}`).get(), sound = media.get('data');
    if (typeof sound !== 'string' || !(heardHere ? /^data:audio\// : /^data:image\/(?!svg)/).test(sound) || sound.length > MOST_SOUND_BYTES) throw gone();
    return { data: sound };
  }
  if (action === 'finish') {
    const named = cleanName(data.name);
    if (named.error) fail('invalid-argument', named.error);
    if (typeof data.play !== 'string' || !/^[\w-]{16,40}$/.test(data.play)) fail('invalid-argument', 'This game has no score to send.');
    await limit(db, 'finish', ip, now);
    const { id, share, play } = await openOne(db, code);
    const result = cleanResult(data.result, play), ref = db.doc(`miniPlays/${id}_${data.play}`);
    if ((await db.collection('miniPlays').where('share', '==', id).count().get()).data().count >= MAX_PLAYS) return { kept: false };
    // Sent twice (a phone that lost its connection), it counts once.
    try { await ref.create({ share: id, owner: share.owner, name: named.name, ...result, at: now, deleteAt: now + KEEP_MS }); } catch (e) { if (e?.code !== 6) throw e; }
    return { kept: true };
  }
  if (action === 'name') { const named = cleanName(data.name); if (named.error) fail('invalid-argument', named.error); return named; }
  return fail('invalid-argument', 'Choose what to do with the game.');
}

// ------------------------------------------------------------------ clearing up

async function dropAll(db, query) {
  for (let n = 0; ; ) {
    const rows = await query.limit(400).get();
    if (rows.empty) return n;
    const batch = db.batch(); rows.docs.forEach(d => batch.delete(d.ref)); await batch.commit();
    n += rows.size;
  }
}
const dropPlays = (db, field, value) => dropAll(db, db.collection('miniPlays').where(field, '==', value));

/** The teacher's account is going: their links and every result. */
export async function clearTeacherMinigames(db, uid) {
  await dropAll(db, db.collection('miniShares').where('owner', '==', uid));
  await dropPlays(db, 'owner', uid);
}

/** Once a day: results older than 30 days, the links of games that are gone for good, and old counts. */
export async function tidyMinigameLinks(db, now = Date.now()) {
  const plays = await dropAll(db, db.collection('miniPlays').where('deleteAt', '<=', now));
  await dropAll(db, db.collection('miniLimits').where('from', '<=', now - DAY));
  let shares = 0;
  for (let last = null; ; ) {
    let page = db.collection('miniShares').orderBy('key').limit(200);
    if (last) page = page.startAfter(last);
    const rows = await page.get();
    for (const row of rows.docs) {
      const s = row.data(), at = s.classId ? db.doc(`classes/${s.classId}/items/${s.itemId}/tasks/${s.taskId}`) : db.doc(`sharedDocs/${s.docId}${s.taskId ? `/tasks/${s.taskId}` : ''}`);
      const there = (await at.get()).exists && (s.classId ? (await db.doc(`classes/${s.classId}`).get()).exists : true);
      if (there && (s.code || !(await db.collection('miniPlays').where('share', '==', row.id).limit(1).get()).empty)) continue;
      if (!there) await dropPlays(db, 'share', row.id);
      await row.ref.delete(); shares++;
    }
    if (rows.size < 200) return { plays, shares };
    last = rows.docs.at(-1);
  }
}
