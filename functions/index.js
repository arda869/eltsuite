export { deleteAccount, finishAccountDeletion, retryAccountDeletions } from './accounts/index.js';
export { teacherNameChanged } from './accounts/name-follows.js';
export { sendUnreadMessageSummaries } from './notifications/digest.js';
export { sendPendingInvitations } from './notifications/invitations.js';
export { emailMaterial } from './notifications/material-email.js';
export { sessionInvitations, sessionChanged, tidyInvitedPeople } from './notifications/session-invitations.js';
export { visitorDoor, answerVisitor } from './learning/visitors.js';
export { deleteLearnerIdentity } from './learners/delete.js';
export { renameLearner, moveLearner } from './learners/change.js';
export { giveLearnerPin } from './learners/new-pin.js';
export { deleteClass } from './learners/class.js';
export { learningClass } from './learning/learning.js';
export { organisationTeacher, organisationLeaver } from './orgs/index.js';
export { reportProblem, answerProblem } from './problems/index.js';
export { emailStudio, ownEmails, emailNewsStop, sendOwnEmails } from './emails/index.js';
export { lessonDeleted, deletedLesson } from './learning/lesson-gone.js';
export { coverTeacher, coverDays, coverAccountChanged, coverClassChanged } from './learning/cover-endpoints.js';
export { askAnswered } from './learning/ask.js';
export { dueDateMoved } from './learning/due-moved.js';
export { lessonOpenedOrClosed } from './learning/lesson-closed.js';
export { classroomGameDraft } from './games/index.js';
export { communicativeActivity } from './communicative/index.js';
export { quizShow } from './quiz/index.js';
export { observeLearnerResponses } from './learning/observations.js';
export { checkSubTask } from './learning/check-subtask.js';
export { submitAnonymousSurvey } from './learning/survey.js';
export { deleteConversation } from './messaging/delete.js';
export { openClassChats, classChatFollows, classChatPeople, classChatsFollowOrg } from './messaging/class-chat.js';
export { startChat } from './messaging/start.js';
export { voiceNoteWritten, voiceNoteWords } from './messaging/voice-notes.js';
export { cantoneseFill, cantoneseReplies, cantoneseSpeak, cantoneseHear, cantoneseVoices, cantoneseSheet } from './cantonese/index.js';
export { learnerDiscussionTimeline } from './learning/discussion-timeline.js';
export { assessTask, manageExam, resubmitCorrection } from './learning/assessment.js';
export { givePdfToClass } from './learning/give-pdf.js';
export { classFiles } from './learning/class-files.js';
export { answerKeyChanged } from './learning/remark.js';
export { examMarksApart, examNotesApart } from './learning/exam-given-triggers.js';
export { claimLiveClass, classTeachingAccessChanged } from './learning/class-access.js';
export { sharedDocumentAccessChanged, inlineDocumentAccessChanged, sharedClassMemberAccessChanged, sharedClassGroupsChanged } from './collab/access.js';
export { saveSuggestions } from './collab/suggest.js';
export { deletedComment } from './collab/deleted.js';
export { openClassNotebook, notebookLessonChanged, notebookTopicChanged } from './collab/notebook.js';
export { resolveLearnerSignIn } from './learning/join.js';
export { mediaScriptAccess, issueMediaScriptQr, clearMediaScriptSessions } from './media/script-access.js';
export { makeLessonCode, lessonCode, clearLessonCodes } from './media/lesson-code.js';
export { phonePictures, tidyPhonePictures } from './media/phone-pictures.js';
export { minigameLink, minigamePlay, tidyMinigames } from './minigames/index.js';
export { surveyDesk, surveyDoor, tidySurveys } from './surveys/index.js';
export { surveyThemes } from './surveys/themes.js';
export { surveyTranslate } from './surveys/translate.js';
export { surveyAnswersNow, translateSurveyAnswers } from './surveys/said-job.js';
export { mediaPage, recordingBinned } from './media/public-media.js';
export { requestInvitation } from './accounts/invitations.js';
export { requestAccountEmail, deliverAccountEmail, retryAccountEmails, cleanAccountEmailJobs } from './accounts/auth-email.js';
export { startCallRoom, endCallRoom } from './learning/call-rooms.js';
export { ownCall } from './calls/index.js';
export { adminVideoUse, teacherVideoUse } from './calls/use.js';
export { lessonRecording } from './learning/recordings.js';
export { buildLearningReport, reportEndedLesson, reportInactiveLessons } from './learning/reports.js';
// The one piece of ELT Suite that runs on a server: a super admin signs in as a teacher or a
// learner, to see ELT Suite exactly as they do. Only super admins (the owner, or someone in
// superAdmins/{email} with a verified email, as in firestore.rules) can ask; every use is written
// to proxyLog. The pass is a Firebase custom token, good for one sign-in within an hour.
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { sendDevices } from './push-delivery.js';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { groupName } from './messaging/group-name.js';
import { isClassChat } from './messaging/class-rules.js';
import { saidIn } from './messaging/preview.js';
import { laterJob } from './messaging/later-job.js';
import { whoBlocked } from './safety/pairs.js';
import { coverLine } from './learning/cover-rules.js';

initializeApp();
export { appliedLinguistics, appliedLinguisticsAnalysis } from './linguistics/index.js';
export { paperInstruction } from './ai/paper-instruction.js';
export { taskInteraction } from './ai/interaction.js';
export { taskSuggestions } from './ai/suggest.js';
export { typingSuggestion } from './ai/typing.js';
export { askSchwa } from './schwa/index.js';
export { answerError, reportError } from './errors/index.js';
export { flashcardDrafts } from './ai/flashcards.js';
export { lessonPlanDraft } from './ai/lesson-plan.js';
export { teachingDefinition } from './definitions/index.js';
export { prepareLessonMedia } from './ai/media-worker.js';
export { lessonAssistant } from './ai/assistant.js';
export { adminAiRoutingLab } from './ai/routing-lab.js';
export { adminStockKeys } from './stock/keys.js';
export { stockSearch, stockCopy } from './stock/search.js';
export { adminPayments } from './payments/admin.js';
export { teacherPayments } from './payments/teacher.js';
export { paddleWebhook } from './payments/webhook.js';
export { suiteScriptReference, indexSuiteScriptArchive, indexSuiteScriptSharedDoc } from './suitescript/references.js';
export { recordingDialogue } from './speech/dialogue.js';
export { recordResourceHubMetric, recordResourceHubSearch } from './resource-hub/metrics.js';
export { resourceLessonLive } from './resource-hub/live.js';
export { lessonSession, tidyLessonSessions } from './resource-hub/session-endpoints.js';
export { recordingLyrics, recordingSong, recordingSongResult, recordingSongLesson } from './songs/index.js';
export { recordingSpeech, recordingTranscript, recordingVoiceOptions } from './speech/index.js';
export { spokenWords } from './speech/spoken-words-call.js';
export { briefImage } from './ai/brief-image.js';
export { speakingTask, closeSpeakingAtDeadline } from './speaking/index.js';
export { pronunciationSuggest, pronunciationTry } from './pronunciation/index.js';
export { writingFeedback } from './writing/index.js';
export { answerReport, blockPerson, messageWords, reportReaders, sendReport, whyNotSent, wordsNotAllowed } from './safety/index.js';
export { setSharedDocumentLink, openSharedDocumentLink, organisationDocumentLinksChanged } from './collab/link.js';
export { openSharedLesson } from './learning/shared-lesson.js';
const OWNER = 'ardanurioglu@gmail.com';

async function isSuper(token) {
  const email = String(token?.email ?? '').toLowerCase();
  if (!email) return false;
  if (email === OWNER) return true;
  if (token.email_verified !== true) return false;
  return (await getFirestore().doc(`superAdmins/${email}`).get()).exists;
}

export const signInAs = onCall({ region: 'us-central1', maxInstances: 2 }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  if (!(await isSuper(req.auth.token))) throw new HttpsError('permission-denied', 'Only super admins can do this.');
  const uid = typeof req.data?.uid === 'string' ? req.data.uid : '';
  if (!uid || uid === req.auth.uid) throw new HttpsError('invalid-argument', 'Choose someone else.');
  let user;
  try {
    user = await getAuth().getUser(uid);
  } catch {
    throw new HttpsError('not-found', 'There is no account like that.');
  }
  // Not into another super admin: they can sign in themselves.
  if (await isSuper({ email: user.email, email_verified: user.emailVerified })) throw new HttpsError('permission-denied', 'You can’t sign in as another super admin.');
  await getFirestore().collection('proxyLog').add({ by: req.auth.uid, byEmail: req.auth.token.email ?? '', uid, email: user.email ?? '', at: FieldValue.serverTimestamp() });
  let token;
  try {
    token = await getAuth().createCustomToken(uid, { proxyBy: req.auth.uid });
  } catch (e) {
    // Usually the server's account can't sign passes yet (it needs the Service Account Token Creator role).
    console.error('createCustomToken failed', e);
    throw new HttpsError('failed-precondition', `The server couldn’t make a sign-in pass: ${e?.message ?? e}`);
  }
  return { token, name: user.displayName || user.email || 'this person' };
});

// New messages reach phones and computers within seconds. When a chat gets a new message,
// each member who didn't send it and hasn't read it yet gets one notification for that chat.
// scripts/push.mjs still runs every 15 minutes as a back-up: `pushed` stops it sending twice.
// A real notification part, so the phone shows it itself even when ELT Suite is closed.
// (iPhones don't reliably wake the app to draw data-only messages.)
// Only recipients whose registered devices were accepted by FCM are acknowledged.
async function sendTo(keys, data, ttl) {
  const db = getFirestore();
  const complete = new Set();
  for (let i = 0; i < keys.length; i += 30) {
    const batch = keys.slice(i, i + 30);
    const snap = await db.collection('pushTokens').where('key', 'in', batch).get();
    for (const key of batch) {
      const devices = snap.docs.filter(t => t.get('key') === key).map(t => ({ ...t.data(), id: t.id }));
      const result = await sendDevices(devices, data, ttl, {
        send: message => getMessaging().send(message),
        remove: id => db.collection('pushTokens').doc(id).delete(),
      });
      if (result.complete) complete.add(key);
    }
  }
  return complete;
}

const callBody = (kind, name) => `${name || 'Someone'} is calling you${kind === 'video' ? ' (video)' : ''}. Tap to answer.`;

export const pushNewMessage = onDocumentUpdated({ document: 'chats/{chatId}', region: 'us-central1', maxInstances: 5 }, async (event) => {
  const before = event.data?.before.data();
  const d = event.data?.after.data();
  // A call just started in this chat: everyone else in it gets an incoming call notification.
  const call = d?.call;
  if (call?.at && !call.ended && before?.call?.at !== call.at && Date.now() - call.at < 60e3) {
    const all = (d.members ?? []).filter((k) => k !== call.by), blocked = await whoBlocked(getFirestore(), all, call.by).catch(() => new Set());
    const keys = all.filter((k) => !blocked.has(k));
    const title = d.kind === 'group' ? groupName(d) : call.byName || 'Incoming call';
    if (keys.length) await sendTo(keys, { title: String(title).slice(0, 80), body: callBody(call.kind, call.byName), link: `/messages?c=${event.params.chatId}`, tag: 'call-' + event.params.chatId, call: '1' }, 60);
  }
  if (!d?.last || !d.lastAt || before?.lastAt === d.lastAt || d.shut) return;
  // "Started a call" messages: the call notification already said so.
  if (call?.at && d.last.by === call.by && Math.abs(d.lastAt - call.at) < 15e3) return;
  // The class chat during an online lesson is beside the lesson, so nobody's phone rings for it.
  if (isClassChat(d) && d.classId) {
    const live = (await getFirestore().doc(`classes/${d.classId}/live/state`).get()).data();
    if (live?.teaching && live.chat && Date.now() - (live.updatedAt?.toMillis?.() ?? 0) < 10 * 60e3) return;
  }
  const to = (d.members ?? []).filter((k) => k !== d.last.by && (d.seen?.[k] ?? 0) < d.lastAt && (d.pushed?.[k] ?? 0) < d.lastAt);
  if (!to.length) return;
  // Anyone recording in the studio gets the message quietly: no phone notification.
  const quietDocs = await getFirestore().getAll(...to.map((k) => getFirestore().doc(`quiet/${k}`))).catch(() => []);
  const quietNow = new Set(quietDocs.filter((q) => q.exists && Number(q.get('until')) > Date.now()).map((q) => q.id));
  // Nobody is told about a message from somebody they have blocked. If we can't tell who that is, they hear of it.
  const blocked = await whoBlocked(getFirestore(), to, d.last.by).catch(() => new Set());
  const loud = to.filter((k) => !quietNow.has(k) && !blocked.has(k));
  if (!loud.length) return;
  const title = d.kind === 'group' ? groupName(d) : d.names?.[d.last.by] ?? 'New message';
  const who = String(d.last.name || '').split(' ')[0];
  const said = saidIn(d.last), body = d.kind === 'group' ? `${who}: ${said}` : said;
  const data = { title: String(title).slice(0, 80), body: String(body).slice(0, 180), link: `/messages?c=${event.params.chatId}`, tag: 'chat-' + event.params.chatId };
  const patch = {};
  const complete = await sendTo(loud, data, 86400);
  for (const k of complete) patch[`pushed.${k}`] = d.lastAt;
  if (Object.keys(patch).length) await event.data.after.ref.update(patch);
});

// Messages written to go later (functions/messaging/later.js).
export const sendLaterMessages = laterJob(sendTo);

// Someone is called into a call that's already on (a class's video room): their devices ring too.
export const pushCallRing = onDocumentWritten({ document: 'callRings/{key}', region: 'us-central1', maxInstances: 5 }, async (event) => {
  const r = event.data?.after.data();
  const before = event.data?.before.data();
  if (!r?.at || before?.at === r.at || Date.now() - r.at < 0 || Date.now() - r.at > 60e3) return;
  await sendTo([event.params.key], { title: String(r.title || r.byName || 'Incoming call').slice(0, 80), body: callBody(r.kind, r.byName), link: '/', tag: 'ring-' + event.params.key, call: '1' }, 60);
});

// How a report ended, or that a class has one: the notice waits in Messages, and this says only that it is there.
export const pushReportNews = onDocumentWritten({ document: 'reportNews/{id}', region: 'us-central1', maxInstances: 2 }, async (event) => {
  const n = event.data?.after.data();
  if (!n?.to || (event.data.before.exists && !(n.kind === 'cover' && event.data.before.get('at') !== n.at))) return;
  await sendTo([n.to], { title: 'ELT Suite', body: n.kind === 'cover' ? coverLine(n) : n.kind === 'left' ? 'There is a notice for you in ELT Suite.' : n.kind === 'result' ? 'There is an answer to your report.' : 'There is a notice for you in Messages.', link: n.kind === 'cover' && n.you && n.what !== 'ended' ? '/classes' : n.kind === 'left' ? '/' : '/messages', tag: 'report-' + event.params.id }, 86400);
});

export { videoStudio, convertVideo, refreshVideoJobs } from './video/index.js';

export { adminAiUsage } from './ai/admin-usage.js';
export { aiWeek } from './ai/week-view.js';


export { recordingSongStems } from './songs/stems.js';

export {adminAiCosts} from './costs/admin.js';
export {recoverAiCosts} from './costs/recovery.js';
