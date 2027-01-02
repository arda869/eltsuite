import {projectPictures,readActivityPicture,rehomePictures} from './pictures.js';
import { compareVersions } from './comparison.js';
import { runCalendarPair } from './calendarPair.js';
import { topicLetsIn } from '../learning/assessment.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';
const randomInt = (min, max) => { if (max === undefined) { max = min; min = 0; } const range = max - min, limit = Math.floor(4294967296 / range) * range, buffer = new Uint32Array(1); do { globalThis.crypto.getRandomValues(buffer); } while (buffer[0] >= limit); return min + buffer[0] % range; };
import { configFromNode, configForLearner, initialActivity, stateForLearner, transition, validateActivity, bingoCards, oppositePairs, withRoll, PAIR_PERSONAL_COMMANDS, pairJoin, pairShareBlocked, sealRoomState, unsealRoomState, hasSealedPart, layoutOf, wayOfSettings, randomPairs, randomGroups, groupSizeOf, lateRoom, joinFish, joinGrid, joinDominoes, TEAM_KINDS, cleanTeams, configForTeams, teamPlayer, PARTNER_KINDS, mateIn, learnersIn, seatMate, unseatMate, playsAlone, aloneInPractice } from './engine.js';
import { teachesNow } from '../learning/cover-rules.js';

const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,150}$/.test(id);
const teacherOf = (c, uid) => teachesNow(c, uid);
const deny = () => new HttpsError('permission-denied', 'This activity is not available to you.');
const clone = value => JSON.parse(JSON.stringify(value));
const personalCommands = new Set(['answer','guess','opinion','summary','found','mark','claim','agree','mazeStep','mazeRestart','logicMark','clue','checkResponse','finishResponse','submitForm', 'passLine','snap','counterVote', 'gridPlace', 'gridDraw', 'gridGuess', 'gridBack', 'fishBack', 'back', ...PAIR_PERSONAL_COMMANDS]);
const changed = () => new HttpsError('aborted', 'The activity changed. Wait for the update, then try again.');


async function access(db, auth, data) {
  if (!auth?.uid) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (auth.token?.proxyBy) throw new HttpsError('permission-denied', 'You are viewing someone else’s account, so you can look but not play. A learner who signs in can play.');
  const { classId, itemId, taskId, activityId } = data;
  if (![classId, itemId, taskId, activityId].every(validId)) throw new HttpsError('invalid-argument', 'Choose an activity in a saved lesson.');
  const root = db.doc(`classes/${classId}`), itemRef = root.collection('items').doc(itemId), taskRef = itemRef.collection('tasks').doc(taskId);
  const [classSnap, item, task, member, account] = await Promise.all([root.get(), itemRef.get(), taskRef.get(), root.collection('members').doc(auth.uid).get(), db.doc(`accounts/${auth.uid}`).get()]);
  if (account.get('suspended') === true) throw deny();
  if (!classSnap.exists || !item.exists || !task.exists) throw deny();
  const teacher = teacherOf(classSnap.data(), auth.uid);
  const canOpenTask=!task.get('restricted') || (task.get('allowed') ?? []).includes(member.get('learnerId'));
  if (!teacher && (!member.exists || item.get('hidden') || item.get('locked') || task.get('hidden') || task.get('locked') || (!canOpenTask && data.op !== 'picture'))) throw deny();
  if (!teacher && !await topicLetsIn(root, item)) throw deny();
  if (!teacher && (item.get('type') === 'exam' || task.get('exam'))) throw deny();
  // An archived class is over: its learners look at an activity and don't play on.
  if (!teacher && !['picture', 'open'].includes(data.op) && !['active', 'session'].includes(classSnap.get('status') ?? 'active')) throw deny();
  return { root, taskRef, teacher, canOpenTask, restricted: task.get('restricted') === true, itemType: item.get('type'), context:{classId,itemId,taskId,activityId}, run: root.collection('activities').doc(`${taskId}_${activityId}`), uid: auth.uid };
}

// Playing in teams (playTeams.ts): nobody in the room has a device. `watchers` are the learners who opened the lesson: each
// gets the board as someone who isn't playing sees it.
function writeViews(tx, run, roomId, room, context, watchers = []) {
  // The canonical room is teacher-only. Each learner has a separate document;
  // no peer card or unrevealed opinion is present in its network payload.
  // Someone who plays on their own now (playAlone) has the view of their own game, not of the one they left.
  for (const id of room.config.settings.playTeams ? watchers : room.state.people.map(p => p.id).filter(id => !(room.away ?? []).includes(id))) tx.set(run.collection('views').doc(id), clone({
    roomId, roomName: room.name, config: projectPictures(configForLearner(room.config, room.state, id),context), state: stateForLearner(room.config, room.state, id),
    pending: false,
  }));
}

// Sealed bids: the amounts are kept in sealed/{roomId}, which no browser can read (no rule allows it),
// until the teacher reveals them. The canonical room, which teachers can read, holds who has bid.
const sealedRef = (run, roomId) => run.collection('sealed').doc(roomId);
async function readSealed(tx, run, rooms) {
  const wanted = rooms.filter(r => r.data && hasSealedPart(r.data.config));
  if (!wanted.length) return;
  const snaps = await tx.getAll(...wanted.map(r => sealedRef(run, r.id)));
  wanted.forEach((r, n) => { r.data.state = unsealRoomState(r.data.config, r.data.state, snaps[n].data()); });
}
function writeRoom(tx, ref, run, roomId, room, context, watchers) {
  const { state, sealed } = sealRoomState(room.config, room.state);
  tx.set(ref, clone({ ...room, state }));
  if (sealed) tx.set(sealedRef(run, roomId), clone(sealed));
  writeViews(tx, run, roomId, room, context, watchers);
}

const millis = at => typeof at === 'number' ? at : typeof at?.toMillis === 'function' ? at.toMillis() : typeof at?.seconds === 'number' ? at.seconds * 1000 : 0;

// The pairs or groups a run uses: the task's own grouping (Teach live → Who works together), else the grouping
// chosen in the Teach live bar. Null when neither holds a learner of this class.
async function chosenGroups(a, task, live, people, asked) {
  for (const id of [task.get('grouping'), asked, live.get('groupSetId')]) {
    if (!validId(id)) continue;
    const set = await a.root.collection('groupSets').doc(id).get();
    const groups = (set.get('groups') ?? []).filter(g => validId(g?.id));
    if (set.exists && groups.some(g => people.some(p => (g.members ?? []).includes(p.learnerId)))) return { id, groups };
  }
  return null;
}

// A task done in pairs or groups in a class with no grouping: random pairs, made on the spot from the learners
// who are in the lesson now (everyone on the roster when fewer than two are). They are kept as one of the
// class's groupings and become the task's grouping, so the teacher sees and can change them.
// A game that is better with more than two (Go fish) gets groups of about that many instead.
async function pairsOnTheSpot(a, people, now, size = 2) {
  const [here, sets] = await Promise.all([peopleHere(a, now), a.root.collection('groupSets').get()]);
  if (!a.teacher) here.add(a.uid);
  const present = people.filter(p => here.has(p.id));
  const names = new Set(sets.docs.map(d => d.get('name')));
  const many = size > 2 ? 'Groups' : 'Pairs', one = size > 2 ? 'Group' : 'Pair';
  let name = many;
  for (let n = 2; names.has(name); n++) name = `${many} ${n}`;
  const who = present.length >= 2 ? present : people, random = () => randomInt(1 << 30) / (1 << 30);
  const groups = (size > 2 ? randomGroups(who, size, random) : randomPairs(who, random)).map((pair, n) => ({ id: `pair${n + 1}`, name: `${one} ${n + 1}`, members: pair.map(p => p.learnerId) }));
  return { id: a.root.collection('groupSets').doc().id, name, groups, made: true };
}

// What a run was built from: the way, who is with whom and the task's versions. When the teacher changes one of
// them the run no longer matches, and it is regrouped (at once if nobody has played yet).
const basisOf = (way, set, versions) => JSON.stringify([way, set?.id ?? null, (set?.groups ?? []).map(g => [g.id, [...(g.members ?? [])].sort()]), versions ?? null]);

// The activity as it is saved in its task, checked and ready to start.
async function savedActivity(db, a, data, way) {
  const [source, task] = await Promise.all([a.taskRef.collection('private').doc('activities').get(), a.taskRef.get()]);
  const node = source.get('nodes')?.[data.activityId];
  if (!node) throw new HttpsError('failed-precondition', 'Save the activity before starting.');
  // The way comes from the task (its Interaction), then from what an older activity saved, then the kind's start.
  const practice = a.itemType !== 'lesson' && aloneInPractice(node.attrs?.kind);
  const config = await rehomePictures(db,a,configFromNode(node, way ?? (practice ? 'own' : task.get('interaction')))), issues = validateActivity(config);
  if (issues.length) throw new HttpsError('failed-precondition', issues[0].message, { issues });
  if (new TextEncoder().encode(JSON.stringify(config)).length > 650000) throw new HttpsError('failed-precondition', 'The activity is too large to play live. Use uploaded pictures instead of pasted picture data.');
  return { task, config };
}

const OWN_WORK_KINDS = ['languageMaze', 'logicGrid', 'formFill'];
// Starts the run: works out the way from the task, makes the rooms and gives every learner their view.
// With `only: 'basis'` nothing is written: it answers what a run started now would be built from.
async function startRun(db, a, data, now, replace, only) {
  const { task, config } = await savedActivity(db, a, data);
  const [roster, live] = await Promise.all([a.root.collection('learners').get(), a.root.collection('live').doc('state').get()]);
  let people = roster.docs.map(d => ({ id: d.get('authUid'), learnerId: d.id, name: String(d.get('displayName') || 'Learner') })).filter(p => validId(p.id));
  if (!people.length) throw new HttpsError('failed-precondition', 'No learners here yet. Share the code so they can join, then start the activity.');
  // A maze, logic grid or form in a version only some learners have: its rooms hold those learners only, so
  // nobody is given another version's content. (Each learner's work there is their own.)
  if (task.get('restricted') && OWN_WORK_KINDS.includes(config.kind)) {
    const has = people.filter(p => (task.get('allowed') ?? []).includes(p.learnerId));
    if (has.length) people = has;
  }
  if (people.length > 100) throw new HttpsError('failed-precondition', 'Use a class of up to 100 learners for this activity.');
  const layout = layoutOf(config.kind, wayOfSettings(config.kind, config.settings));
  // The turn order starts as the class list (older lessons kept one in the activity); the teacher changes it while the game runs.
  const turnOrderIds = a.teacher && Array.isArray(data.turnOrderIds) && data.turnOrderIds.length ? data.turnOrderIds.filter(x => typeof x === 'string').slice(0, 100) : config.settings.turnOrderIds;
  if (turnOrderIds?.length) people.sort((x,y)=>{const order=turnOrderIds,xi=order.indexOf(x.learnerId),yi=order.indexOf(y.learnerId);return (xi<0?order.length:xi)-(yi<0?order.length:yi);});
  let set = layout === 'groups' || config.settings.teamScoring ? await chosenGroups(a, task, live, people, a.teacher ? data.groupSetId : undefined) : null;
  if (config.settings.teamScoring && set) {
    // Teams are the class's pairs or groups. A learner in none of them scores on their own.
    config.settings.teamNames=Object.fromEntries(set.groups.map(g=>[g.id,String(g.name ?? 'Team')]));
    for (const p of people) { const team=set.groups.find(g=>(g.members??[]).includes(p.learnerId)); if (team) p.teamId=team.id; }
  }
  let rooms;
  if (only === 'basis' && layout === 'groups' && !set) return null;
  if (layout === 'groups') {
    set ??= await pairsOnTheSpot(a, people, now, groupSizeOf(config.kind));
    const used = new Set();
    rooms = set.groups.map(g => ({ id: g.id, name: String(g.name ?? 'Group'), people: people.filter(p => (g.members ?? []).includes(p.learnerId)).filter(p => { if (used.has(p.id)) return false; used.add(p.id); return true; }) })).filter(g => g.people.length);
  } else if (layout === 'solo') rooms = people.map(p => ({ id: `solo-${p.learnerId}`, name: p.name, people: [p] }));
  else rooms = [{ id: 'class', name: 'Whole class', people }];
  const distributed = new Set(rooms.flatMap(r => r.people.map(p => p.id)));
  const basis = basisOf(config.settings.way, set, task.get('dist'));
  if (only === 'basis') return basis;
  const startSeqs = {};
  await db.runTransaction(async tx => {
    const existing = await tx.get(a.run);
    if (existing.exists && !replace) throw new HttpsError('already-exists', 'This activity has already started. Open its current run.');
    const oldRooms = existing.get('roomIds') ?? [];
    const oldSnapshots = oldRooms.length ? await tx.getAll(...oldRooms.map(id => a.run.collection('rooms').doc(id))) : [];
    for (const uid of new Set([...oldSnapshots.flatMap(s => (s.get('state.people') ?? []).map(p => p.id)), ...(existing.get('unassigned') ?? []).map(p => p.id), ...(existing.get('watchers') ?? [])])) if (!people.some(p => p.id === uid)) tx.delete(a.run.collection('views').doc(uid));
    for (const roomId of oldRooms) if (!rooms.some(r => r.id === roomId)) { tx.delete(a.run.collection('rooms').doc(roomId)); tx.delete(sealedRef(a.run, roomId)); }
    for (const room of rooms) {
      let state = initialActivity(config, room.people);
      state = transition(config, state, { type: 'start' }, { id: a.uid, teacher: true }, now);
      startSeqs[room.id] = state.seq;
      const value = { name: room.name, config, state };
      writeRoom(tx, a.run.collection('rooms').doc(room.id), a.run, room.id, value, a.context);
    }
    for (const p of people.filter(p => !distributed.has(p.id))) tx.set(a.run.collection('views').doc(p.id), { pending: true, message: 'We’ll put you in a group as soon as one is ready.' });
    if (set?.made) {
      tx.set(a.root.collection('groupSets').doc(set.id), { name: set.name, groups: set.groups, createdAt: FieldValue.serverTimestamp() });
      tx.set(a.taskRef, { grouping: set.id }, { merge: true });
    }
    tx.set(a.run, { itemId: data.itemId, taskId: data.taskId, activityId: data.activityId, groupSetId: set?.id ?? null, autoPairs: set?.made === true, basis, startSeqs, roomIds: rooms.map(r => r.id), unassigned: people.filter(p => !distributed.has(p.id)), updatedAt: FieldValue.serverTimestamp() });
  });
}

// ---- Playing in teams: a class with no phones, and the teacher plays for each team on the class board. The run keeps its
// `teams` and one room whose players are the teams. Only a teacher of the class gets here, and nothing is kept with a learner.
const TEAMS_WAIT = { pending: true, teams: true, message: 'Your teacher will start the game. Watch it here or on the class board.' };
const moved = (meta, rooms) => rooms.some(r => r.exists && r.get('state.seq') !== meta.get('startSeqs')?.[r.id]);
const teamsWrong = () => new HttpsError('invalid-argument', 'You can have two to six teams.');

// The teams, for the next team game of this live lesson: with their names and their order (lib/live.ts, `teams`).
const keepTeams = (tx, a, data, teams) => tx.set(a.root.collection('live').doc('state'), { teams: { itemId: data.itemId, list: teams.map(t => ({ id: t.id, name: t.name })) } }, { merge: true });

// Turns teams on (`teams`: the list) or off (null), and changes them: any way before the start; while playing, a new name
// or one more team. A game somebody has played is only given up when the teacher has said so (`replace`).
async function changeTeams(db, a, data, now) {
  const teams = data.teams === null ? null : cleanTeams(data.teams);
  if (data.teams !== null && !teams) throw teamsWrong();
  if (teams) {
    const source = await a.taskRef.collection('private').doc('activities').get(), node = source.get('nodes')?.[data.activityId];
    if (!node) throw new HttpsError('failed-precondition', 'Save the activity before starting.');
    if (!TEAM_KINDS.includes(node.attrs?.kind)) throw new HttpsError('failed-precondition', 'This activity can’t be played in teams.');
  }
  const done = await db.runTransaction(async tx => {
    const meta = await tx.get(a.run), ids = meta.get('roomIds') ?? [], was = meta.get('teams') ?? null;
    const rooms = ids.length ? await tx.getAll(...ids.map(id => a.run.collection('rooms').doc(id))) : [];
    if (!teams && !was) return { teams: false };
    if (teams && was && data.replace !== true) {
      if (JSON.stringify(teams) === JSON.stringify(was)) return { teams: true };
      if (rooms.length) {
        if (was.some(t => !teams.some(x => x.id === t.id))) throw new HttpsError('failed-precondition', 'You can only remove a team before the game starts.');
        const room = rooms[0].data(), untouched = !moved(meta, rooms);
        for (const t of teams) {
          const player = room.state.people.find(p => p.id === t.id);
          if (player) { player.name = t.name; continue; }
          room.state.people.push(teamPlayer(t)); room.state.positions[t.id] = 0;
          joinDominoes(room.config, room.state, t.id); pairJoin(room.config, room.state, teamPlayer(t));
        }
        room.state.seq++;
        writeRoom(tx, rooms[0].ref, a.run, rooms[0].id, room, a.context, meta.get('watchers'));
        keepTeams(tx, a, data, teams);
        tx.update(a.run, { teams, ...(untouched ? { [`startSeqs.${rooms[0].id}`]: room.state.seq } : {}), updatedAt: FieldValue.serverTimestamp() });
        return { teams: true };
      }
      keepTeams(tx, a, data, teams);
      tx.update(a.run, { teams, updatedAt: FieldValue.serverTimestamp() });
      return { teams: true };
    }
    if (data.replace !== true && moved(meta, rooms)) return { played: true };
    const learners = [...new Set([...(was ? meta.get('watchers') ?? [] : rooms.flatMap(r => (r.get('state.people') ?? []).map(p => p.id))), ...(meta.get('unassigned') ?? []).map(p => p.id)])];
    for (const r of rooms) { tx.delete(r.ref); tx.delete(sealedRef(a.run, r.id)); }
    for (const uid of learners) if (teams) tx.set(a.run.collection('views').doc(uid), TEAMS_WAIT); else tx.delete(a.run.collection('views').doc(uid));
    if (!teams) { tx.delete(a.run); return { teams: false, off: true }; }
    keepTeams(tx, a, data, teams);
    tx.set(a.run, { itemId: data.itemId, taskId: data.taskId, activityId: data.activityId, teams, watchers: learners, roomIds: [], startSeqs: {}, updatedAt: FieldValue.serverTimestamp() });
    return { teams: true };
  });
  // Without teams a class lesson goes back to what it does: the activity starts for the learners, if there are any.
  if (done.off && a.itemType === 'lesson') {
    try { await startRun(db, a, data, now, false); done.started = true; }
    catch (e) { if (e?.code === 'already-exists') done.started = true; else if (e?.code !== 'failed-precondition') throw e; }
  }
  return done;
}

async function startTeams(db, a, data, now, replace) {
  const { config: saved } = await savedActivity(db, a, data), config = configForTeams(saved);
  await db.runTransaction(async tx => {
    const meta = await tx.get(a.run), teams = data.teams === undefined ? meta.get('teams') : cleanTeams(data.teams);
    if (!meta.get('teams')) throw changed();
    if (!teams || !TEAM_KINDS.includes(config.kind)) throw teamsWrong();
    if ((meta.get('roomIds') ?? []).length && !replace) throw new HttpsError('already-exists', 'This activity has already started. Open its current run.');
    const state = transition(config, initialActivity(config, teams.map(teamPlayer)), { type: 'start' }, { id: a.uid, teacher: true }, now);
    writeRoom(tx, a.run.collection('rooms').doc('class'), a.run, 'class', { name: 'Teams', config, state }, a.context, meta.get('watchers'));
    keepTeams(tx, a, data, teams);
    tx.update(a.run, { teams, roomIds: ['class'], startSeqs: { class: state.seq }, updatedAt: FieldValue.serverTimestamp() });
  });
}

// A learner who opens the lesson while teams play has no place in the game: they see the board and whose turn it is.
async function watchTeams(db, a) {
  await db.runTransaction(async tx => {
    const meta = await tx.get(a.run), id = meta.get('roomIds')?.[0];
    if (!meta.get('teams')) return;
    const room = id ? (await tx.get(a.run.collection('rooms').doc(id))).data() : null, watchers = [...new Set([...(meta.get('watchers') ?? []), a.uid])];
    if (room) writeViews(tx, a.run, id, room, a.context, [a.uid]); else tx.set(a.run.collection('views').doc(a.uid), TEAMS_WAIT);
    tx.update(a.run, { watchers });
  });
}

// Who has the lesson open now, by account.
async function peopleHere(a, now) {
  const presence = await a.root.collection('presence').get();
  return new Set(presence.docs.filter(d => d.get('itemId') === a.context.itemId && now - millis(d.get('at')) < 180000).map(d => d.id));
}

// A learner whose partners haven't come can't play a game for two. While nobody has played in their room, they go to
// another learner in the same place, and the ones who aren't here wait together in the room they leave. With nobody
// alone, they make a pair a three. A game that has begun is touched only when the teacher asks
// (`asked`, for the learner whose partner has gone): their old room starts again, and they go on with somebody new.
async function withSomebody(db, a, now, uid = a.uid, asked = false) {
  // A version only some learners have keeps to the groups it was given in.
  if (a.restricted) return;
  const run = await a.run.get();
  if (!run.exists || run.get('teams') || (run.get('roomIds') ?? []).length < 2) return;
  const here = await peopleHere(a, now); if (!asked) here.add(uid);
  return db.runTransaction(async tx => {
    const meta = await tx.get(a.run), ids = meta.get('roomIds') ?? [];
    if (!meta.exists || meta.get('teams') || ids.length < 2) return;
    const snaps = (await tx.getAll(...ids.map(id => a.run.collection('rooms').doc(id)))).filter(s => s.exists);
    const teams = validId(meta.get('groupSetId')) ? await tx.get(a.root.collection('groupSets').doc(meta.get('groupSetId'))) : null;
    const all = snaps.map(s => ({ id: s.id, ref: s.ref, data: s.data(), played: s.get('state.seq') !== meta.get('startSeqs')?.[s.id] }));
    const gone = (r, id) => (r.data.away ?? []).includes(id), mine = all.find(r => !gone(r, uid) && r.data.state.people.some(p => p.id === uid));
    if (!mine || (mine.played && !asked) || mine.data.config.settings.mode !== 'groups' || !PARTNER_KINDS.includes(mine.data.config.kind)) return;
    const present = r => r.data.state.people.filter(p => (here.has(p.id) && !gone(r, p.id)) || p.teacher).length;
    if (present(mine) > 1) return;
    const others = all.filter(r => r !== mine && present(r) > 0 && !mateIn(r.data.state));
    const target = others.find(r => present(r) === 1 && !r.played) ?? others.sort((x, y) => x.data.state.people.length - y.data.state.people.length)[0];
    if (!target) return;
    await readSealed(tx, a.run, target.played ? [target] : []);
    const me = mine.data.state.people.find(p => p.id === uid), plain = p => ({ id: p.id, learnerId: p.learnerId, name: p.name, ...(p.teamId ? { teamId: p.teamId } : {}) });
    const absent = present(target) === 1 && !target.played ? target.data.state.people.filter(p => !here.has(p.id)) : [];
    const again = (r, people) => { r.data.state = transition(r.data.config, initialActivity(r.data.config, people.map(plain)), { type: 'start' }, { id: a.uid, teacher: true }, now); writeRoom(tx, r.ref, a.run, r.id, r.data, a.context); };
    const changes = { updatedAt: FieldValue.serverTimestamp() };
    if (target.played) { seatIn(tx, a, target.data, plain(me), now); target.data.state.seq++; writeRoom(tx, target.ref, a.run, target.id, target.data, a.context); }
    else { again(target, [...target.data.state.people.filter(p => !absent.includes(p)), me]); changes[`startSeqs.${target.id}`] = target.data.state.seq; }
    const left = [...mine.data.state.people.filter(p => p.id !== uid), ...absent];
    if (left.length) { again(mine, left); changes[`startSeqs.${mine.id}`] = mine.data.state.seq; }
    else { tx.delete(mine.ref); tx.delete(sealedRef(a.run, mine.id)); changes.roomIds = ids.filter(id => id !== mine.id); }
    // Pairs made on the spot keep the class's grouping true. The teacher's own groups stay as they made them.
    if (meta.get('autoPairs') === true && teams?.exists) {
      const after = { [target.id]: target.data.state.people, [mine.id]: left };
      const groups = (teams.get('groups') ?? []).map(g => after[g.id] ? { ...g, members: after[g.id].map(p => p.learnerId).filter(Boolean) } : g).filter(g => g.members?.length);
      changes.basis = keepGroups(tx, meta, teams, groups, target.data.config);
    }
    tx.update(a.run, changes);
    return true;
  });
}

// A learner who opens a running activity and has no room yet (they joined the class or the lesson after it
// started) is put where they belong: their own room, the class's room, or their group's. In pairs made on the
// spot they join a pair as an odd learner does at the start, or open a new one (lateRoom). In the teacher's own groups, a
// learner who is in none joins the smallest: nobody waits for the teacher. One who has a place, but nobody there with
// them, is put with somebody (withSomebody).
async function joinOnOpen(db, a, now) {
  await backFromAlone(db, a, now, a.uid);
  const view = await a.run.collection('views').doc(a.uid).get();
  if (view.exists && view.get('pending') !== true) return withSomebody(db, a, now);
  if ((await a.run.get()).get('teams')) return watchTeams(db, a);
  try { await joinRun(db, a, a.uid, undefined, now, true); }
  catch (e) { if (!['failed-precondition', 'permission-denied'].includes(e?.code)) throw e; }
}

// ---- Playing alone: a learner at home opens a game that was made for partners, and nobody else is there. They can have a game of their
// own (playsAlone). Their place in the old game stays as it was, with `away` on its room, and when the class is taught this lesson again
// they are back in it.
const liveNow = (live, itemId, now) => live.get('teaching') === true && live.get('itemId') === itemId && now - millis(live.get('updatedAt')) < 6 * 3600_000;
const liveRef = a => a.root.collection('live').doc('state');

/** The learner's room, when it was made for more than one, nobody else of it is here, and the lesson isn't being taught. */
async function aloneIn(db, a, now) {
  const [run, live] = await Promise.all([a.run.get(), liveRef(a).get()]);
  if (!run.exists || run.get('teams') || liveNow(live, a.context.itemId, now)) return null;
  const ids = run.get('roomIds') ?? [], rooms = ids.length ? await db.getAll(...ids.map(id => a.run.collection('rooms').doc(id))) : [];
  const mine = rooms.find(r => (r.get('state.people') ?? []).some(p => p.id === a.uid) && !(r.get('away') ?? []).includes(a.uid));
  if (!mine || mine.get('config.settings.mode') === 'individual' || !playsAlone(mine.get('config.kind'))) return null;
  const here = await peopleHere(a, now);
  return mine.get('state.people').some(p => p.id !== a.uid && !(mine.get('away') ?? []).includes(p.id) && (p.teacher || here.has(p.id))) ? null : mine;
}

async function playAlone(db, a, data, now) {
  const mine = a.teacher ? null : await aloneIn(db, a, now);
  if (!mine) return { alone: false };
  const { config } = await savedActivity(db, a, data, 'own');
  return db.runTransaction(async tx => {
    const run = await tx.get(a.run), old = await tx.get(mine.ref), me = (old.get('state.people') ?? []).find(p => p.id === a.uid), id = `solo-${me?.learnerId}`, ref = a.run.collection('rooms').doc(id);
    if (!run.exists || run.get('teams') || !me || !validId(id) || (run.get('roomIds') ?? []).includes(id)) return { alone: false };
    const state = transition(config, initialActivity(config, [{ id: me.id, learnerId: me.learnerId, name: me.name }]), { type: 'start' }, { id: a.uid, teacher: true }, now);
    tx.update(mine.ref, { away: [...new Set([...(old.get('away') ?? []), a.uid])] });
    writeRoom(tx, ref, a.run, id, { name: me.name, config, state, alone: true }, a.context);
    tx.update(a.run, { roomIds: [...run.get('roomIds'), id], [`startSeqs.${id}`]: state.seq, updatedAt: FieldValue.serverTimestamp() });
    return { alone: true };
  });
}

/** Once the lesson is taught, whoever was playing alone (or only `uid`) is with their group again. */
async function backFromAlone(db, a, now, uid) {
  const run = await a.run.get(), ids = run.get('roomIds') ?? [];
  if (!run.exists || run.get('teams') || !ids.some(id => id.startsWith('solo-')) || !liveNow(await liveRef(a).get(), a.context.itemId, now)) return;
  await db.runTransaction(async tx => {
    const meta = await tx.get(a.run), all = meta.get('roomIds') ?? [], snaps = all.length ? await tx.getAll(...all.map(id => a.run.collection('rooms').doc(id))) : [];
    const rooms = snaps.filter(s => s.exists).map(s => ({ id: s.id, ref: s.ref, data: s.data() })), back = id => !uid || id === uid;
    const own = rooms.filter(r => r.data.alone && r.data.state.people.some(p => back(p.id))), left = rooms.filter(r => (r.data.away ?? []).some(back));
    if (!own.length && !left.length) return;
    await readSealed(tx, a.run, left);
    for (const r of own) { tx.delete(r.ref); tx.delete(sealedRef(a.run, r.id)); }
    for (const r of left) { r.data.away = r.data.away.filter(id => !back(id)); writeRoom(tx, r.ref, a.run, r.id, r.data, a.context); }
    tx.update(a.run, { roomIds: all.filter(id => !own.some(r => r.id === id)), updatedAt: FieldValue.serverTimestamp() });
  });
}

// Somebody takes a place in a room that is running: what their kind of activity gives a player comes with it.
function seatIn(tx, a, room, p, now) {
  // A teacher who was playing with the one learner goes back to helping, and whoever has come takes their place.
  const took = !!mateIn(room.state); if (took) { tx.delete(a.run.collection('views').doc(mateIn(room.state).id)); unseatMate(room.config, room.state, now, p); }
  room.state.people.push(p); room.state.positions[p.id] = 0;
  if (room.config.kind === 'ranking') room.state.submitted = false;
  if (room.config.kind === 'bingo') {
    const used = new Set(Object.values(room.state.cards).map(card => card.join('|')));
    let card;
    for (let n = 0; n < 1000; n++) { card = bingoCards(room.config, [p])[p.id]; if (!used.has(card.join('|'))) break; if (n === 999) throw new HttpsError('resource-exhausted', 'Shuffle again to make another different card.'); }
    room.state.cards[p.id] = card;
  }
  if (room.config.kind === 'cue' && room.config.items.length) room.state.assignments[p.id] = [room.config.items[(room.state.people.length - 1) % room.config.items.length].id];
  joinDominoes(room.config, room.state, p.id);
  if (room.config.kind === 'spot') room.state.assignments[p.id] ??= [String((room.state.people.length - 1) % 2)];
  if (!room.state.partners?.cards[p.id]) pairJoin(room.config, room.state, p);
  if (!took) joinFish(room.config, room.state, now); joinGrid(room.config, room.state, p, now);
}

async function joinRun(db, a, learnerUid, askedRoomId, now, byLearner = false) {
  const member = await a.root.collection('members').doc(learnerUid).get();
  if (!member.exists) throw deny();
  const person = await a.root.collection('learners').doc(member.get('learnerId')).get();
  if (!person.exists) throw deny();
  await db.runTransaction(async tx => {
    const meta = await tx.get(a.run);
    if (!meta.exists || meta.get('teams')) throw deny();
    const roomIds = meta.get('roomIds') ?? [];
    const refs = roomIds.map(id => a.run.collection('rooms').doc(id));
    const snapshots = await tx.getAll(...refs);
    const mode = snapshots[0]?.get('config.settings.mode') ?? 'class';
    const teams = validId(meta.get('groupSetId')) ? (await tx.get(a.root.collection('groupSets').doc(meta.get('groupSetId')))) : null;
    const team = (teams?.get('groups') ?? []).find(g => (g.members ?? []).includes(person.id));
    if (mode === 'individual') {
      const roomId = `solo-${person.id}`;
      if (!validId(roomId) || roomIds.includes(roomId)) throw new HttpsError('failed-precondition', 'This learner already has an activity room.');
      if (snapshots.some(s => s.get('state.people')?.some(p => p.id === learnerUid))) throw new HttpsError('failed-precondition', 'This learner already has an activity room.');
      const ref = a.run.collection('rooms').doc(roomId), existing = await tx.get(ref);
      if (existing.exists) throw new HttpsError('failed-precondition', 'This learner already has an activity room.');
      const config = snapshots[0]?.get('config');
      if (!config) throw deny();
      const learner = { id: learnerUid, learnerId: person.id, name: String(person.get('displayName') || 'Learner') };
      if (config.settings.teamScoring && team) { learner.teamId = team.id; config.settings.teamNames = { ...config.settings.teamNames, [team.id]: team.name }; }
      const state = transition(config, initialActivity(config, [learner]), { type: 'start' }, { id: a.uid, teacher: true }, now);
      const value = { name: learner.name, config, state };
      tx.set(ref, clone(value)); writeViews(tx, a.run, roomId, value, a.context);
      tx.update(a.run, { roomIds: [...roomIds, roomId], [`startSeqs.${roomId}`]: state.seq, unassigned: (meta.get('unassigned') ?? []).filter(p => p.id !== learnerUid), updatedAt: FieldValue.serverTimestamp() });
      return;
    }
    if (snapshots.some(s => s.get('state.people')?.some(p => p.id === learnerUid))) throw new HttpsError('failed-precondition', 'This learner already has a group. Reset the activity to change its groups.');
    let roomId = askedRoomId, joinedPair = null;
    if (byLearner) {
      const open = snapshots.filter(s => s.exists);
      if (mode === 'class') roomId = open[0]?.id;
      else if (team && open.some(s => s.id === team.id)) roomId = team.id;
      // In the teacher's own groups, a learner who is in none of them joins the smallest. The groups themselves stay as they are.
      else if (open.length && meta.get('autoPairs') !== true) roomId = [...open].sort((x, y) => (x.get('state.people') ?? []).length - (y.get('state.people') ?? []).length)[0].id;
      else if (open.length) {
        const at = lateRoom(open.map(s => learnersIn({ people: s.get('state.people') ?? [] }).length), groupSizeOf(open[0].get('config.kind')));
        if (at === null) return void openLateRoom(tx, a, { meta, open, roomIds, teams, person, learnerUid }, now);
        roomId = open[at].id; joinedPair = roomId;
      }
      else { tx.set(a.run.collection('views').doc(learnerUid), { pending: true, message: 'We’ll put you in a group as soon as one is ready.' }); return; }
    }
    if (!roomIds.includes(roomId)) throw deny();
    const to = snapshots.find(s => s.id === roomId), room = to?.data();
    if (!room) throw deny();
    await readSealed(tx, a.run, [{ id: roomId, data: room }]);
    const p = { id: learnerUid, learnerId: person.id, name: String(person.get('displayName') || 'Learner') };
    if (room.config.settings.teamScoring && team) { p.teamId=team.id;room.config.settings.teamNames={...room.config.settings.teamNames,[team.id]:team.name}; }
    seatIn(tx, a, room, p, now);
    room.state.seq++; writeRoom(tx, to.ref, a.run, roomId, room, a.context);
    // Pairs made on the spot keep the class's grouping true: the learner is added to the pair they joined.
    const changes = { unassigned: (meta.get('unassigned') ?? []).filter(p => p.id !== learnerUid), updatedAt: FieldValue.serverTimestamp() };
    // Joining is not a move: a room nobody has played in yet still counts as not played.
    if (meta.get('startSeqs')?.[roomId] === room.state.seq - 1) changes[`startSeqs.${roomId}`] = room.state.seq;
    if (joinedPair && teams?.exists) {
      const groups = (teams.get('groups') ?? []).map(g => g.id === joinedPair ? { ...g, members: [...new Set([...(g.members ?? []), person.id])] } : g);
      changes.basis = keepGroups(tx, meta, teams, groups, room.config);
    }
    tx.update(a.run, changes);
  });
}

// The class's grouping follows the pairs made on the spot, and what the run was made from follows the grouping.
function keepGroups(tx, meta, teams, groups, config) {
  tx.set(teams.ref, { groups }, { merge: true });
  let was = []; try { was = JSON.parse(meta.get('basis') ?? '[]'); } catch { was = []; }
  return basisOf(was[0] ?? config.settings.way, { id: teams.id, groups }, was[3]);
}

// A late learner's own new pair (or group), named after the last one. It starts now, as the others did.
function openLateRoom(tx, a, { meta, open, roomIds, teams, person, learnerUid }, now) {
  const groups = teams?.exists ? teams.get('groups') ?? [] : [], taken = new Set([...roomIds, ...groups.map(g => g.id)]);
  let n = roomIds.length + 1; while (taken.has(`pair${n}`)) n++;
  const id = `pair${n}`, config = open[0].get('config'), name = `${groupSizeOf(config.kind) > 2 ? 'Group' : 'Pair'} ${n}`;
  const learner = { id: learnerUid, learnerId: person.id, name: String(person.get('displayName') || 'Learner') };
  const state = transition(config, initialActivity(config, [learner]), { type: 'start' }, { id: a.uid, teacher: true }, now);
  writeRoom(tx, a.run.collection('rooms').doc(id), a.run, id, { name, config, state }, a.context);
  const changes = { roomIds: [...roomIds, id], [`startSeqs.${id}`]: state.seq, unassigned: (meta.get('unassigned') ?? []).filter(p => p.id !== learnerUid), updatedAt: FieldValue.serverTimestamp() };
  if (teams?.exists) changes.basis = keepGroups(tx, meta, teams, [...groups, { id, name, members: [person.id] }], config);
  tx.update(a.run, changes);
}

// ---- Playing with one learner: a teacher of the class takes a place in the learner's room as a player (playPartner.ts), and gets
// the view a player gets. Nothing of theirs is ever a learner's work. Another learner who comes takes their place (joinRun).
const nameFor = async (db, uid) => String((await db.doc(`users/${uid}`).get()).get('displayName') || 'Your teacher').trim().slice(0, 100);

async function playWith(db, a, data, now, teacherPlays) {
  if (typeof data.on !== 'boolean') throw new HttpsError('invalid-argument', 'Choose whether to play.');
  // A learner can only go on without a teacher who has gone: the copy of the task says who is there (lib/copyStore.ts).
  if (!a.teacher && data.on) throw deny();
  const name = data.on ? await nameFor(db, a.uid) : '';
  const meta = await a.run.get(), ids = meta.get('roomIds') ?? [];
  if (!meta.exists || meta.get('teams') || !ids.length) return { playing: false };
  const rooms = await db.getAll(...ids.map(id => a.run.collection('rooms').doc(id)));
  const here = a.teacher ? rooms.find(r => r.id === data.roomId) : rooms.find(r => (r.get('state.people') ?? []).some(p => p.id === a.uid && !p.teacher) && !(r.get('away') ?? []).includes(a.uid));
  if (!here?.exists) throw deny();
  const mate = mateIn({ people: here.get('state.people') ?? [] });
  if (!data.on && !mate) return { playing: false };
  if (!a.teacher && await teacherPlays({ ...a.context, teacher: mate.id, learner: a.uid })) return { playing: true };
  return db.runTransaction(async tx => {
    const run = await tx.get(a.run), snap = await tx.get(here.ref), room = snap.data();
    if (!run.exists || run.get('teams') || !room || !(run.get('roomIds') ?? []).includes(snap.id)) return { playing: false };
    await readSealed(tx, a.run, [{ id: snap.id, data: room }]);
    const seated = mateIn(room.state);
    if (data.on) {
      if (seated) return { playing: seated.id === a.uid, by: seated.name };
      if (learnersIn(room.state).length !== 1 || !PARTNER_KINDS.includes(room.config.kind)) return { playing: false };
      seatMate(room.config, room.state, { id: a.uid, name }, now);
    } else {
      if (seated?.id !== mate.id) return { playing: false };
      unseatMate(room.config, room.state, now);
      tx.delete(a.run.collection('views').doc(mate.id));
    }
    room.state.seq++;
    writeRoom(tx, snap.ref, a.run, snap.id, room, a.context);
    // Sitting down is not a move: a room nobody has played in yet still counts as not played.
    tx.update(a.run, { ...(run.get('startSeqs')?.[snap.id] === room.state.seq - 1 ? { [`startSeqs.${snap.id}`]: room.state.seq } : {}), updatedAt: FieldValue.serverTimestamp() });
    return { playing: data.on };
  });
}

/** `teacherPlays`: whether a teacher says, in the learner's copy of the task, that they are playing now. Without a way to know, they are. */
export async function runCommunicativeActivity(db, auth, data, now = Date.now(), { teacherPlays = async () => true } = {}) {
  const a = await access(db, auth, data ?? {});
  const op = data.op ?? 'command';
  if(op==='picture')return readActivityPicture(db,a,data);
  if (op === 'calendarPair') return runCalendarPair(db, a, data, now);
  // A Find a time together calendar keeps its pair records here too; they are not live activity rooms.
  if (/^cal-/.test(a.context.activityId)) throw new HttpsError('invalid-argument', 'Use Find a time together for this calendar.');
  if (['previewVersions','compareVersions','hideVersions'].includes(op)) return compareVersions(db,a,data);
  if (op === 'prepare') {
    // The teacher's own start: Restart, and the Start button where an activity does not start by itself.
    if (!a.teacher) throw deny();
    if ((await a.run.get()).get('teams')) await startTeams(db, a, data, now, data.replace === true);
    else await startRun(db, a, data, now, data.replace === true);
    return { started: true };
  }
  if (op === 'teams') {
    if (!a.teacher) throw deny();
    return changeTeams(db, a, data, now);
  }
  if (op === 'regroup') {
    // The teacher changed the Interaction, the groups or the versions. If nobody has made a move the activity is
    // regrouped by itself; once someone has played the game is kept, and the teacher is offered a restart.
    if (!a.teacher) throw deny();
    await backFromAlone(db, a, now);
    const meta = await a.run.get();
    if (!meta.exists) return { regrouped: false };
    // A run started before runs kept what they were made from has no basis to compare with. Nothing is known to
    // have changed, so it carries on untouched: no notice, no offer to restart, learners' answers stay.
    // Nor do groups and versions change a game between teams.
    if (meta.get('basis') === undefined) return { regrouped: false, same: true };
    const basis = await startRun(db, a, data, now, true, 'basis');
    if (basis !== null && basis === meta.get('basis')) return { regrouped: false, same: true };
    const ids = meta.get('roomIds') ?? [];
    const rooms = ids.length ? await db.getAll(...ids.map(id => a.run.collection('rooms').doc(id))) : [];
    if (rooms.some(r => r.exists && r.get('state.seq') !== meta.get('startSeqs')?.[r.id])) return { regrouped: false, played: true };
    await startRun(db, a, data, now, true);
    return { regrouped: true };
  }
  if (op === 'open') {
    // In a class lesson (an item of type `lesson`, whether or not Teach live is open) there is no Start step: the
    // activity starts when the first person opens its task, learner or teacher. A hidden, locked or exam task
    // never gets here for a learner (access, above), so hiding the task is how a teacher holds an activity back.
    const existing = await a.run.get();
    if (existing.exists) {
      if (!a.teacher) await joinOnOpen(db, a, now);
      return { started: true, auto: a.itemType === 'lesson', ...(!a.teacher && await aloneIn(db, a, now) ? { alone: true } : {}) };
    }
    if (a.itemType !== 'lesson') {
      // In self-practice a learner is alone, so what can be done alone starts when they open it. The rest keeps the teacher's Start, but a timer is a tool with nothing shared to hold back, and the
      // teacher's own timer has no Start to press: it starts for whoever opens it.
      const source = await a.taskRef.collection('private').doc('activities').get();
      const kind = source.get('nodes')?.[data.activityId]?.attrs?.kind;
      if (kind !== 'speaking' && !aloneInPractice(kind)) return { started: false, auto: false };
    }
    try { await startRun(db, a, data, now, false); }
    catch (e) { if (e?.code !== 'already-exists') throw e; if (!a.teacher) await joinOnOpen(db, a, now); }
    return { started: true, auto: true, ...(!a.teacher && await aloneIn(db, a, now) ? { alone: true } : {}) };
  }
  if (op === 'alone') return playAlone(db, a, data, now);
  if (op === 'allRooms' || op === 'pairOpinions' || op === 'spotlight') {
    if (!a.teacher) throw deny();
    const roster = op === 'pairOpinions' ? await a.root.collection('learners').get() : null;
    return db.runTransaction(async tx => {
      const meta = await tx.get(a.run);
      if (!meta.exists || meta.get('teams')) throw deny();
      const snapshots = await tx.getAll(...(meta.get('roomIds') ?? []).map(id => a.run.collection('rooms').doc(id)));
      if (op === 'pairOpinions') {
        if (snapshots.some(s => s.get('config.kind') !== 'opinion')) throw deny();
        const values = snapshots.flatMap(s => Object.entries(s.get('state.opinions') ?? {}).filter(([id]) => id !== mateIn({ people: s.get('state.people') ?? [] })?.id).map(([id, v]) => ({ id, value: v.value })));
        if (values.length < 2) throw new HttpsError('failed-precondition', 'Wait for at least two learners to choose a position.');
        const members = new Map(roster.docs.map(d => [d.get('authUid'), d.id]));
        const pairs = oppositePairs(values), setId = `opinions_${data.activityId}`;
        tx.set(a.root.collection('groupSets').doc(setId), { name: 'Opposite views', groups: pairs.map((ids, n) => ({ id: `pair${n}`, name: `Pair ${n + 1}`, members: ids.map(id => members.get(id)).filter(Boolean) })), createdAt: FieldValue.serverTimestamp() });
        tx.set(a.root.collection('live').doc('state'), { groupSetId: setId }, { merge: true });
        return { paired: pairs.length };
      }
      if (op === 'spotlight') {
        const room = snapshots.find(s => s.id === data.roomId)?.data();
        if (!room) throw deny();
        const selected=learnersIn(room.state).find(p=>p.id===data.learnerUid)??learnersIn(room.state)[0];
        if (!selected) throw new HttpsError('failed-precondition','Choose a learner’s screen to share.');
        if(room.config.kind==='opinion'&&room.state.phase!=='revealed')throw new HttpsError('failed-precondition','Reveal the positions before sharing this screen.');
        if(['cue','spot','taboo','goFish','ships','secretPicture'].includes(room.config.kind)&&room.state.phase!=='revealed'&&data.confirmPrivate!==true)throw new HttpsError('failed-precondition','Use Share private screen to make this learner’s card visible to the class.');
        // A shared screen reaches every device, so it may not carry a bid, card, role, word or half that is still private.
        const privateStill=pairShareBlocked(room.config,room.state,selected.id);
        if(privateStill)throw new HttpsError('failed-precondition',privateStill);
        const config=projectPictures(configForLearner(room.config,room.state,selected.id),a.context),state=stateForLearner(room.config,room.state,selected.id);
        const spotlight={taskId:data.taskId,qid:data.activityId,text:room.name,at:now,roomId:data.roomId,who:typeof data.learnerUid==='string'?selected.id:null,activity:{config,state,selfId:room.config.kind==='opinion'&&room.config.settings.showNames===false?'':selected.id,classId:data.classId}};
        if(new TextEncoder().encode(JSON.stringify(spotlight)).length>850000)throw new HttpsError('resource-exhausted','This screen is too large to share. Use uploaded pictures or shorter cards.');
        tx.set(a.root.collection('live').doc('state'), {spotlight}, {merge:true});
        return { shown: true };
      }
      if (!['reveal', 'end', 'reset'].includes(data.command?.type)) throw deny();
      const loaded = snapshots.map(snap => ({ id: snap.id, data: snap.data() }));
      await readSealed(tx, a.run, loaded);
      for (const [n, snap] of snapshots.entries()) {
        const room = loaded[n].data;
        if (data.revisions?.[snap.id] !== room.state.seq) throw new HttpsError('aborted', 'A group has updated. Wait for the update, then try again.');
        room.state = transition(room.config, room.state, data.command, { id: a.uid, teacher: true }, now);
        if (new TextEncoder().encode(JSON.stringify(room)).length > 950000) throw new HttpsError('resource-exhausted','This activity can’t hold any more answers. Keep extra details short, or use smaller groups.');
    writeRoom(tx, snap.ref, a.run, snap.id, room, a.context);
      }
      tx.update(a.run, { updatedAt: FieldValue.serverTimestamp() });
      return { updated: snapshots.length };
    });
  }
  if (op === 'playWith') return playWith(db, a, data, now, teacherPlays);
  if (op === 'seat') {
    // The teacher's button for a learner whose partners have gone (LiveActivity.tsx).
    if (!a.teacher || !validId(data.learnerUid)) throw deny();
    return { seated: await withSomebody(db, a, now, data.learnerUid, true) === true };
  }
  if (op === 'join') {
    if (!a.teacher || !validId(data.learnerUid) || (data.roomId !== undefined && !validId(data.roomId))) throw deny();
    await joinRun(db, a, data.learnerUid, data.roomId, now);
    return { joined: true };
  }
  if (op !== 'command' || !validId(data.roomId) || !data.command || typeof data.command.type !== 'string' || !Number.isInteger(data.expectedSeq)) throw new HttpsError('invalid-argument', 'Choose a running activity.');
  return db.runTransaction(async tx => {
    const [meta, snap] = await Promise.all([tx.get(a.run), tx.get(a.run.collection('rooms').doc(data.roomId))]);
    if (!meta.exists || !snap.exists || !(meta.get('roomIds') ?? []).includes(data.roomId)) throw deny();
    const room = snap.data();
    if (!a.teacher && (meta.get('teams') || !room.state.people.some(p => p.id === a.uid))) throw deny(); // nobody but the teacher plays for a team
    await readSealed(tx, a.run, [{ id: data.roomId, data: room }]);
    // A teacher who plays sends their own moves as a player: the rules for players hold, and never the teacher's.
    const plays = a.teacher && data.asPlayer === true;
    if (plays && mateIn(room.state)?.id !== a.uid) throw changed();
    const player = !a.teacher || plays, personal = player && personalCommands.has(data.command.type);
    const actorRevision = room.state.actorRevisions?.[a.uid] ?? 0;
    const hasPersonalEnvelope = data.expectedStartedAt !== undefined || data.expectedActorRevision !== undefined || data.expectedOrder !== undefined;
    const samePersonalRevision = personal && room.state.phase === 'running' && room.state.startedAt !== null
      && data.expectedStartedAt === room.state.startedAt && Number.isInteger(data.expectedActorRevision)
      && data.expectedActorRevision === actorRevision
      && (data.command.type !== 'agree' || Array.isArray(data.expectedOrder) && JSON.stringify(data.expectedOrder) === JSON.stringify(room.state.order));
    // Independent answers may share an older global snapshot. Their own revision
    // still prevents duplicate toggles/writes, and startedAt identifies this run.
    if (personal && hasPersonalEnvelope && !samePersonalRevision) throw changed();
    if (room.state.seq !== data.expectedSeq && !(samePersonalRevision && data.expectedSeq < room.state.seq)) throw changed();
    let command = clone(data.command);
    // A die (1 to 6) or a coin (heads or tails), as the game is set up; the browser never chooses.
    if (command.type === 'roll') command = withRoll(room.config, command, n => randomInt(n));
    if (command.type === 'call' && !command.itemId) {
      const options = room.config.items.filter(i => !room.state.called.includes(i.id));
      if (!options.length) throw new HttpsError('failed-precondition', 'Every item has been called.');
      command.itemId = options[randomInt(options.length)].id;
    }
    try { room.state = transition(room.config, room.state, command, { id: a.uid, teacher: !player }, now); }
    catch (e) { throw new HttpsError('failed-precondition', e.message || 'Try the next step.'); }
    if (personal) room.state.actorRevisions = {...room.state.actorRevisions, [a.uid]: actorRevision + 1};
    if (new TextEncoder().encode(JSON.stringify(room)).length > 950000) throw new HttpsError('resource-exhausted','This activity can’t hold any more answers. Keep extra details short, or use smaller groups.');
    writeRoom(tx, snap.ref, a.run, data.roomId, room, a.context, meta.get('watchers'));
    // A new turn order is the order of the teams from now on, here and in the next team game.
    const order = meta.get('teams') && command.type === 'turnOrder' ? room.state.people.map(p => ({ id: p.id, name: p.name })) : null;
    if (order) keepTeams(tx, a, data, order);
    tx.update(a.run, { ...(order ? { teams: order } : {}), updatedAt: FieldValue.serverTimestamp() });
    return { seq: room.state.seq };
  });
}
