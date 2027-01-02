import { fixedText } from './cached-text.js';
import { monthCap } from './month-budget.js';
import { createHash, randomUUID } from 'node:crypto';
import { HttpsError } from 'firebase-functions/v2/https';
import { Timestamp } from 'firebase-admin/firestore';
import { checkActivities, nativeTask } from './activities.js';
import { CHANGE_LAST, onePassContract, wholeTime, writeInOnePass } from './one-pass.js';
import { LEVELS, TASK_AIMS, kindsIn } from './task-kinds.js';
import { MOST_MADE } from './task-scope.js';
import { editableTaskFields, editInstructions, editSchema, applyTaskTextEdits } from './task-edit.js';
import { taskQuestions, checkedKey, hasAnswer, keyInstructions } from './task-keys.js';
import { mergeKey, splitKey } from './import-question-core.js';
import { generate } from './provider.js';
import { generateChecked } from './recovery.js';
import { usageContext, chargeFeature } from './feature-usage.js';
import { hasAi } from './access.js';
import { checkModel, reserveBudget, settleBudget, RESERVATION_PER_CALL } from './budget.js';
import { encodeGenerationResult, readGenerationResult } from './storage.js';
import { GenerationError, outputValidationUsage, outputValidationDiagnostic } from './errors.js';
import { markCostFailure } from '../costs/context.js';
import { showTaskWork } from './live-tasks.js';
import { draftOf, HELP_MODES, taskHelp } from './task-help.js';
import { nearTasks, WITHOUT_MEDIA } from './task-place.js';
import { stoppedFailure, wasStopped } from './stop-job.js';

const validId = value => typeof value === 'string' && /^[\w-]{1,100}$/.test(value);
const fail = message => { throw new HttpsError('failed-precondition', message); };
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const object = properties => ({ type: 'object', additionalProperties: false, properties, required: Object.keys(properties) });
const text = { type: 'string', maxLength: 2500 };
const answerSchema = object({ entries: { type: 'array', maxItems: 100, items: object({ taskId: text, questionId: text, answerJson: { type: 'string', maxLength: 18000 }, reason: text }) }, issues: { type: 'array', maxItems: 30, items: text } });
const sourceRows = (docs, noteDocs = []) => docs.filter(doc => doc.get('kind') === 'task').map(doc => {
  const row = doc.data(), separated = splitKey(row.content ?? { type: 'doc', content: [{ type: 'paragraph' }] });
  return { id: doc.id, title: row.title ?? '', instructions: row.instructions ?? '', content: separated.content, key: separated.key, notes: noteDocs.find(note => note.id === doc.id)?.get('text') ?? '', order: row.order ?? 0 };
});
const scopeFor = (mode, rows, taskId) => mode === 'next' || mode === 'answers' && !taskId ? rows : rows.filter(row => row.id === taskId);
const sourceHash = rows => hash(rows);

export function fileTaskDraftResult(mode, value, scope, minutes, helping = null) {
  if (helping) return helping.result(value);
  if (mode === 'edit') {
    const edited = applyTaskTextEdits(scope[0], value);
    return { title: edited.title, instructions: edited.instructions, content: edited.content, key: edited.key, notes: edited.notes, summary: value.summary };
  }
  if (mode === 'answers') {
    const missing = new Map(scope.flatMap(row => [...taskQuestions(row.content)].filter(([questionId, node]) =>
      ['gap', 'choice', 'mcq', 'match', 'dropgap', 'order', 'writing', 'pq'].includes(node.type) && !hasAnswer(row.key[questionId]))
      .map(([questionId, node]) => [row.id + ':' + questionId, { row, node, questionId }])));
    const seen = new Set(), entries = [];
    for (const entry of value.entries) {
      const token = entry.taskId + ':' + entry.questionId, target = missing.get(token);
      if (!target || seen.has(token)) throw Error('Only missing answers in the selected lesson may be filled.');
      seen.add(token);
      entries.push({ taskId: entry.taskId, questionId: entry.questionId, key: checkedKey(target.node, JSON.parse(entry.answerJson)), reason: entry.reason });
    }
    return { entries, issues: value.issues };
  }
  if (!value.tasks?.length || value.tasks.length > MOST_MADE || mode === 'differentiate' && value.tasks.length !== 1) throw Error('Choose a smaller number of tasks.');
  checkActivities(value, minutes ? { stages: [{ id: 'tool', minutes }] } : wholeTime(value), false, true);
  if (value.tasks.some(task => task.mediaPlan.length)) throw Error('This draft needs media; use a Class lesson for media generation.');
  if (value.tasks.some(task => task.minutes < 1 || task.minutes > 60)) throw Error('Choose a duration between 1 and 60 minutes.');
  const [first, ...more] = value.tasks.map(activity => {
    const native = nativeTask(activity, 0);
    return { title: activity.title, instructions: activity.subTasks.length ? '' : activity.instructions, content: native.content, key: native.key, notes: native.notes };
  });
  return { ...first, ...(more.length ? { more } : {}) };
}
/** Every task of a draft. The first is the draft itself, which is all there was when a draft was always one task. */
const draftTasks = ({ more, ...first }) => [first, ...(more ?? [])];
// The ones that go in the lesson: all, but for those the teacher left out (their places in the draft).
const keptTasks = (result, leaveOut) => draftTasks(result).filter((_, i) => !Array.isArray(leaveOut) || !leaveOut.includes(i));

const FILE_LESSON = '\nLESSON FILE: This lesson is a file of the teacher’s own, with no class, learners or results. Never claim to know any. Everything in it is text and questions the teacher can edit.';
// The same contract as a class lesson, without pictures and recordings, and without the kinds that need a class.
const FOR_A_FILE = { media: false, games: false };
export function fileTaskCreationContract(minutes = null, options = {}) {
  const { schema, instructions, kinds, full } = onePassContract({ ...FOR_A_FILE, minutes, ...options });
  return { schema, instructions: instructions + FILE_LESSON, kinds, full };
}

// Each provider call is capped after any reservation work. Keep observed usage
// even when a reply arrives too late to be safely reviewed and accepted.
export async function generateFileTaskWithinDeadline({ generate, args, deadline, usages, diagnostics, now = Date.now }) {
  const remaining = deadline - now();
  if (remaining < 1000) throw new GenerationError('timeout');
  let reply;
  try { reply = await generate({ ...args, timeoutMs: Math.min(args.timeoutMs ?? 180000, remaining) }); } catch (error) {
    // A rejected complete response may still have verified billable usage. Read
    // only the branded error's private, validated metadata, never arbitrary fields.
    const usage = outputValidationUsage(error), diagnostic = outputValidationDiagnostic(error);
    if (usage) usages.push(usage);
    if (diagnostic && diagnostics) diagnostics.push(diagnostic);
    throw error;
  }
  usages.push(reply.usage);
  if (now() >= deadline) throw new GenerationError('timeout');
  return reply;
}

export async function checkFileTaskStructure({ generate, args, mode, scope, minutes, reserve, deadline, helping = null }) {
  const structuralDeadline = deadline;
  const remaining = structuralDeadline - Date.now();
  if (remaining < 1000) throw new GenerationError('timeout');
  const checked = await generateChecked({ generate, args: { ...args, timeoutMs: Math.min(args.timeoutMs ?? 180000, remaining) },
    deadline: structuralDeadline, repairTimeoutMs: 180000, decode: value => value,
    check: value => fileTaskDraftResult(mode, value, scope, minutes, helping), reserveRepair: reserve });
  if (Date.now() >= structuralDeadline) throw new GenerationError('timeout');
  return checked;
}

// Reconstruct known errors from the fixed allowlist; never return exception text,
// provider bodies, prompts, credentials or generated content to the browser.
export function fileTaskFailure(error) {
  const safe = new GenerationError(error instanceof GenerationError ? error.reason : 'unknown');
  const message = safe.reason === 'editorial'
    ? 'The draft wasn’t complete, so we didn’t use it. Your lesson hasn’t changed. Make a new draft.'
    : safe.reason === 'unknown'
      ? 'We couldn’t finish this draft. Your lesson hasn’t changed. Try again.'
      : safe.message + ' Your lesson hasn’t changed.';
  return { failureCode: safe.reason, error: message + ` [${safe.reason}]` };
}

// Bind a request ID to its intended operation without retaining the private brief.
export function fileTaskRequestFingerprint(data) {
  return hash({ action: 'fileTaskAiDraft', fileId: data.fileId, mode: data.mode,
    taskId: data.mode === 'next' ? '' : data.taskId ?? '', direction: data.direction,
    minutes: data.minutes ?? null, ...Object.fromEntries(['howMany', 'taskFor', 'level', 'basedOn', 'leave', 'grouping'].filter(name => data[name] != null).map(name => [name, data[name]])),
    ...(data.inPlace === true ? { at: data.taskId ?? '' } : {}),
    variantLabel: data.mode === 'differentiate' ? (data.variantLabel === 'Stretch' ? 'Stretch' : 'Supported') : null });
}

export function existingFileTaskReply(record, { fileId, fingerprint, executionToken, requestId }) {
  if (record.action !== 'fileTaskAiDraft' || record.fileId !== fileId || record.fingerprint !== fingerprint)
    fail('Your brief has changed, so start a new draft. You can still go back to the original draft.');
  // A lost commit acknowledgement can rerun this invocation's reservation
  // callback. Continue its own job without charging twice or stranding it.
  if (record.status === 'running' && typeof executionToken === 'string' && executionToken && record.executionToken === executionToken) return null;
  if (record.status === 'completed') return { status: 'completed', result: readGenerationResult(record), requestId };
  if (record.status === 'running') return { status: 'running', requestId };
  if (record.status === 'failed') return { status: 'failed', error: record.error ?? '', failureCode: record.failureCode ?? '' };
  fail('We couldn’t find this draft. Start a new one.');
}

export function fileTaskHasExpired(record, now = Date.now()) {
  if (record?.status !== 'running') return false;
  let createdAt;
  try { createdAt = record.createdAt?.toMillis?.(); } catch { /* Invalid legacy dates do not imply expiry. */ }
  const expiresAt = Number.isSafeInteger(record.executionExpiresAtMs) && record.executionExpiresAtMs > 0
    ? record.executionExpiresAtMs : Number.isSafeInteger(createdAt) && createdAt > 0 ? createdAt + 1020000 : null;
  return expiresAt !== null && now >= expiresAt;
}

function expireFileTask(tx, job, record) {
  const patch = { status: 'failed', ...fileTaskFailure(new GenerationError('timeout')),
    expiredAt: Timestamp.now(), reservationReleased: false, retainedReservationMicroUsd: record.reserved ?? 0 };
  tx.update(job, patch);
  return { ...record, ...patch };
}

export function fileTaskFailureSettlement(record, balance, usages) {
  if (record.reservationReleased === true || record.lateUsageSettled === true) return null;
  const reserved = record.reserved ?? 0;
  const knownReserved = record.expiredAt ? Math.min(reserved, usages.length * RESERVATION_PER_CALL) : reserved;
  const settled = settleBudget(balance, knownReserved, usages);
  const retained = reserved - knownReserved;
  return { balance: settled.balance, reservationReleased: retained === 0,
    ...(record.expiredAt ? { retainedReservationMicroUsd: retained, lateUsageSettled: true } : {}) };
}

// A Lesson file has public task rows rather than the Class lesson's private key
// subcollections. Keep its drafts and apply transaction separate from Class tools.
export async function fileTaskTools(req, { db, uid, apiKey, model, enabled, generateFn = generate }) {
  const d = req.data ?? {};
  // Slow creation models have fifteen minutes; editing and keys retain eight.
  // The callable has a further minute to finish settlement before its limit.
  const startedAt = Date.now(), deadline = startedAt + (['next', 'differentiate'].includes(d.mode) ? 900000 : 480000), executionToken = randomUUID();
  if (!validId(d.fileId)) fail('Open a Lesson file first.');
  const file = db.doc(`sharedDocs/${d.fileId}`), saved = await file.get();
  if (!saved.exists || saved.get('kind') !== 'lesson' || saved.get('owner') !== uid || saved.get('deletedAt'))
    throw new HttpsError('permission-denied', 'You need to own this Lesson file to use its AI tools.');
  const isDraft = d.action === 'fileTaskAiDraft';
  if (!isDraft && !['fileTaskAiStatus', 'fileTaskAiApply'].includes(d.action)) fail('Choose a Lesson AI action.');
  if (!validId(d.requestId)) fail('Choose a draft.');
  const job = db.doc(`aiPrivate/${uid}/jobs/${d.requestId}`);
  if (!isDraft) {
    let record = (await job.get()).data();
    if (!record || record.action !== 'fileTaskAiDraft' || record.fileId !== d.fileId) fail('We couldn’t find this draft. Start a new one.');
    if (fileTaskHasExpired(record)) record = await db.runTransaction(async tx => {
      const current = (await tx.get(job)).data();
      if (!current || current.action !== 'fileTaskAiDraft' || current.fileId !== d.fileId) fail('We couldn’t find this draft. Start a new one.');
      return fileTaskHasExpired(current) ? expireFileTask(tx, job, current) : current;
    });
    if (record.status !== 'completed') return { status: record.status, error: record.error ?? '', failureCode: record.failureCode ?? '' };
    const result = readGenerationResult(record);
    if (d.action === 'fileTaskAiStatus') return { status: 'completed', result };
    // These are put in by the page, as a change of the teacher's own (src/ai/inPlace).
    if (record.inPlace) fail('Keep this change from the task it was made for.');
    if (record.appliedTaskId) return { applied: true, taskId: record.appliedTaskId, taskIds: record.appliedTaskIds ?? [record.appliedTaskId] };
    if (['next', 'differentiate'].includes(record.mode) && record.completionChecked !== true)
      fail('We couldn’t check that this older draft is complete. Make a new draft before you add it to your lesson.');
    if (record.mode === 'next' && !keptTasks(result, d.leaveOut).length) fail('Keep at least one task.');
    const target = file.collection('tasks').doc('ai_' + d.requestId);
    let appliedId = '', appliedIds = null;
    await db.runTransaction(async tx => {
      const [now, liveJob, query, noteQuery] = await Promise.all([tx.get(file), tx.get(job), tx.get(file.collection('tasks').orderBy('order')), tx.get(file.collection('taskNotes'))]);
      if (!now.exists || now.get('owner') !== uid || now.get('kind') !== 'lesson' || now.get('deletedAt')) fail('You no longer own this Lesson file.');
      if (liveJob.get('appliedTaskId')) { appliedId = liveJob.get('appliedTaskId'); appliedIds = liveJob.get('appliedTaskIds') ?? null; return; }
      const current = scopeFor(record.mode, sourceRows(query.docs, noteQuery.docs), record.taskId);
      if (sourceHash(current) !== record.sourceHash) fail('This lesson changed while we were making the draft. Make a new draft.');
      if (record.mode === 'answers') {
        const grouped = new Map();
        for (const entry of result.entries) grouped.set(entry.taskId, { ...(grouped.get(entry.taskId) ?? {}), [entry.questionId]: entry.key });
        for (const row of current) if (grouped.has(row.id)) tx.update(file.collection('tasks').doc(row.id), { content: mergeKey(row.content, { ...row.key, ...grouped.get(row.id) }) });
        appliedId = current[0]?.id ?? 'lesson';
      } else if (record.mode === 'edit') {
        const row = current[0];
        tx.update(file.collection('tasks').doc(row.id), { title: result.title, instructions: result.instructions, content: mergeKey(result.content, result.key),
          // The formatted instruction and notes stay while their words do; new words come without the old ones beside them.
          ...(result.instructions === row.instructions ? {} : { instrDoc: null }) });
        if (result.notes !== row.notes) tx.set(file.collection('taskNotes').doc(row.id), { text: result.notes });
        appliedId = row.id;
      } else {
        // Several tasks go in together, one after the other.
        const drafts = keptTasks(result, d.leaveOut), first = (query.docs.at(-1)?.get('order') ?? -1) + 1, made = drafts.map((_, i) => i ? file.collection('tasks').doc(`${target.id}_${i}`) : target);
        drafts.forEach((draft, i) => {
          tx.create(made[i], { kind: 'task', order: first + i, title: record.mode === 'differentiate' ? `${record.variantLabel} · ${current[0].title}` : draft.title, instructions: draft.instructions, content: mergeKey(draft.content, draft.key), interactionBy: 'open', createdAt: Timestamp.now() });
          tx.set(file.collection('taskNotes').doc(made[i].id), { text: draft.notes });
        });
        appliedId = target.id; appliedIds = made.map(ref => ref.id);
      }
      tx.update(job, { appliedTaskId: appliedId, ...(appliedIds ? { appliedTaskIds: appliedIds } : {}), appliedAt: Timestamp.now() });
    });
    return { applied: true, taskId: appliedId, taskIds: appliedIds ?? [appliedId] };
  }
  if (enabled !== 'true') fail('You can’t use the lesson assistant with this account yet.');
  const [pilot, account] = await Promise.all([db.doc(`aiPilot/${uid}`).get(), db.doc(`accounts/${uid}`).get()]);
  if (!hasAi(pilot.data(), account.data())) fail('You can’t use the lesson assistant with this account yet.');
  const help = HELP_MODES.includes(d.mode);
  if (!['next', 'edit', 'differentiate', 'answers', ...HELP_MODES].includes(d.mode)) fail('Choose an AI task action.');
  if (typeof d.direction !== 'string' || d.direction.length > 2500) fail('Use a direction up to 2,500 characters.');
  if (d.mode === 'edit' && !d.direction.trim()) fail('Describe the changes you want beside the Generate button.');
  const [taskQuery, noteQuery] = await Promise.all([file.collection('tasks').orderBy('order').get(), file.collection('taskNotes').get()]);
  const all = sourceRows(taskQuery.docs, noteQuery.docs);
  let selected = all.find(row => row.id === d.taskId), before = null;
  // A draft the teacher has in front of them and wants changed: read from the job that made it, never from the page.
  if (d.basedOn !== undefined) {
    // A task made in the window has no task it belongs to, and one made or changed in the lesson does.
    const last = validId(d.basedOn) && (selected || d.mode === 'next') ? (await db.doc(`aiPrivate/${uid}/jobs/${d.basedOn}`).get()).data() : null;
    if (last?.action !== 'fileTaskAiDraft' || last.status !== 'completed' || last.fileId !== d.fileId || last.at !== (d.taskId ?? '') || d.mode !== 'edit' && last.mode !== d.mode) fail('We couldn’t find this draft. Start a new one.');
    before = readGenerationResult(last);
    if (d.mode === 'edit') { selected = draftOf(selected, before, d.leave); if (!selected) fail('We couldn’t find this draft. Start a new one.'); }
  }
  // Made in the empty task the teacher is in: only the tasks around it are read.
  const inPlace = d.inPlace === true && d.mode === 'next';
  const scope = inPlace ? nearTasks(all, d.taskId) : before && d.mode === 'edit' ? [selected] : scopeFor(d.mode, all, d.taskId);
  const helping = help && selected ? taskHelp(d.mode, selected, { prefix: 'h' + d.requestId.replace(/\W/g, '').slice(-10) }) : null;
  if (d.mode !== 'next' && !scope.length) fail('Select a task first.');
  if (d.minutes != null && (!Number.isInteger(d.minutes) || d.minutes < 1 || d.minutes > 60)) fail('Choose a duration between 1 and 60 minutes.');
  const minutes = d.minutes ?? null, makes = ['next', 'differentiate'].includes(d.mode);
  if (d.howMany != null && (!Number.isInteger(d.howMany) || d.howMany < 1 || d.howMany > MOST_MADE)) fail(`Choose up to ${MOST_MADE} tasks.`);
  if (d.taskFor != null && !TASK_AIMS.includes(d.taskFor) || d.level != null && !LEVELS.includes(d.level)) fail('Choose what the task is for and its level.');
  if (d.grouping != null && (typeof d.grouping !== 'string' || d.grouping.length > 100)) fail('Start a new request.');
  const howMany = d.mode === 'next' && !inPlace ? d.howMany ?? null : 1;
  const context = await usageContext(db, req.auth); checkModel(model);
  const month = new Date().toISOString().slice(0, 7), budget = db.doc(`${context.isAdmin ? 'aiAdminBudgets' : 'aiBudgets'}/${month}`);
  const fingerprint = fileTaskRequestFingerprint(d);
  const existingReply = await db.runTransaction(async tx => {
    const [existing, balance] = await Promise.all([tx.get(job), tx.get(budget)]);
    if (existing.exists) {
      const binding = { fileId: d.fileId, fingerprint, executionToken, requestId: d.requestId };
      const record = existing.data();
      const reply = existingFileTaskReply(record, binding); // Check binding before any write.
      if (fileTaskHasExpired(record)) return existingFileTaskReply(expireFileTask(tx, job, record), binding);
      return reply;
    }
    const reserved = reserveBudget(balance.get('committedMicroUsd') ?? 0, 1, context.isAdmin, await monthCap(tx, db, context));
    await chargeFeature(tx, db, context, 'lessonActivities', { job: d.mode === 'edit' || help ? 'taskEdit' : d.mode === 'answers' ? 'taskAnswers' : 'taskMake', ...(makes ? { size: (howMany ?? 1) - 1 } : {}) });
    tx.set(budget, { committedMicroUsd: reserved.balance, month }, { merge: true });
    tx.create(job, { action: 'fileTaskAiDraft', fingerprint, executionToken, executionDeadlineMs: deadline, executionExpiresAtMs: startedAt + 1020000, fileId: d.fileId, mode: d.mode, taskId: selected?.id ?? '', at: d.taskId ?? '', ...(help || inPlace || before && d.mode === 'edit' ? { inPlace: true } : {}), variantLabel: d.variantLabel === 'Stretch' ? 'Stretch' : 'Supported', sourceHash: sourceHash(scope), status: 'running', reserved: reserved.reserved, createdAt: Timestamp.now() });
    return null;
  });
  if (existingReply) return existingReply;
  const usages = [], diagnostics = [];
  let unsure = 0;
  const trackedGenerate = args => generateFileTaskWithinDeadline({ generate: generateFn, args, deadline, usages, diagnostics });
  const reserve = async () => db.runTransaction(async tx => {
    const [b, j] = await Promise.all([tx.get(budget), tx.get(job)]);
    if (j.get('status') !== 'running' || j.get('executionToken') !== executionToken || Date.now() >= deadline) throw new GenerationError('timeout');
    const reservation = reserveBudget(b.get('committedMicroUsd') ?? 0, 1, context.isAdmin, await monthCap(tx, db, context));
    tx.update(budget, { committedMicroUsd: reservation.balance }); tx.update(job, { reserved: j.get('reserved') + reservation.reserved });
  });
  try {
    let schema, name, instructions;
    if (helping) ({ schema, name, instructions } = helping);
    else if (d.mode === 'edit') { schema = editSchema; name = 'task_edit'; instructions = editInstructions; }
    else if (d.mode === 'answers') { schema = answerSchema; name = 'task_keys'; instructions = keyInstructions; }
    else {
      ({ schema, instructions } = fileTaskCreationContract(minutes, { howMany, version: d.mode === 'differentiate', direction: d.direction, aim: d.taskFor ?? '', level: d.level ?? '', near: selected && d.mode === 'differentiate' ? kindsIn(selected.content) : [] })); name = 'activities';
      if (inPlace) instructions += WITHOUT_MEDIA;
      if (before) instructions += CHANGE_LAST;
    }
    const input = helping ? { lessonTitle: saved.get('title') ?? 'Lesson', task: { title: selected.title, instructions: selected.instructions, content: selected.content, ...(d.mode === 'check' ? { key: selected.key } : {}) }, teacherDirection: d.direction, mode: d.mode, ...helping.input } : { lessonTitle: saved.get('title') ?? 'Lesson', sourceTasks: scope, selectedTask: inPlace ? null : selected ?? null, teacherDirection: d.grouping ? `${d.direction}\nGrouping: ${d.grouping}`.trim() : d.direction, mode: d.mode, minutes, ...(makes ? { howMany, level: d.level ?? '', taskFor: d.taskFor ?? '' } : {}), isFirstActivity: inPlace ? !scope.length : all.length === 0, editableFields: d.mode === 'edit' ? editableTaskFields(selected) : [], missingAnswers: d.mode === 'answers' ? scope.flatMap(row => [...taskQuestions(row.content)].filter(([id, node]) => !hasAnswer(row.key[id])).map(([id, node]) => ({ taskId: row.id, questionId: id, type: node.type, attrs: node.attrs }))) : [] };
    if (before && d.mode !== 'edit') input.previousDraft = before.help?.draft ?? before.entries ?? draftTasks(before);
    if (Buffer.byteLength(JSON.stringify(input)) > 48000) throw new GenerationError('input_limit');
    const args = { apiKey, model, schema, name, input, instructions, timeoutMs: makes ? 600000 : 180000 };
    showTaskWork({ name, mode: d.mode, scope, tasks: all, first: !all.length, level: d.level ?? '', view: helping?.view });
    let value, left = 0;
    if (makes) ({ value, left, unsure } = await writeInOnePass({ generate: trackedGenerate, args, reserve, deadline, contract: { ...FOR_A_FILE, minutes } }));
    else ({ value } = await checkFileTaskStructure({ generate: trackedGenerate, args, mode: d.mode, scope, minutes, reserve, deadline, helping }));
    const result = { ...fileTaskDraftResult(d.mode, value, scope, minutes, helping), ...(left ? { leftOut: left } : {}) };
    await db.runTransaction(async tx => {
      const [b, j] = await Promise.all([tx.get(budget), tx.get(job)]);
      if (j.get('status') === 'completed' && j.get('executionToken') === executionToken && j.get('reservationReleased') === true) return;
      if (j.get('status') !== 'running' || j.get('executionToken') !== executionToken || Date.now() >= deadline) throw new GenerationError('timeout');
      const settled = settleBudget(b.get('committedMicroUsd') ?? 0, j.get('reserved') - unsure * RESERVATION_PER_CALL, usages);
      tx.update(budget, { committedMicroUsd: settled.balance });
      tx.update(job, { status: 'completed', reservationReleased: true, completionChecked: makes, ...encodeGenerationResult(result), ...(diagnostics.length ? { validationDiagnostic: diagnostics.at(-1) } : {}), completedAt: Timestamp.now() });
    });
    return { status: 'completed', result, requestId: d.requestId };
  } catch (error) {
    const failure = fileTaskFailure(error);
    const recovered = await db.runTransaction(async tx => {
      const [b, j] = await Promise.all([tx.get(budget), tx.get(job)]);
      if (j.get('executionToken') !== executionToken) return null;
      // The completed write may have committed even if its acknowledgement was
      // lost. Return that saved result and keep its cost generation successful.
      if (j.get('status') === 'completed') return { status: 'completed', result: readGenerationResult(j.data()), requestId: d.requestId };
      const stopped = wasStopped(j.data());
      const settlement = fileTaskFailureSettlement(j.data(), b.get('committedMicroUsd') ?? 0, usages);
      if (!settlement) return stopped ? { status: 'failed', ...stoppedFailure } : null;
      const { balance, ...reservationState } = settlement;
      tx.update(budget, { committedMicroUsd: balance });
      tx.update(job, { status: 'failed', ...(stopped ? stoppedFailure : failure), ...(diagnostics.length ? { validationDiagnostic: diagnostics.at(-1) } : {}), ...reservationState });
      return stopped ? { status: 'failed', ...stoppedFailure } : null;
    });
    if (recovered) { if (recovered.status === 'failed') markCostFailure(); return recovered; }
    // A failed draft is a normal callable response, but a failed AI generation.
    markCostFailure();
    return { status: 'failed', ...failure };
  }
}
// Our own words, that the provider may keep for a while (cached-text.js).
fixedText(FILE_LESSON);
