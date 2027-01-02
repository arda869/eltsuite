import './paddle-window';
import { learnerNamed } from '../../functions/learning/learner-name.js';
import { suggestionKeeper } from '../../functions/collab/suggest-core.js';
import { suggestStore } from './suggest';
import { deletedComments } from '../../functions/collab/deleted-core.js';
import { commentStore } from './deleted';
import { AI_FEATURES } from '../../functions/ai/features.js';
import { JOB_RATES } from '../../functions/ai/weekly-estimates.js';
import { nextMonth } from '../../functions/ai/month-budget.js';
import { AI_ACTIONS, AI_ACTION_GROUPS, ALL_MODELS, actionsNow, closingSoon } from '../../functions/ai/models.js';
import { closingOf, isClosing } from '../../functions/ai/model-closings.js';
import { addDoc, collection, doc, setDoc, getDoc, getDocs, updateDoc, deleteDoc, runTransaction } from 'firebase/firestore';
import { ref, set } from 'firebase/database';
import { streamOf } from './live';
import { db, rtdb } from '../../src/lib/firebase';
import { serverTime } from './store';
import { classProfile } from '../../functions/messaging/class-rules.js';
// Test-only callable stand-in. Production builds never import this module.
export const getFunctions = () => ({});
const AI_JOBS = new Set(['lessonAssistant', 'surveyThemes', 'surveyTranslate', 'flashcardDrafts', 'teachingDefinition', 'briefImage', 'classroomGameDraft', 'speakingTask', 'writingFeedback', 'lessonPlanDraft', 'recordingSpeech', 'recordingDialogue', 'recordingSong', 'recordingLyrics', 'recordingTranscript', 'videoStudio', 'askSchwa']);
const mediaScriptSessions = new Map<string,number>();
// `.stream` answers the same way, with the work shown as it happens when a test asks for it (mock/live.ts).
export const httpsCallable = (_app: unknown, name: string) => {
  const call = callable(_app, name);
  // What was asked for, once each: a test can see that a job is never asked for twice.
  const plain = (d: any) => { ((window as any).__liveCalls ??= []).push({ name, action: d?.action ?? '', requestId: d?.requestId, streamed: false }); return call(d); };
  return Object.assign(plain, localStorage.getItem('mockLive') === 'off' ? {} : { stream: streamOf(name, call as never) });
};
// The real check and the real saving (functions/collab), on this database. `mockSuggest` in sessionStorage: 'down' or 'refuse'.
let keeper: ReturnType<typeof suggestionKeeper> | null = null;
const callable = (_app: unknown, name: string) => async (d: any): Promise<{ data: any }> => {
  if (name === 'saveSuggestions') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid, fault = sessionStorage.getItem('mockSuggest');
    if (!uid) throw Error('Sign in first.');
    if (navigator.onLine === false || fault === 'down') throw Error('internal');
    if (fault === 'refuse') return { data: { status: 'refused' } };
    keeper ??= suggestionKeeper(suggestStore());
    return { data: { status: await keeper(uid, d) } };
  }
  // The server asks for the answer to “may AI have this?” before anything is sent (functions/ai/permission.js).
  if (AI_JOBS.has(name) && !/status|list|load|context|memories|readiness|profile|ideas/i.test(d?.action ?? '')) {
    const { getAuth } = await import('./auth'), { needAiYes } = await import('../../functions/ai/permission.js'), { adminDb } = await import('./quiz-admin');
    await needAiYes(adminDb as never, getAuth().currentUser!.uid);
  }
  // Blocking, reports and the words we don't allow: the real server code (functions/safety), on this database.
  if (['blockPerson', 'sendReport', 'answerReport', 'whyNotSent', 'wordsNotAllowed'].includes(name)) {
    const { getAuth } = await import('./auth'), { adminDb } = await import('./quiz-admin'), u = getAuth().currentUser;
    const auth = u && { uid: u.uid, token: { email: u.email ?? '', email_verified: true, name: u.displayName ?? '' } } as never, db = adminDb as never;
    if (name === 'blockPerson') return { data: await (await import('../../functions/safety/block.js')).blockFor(db, auth, d) };
    if (name === 'wordsNotAllowed') return { data: await (await import('../../functions/safety/index.js')).wordListFor(db, auth, d) };
    const r = await import('../../functions/safety/reports.js');
    if (name === 'whyNotSent') { const w = await import('../../functions/safety/words.js'); return { data: await r.whyNotSentFor(db, auth, d, { hasWords: w.hasWords, patternNow: w.patternNow }) }; }
    return { data: await (name === 'sendReport' ? r.sendReportFor : r.answerReportFor)(db, auth, d) };
  }
  if (name === 'voiceNoteWords') { const v = await import('./voice'), path = `chats/${d.chatId}/msgs/${d.msgId}`; return { data: { state: await (d.putBack === undefined ? v.writeWords(path) : v.putBack(path, d.putBack)) } }; }
  // The real check on this database. `mockDeleted` in sessionStorage: 'down', or how long it takes in milliseconds.
  if (name === 'deletedComment') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid, fault = sessionStorage.getItem('mockDeleted');
    if (!uid) throw Error('Sign in first.');
    if (navigator.onLine === false || fault === 'down') throw Error('internal');
    if (Number(fault)) await new Promise((r) => setTimeout(r, Number(fault)));
    return { data: await deletedComments(commentStore())(uid, d) };
  }
  // Resource Hub figures: only the daily totals teachers read for “Most used this month”.
  if (name === 'recordResourceHubMetric') {
    if (['download', 'copy', 'live'].includes(d.kind)) {
      const ref = doc(db, 'resourceHubUsage', d.activityId);
      const day = new Date().toISOString().slice(0, 10);
      const days = { ...((await getDoc(ref)).data()?.days ?? {}) };
      days[day] = (days[day] ?? 0) + 1;
      await setDoc(ref, { days, updatedAt: Date.now() });
    }
    return { data: { recorded: true } };
  }
  if (name === 'recordResourceHubSearch') return { data: { recorded: true } };
  if (name === 'suiteScriptReference') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    if (!uid) throw Error('Sign in first.');
    if (d.action === 'ensure' && d.kind === 'sharedDoc') {
      const ref = doc(db, 'sharedDocs', d.id);
      const file = (await getDoc(ref)).data();
      if (!file || file.deletedAt || file.owner !== uid && !file.memberIds?.includes(uid)) throw Error('This item isn’t available here.');
      const id = 'ELTSUITE-0001-0002-0003-0786';
      await updateDoc(ref, { suiteScriptRef: id });
      return { data: { id } };
    }
    if (d.action === 'resolve') {
      const files = JSON.parse(localStorage.getItem('mockfs') || '{}');
      const entry = Object.entries(files).find(([path, value]) => path.startsWith('sharedDocs/') && (value as { suiteScriptRef?: string }).suiteScriptRef === d.id);
      if (!entry) throw Error('This item isn’t available here.');
      const [path, file] = entry as [string, any];
      const classId = d.destination?.classId;
      const room = classId ? (await getDoc(doc(db, 'classes', classId))).data() : null;
      const copyable = d.destination?.mediaCopy === true && file.kind === 'file' && file.uploadStatus === 'ready'
        && /^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|mp4|wav|x-wav|ogg)|video\/(mp4|webm)|application\/pdf)$/.test(file.file?.type ?? '');
      if (d.destination?.mode !== 'class' || room?.teacherId !== uid || (!file.classes?.[classId]?.role && !copyable) || (file.owner !== uid && !file.memberIds?.includes(uid))) throw Error('This item isn’t available here.');
      return { data: { id: d.id, kind: 'sharedDoc', sourceId: path.slice('sharedDocs/'.length), owner: file.owner, itemType: file.kind, mime: file.file?.type ?? '', classRole: file.classes?.[classId]?.role ?? null } };
    }
    throw Error('Choose a reference action.');
  }
  if (name === 'adminAiRoutingLab') {
    // Only metadata is persisted by this fixture. Even dummy API keys stay out of browser storage.
    const state = JSON.parse(localStorage.getItem('mockAiRouting') || 'null') || {
      routes: {}, version: 0, updatedAt: null, cloudReady: false,
      credentials: { elevenlabs: { stored: true, connected: false, status: 'permissions', checkedAt: Date.now() } },
    };
    state.credentials = {
      openai: { stored: true, connected: false, status: 'not_checked', checkedAt: null },
      googleAIStudio: { stored: true, connected: false, status: 'not_checked', checkedAt: null },
      runway: { stored: true, connected: true, status: 'verified', checkedAt: Date.now() },
      ...state.credentials,
    };
    const persist = () => localStorage.setItem('mockAiRouting', JSON.stringify(state));
    const models = Object.fromEntries(Object.entries(ALL_MODELS).map(([id, model]) => {
      const requiredKey = model.requiredKey || ({ OpenAI: 'openai', 'Google AI Studio': 'googleAIStudio' } as Record<string,string>)[model.provider];
      const keyReady = !requiredKey || state.credentials[requiredKey]?.stored === true;
      const cloudChecked = model.provider === 'Google Cloud' && model.modality === 'text' && state.cloudReady;
      const verified = !state.failedModels?.[id] && (!!state.checkedModels?.[id] || cloudChecked);
      const ready = keyReady && (!model.requiresCheck || verified);
      return [id, { ...model, ...closingOf(id), requiredKey, ready, canCheck: true, checkedAt: state.modelCheckedAt?.[id] || (cloudChecked ? state.checkedAt : null), checkStatus: state.failedModels?.[id] ? 'unavailable' : verified ? 'verified' : 'not_checked', message: state.failedModels?.[id] ? 'The provider could not complete this sample request.' : undefined, status: !keyReady ? 'key_required' : ready ? 'verified' : 'not_checked' }];
    }));
    const googleCloud = { project: 'lesson-lit', region: 'global', authentication: 'service_account', status: state.cloudReady ? 'verified' : 'not_checked', checkedAt: state.checkedAt || null, models: {} };
    const mockNow = Number(localStorage.getItem('mockAiNow')) || Date.now(), shown = actionsNow(state.routes, mockNow);
    const routes = { ...Object.fromEntries(shown.map(action => [action.id, action.defaultModel])), ...Object.fromEntries(Object.entries(state.routes).filter(([, model]) => !isClosing(model as string, mockNow))) } as Record<string,string>;
    const effectiveThinking = (selectedRoutes: Record<string,string>, overrides: Record<string,string> = {}) => Object.fromEntries(AI_ACTIONS.flatMap(action => {
      const model = models[selectedRoutes[action.id]], allowed = model?.reasoningEfforts || [];
      if (!allowed.length) return [];
      const effort = [overrides[action.id], action.defaultReasoningEffort, model.defaultReasoningEffort].find(value => allowed.includes(value)) || allowed[0];
      return [[action.id, effort]];
    }));
    if (d.action === 'status') return { data: {
      groups: AI_ACTION_GROUPS, actions: shown, models, routes, thinking: effectiveThinking(routes, state.thinking),
      version: state.version, updatedAt: state.updatedAt, credentials: state.credentials, googleCloud,
      nonRoutable: [
        { id: 'video_render', label: 'Video rendering', model: 'Runway Gen 4.5', detail: 'The existing video integration uses a fixed rendering model.' },
        { id: 'source_separation', label: 'Vocal and instrumental separation', model: 'HTDemucs', detail: 'Runs on the existing separation server.' },
        { id: 'ocr', label: 'Text recognition', model: 'Tesseract OCR', detail: 'Runs locally in the browser.' },
      ],
    } };
    if (d.action === 'saveRoutes') {
      if (d.version !== state.version) throw Object.assign(Error('The AI settings changed in another session. Reload them before you save.'), { code: 'functions/aborted' });
      for (const [id, model] of Object.entries(d.routes || {})) {
        if (!AI_ACTIONS.find(item => item.id === id)?.models.includes(model as string)) throw Error('Choose a supported model for every AI action.');
        if ((models as any)[model as string].ready === false) throw Error('Check the Google Cloud model connection before selecting it.');
      }
      const nextRoutes = { ...routes, ...d.routes }, nextThinking = { ...state.thinking };
      for (const [id, effort] of Object.entries(d.thinking || {})) {
        if (effort === null) delete nextThinking[id];
        else if (models[nextRoutes[id]]?.reasoningEfforts?.includes(effort)) nextThinking[id] = effort;
        else throw Error('Choose a thinking effort supported by the selected model.');
      }
      state.routes = { ...state.routes, ...d.routes }; state.thinking = nextThinking; state.version++; state.updatedAt = Date.now(); persist();
      return { data: { routes: nextRoutes, thinking: effectiveThinking(nextRoutes, nextThinking), version: state.version, updatedAt: state.updatedAt } };
    }
    if (d.action === 'forgetClosed') {
      if (!isClosing(state.routes[d.id], mockNow)) throw Error('This job has no closed model to take away. Reload the page.');
      delete state.routes[d.id]; state.version++; state.updatedAt = Date.now(); persist();
      return { data: { version: state.version, updatedAt: state.updatedAt } };
    }
    if (d.action === 'checkGoogleCloud') {
      state.cloudReady = true; state.checkedAt = Date.now(); persist();
      return { data: { models: Object.fromEntries(Object.entries(models).map(([id, model]) => [id, model.provider === 'Google Cloud' && model.modality === 'text' ? { ...model, ready: true, status: 'verified', checkStatus: 'verified', checkedAt: state.checkedAt } : model])), credentials: state.credentials, googleCloud: { ...googleCloud, status: 'verified', checkedAt: state.checkedAt } } };
    }
    if (d.action === 'checkModel') {
      if (!models[d.model]?.canCheck && !models[d.model]?.requiresCheck) throw Error('Choose a model that supports checking.');
      if (models[d.model].requiredKey && !state.credentials[models[d.model].requiredKey]?.stored) throw Error('Save the provider API key first.');
      if (localStorage.getItem('mockModelCheckError') === d.model) throw Object.assign(Error('Another check is already running. Please try again shortly.'), { code: 'functions/failed-precondition' });
      const checkedAt = Date.now();
      state.modelCheckedAt = { ...state.modelCheckedAt, [d.model]: checkedAt };
      if (localStorage.getItem('mockModelCheckFailure') === d.model) {
        state.failedModels = { ...state.failedModels, [d.model]: true }; persist();
        return { data: { models: { ...models, [d.model]: { ...models[d.model], ready: !models[d.model].requiresCheck, checkedAt, checkStatus: 'unavailable', message: 'The provider could not complete this sample request.' } }, credentials: state.credentials, googleCloud } };
      }
      state.checkedModels = { ...state.checkedModels, [d.model]: true };
      if (state.failedModels) delete state.failedModels[d.model];
      persist();
      return { data: { models: { ...models, [d.model]: { ...models[d.model], ready: true, checkedAt, status: 'verified', checkStatus: 'verified', message: undefined } }, credentials: state.credentials, googleCloud } };
    }
    if (!['openai', 'googleAIStudio', 'runway', 'elevenlabs', 'deepseek', 'anthropic', 'azureSpeech'].includes(d.provider)) throw Error('Choose a provider.');
    if (d.action === 'connect' && d.key === 'invalid-fixture-key') throw Object.assign(Error('ElevenLabs rejected this API key. Your previously saved key is unchanged.'), { details: { credentialStatus: 'invalid' } });
    // As on the server: a Speech key comes with its region, and the two only work together. “wrongregion” is the refused one.
    const region = d.provider === 'azureSpeech' ? d.action === 'connect' ? String(d.region ?? '').toLowerCase().replace(/\s+/g, '') : d.action === 'check' ? state.credentials.azureSpeech?.region : null : undefined;
    if (d.provider === 'azureSpeech' && d.action === 'connect' && !region) throw Error('Choose the region of your Speech resource.');
    if (region === 'wrongregion') throw Object.assign(Error('Microsoft didn’t accept this key for this region. Copy the key and the region again from the same Speech resource.'), { details: { credentialStatus: 'invalid' } });
    if (d.action === 'check' && state.credentials[d.provider]?.status === 'permissions') throw Object.assign(Error('ElevenLabs accepted this key but it needs permission to access voices. Update the key permissions in ElevenLabs.'), { details: { credentialStatus: 'permissions' } });
    if (!['connect', 'check', 'deleteCredential'].includes(d.action)) throw Error('Choose an AI settings action.');
    if (d.action !== 'check') for (const [id, model] of Object.entries(models)) if (model.requiredKey === d.provider && state.checkedModels) delete state.checkedModels[id];
    state.credentials[d.provider] = { stored: d.action !== 'deleteCredential', connected: d.action !== 'deleteCredential', status: d.action === 'deleteCredential' ? 'missing' : 'verified', checkedAt: Date.now(), ...(region !== undefined ? { region } : {}) }; persist();
    return { data: state.credentials[d.provider] };
  }
  if (name === 'stockSearch' || name === 'stockCopy') {
    const { getAuth } = await import('./auth');
    return { data: await (await import('./stock')).mockStock(name, d, getAuth().currentUser?.uid) };
  }
  if (name === 'adminPayments' || name === 'teacherPayments') return { data: await (await import('./payments')).mockPayments(name, d) };
  if (name === 'adminStockKeys') {
    // Stand-in for functions/stock/keys.js. A key starting "fixture-good" works, "fixture-offline"
    // can't reach the service, anything else is refused. Like the server, only the facts are kept
    // (set, last four, checked): the key itself never reaches browser storage.
    // Switches for the journeys: mockStockStore ('unavailable' = set-up not finished, 'unreachable'
    // = the key store didn't answer), mockStockStatusDelay, mockStockStatusFails, mockStockDelay,
    // mockStockRemoveFails, mockStockByHand (a service id whose key was added outside the page) and
    // mockStockProxy (a sign-in on someone's behalf, which the server refuses).
    const { getAuth } = await import('./auth');
    const user = getAuth().currentUser as { email?: string | null; emailVerified?: boolean } | null;
    const email = (user?.email ?? '').toLowerCase();
    if (!email) throw Object.assign(Error('Sign in first.'), { code: 'functions/unauthenticated' });
    // As isGenerationAdmin: no sign-in on someone's behalf, a confirmed email, then the owner or superAdmins/{email}.
    const denied = () => Object.assign(Error('Only super admins can look after stock keys.'), { code: 'functions/permission-denied' });
    if (localStorage.getItem('mockStockProxy') === 'yes' || user?.emailVerified === false) throw denied();
    if (email !== 'ardanurioglu@gmail.com' && !(await getDoc(doc(db, 'superAdmins', email))).exists()) throw denied();
    const services = [
      { id: 'pexels', name: 'Pexels', gives: 'Pictures and videos', keyUrl: 'https://www.pexels.com/api/' },
      { id: 'pixabay', name: 'Pixabay', gives: 'Pictures, illustrations and videos', keyUrl: 'https://pixabay.com/api/docs/' },
    ];
    const state: Record<string, { set: boolean; last4: string; checkedAt: number | null }> = JSON.parse(localStorage.getItem('mockStockKeys') || '{}');
    const problem = (code: string, reason: string, message: string) => Object.assign(Error(message), { code: 'functions/' + code, details: { reason } });
    const store = (['unavailable', 'unreachable'] as const).find((x) => x === localStorage.getItem('mockStockStore')) ?? 'ready';
    const byHand = localStorage.getItem('mockStockByHand');
    if (byHand && !state[byHand]?.set) state[byHand] = { set: true, last4: '', checkedAt: null };
    const row = (s: typeof services[number]) => ({ ...s, ...(state[s.id] ?? { set: false, last4: '', checkedAt: null }), store });
    const publish = async () => {
      localStorage.setItem('mockStockKeys', JSON.stringify(state));
      await setDoc(doc(db, 'admin', 'stock'), { services: Object.fromEntries(services.map((s) => { const { set, last4, checkedAt } = row(s); return [s.id, { set, last4, checkedAt }]; })), updatedAt: Date.now() });
    };
    if (localStorage.getItem('mockStockStatusFails') === 'yes') throw problem('unavailable', 'offline', 'internal');
    if ((d?.action ?? 'status') === 'status') {
      await new Promise((r) => setTimeout(r, Number(localStorage.getItem('mockStockStatusDelay') || 0)));
      return { data: { services: services.map(row), safeSearch: true } };
    }
    const service = services.find((s) => s.id === d.service);
    if (!service) throw problem('invalid-argument', 'invalid', 'Choose one of the stock services.');
    await new Promise((r) => setTimeout(r, Number(localStorage.getItem('mockStockDelay') || 400)));
    if (d.action === 'remove') {
      if (store !== 'ready' || localStorage.getItem('mockStockRemoveFails') === 'yes') throw problem('unavailable', 'store', 'We couldn’t remove this key. Try again in a few minutes.');
      if (byHand === service.id) localStorage.removeItem('mockStockByHand');
      state[service.id] = { set: false, last4: '', checkedAt: null };
      await publish();
      return { data: { service: row(service) } };
    }
    if (d.action !== 'save') throw problem('invalid-argument', 'invalid', 'Choose what to do with the stock keys.');
    const key = typeof d.key === 'string' ? d.key.trim() : '';
    if (!key) throw problem('invalid-argument', 'empty', 'Paste the key first.');
    if (key.length < 16 || key.length > 200 || !/^[\x21-\x7e]+$/.test(key)) throw problem('invalid-argument', 'invalid', 'That doesn’t look like a whole key. Copy it again and paste all of it.');
    if (key.startsWith('fixture-offline')) throw problem('unavailable', 'unreachable', `We couldn’t reach ${service.name} to check this key, so it isn’t saved. Try again in a few minutes.`);
    if (!key.startsWith('fixture-good')) throw problem('failed-precondition', 'refused', 'This key couldn’t search the stock library. Check it and try again.');
    if (store === 'unavailable') throw problem('failed-precondition', 'store', 'Saving keys isn’t set up on the server yet, so nothing was saved. Run “Deploy to Firebase” on GitHub again to set it up, then try once more. If it has just run, wait a few minutes first.');
    if (store === 'unreachable') throw problem('unavailable', 'store-unreachable', 'We couldn’t reach the server’s key store, so the key may not be saved. Try again in a few minutes.');
    if (byHand === service.id) localStorage.removeItem('mockStockByHand');
    state[service.id] = { set: true, last4: key.slice(-4), checkedAt: Number(localStorage.getItem('mockStockNow')) || Date.now() };
    await publish();
    return { data: { service: row(service) } };
  }
  // Small browser-only fixture for the standalone Resource Hub live journey.
  if (name === 'resourceLessonLive' && localStorage.getItem('rll.fixture')) {
    const state = JSON.parse(localStorage.getItem('rll.fixture')!) as any;
    const run = state.run;
    const save = () => localStorage.setItem('rll.fixture', JSON.stringify(state));
    const task = { id: 'task-1', title: 'First task', instructions: 'Choose the best answer.', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Which word means hello?' }, { type: 'gap', attrs: { id: 'q1', answers: [] } }] }] } };
    if (d.action === 'start') return { data: { runId: run.runId, code: state.code } };
    if (d.action === 'join') { if (d.code !== state.code || run.status === 'ended') throw Error('This code is unavailable.'); const person = { pid: crypto.randomUUID(), name: d.name, joinedAt: Date.now(), summaries: {} }; state.participants.push(person); save(); return { data: { runId: run.runId, pid: person.pid, token: 'fixture-token', name: person.name } }; }
    if (d.action === 'teacherState') return { data: { run: { ...run, participantCount: state.participants.length }, code: state.code, participants: state.participants, answers: state.answers.filter((answer: any) => answer.taskId === run.currentTaskId), currentTask: run.currentTaskId ? task : null } };
    if (d.action === 'learnerState') return { data: { run: { title: run.title, status: run.status, currentTaskId: run.currentTaskId }, tasks: [{ id: task.id, title: task.title }], currentTask: run.currentTaskId ? task : null, responses: state.answers.find((answer: any) => answer.pid === d.pid)?.responses || {}, signal: state.participants.find((person: any) => person.pid === d.pid)?.signal || {} } };
    if (d.action === 'signal') { const person = state.participants.find((item: any) => item.pid === d.pid); person.signal = { ...person.signal, [d.kind]: d.value }; save(); return { data: { signal: person.signal } }; }
    if (d.action === 'advance') { run.status = 'running'; run.currentTaskId = d.taskId; save(); return { data: { ok: true, currentTaskId: d.taskId } }; }
    if (d.action === 'submit') { const got = d.responses.q1 === 'hello' ? 1 : 0; const answer = { id: `${d.pid}_${d.taskId}`, pid: d.pid, name: state.participants.find((person: any) => person.pid === d.pid)?.name, taskId: d.taskId, responses: d.responses, grading: { q1: { answered: true, got, max: 1, status: got ? 'correct' : 'incorrect' } }, got, max: 1, answered: 1, submittedAt: Date.now() }; state.answers = state.answers.filter((item: any) => item.id !== answer.id); state.answers.push(answer); state.participants.find((person: any) => person.pid === d.pid).summaries[d.taskId] = { got, max: 1, answered: 1, submittedAt: answer.submittedAt }; save(); return { data: { ok: true, grading: answer.grading, got, max: 1, answered: 1 } }; }
    if (d.action === 'end') { run.status = 'ended'; run.endedAt = Date.now(); save(); return { data: { ok: true } }; }
    if (d.action === 'history') return { data: { runs: [{ ...run, participantCount: state.participants.length }] } };
    if (d.action === 'result') return { data: { run: { ...run, participantCount: state.participants.length }, participants: state.participants, answers: d.taskId ? state.answers.filter((answer: any) => answer.taskId === d.taskId) : [], task: d.taskId ? task : null } };
  }
  // Pictures from a phone to an import (functions/media/phone-pictures.js), on this browser's database: a computer and
  // a phone are two tabs. `mock.phoneMinutes` makes a code last less; `mock.phoneDown` is a lost connection.
  if (name === 'phonePictures') {
    const no = (code: string, message: string, why: string) => Object.assign(Error(message), { code: 'functions/' + code, details: { why } }), ended = () => no('not-found', 'This code has expired. Get a new code on your computer.', 'ended');
    const { getAuth } = await import('./auth'), uid = getAuth().currentUser?.uid, at = (id: string) => doc(db, 'phonePictures', id);
    if (localStorage.getItem('mock.phoneDown') && d.action !== 'end') throw Object.assign(Error('internal'), { code: 'functions/unavailable' });
    const phoneOn = async () => (await getDocs(collection(db, 'pushTokens'))).docs.some((x: any) => x.data().uid === uid && /iphone|android/i.test(x.data().device));
    if (d.action === 'start') {
      const code = Array.from({ length: 43 }, () => 'abcdefghjkmnpqrstvwxyz23456789'[Math.floor(Math.random() * 30)]).join(''), id = 'h' + code, lasts = Number(localStorage.getItem('mock.phoneMinutes') || 10) * 60_000;
      await setDoc(at(id), { uid, title: d.title, room: d.room, keys: [], expiresAt: Date.now() + lasts, openedAt: 0, doneAt: 0 });
      sessionStorage.setItem('mock.phoneCode', code);
      return { data: { id, code, lasts, sent: await phoneOn() } };
    }
    if (d.action === 'again') return { data: { sent: await phoneOn() } };
    if (d.action === 'got') { for (const k of d.keys) await deleteDoc(doc(db, 'phonePictures', d.id, 'pictures', k)); return { data: { ok: true } }; }
    if (d.action === 'end') { await deleteDoc(at(d.id)); return { data: { ok: true } }; }
    const ref = at('h' + d.code), s = (await getDoc(ref)).data();
    if (!s || s.doneAt || s.expiresAt <= Date.now()) throw ended();
    if (d.action === 'open') { await updateDoc(ref, { openedAt: Date.now() }); return { data: { title: s.title, left: s.room - s.keys.length, sent: s.keys.length, lasts: s.expiresAt - Date.now() } }; }
    if (d.action === 'done') { await updateDoc(ref, { doneAt: Date.now() }); return { data: { ok: true } }; }
    const { cleanJpeg } = await import('../../functions/media/jpeg.js'), clean = cleanJpeg(Uint8Array.from(atob(d.picture), (c) => c.charCodeAt(0)));
    if (!clean) throw no('invalid-argument', 'We couldn’t read that picture. Take another one.', 'picture');
    if (s.keys.length >= s.room) throw no('resource-exhausted', 'You can’t add more pictures to this import. Choose Done.', 'full');
    await setDoc(doc(db, 'phonePictures', ref.id, 'pictures', d.key), { uid: s.uid, data: d.picture, n: s.keys.length, at: Date.now() });
    await updateDoc(ref, { keys: [...s.keys, d.key] });
    return { data: { left: s.room - s.keys.length - 1 } };
  }
  // A printed lesson's one QR code (functions/media/lesson-code.js): the same list has the same code.
  if (name === 'makeLessonCode') {
    if (localStorage.getItem('mock.lessonCodeFails')) throw Object.assign(Error('unavailable'), { code: 'functions/unavailable' });
    let listening = 0, video = 0, games = 0;
    for (const x of d.items.filter((y: any) => y.gameId)) { const ref = doc(db, 'miniShares', ['class', d.classId, d.itemId, x.taskId, x.gameId].join('_')); if (!(await getDoc(ref)).data()?.code) await setDoc(ref, { classId: d.classId, itemId: d.itemId, taskId: x.taskId, gameId: x.gameId, key: ['class', d.classId, d.itemId, x.taskId, x.gameId].join('/'), owner: (await import('./auth')).getAuth().currentUser?.uid, code: Array.from({ length: 12 }, () => '23456789abcdefghjkmnpqrstvwxyz'[Math.floor(Math.random() * 30)]).join(''), at: Date.now() }); }
    const entries = d.items.map((x: any) => ({ label: x.gameId ? `Game ${++games}` : x.video ? `Video ${++video}` : `Listening ${++listening}`, ...x, grant: 'mock-grant' }));
    const key = JSON.stringify([d.classId, d.itemId, d.title, d.accent, entries]);
    const rows = await getDocs(collection(db, 'lessonCodes'));
    const old = rows.docs.find((x: any) => x.data().key === key);
    if (old) return { data: { code: old.id } };
    const code = Array.from({ length: 12 }, () => '23456789abcdefghjkmnpqrstvwxyz'[Math.floor(Math.random() * 30)]).join('');
    await setDoc(doc(db, 'lessonCodes', code), { classId: d.classId, itemId: d.itemId, title: d.title, accent: d.accent, entries, key });
    return { data: { code } };
  }
  if (name === 'lessonCode') {
    const saved = (await getDoc(doc(db, 'lessonCodes', d.code))).data();
    if (!saved) throw Object.assign(Error('We couldn’t find this page. It may have been deleted.'), { code: 'functions/not-found' });
    const item = (await getDoc(doc(db, 'classes', saved.classId, 'items', saved.itemId))).data();
    const items = await Promise.all(saved.entries.map(async (e: any) => {
      const said = { label: e.label, video: e.video, ...(e.gameId ? { game: true } : {}) };
      if (!e.gameId && !(await getDoc(doc(db, 'classes', saved.classId, 'media', e.mediaId))).exists()) return { ...said, state: 'gone' };
      const task = (await getDoc(doc(db, 'classes', saved.classId, 'items', saved.itemId, 'tasks', e.taskId))).data();
      if (item?.locked || task?.locked) return { ...said, state: 'locked' };
      if (e.gameId) { const link = (await getDoc(doc(db, 'miniShares', ['class', saved.classId, saved.itemId, e.taskId, e.gameId].join('_')))).data()?.code; return link ? { ...said, state: 'ready', title: e.title, link } : { ...said, state: 'gone' }; }
      return { ...said, state: 'ready', title: e.title, mediaId: e.mediaId, taskId: e.taskId, mode: 'button', grant: e.grant };
    }));
    return { data: { title: saved.title, accent: saved.accent, classId: saved.classId, itemId: saved.itemId, items, credit: { name: 'Teacher One', org: '' } } };
  }
  // A minigame's link (functions/minigames/link.js): the teacher's side, then the player's.
  if (name === 'minigameLink') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid, key = (d.classId ? ['class', d.classId, d.itemId, d.taskId, d.gameId] : ['doc', d.docId, d.taskId, d.gameId]).filter(Boolean).join('/');
    const ref = doc(db, 'miniShares', key.replace(/\//g, '_')), saved = (await getDoc(ref)).data();
    if (localStorage.getItem('mock.minigameLinkFails')) throw Object.assign(Error('unavailable'), { code: 'functions/unavailable' });
    if (d.action === 'on') {
      if (saved?.code) return { data: { code: saved.code } };
      const code = Array.from({ length: 12 }, () => '23456789abcdefghjkmnpqrstvwxyz'[Math.floor(Math.random() * 30)]).join('');
      await setDoc(ref, { ...Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'action')), key, owner: uid, code, at: Date.now() });
      return { data: { code } };
    }
    if (d.action === 'off') await updateDoc(ref, { code: null });
    else for (const x of (await getDocs(collection(db, 'miniPlays'))).docs) if (x.data().share === ref.id) await deleteDoc(x.ref);
    return { data: { code: null } };
  }
  if (name === 'minigamePlay') {
    const refuse = (code: string, message: string) => Object.assign(Error(message), { code: 'functions/' + code });
    if (localStorage.getItem('mock.minigamePlayFails') === d.action) throw refuse('unavailable', 'unavailable');
    if (d.action === 'name') { const { cleanName } = await import('../../functions/quiz/engine.js'), named = cleanName(d.name); if (named.error) throw refuse('invalid-argument', named.error); return { data: named }; }
    const share = (await getDocs(collection(db, 'miniShares'))).docs.find((x: any) => x.data().code === d.code), s = share?.data();
    // The real code decides what goes out (functions/minigames/play.js).
    const { forGuest, gameIn } = await import('../../functions/minigames/play.js'), at = async (...path: string[]) => (await getDoc(doc(db, ...(path as [string, string])))).data() as any;
    const file = s?.docId && await at('sharedDocs', s.docId), cls = s?.classId && await at('classes', s.classId);
    const task = s?.taskId && await (cls ? at('classes', s.classId, 'items', s.itemId, 'tasks', s.taskId) : at('sharedDocs', s.docId, 'tasks', s.taskId));
    const mini: any = task ? gameIn(task.content, s.gameId) : file?.deletedAt ? null : file?.mini;
    if (!mini) throw refuse('not-found', 'We couldn’t find this game. Ask your teacher for a new link.');
    if (d.action === 'open') return { data: forGuest(mini, mini.title || task?.title || file?.title, cls ? (cls.lessonStyle === 'young' ? 'young' : 'adult') : undefined) };
    if (d.action === 'sound') return { data: { data: (await at(...(cls ? ['classes', s.classId] : s.taskId ? ['users', s.owner] : ['sharedDocs', s.docId]), 'media', d.id))?.data } };
    if (d.action === 'finish') await setDoc(doc(db, 'miniPlays', `${share.id}_${d.play}`), { share: share.id, owner: s.owner, name: d.name, ...d.result, at: Date.now(), deleteAt: Date.now() + 30 * 864e5 });
    return { data: { kept: true } };
  }
  if (name === 'mediaPage') {
    if (!(await getDoc(doc(db, 'classes', d.classId, 'media', d.mediaId))).exists()) throw Object.assign(Error('gone'), { code: 'functions/not-found' });
    return { data: { credit: { name: 'Teacher One', org: '' } } };
  }
  // A lesson file shared with somebody: the real server code, on this database. What is said in its sounds follows each task’s setting (media/script-access.js).
  if (name === 'openSharedLesson' || (name === 'mediaScriptAccess' && String(d.classId).startsWith('lesson:'))) {
    if (localStorage.getItem('mock-shared-lesson-down')) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    const { getAuth } = await import('./auth'), { adminDb } = await import('./quiz-admin'), u = getAuth().currentUser;
    const auth = u && { uid: u.uid, token: { email: u.email ?? '' } } as never, db = adminDb as never;
    const shared = await import('../../functions/learning/shared-lesson.js');
    if (name === 'openSharedLesson') return { data: await shared.openSharedLessonFor(db, auth, d) };
    const { savedMediaMode } = await import('../../functions/media/media-mode.js'), { ref, teacher } = await shared.sharedLesson(db, auth, d.classId.slice(7));
    const mode = savedMediaMode((await ref.collection('tasks').doc(d.taskId).get()).get('content'), d.mediaId), words = (await ref.collection('mediaScripts').doc(d.mediaId).get()).get('script') ?? [];
    return { data: d.action === 'start' ? { mode, session: 'lesson', waitMs: 0 } : { mode, script: teacher || ['button', 'karaoke'].includes(mode ?? '') || (mode === 'after' && d.session) ? words : [] } };
  }
  if (name === 'mediaScriptAccess') {
    const script = (await getDoc(doc(db,'classes',d.classId,'mediaScripts',d.mediaId))).data()?.script ?? [];
    // Who sees it, and when: the server’s own rules (functions/media/media-mode.js).
    const { getAuth } = await import('./auth'), uid = getAuth().currentUser?.uid ?? '-', me = (await getDoc(doc(db,'users',uid))).data();
    const at = `classes/${d.classId}/items/${d.itemId}`, item = (await getDoc(doc(db, at))).data(), task = (await getDoc(doc(db, `${at}/tasks/${d.taskId}`))).data();
    const { modeFor, savedMediaMode } = await import('../../functions/media/media-mode.js');
    if (me?.role !== 'teacher') {
      const helps = me && !!(await getDoc(doc(db, `classes/${d.classId}/support/${me.learnerId}`))).data()?.script, run = (await getDoc(doc(db, `classes/${d.classId}/examRuns/${item?.type === 'exam' ? 'i_' + d.itemId : 't_' + d.taskId}_${uid}`))).data();
      const mode = modeFor(savedMediaMode(task?.content, d.mediaId), { item, task, run, helps });
      if (mode === 'none' || (mode === 'after' && d.action !== 'start' && !d.session)) return {data:{mode,script:[]}};
    }
    if (d.action === 'start') {
      const duration = (await getDoc(doc(db,'classes',d.classId,'media',d.mediaId))).data()?.duration ?? 4;
      const waitMs = Number(duration)*1000;
      const session = crypto.randomUUID();
      mediaScriptSessions.set(session,Date.now()+waitMs);
      return {data:{mode:'after',session,waitMs}};
    }
    if (d.session) {
      const waitMs = Math.max(0,(mediaScriptSessions.get(d.session) ?? Infinity)-Date.now());
      return {data:{mode:'after',script:waitMs?[]:script,waitMs}};
    }
    return {data:{mode:'button',script}};
  }
  if (name === 'setSharedDocumentLink' || name === 'openSharedDocumentLink') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    const ref = doc(db, 'sharedDocs', d.docId);
    const item = (await getDoc(ref)).data();
    if (!uid || !item || item.kind !== 'doc') throw Error('This document is not available.');
    const ownerAccount = (await getDoc(doc(db, 'accounts', item.owner))).data();
    const orgId = ownerAccount?.org || null;
    const org = orgId ? (await getDoc(doc(db, 'orgs', orgId))).data() : null;
    const audience = org?.policy?.docLinks ?? (org?.outside === 'org' ? 'org' : 'anyone');
    if (name === 'setSharedDocumentLink') {
      if (item.owner !== uid) throw Error('Only the owner can change this link.');
      if (d.mode === 'org' && !org?.teachers?.[uid]) throw Error('You need to belong to an organisation.');
      if (d.mode === 'anyone' && audience === 'org') throw Error('Your organisation limits document links.');
      if (!['view', 'comment', 'suggest', 'edit'].includes(d.role ?? 'view')) throw Error('Choose what people with the link can do.');
      const members = Object.fromEntries(Object.entries(item.members ?? {}).filter(([, m]) => !(m as { linkOnly?: boolean }).linkOnly));
      const memberIds = (item.memberIds ?? []).filter((id: string) => !!members[id]);
      const link = d.mode === 'off' ? null : { mode: d.mode, role: d.role ?? 'view', token: crypto.randomUUID().replaceAll('-', ''), orgId, orgName: org?.name ?? '', updatedAt: Date.now() };
      await updateDoc(ref, { members, memberIds, link });
      return { data: { link } };
    }
    if (!item.link || item.link.token !== d.token) throw Error('This link doesn’t work any more. Ask the document’s owner for a new one.');
    if (item.link.mode === 'anyone' && audience === 'org') throw Error('This organisation limits who can use its document links.');
    if (item.link.mode === 'org') {
      const visitorAccount = (await getDoc(doc(db, 'accounts', uid))).data();
      if (visitorAccount?.org !== orgId || !org?.teachers?.[uid]) throw Error(`Only teachers in ${org?.name ?? 'this organisation'} can open this link.`);
    }
    const profile = (await getDoc(doc(db, 'users', uid))).data();
    if (!profile || !['teacher', 'learner'].includes(profile.role)) throw Error('Finish signing in first.');
    if (uid !== item.owner && !item.members?.[uid]) await updateDoc(ref, {
      members: { ...(item.members ?? {}), [uid]: { role: ['view', 'comment', 'suggest', 'edit'].includes(item.link.role) ? item.link.role : 'view', name: profile.displayName || 'Link visitor', kind: profile.role, linkOnly: true } },
      memberIds: [...new Set([...(item.memberIds ?? []), uid])],
    });
    return { data: { opened: true } };
  }
  if (name === 'lessonRecording') {
    const { getAuth } = await import('./auth');
    return (await import('./recordings')).lessonRecording(getAuth().currentUser?.uid, d);
  }
  if (name === 'adminVideoUse') {
    if (localStorage.getItem('mockVideoUseDown')) throw Error('internal');
    // @ts-expect-error the server's own file, without types
    return { data: await (await import('../../functions/calls/use-core.js')).videoUseReport((await import('./quiz-admin')).adminDb, d.month) };
  }
  if (name === 'teacherVideoUse') {
    if (localStorage.getItem('mockVideoUseDown')) throw Error('internal');
    const { getAuth } = await import('./auth'), me = getAuth().currentUser?.uid ?? '';
    // @ts-expect-error the server's own file, without types
    return { data: await (await import('../../functions/calls/use-core.js')).videoUseOf((await import('./quiz-admin')).adminDb, d.uid ?? me) };
  }
  if (name === 'ownCall') return { data: await (await import('./own-calls')).ownCall(d) };
  if (name === 'startCallRoom') {
    const own = d.forWhats?.length ? null : await (await import('./own-calls')).startOwn(String(d.forWhat));
    if (own) return { data: own };
    const mine = d.forWhats?.[0]?.startsWith('breakout:') ? await (await import('./own-calls')).startGroups(d.forWhats) : null;
    if (mine) return { data: { rooms: mine } };
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    const rooms = await getDocs(collection(db, 'callRooms'));
    const whats: string[] = d.forWhats ?? [d.forWhat], free = rooms.docs.filter(room => room.data().state === 'free').slice(0, whats.length);
    if (!uid || free.length < whats.length) throw Error('All the call rooms are busy.');
    for (const [i, room] of free.entries()) await updateDoc(room.ref, { state: 'used', by: uid, usedAt: Date.now(), for: whats[i] });
    const got = free.map(room => ({ url: room.data().url, name: room.id }));
    return { data: d.forWhats ? { rooms: got } : got[0] };
  }
  if (name === 'endCallRoom') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    const room = doc(db, 'callRooms', d.room);
    const existing = (await getDoc(room)).data();
    if (existing?.by === uid) await updateDoc(room, { state: 'finished', finishedAt: Date.now() });
    return { data: { finished: existing?.by === uid } };
  }
  if (name === 'requestInvitation') {
    await addDoc(collection(db, 'invitationRequests'), { ...d, at: Date.now() });
    return { data: { requested: true } };
  }
  if (name === 'requestAccountEmail') { localStorage.setItem('mockAccountEmails', JSON.stringify([...JSON.parse(localStorage.getItem('mockAccountEmails') ?? '[]'), d])); return { data: { accepted: true } }; }
  if (name === 'reportError' || name === 'answerError') {
    // The real check and the real record (functions/errors), on this database.
    const { faultOf, keyOf, nextRecord } = await import('../../functions/errors/clean.js');
    if (name === 'answerError') { await updateDoc(doc(db, 'appErrors', d.id), { state: d.state, back: false, ...(d.state === 'fixed' ? { fixedAt: Date.now(), fixedBuild: 1e13 } : {}) }); return { data: { done: true } }; }
    const f = faultOf(d);
    if (!f) return { data: { kept: false } };
    const id = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(keyOf(f))))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 32);
    const at = doc(db, 'appErrors', id), was = (await getDoc(at)).data();
    await setDoc(at, nextRecord((was as never) ?? null, f, Date.now(), !was));
    return { data: { kept: true, ref: id } };
  }
  if (name === 'reportProblem' || name === 'answerProblem') {
    const [{ getAuth }, { adminDb }, { changeProblem, keepProblem }] = await Promise.all([import('./auth'), import('./quiz-admin'), import('../../functions/problems/keep.js')]);
    const u = getAuth().currentUser, auth = u ? { uid: u.uid, token: { email: u.email, email_verified: true } } : null;
    try { return { data: await (name === 'reportProblem' ? keepProblem : changeProblem)(adminDb as never, auth as never, d as never) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + (e as { code?: string }).code }); }
  }
  if (name === 'emailStudio') {
    // The real logic; a test email is kept in localStorage.mockTestEmails, never sent.
    const [{ getAuth }, { adminDb }, { emailStudioCore }] = await Promise.all([import('./auth'), import('./quiz-admin'), import('../../functions/emails/studio.js')]);
    const u = getAuth().currentUser, auth = u ? { uid: u.uid, token: { email: u.email, name: u.displayName, email_verified: true } } : null;
    const send = async (m: unknown) => localStorage.setItem('mockTestEmails', JSON.stringify([...JSON.parse(localStorage.getItem('mockTestEmails') ?? '[]'), m]));
    try { return { data: await emailStudioCore(adminDb as never, auth as never, d as never, { send }) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + (e as { code?: string }).code }); }
  }
  if (name === 'ownEmails') {
    // The real logic, over the teachers in the mock database. Everyone in it has a confirmed address.
    const [{ getAuth }, { adminDb }, { ownEmailsCore }] = await Promise.all([import('./auth'), import('./quiz-admin'), import('../../functions/emails/own.js')]);
    const u = getAuth().currentUser, auth = u ? { uid: u.uid, token: { email: u.email, name: u.displayName, email_verified: true } } : null;
    const all = Object.entries(JSON.parse(localStorage.mockfs) as Record<string, { email?: string }>).filter(([k]) => /^users\/[^/]+$/.test(k)).map(([k, v]) => ({ uid: k.slice(6), email: v.email ?? `${k.slice(6)}@example.com`, emailVerified: true, disabled: false }));
    try { return { data: await ownEmailsCore(adminDb as never, auth as never, d as never, { logins: { list: async () => all, get: async (uid: string) => all.find((x) => x.uid === uid) ?? null } } as never) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + (e as { code?: string }).code }); }
  }
  if (name === 'askSchwa') {
    // A stand-in for the model, with the real choice of facts and the real check of its reply (functions/schwa/reply.js).
    const { checkReply, factsFor, lastOf } = await import('../../functions/schwa/reply.js');
    const q = String(d.question), last = lastOf(d, (t) => t), sent = factsFor(q, last), before = last && sent.find((e) => e.id === last.ids[0]);
    localStorage.setItem('mockSchwa', JSON.stringify(d));
    if (/limit/.test(q)) return { data: { kind: 'limit' } };
    if (/no connection/.test(q)) throw new Error('unavailable');
    const near = (...ids: string[]) => ({ kind: 'off', near: ids });
    const value = /register/.test(q) ? { kind: 'answer', id: 'attendance' }
      : /football|capital of|weather/.test(q) ? near()
      : /present perfect/.test(q) ? near('definition', 'ai-task', 'games')
      : /on paper/.test(q) && before ? { kind: 'write', text: before.more?.replace(/^In the group [^.]+\. /, '') || before.a, uses: [before.id], id: 'print' }
      : /colour of the gaps/.test(q) ? { kind: 'write', text: 'Open the Paint panel and choose a colour.', uses: ['paint-panel'], id: '' } // made up: never shown
      : { kind: 'unsure', near: [] };
    return { data: checkReply(value, sent) };
  }
  if (name === 'typingSuggestion') {
    // A stand-in for the model, with the real choice of what is taken and the real trimming. Everything sent is kept, in order.
    const typing = (await getDoc(doc(db, 'users', sessionStorage.getItem('mockuid')!))).data()?.typing;
    if (d.check) return { data: { can: localStorage.getItem('mockTypingCan') ?? 'yes', hundred: 0.65 } };
    localStorage.setItem('mockTyping', JSON.stringify([...JSON.parse(localStorage.getItem('mockTyping') ?? '[]'), d]));
    const refuse = (code: string) => { throw Object.assign(new Error('No.'), { code: 'functions/' + code }); };
    if (typing?.ai !== true || typing.on === false) refuse('permission-denied');
    if (localStorage.getItem('mockTypingOut')) refuse('resource-exhausted');
    const { fitNext, typingInput } = await import('../../functions/ai/typing-core.js'), input = typingInput(d);
    await new Promise((r) => setTimeout(r, Number(localStorage.getItem('mockTypingWait') ?? 60)));
    return { data: { next: input && !/zebra/.test(input.text) ? fitNext('where they would most like to live and why.', input.text) : null } };
  }
  if (name === 'taskInteraction') {
    // A stand-in for the model, with the real reading of what is sent and the real check of the answer. Everything sent is kept, in order.
    const { interactionInput, checkInteraction } = await import('../../functions/ai/interaction-core.js'), input = interactionInput(d);
    localStorage.setItem('mockInteraction', JSON.stringify([...JSON.parse(localStorage.getItem('mockInteraction') ?? '[]'), d]));
    await new Promise((r) => setTimeout(r, Number(localStorage.getItem('mockInteractionWait') ?? 80)));
    if (!input || localStorage.getItem('mockInteractionOff')) return { data: { way: null } };
    const all = `${input.title} ${input.instruction} ${input.text}`, talk = /discuss|role play|interview|talk about|agree on/i.test(all), together = /brainstorm|vote|warm up/i.test(all);
    return { data: checkInteraction({ way: talk ? 'groups' : together ? 'class' : 'own', alsoFine: /maybe/i.test(all) ? ['own', 'groups', 'class'] : [], sure: !/maybe/i.test(all), reason: talk ? 'Learners need somebody to talk to.' : together ? 'Everyone adds ideas to one list.' : 'Each learner writes their own answers.' }, input) ?? { way: null } };
  }
  if (name === 'taskSuggestions') {
    // A stand-in for the model, with the real reading of what is sent and the real check of the answer. Everything sent is kept, in order.
    const { checkSuggestions, suggestionInput } = await import('../../functions/ai/suggest-core.js'), input = suggestionInput(d);
    localStorage.setItem('mockSuggestions', JSON.stringify([...JSON.parse(localStorage.getItem('mockSuggestions') ?? '[]'), d]));
    await new Promise((r) => setTimeout(r, Number(localStorage.getItem('mockSuggestionsWait') ?? 500)));
    if (localStorage.getItem('mockSuggestionsFail')) throw Error('internal');
    if (!input || localStorage.getItem('mockSuggestionsOff')) return { data: { suggestions: [] } };
    return { data: checkSuggestions({ suggestions: JSON.parse(localStorage.getItem('mockSuggestionsList') ?? 'null') ?? [
      { kind: 'matching', line: 'Learners match six words about weekends with their meanings.', direction: 'Match six words from the task before with short meanings.' },
      { kind: 'correct', line: 'Learners find and correct one mistake in each of six past simple sentences.', direction: 'Six sentences with one mistake each.' },
      { kind: 'discussion', line: 'Learners talk about a weekend they remember and what made it special.', direction: 'Six questions for pairs.' }] }) ?? { suggestions: [] } };
  }
  if (name === 'paperInstruction') {
    // Keeps what was sent, so a journey can check that only the instruction, kinds and level go.
    localStorage.setItem('mockPaperInstruction', JSON.stringify(d));
    const paper = String(d.instruction).replace(/\bClick( on)?\b/g, 'Circle').replace(/\bType\b/g, 'Write').replace(/\bDrag\b/g, 'Write');
    return { data: { paper, same: paper === d.instruction } };
  }
  if (name === 'lessonPlanDraft') {
    // The same checks as the real job (functions/ai/lesson-plan-core.js) on a fixed answer. What was sent is kept.
    const core = await import('../../functions/ai/lesson-plan-core.js');
    const input = core.lessonPlanInput(d);
    localStorage.setItem('mockLessonPlanDraft', JSON.stringify(input));
    if (sessionStorage.getItem('mockLessonPlanFails')) throw new Error('We couldn’t fill in the plan. Try again in a moment. Your plan hasn’t changed.');
    const pair = (p: string, s: string) => ({ p, s });
    return { data: core.checkLessonPlan({
      aim: 'talk about their experiences with the present perfect', subaims: 'Write a short text about an experience', assumptions: 'Learners know the past simple',
      problems: [pair('The cards may take longer than planned.', 'Give each pair three cards.')],
      language: [{ target: 'Present perfect for experiences', sentence: 'I have been to Tokyo twice.', meaning: 'At some time before now; we don’t say when.', ccqs: 'Do we know when? No.', form: 'subject + have/has + past participle', pron: '/aɪv bɪn/', use: 'Neutral', problems: { meaning: pair('They add a finished time.', 'Use a timeline.'), form: pair('', ''), pron: pair('', ''), use: pair('', '') } }],
      stages: input.want.stages.map((id: string) => ({ id, aim: 'To prepare learners for the main task' })), tasks: input.want.tasks.map((id: string) => ({ id, minutes: 9 })),
    }, input) };
  }
  if (name === 'surveyThemes') {
    // The server's own choice of answers, its own taking out of names and its own checks, on themes sorted by a few words.
    const [S, T, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/surveys/core.js'), import('../../functions/surveys/themes-core.js'), import('./quiz-admin'), import('./auth')]);
    try {
      const got = await S.forThemes({ db: adminDb, caller: { uid: getAuth().currentUser!.uid, token: {} }, data: d } as never) as any, { input, keys } = T.themesInput(got.question, got.keyed, got.names);
      localStorage.setItem('mockSurveyThemes', JSON.stringify(input));
      if (sessionStorage.getItem('mockSurveyThemesFails')) throw Object.assign(Error('We couldn’t find themes just now. Try again in a moment. Your answers haven’t changed.'), { code: 'unavailable' });
      const sorts: [string, RegExp][] = JSON.parse(localStorage.getItem('mockSurveyThemesBy') ?? '[["More time to speak","speak|talk"],["Clearer instructions","instruction|explain"],["Useful games","game"]]').map(([n, x]: [string, string]) => [n, new RegExp(x, 'i')]);
      const said = { themes: sorts.map(([n, x]) => ({ name: n, answers: input.answers.filter((a: { text: string }) => x.test(a.text)).map((a: { n: number }) => a.n) })) };
      localStorage.setItem('mockSurveyThemesSaid', JSON.stringify(said));
      const found = T.checkThemes(said, { keys, names: got.names, count: (k: string) => got.known.get(k) ?? 0, least: got.least });
      if (found.themes.length) await S.keepSuggestion(adminDb as never, got, { ...found, keys } as never);
      return { data: { found: found.themes.length } };
    } catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  if (name === 'flashcardDrafts') {
    // The same checks as the real job (functions/ai/flashcard-drafts-core.js) on a fixed answer, which
    // has a single word and a repeat in it to be dropped. What was sent is kept for the journeys.
    const core = await import('../../functions/ai/flashcard-drafts-core.js');
    const input = core.flashcardInput(d);
    localStorage.setItem('mockFlashcardDrafts', JSON.stringify(input));
    localStorage.setItem('mockFlashcardRuns', String(Number(localStorage.getItem('mockFlashcardRuns') || 0) + 1));
    const card = (expression: string, meaning: string, example: string, picture = '', id = '') => ({ id, expression, meaning, example, picture });
    if (input.action === 'ask') {
      return { data: core.checkFlashcards({ cards: [
        card('pack a suitcase', 'put your clothes in a bag for a trip', 'I always pack a suitcase the night before.', 'open suitcase clothes'),
        card('luggage', 'bags you travel with', 'My luggage is heavy.', 'suitcase'),
        card('check in online', 'tell the airline you are coming, on its website', 'You can check in online the day before.', ''),
        card('miss a flight', 'be too late to get on a plane', 'Hurry, or we’ll miss a flight.', 'airport departure board'),
        card('Pack a suitcase', 'a repeat', 'x', ''),
        card('set off early', 'start a journey early in the day', 'We set off early to avoid the traffic.', 'road sunrise'),
        card('Would you mind …?', 'a polite way to ask someone to do something', 'Would you mind opening the window?', ''),
      ] }, input) };
    }
    const known: Record<string, [string, string, string, string]> = {
      decision: ['make a decision', 'choose what to do after thinking about it', 'I can’t make a decision about the job.', 'crossroads sign'],
      'put off': ['put off', 'move something to a later time', 'We had to put off the trip.', ''],
      'look after': ['look after', 'take care of someone or something', 'Can you look after my cat?', 'feeding cat'],
      'boarding pass': ['boarding pass', 'the paper or phone ticket you show to get on a plane', 'Have your boarding pass ready at the gate.', 'boarding pass'],
    };
    return { data: core.checkFlashcards({ cards: input.cards.map((c: { id: string; expression: string }) => {
      const k = known[c.expression.toLowerCase()] ?? [c.expression, `what “${c.expression}” means`, `I often say “${c.expression}”.`, ''];
      return card(k[0], k[1], k[2], k[3], c.id);
    }) }, input) };
  }
  if (name === 'submitAnonymousSurvey') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    if (!uid) throw Error('Sign in to answer this survey.');
    const member = await getDoc(doc(db, `classes/${d.classId}/members/${uid}`));
    if (!member.exists()) throw Error('Join this class before answering its survey.');
    const done = doc(db, `classes/${d.classId}/surveyDone/${d.surveyId}_${uid}`);
    return { data: await runTransaction(db, async (tx) => {
      if ((await tx.get(done)).exists()) return { saved: true, alreadyDone: true };
      tx.set(doc(db, `classes/${d.classId}/surveyResponses/mock-${crypto.randomUUID()}`), { surveyId: d.surveyId, itemId: d.itemId, taskId: d.taskId, answers: d.answers, at: Date.now() });
      tx.set(done, { surveyId: d.surveyId, uid, learnerId: member.data()?.learnerId ?? '', at: Date.now() });
      return { saved: true, alreadyDone: false };
    }) };
  }
  // A teacher who is a learner in another class: the real service, against the mock databases and sign-in accounts.
  // `mockLearningDown` in sessionStorage: no answer from it.
  if (name === 'learningClass') {
    if (sessionStorage.getItem('mockLearningDown')) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    const [{ learningClassService }, { adminDb }, { getAuth, mockIdentities }] = await Promise.all([import('../../functions/learning/learning-core.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser;
    try { return { data: await learningClassService(adminDb as never, mockIdentities as never, (u ? { uid: u.uid, token: { email: u.email } } : null) as never, d) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + ((e as { code?: string }).code ?? 'internal'), details: (e as { details?: unknown }).details }); }
  }
  // Out of an organisation and its classes: the real service, against the mock databases. `mockLeaverDown`: no answer from it.
  if (name === 'organisationTeacher') {
    if (sessionStorage.getItem('mockLeaverDown')) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    const [{ organisationTeacherService }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/orgs/leave-core.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser;
    try { return { data: await organisationTeacherService({ db: adminDb, rtdb: null, tools: {} } as never, (u ? { uid: u.uid, token: { email: u.email, email_verified: true } } : null) as never, d) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + ((e as { code?: string }).code ?? 'internal'), details: (e as { details?: unknown }).details }); }
  }
  // A cover teacher: the real service, against the mock databases. `mockCoverDown`: no answer from it.
  if (name === 'coverTeacher') {
    if (sessionStorage.getItem('mockCoverDown')) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    const [{ coverTeacherService }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/learning/covers.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser;
    try { return { data: await coverTeacherService({ db: adminDb, tools: {} } as never, (u ? { uid: u.uid, token: { email: u.email, email_verified: true } } : null) as never, d) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + ((e as { code?: string }).code ?? 'internal') }); }
  }
  if (name === 'resolveLearnerSignIn') {
    const record = (await getDoc(doc(db, 'classCodes', d.code))).data();
    const match = learnerNamed(record?.roster ?? [], d.name);
    if (!match) throw Object.assign(Error('We couldn’t find that class code and name.'), { code: 'functions/not-found' });
    return { data: { learnerId: match.id } };
  }
  // Who is in the class, for its notebook (functions/collab/notebook.js).
  if (name === 'openClassNotebook') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser!.uid, c = (await getDoc(doc(db, 'classes', d.classId))).data() as any;
    const cover = c.coverTeachers?.[uid], role = c.teacherId === uid ? 'teacher' : cover?.from <= Date.now() && cover?.until > Date.now() ? cover.until : c.coTeachers?.[uid]?.role === 'co' ? 'teacher' : c.coTeachers?.[uid] ? 'viewer' : 'learner';
    await set(ref(rtdb, `notebookAccess/${d.classId}/who/${uid}`), role);
    return { data: { role } };
  }
  if (name === 'claimLiveClass') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    const c = (await getDoc(doc(db, 'classes', d.classId))).data();
    if (!uid || !c || (c.teacherId !== uid && c.coTeachers?.[uid]?.role !== 'co' && !(c.coverTeachers?.[uid]?.until > Date.now()))) throw Error('Only this class’s teachers can control the live lesson.');
    await set(ref(rtdb, `classOwners/${d.classId}`), c.teacherId);
    await set(ref(rtdb, `classTeachers/${d.classId}`), Object.fromEntries(Object.entries(c.coTeachers ?? {}).filter(([, entry]) => (entry as {role?:string}).role === 'co').map(([id]) => [id, true])));
    return { data: { owner: c.teacherId } };
  }
  // The server's own code, over the stand-in database: what it refuses is refused here too.
  if (name === 'learnerDiscussionTimeline') {
    const [{ learnerDiscussionTimelineFor }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/learning/discussion-timeline.js'), import('./quiz-admin'), import('./auth')]);
    try { return { data: await learnerDiscussionTimelineFor(adminDb as never, { uid: getAuth().currentUser?.uid, token: {} } as never, d as never) }; }
    catch (e) { throw Object.assign(e as Error, { code: 'functions/' + String((e as { code?: string }).code ?? 'internal').replace('functions/', '') }); }
  }
  if (name === 'openClassChats') {
    const [{ openClassChatsFor }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/messaging/class-chat.js'), import('./quiz-admin'), import('./auth')]);
    return { data: await openClassChatsFor(adminDb as never, { uid: getAuth().currentUser?.uid, token: {} } as never, d as never) };
  }
  if (name === 'deleteConversation') {
    const [{ deleteConversationFor }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/messaging/delete.js'), import('./quiz-admin'), import('./auth')]);
    try { return { data: await deleteConversationFor(adminDb as never, { uid: getAuth().currentUser?.uid } as never, d as never) }; }
    catch (e) { throw Object.assign(e as Error, { code: 'functions/' + String((e as { code?: string }).code ?? 'internal').replace('functions/', '') }); }
  }
  if (name === 'startChat') {
    const [{ startChatFor }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/messaging/start.js'), import('./quiz-admin'), import('./auth')]);
    const me = getAuth().currentUser;
    try { return { data: await startChatFor(adminDb as never, { uid: me?.uid, token: { email: me?.email, email_verified: true } } as never, d as never, Date.now()) }; }
    catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  // Emailing something: the server's own code, and a mail server that only keeps what it is given (mockMail).
  // mockMailFail: 'EENVELOPE lena@' says the mail server refuses that address; 'ETIMEDOUT lena@' that nobody knows.
  if (name === 'emailMaterial') {
    const [{ emailMaterialFor }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/notifications/material-email-logic.js'), import('./quiz-admin'), import('./auth')]);
    const me = getAuth().currentUser as { uid: string; email?: string; emailVerified?: boolean } | null;
    const auth = { getUser: async (uid: string) => ({ email: JSON.parse(localStorage.getItem('mockauth') ?? '{}')[uid]?.email ?? ((await getDoc(doc(db, 'users', uid))).data()?.email as string | undefined) ?? (await adminDb.doc('orgs/o1').get()).get(`teachers.${uid}.email`) }) };
    const send = async (m: { to: { address: string }; attachments?: { filename: string; content: string }[] }) => {
      const [code, who] = (sessionStorage.getItem('mockMailFail') ?? '').split(' ');
      if (code && m.to.address.includes(who ?? '')) throw Object.assign(Error('The stand-in mail server refused it.'), { code, command: code === 'ETIMEDOUT' ? 'DATA' : 'RCPT TO' });
      localStorage.setItem('mockMail', JSON.stringify([...JSON.parse(localStorage.getItem('mockMail') ?? '[]'), { ...m, attachments: m.attachments?.map((f) => ({ ...f, content: f.content.length })) }]));
    };
    try {
      if (sessionStorage.getItem('mockMailLost') === 'before') throw Object.assign(Error('internal'), { code: 'functions/unavailable' });
      const data = await emailMaterialFor({ db: adminDb as never, auth, caller: { uid: me?.uid, token: { email: me?.email, email_verified: me?.emailVerified !== false } } as never, data: d as never, send: send as never, from: 'ELT Suite <hello@eltsuite.com>', learn: 'https://learn.eltsuite.com', now: Date.now() });
      if (sessionStorage.getItem('mockMailLost') === 'after') throw Object.assign(Error('internal'), { code: 'functions/unavailable' });
      return { data };
    } catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  // Calendar invitations and the door of a class's video: the server's own code. The emails are kept in mockMail.
  if (name === 'sessionInvitations' || name === 'visitorDoor' || name === 'answerVisitor') {
    const [I, V, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/notifications/session-invitations-logic.js'), import('../../functions/learning/visitors-core.js'), import('./quiz-admin'), import('./auth')]);
    const me = getAuth().currentUser as { uid: string; email?: string } | null, caller = me ? { uid: me.uid, token: { email: me.email } } : null;
    const users = { getUser: async (uid: string) => ({ email: uid === me?.uid ? me?.email : JSON.parse(localStorage.getItem('mockauth') ?? '{}')[uid]?.email, emailVerified: true }) };
    const send = async (m: object) => { localStorage.setItem('mockMail', JSON.stringify([...JSON.parse(localStorage.getItem('mockMail') ?? '[]'), m])); };
    try {
      if (sessionStorage.getItem('mockDoor') === 'down') throw Object.assign(Error('internal'), { code: 'functions/unavailable' });
      return { data: name === 'visitorDoor' ? await V.visitorDoorFor({ db: adminDb, uid: me?.uid ?? null, data: d, now: serverTime() } as never) : name === 'answerVisitor' ? await V.answerVisitorFor({ db: adminDb, caller, data: d, now: serverTime() } as never) : await I.saveSessionInvitations({ db: adminDb, auth: users, caller, data: d, send, from: 'ELT Suite <hello@eltsuite.com>', now: serverTime() } as never) };
    } catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  // Surveys: the server's own code, for the maker and for whoever answers. mockSurvey 'down' is a lost connection.
  if (name === 'surveyTranslate' || name === 'surveyAnswersNow') {
    // The server's own choice of lines and answers, its own checks and its own keeping, with a few words for AI's.
    const { adminDb } = await import('./quiz-admin'), { getAuth } = await import('./auth'), { translateWith } = await import('./survey-words');
    try {
      const { doc, getDoc } = await import('./firestore'), uid = getAuth().currentUser!.uid;
      if ((await getDoc(doc({} as never, 'aiAgreements', uid))).data()?.answer !== 'yes') throw Object.assign(Error('You haven’t agreed to AI yet, so nothing was sent.'), { code: 'failed-precondition', details: { reason: 'ai-permission', who: 'ask' } });
      return { data: await translateWith(name, adminDb as never, uid, d) };
    } catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  if (name === 'surveyDesk' || name === 'surveyDoor') {
    const [S, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/surveys/core.js'), import('./quiz-admin'), import('./auth')]);
    const me = getAuth().currentUser as { uid: string } | null;
    try {
      if (sessionStorage.getItem('mockSurvey') === 'down') throw Object.assign(Error('internal'), { code: 'functions/unavailable' });
      const now = serverTime();
      const data = name === 'surveyDesk' ? await S.surveyDeskFor({ db: adminDb, caller: me ? { uid: me.uid, token: {} } : null, data: d, now } as never) : await S.surveyDoorFor({ db: adminDb, uid: me?.uid ?? null, data: d, ip: d.token ? '203.0.113.5' : '', now } as never);
      // How long the answer takes on its way back, in milliseconds.
      const slow = Number(sessionStorage.getItem('mockSurveyMs') || 0); if (slow) await new Promise((r) => setTimeout(r, slow));
      return { data };
    } catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  // The server's own code: it looks through the learners' copy, takes the answers out and puts it in the class.
  if (name === 'givePdfToClass') {
    const [{ givePdf }, { readPdfWith }, { adminDb }, { getAuth }, pdf, { fromBase64 }] = await Promise.all([import('../../functions/learning/give-pdf-core.js'), import('../../functions/learning/read-pdf.js'), import('./quiz-admin'), import('./auth'), import('../../src/pdf/pdfData'), import('../../src/pdf/pdfData')]);
    const readPdf = async (chunks: string[]) => { const parts = chunks.map((c) => fromBase64(c)), all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; } return readPdfWith(await pdf.pdfjs(), all); };
    try { return { data: await givePdf({ db: adminDb, uid: getAuth().currentUser?.uid, token: {}, data: d, readPdf } as never) }; }
    catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: 'functions/' + code }); }
  }
  if (name === 'classFiles') {
    const [{ classFilesCall }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/learning/class-files-core.js'), import('./quiz-admin'), import('./auth')]);
    try { return { data: await classFilesCall({ db: adminDb, uid: getAuth().currentUser?.uid, token: {}, data: d } as never) }; }
    catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); if (code === 'internal') console.error(e); throw Object.assign(e as Error, { code: 'functions/' + code }); }
  }
  if (name === 'manageExam' || (name === 'assessTask' && !d.shared)) {
    const [A, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/learning/assessment.js'), import('./quiz-admin'), import('./auth')]);
    const auth = { uid: getAuth().currentUser?.uid, token: {} };
    // The end of a live lesson: this learner's answers go to the teacher.
    if (d.action === 'end') { const { takeInMine } = await import('../../functions/learning/taken-in.js'); return { data: await takeInMine(adminDb as never, auth as never, d, serverTime()) }; }
    const run = name === 'assessTask' ? A.assessTaskForLearner : d.action === 'reopen' ? A.reopenExam : d.action === 'settle' ? A.settleExam : d.action === 'extra' ? A.setExtraTime : A.runExamForLearner;
    // A slow connection: the answer comes a while after the server did the work.
    try { const data = await run(adminDb as never, auth as never, d as never, serverTime()); await new Promise((r) => setTimeout(r, Number(sessionStorage.getItem('mockAssessMs') || 0))); return { data }; }
    catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  if (name === 'assessTask' && d.shared) {
    // The server's own code, over the stand-in databases.
    const { getAuth } = await import('./auth');
    const [{ assessCopyForLearner }, { keepForTeacher }, { adminDb }, rt] = await Promise.all([import('../../functions/learning/assessment.js'), import('../../functions/learning/shared-copy.js'), import('./quiz-admin'), import('./database')]);
    const at = (path: string): Record<string, unknown> => ({
      child: (p: string) => at(path + '/' + p), get: () => rt.get({ path }), set: (v: unknown) => rt.set({ path }, v), update: (v: Record<string, unknown>) => rt.update({ path }, v),
    });
    if (d.action === 'keep') return { data: await keepForTeacher(adminDb as never, { ref: at } as never, { uid: getAuth().currentUser?.uid, token: {} } as never, d as never) };
    return { data: await assessCopyForLearner(adminDb as never, { ref: at } as never, { uid: getAuth().currentUser?.uid, token: {} } as never, d as never) };
  }
  // Pronunciation: the server's own code. The speech service is a stand-in (mock/say.ts), and says it isn't set up unless a test asks.
  if (name === 'pronunciationTry' || name === 'pronunciationSuggest') {
    const [{ addTryForLearner }, { suggestForTeacher }, { mockSpeech }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/pronunciation/tries.js'), import('../../functions/pronunciation/suggest.js'), import('./say'), import('./quiz-admin'), import('./auth')]);
    const auth = { uid: getAuth().currentUser?.uid, token: {} } as never;
    try { return { data: name === 'pronunciationTry' ? await addTryForLearner(adminDb as never, auth, d, serverTime()) : await suggestForTeacher(adminDb as never, auth, d, { service: mockSpeech, charge: async () => {}, context: async () => ({}), now: serverTime } as never) }; }
    catch (e) { const code = String((e as { code?: string }).code ?? 'internal'); throw Object.assign(e as Error, { code: code.startsWith('functions/') ? code : 'functions/' + code }); }
  }
  if (name === 'resubmitCorrection') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    const path = `classes/${d.classId}/answers/${d.taskId}_${uid}`;
    const answer = (await getDoc(doc(db, path))).data();
    if (!uid || answer?.corrections?.[d.questionId]?.status !== 'open') throw Error('This correction is not available to you.');
    await setDoc(doc(db, path), { corrections: { ...answer.corrections, [d.questionId]: { ...answer.corrections[d.questionId], status: 'resubmitted', at: Date.now() } }, waiting: true }, { merge: true });
    return { data: { saved: true } };
  }
  if (name === 'communicativeActivity') {
    const [{ runCommunicativeActivity }, { adminDb }, { getAuth }] = await Promise.all([import('../../functions/communicative/service.js'), import('./quiz-admin'), import('./auth')]);
    const user = getAuth().currentUser;
    // Firestore serialises conflicting transactions. LocalStorage alone does not;
    // use a same-origin lock so separate mock learner tabs cannot lose each other's writes.
    const execute = async () => {
      await new Promise((r) => setTimeout(r, 40)); // the move before this one, made in another tab, arrives first
      const { teacherInCopy } = await import('../../functions/communicative/partner.js'), read = async (path: string) => path.split('/').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], JSON.parse(localStorage.getItem('mockrtdb') || '{}'));
      return { data: await runCommunicativeActivity(adminDb, user ? { uid: user.uid, token: {} } : null, d, Date.now(), { teacherPlays: teacherInCopy(read) }) };
    };
    const answer = await (navigator.locks ? navigator.locks.request('mock-communicative-service', execute) : execute());
    // A slow connection: the change shows on every screen before the answer to the call comes back.
    const slow = (window as { __slowAnswer?: number }).__slowAnswer; if (slow) await new Promise((r) => setTimeout(r, slow));
    return answer;
  }
  // No lessons from before the class screens.
  if (name === 'resourceLessonLive' && d.action === 'history') return { data: { runs: [] } };
  // A lesson file taught live: the real service, against the mock databases and sign-in accounts.
  if (name === 'lessonSession') {
    // The code of a lesson started before the class screens (the fixture above): it keeps its own screen.
    if (d.action === 'join' && JSON.parse(localStorage.getItem('rll.fixture') ?? '{}').code === d.code) return { data: { legacy: true } };
    const [{ lessonSessionService }, { adminDb, adminRtdb }, { getAuth, mockIdentities }] = await Promise.all([import('../../functions/resource-hub/session.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser;
    const run = async () => ({ data: await lessonSessionService(adminDb, u ? { uid: u.uid, token: { email: u.email } } : null, d, Date.now(), { realtime: adminRtdb, identities: mockIdentities }) });
    return navigator.locks ? navigator.locks.request('mock-lesson-session', run) : run();
  }
  if (name === 'quizShow') {
    if (d.action === 'end' && sessionStorage.getItem('mockQuizEndFailure')) {
      sessionStorage.removeItem('mockQuizEndFailure');
      throw Error('The game could not be ended. Please try again.');
    }
    // The real quiz service, against the mock databases. The signed-in user (if any) is the caller.
    const [{ quizService }, { adminDb, adminRtdb }, { getAuth }] = await Promise.all([import('../../functions/quiz/service.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser;
    try {
      return { data: await quizService(adminDb, adminRtdb, u ? { uid: u.uid, token: { email: u.email } } : null, d) };
    } catch (e) {
      throw Object.assign(Error((e as Error).message), { code: 'functions/' + ((e as { code?: string }).code ?? 'internal') });
    }
  }
  if (name === 'checkSubTask') {
    const { getAuth } = await import('./auth');
    const uid = getAuth().currentUser?.uid;
    const answerPath = `classes/${d.classId}/answers/${d.taskId}_${uid}`;
    const taskPath = `classes/${d.classId}/items/${d.itemId}/tasks/${d.taskId}`;
    const answer = (await getDoc(doc(db, answerPath))).data();
    const task = (await getDoc(doc(db, taskPath))).data();
    if (!answer || !task || answer.learnerUid !== uid) throw Error('You don’t have access to this task.');
    if (d.action === 'check' && answer.checked) throw Error('You’ve already checked this task.');
    const content = task.restricted ? (await getDoc(doc(db, `${taskPath}/private/body`))).data()?.content : task.content;
    const parts: any[] = [];
    const walk = (node: any) => { if (node?.type === 'subTask') parts.push(node); node?.content?.forEach(walk); };
    walk(content);
    const { questionIds, isAnswered, scoreTask, toMarkIds } = await import('../../src/lib/questions');
    const { waitingFlag } = await import('../../src/lib/needs');
    const questionResponses = { ...(answer.responses ?? {}) };
    const sharedPicks: string[] = [];
    const findSharedPicks = (node: any) => { if (node?.type === 'randomPick' && node.attrs?.play === 'class' && node.attrs?.id) sharedPicks.push(String(node.attrs.id)); node?.content?.forEach(findSharedPicks); };
    findSharedPicks(content);
    await Promise.all(sharedPicks.map(async (id) => { const pick = (await getDoc(doc(db, `classes/${d.classId}/picks/${d.taskId}_${id}`))).data(); if (pick) questionResponses[id] = { h: pick.h ?? [], b: pick.b ?? [] }; }));
    const groups = parts.map((node, i) => ({ id: String(node.attrs?.id || `st${i}`), qs: questionIds(node, questionResponses) }));
    const all = questionIds(content, questionResponses);
    if (!groups.length || !all.length || all.some((q: any) => !groups.some((g) => g.qs.some((p: any) => p.id === q.id)))) throw Error('This task checks all your answers together.');
    const target = groups.find((g) => g.id === d.partId);
    if (d.action === 'check' && (!target || !target.qs.some((q: any) => isAnswered(answer.responses?.[q.id])))) throw Error('Answer at least one question in this part first.');
    const checkedParts = d.action === 'check' && !answer.checkedParts?.includes(d.partId) ? [...(answer.checkedParts ?? []), d.partId] : answer.checkedParts ?? [];
    const fullKey = (await getDoc(doc(db, `${taskPath}/private/key`))).data() ?? {};
    const visibleIds = new Set(groups.filter((g) => checkedParts.includes(g.id)).flatMap((g) => g.qs.map((q: any) => q.id)));
    const key = Object.fromEntries(Object.entries(fullKey).filter(([id]) => visibleIds.has(id)));
    localStorage.setItem('lastSubtaskKey', JSON.stringify(key));
    const complete = groups.filter((g) => g.qs.length).every((g) => checkedParts.includes(g.id));
    if (d.action === 'check') await setDoc(doc(db, answerPath), { checkedParts, ...(complete ? { checked: true, ...scoreTask(all, fullKey, answer.responses ?? {}), toMark: toMarkIds(all, fullKey, answer.responses ?? {}), waiting: waitingFlag({ toMark: toMarkIds(all, fullKey, answer.responses ?? {}), marks: answer.marks, corrections: answer.corrections }), submittedAt: Date.now(), attempts: (answer.attempts ?? 0) + 1 } : {}) }, { merge: true });
    return { data: { checkedParts, key, complete } };
  }
  if (name === 'signInAs') {
    const u = JSON.parse(localStorage.getItem('mockauth') || '{}')[d.uid];
    if (!u) throw Object.assign(new Error('There is no account like that.'), { code: 'functions/not-found' });
    return { data: { token: 'pass:' + d.uid, name: u.displayName } };
  }
  if(name==='deleteAccount'){if(localStorage.getItem('mockDeleteError'))throw Error(localStorage.getItem('mockDeleteError')!);localStorage.setItem('mockDeleteRequest',JSON.stringify(d));await setDoc(doc(db,`accounts/${d.uid}`),{suspended:true,deletionRequested:true},{merge:true});return {data:{accepted:true}};}
  // The real service, against the mock databases and sign-in accounts.
  if (name === 'renameLearner' || name === 'moveLearner') {
    if (sessionStorage.getItem('mockLearnerOffline')) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    const [{ renameLearnerIn, moveLearnerTo }, { adminDb }, { getAuth, mockIdentities }] = await Promise.all([import('../../functions/learners/change.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser, auth = u ? { uid: u.uid, token: {} } : null;
    try { return { data: name === 'renameLearner' ? await renameLearnerIn(adminDb as never, auth as never, d as never) : await moveLearnerTo(adminDb as never, mockIdentities as never, auth as never, d as never) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + (e as { code?: string }).code }); }
  }
  if (name === 'giveLearnerPin') {
    if (sessionStorage.getItem('mockLearnerOffline')) throw Object.assign(new Error('internal'), { code: 'functions/internal' });
    const [{ giveNewPin }, { adminDb }, { getAuth, mockIdentities }] = await Promise.all([import('../../functions/learners/new-pin.js'), import('./quiz-admin'), import('./auth')]);
    const u = getAuth().currentUser;
    try { return { data: await giveNewPin(adminDb as never, mockIdentities as never, (u ? { uid: u.uid, token: { email: u.email } } : null) as never, d as never) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + ((e as { code?: string }).code ?? 'internal') }); }
  }
  if (name === 'deletedLesson') {
    const [{ getAuth }, { deletedLesson }] = await Promise.all([import('./auth'), import('./beside')]);
    try { return { data: await deletedLesson(getAuth().currentUser?.uid, d) }; }
    catch (e) { throw Object.assign(new Error((e as Error).message), { code: 'functions/' + (e as { code?: string }).code }); }
  }
  if(name==='deleteLearnerIdentity'){
    const {getAuth}=await import('./auth');
    const uid=getAuth().currentUser?.uid;
    const data=JSON.parse(localStorage.getItem('mockfs')||'{}');
    const c=data[`classes/${d.classId}`];
    if(!uid||!c||(c.teacherId!==uid&&c.coTeachers?.[uid]?.role!=='co'))throw Error('Only a class teacher can remove learners.');
    const learner=data[`classes/${d.classId}/learners/${d.learnerId}`];
    if(learner?.authUid){
      const profile=data[`users/${learner.authUid}`];
      if(profile&&(profile.role!=='learner'||profile.classId!==d.classId||profile.learnerId!==d.learnerId))throw Error('This sign-in account belongs to someone else.');
      const authUsers=JSON.parse(localStorage.getItem('mockauth')||'{}');delete authUsers[learner.authUid];localStorage.setItem('mockauth',JSON.stringify(authUsers));
    }
    // Our server's own triggers, a moment after the class's page has taken the learner out.
    setTimeout(() => void Promise.all([import('../../functions/messaging/class-chat.js'), import('../../functions/messaging/class-shut.js'), import('./quiz-admin'), import('./firestore')]).then(async ([chat, shut, { adminDb }, { deleteField }]) => {
      await chat.classChatFor(adminDb as never, d.classId as never);
      await shut.learnerLeft(adminDb as never, d.classId as never, d.learnerId as never, deleteField() as never);
    }).catch((e) => console.error(e)), 800);
    return {data:{deleted:true}};
  }
  if(name==='deleteClass'){
    const {getAuth}=await import('./auth');const {deleteDoc}=await import('./firestore');
    const read=()=>JSON.parse(localStorage.getItem('mockfs')||'{}');
    const c=read()[`classes/${d.classId}`];
    if(!c)return {data:{deleted:true}};
    if(c.teacherId!==getAuth().currentUser?.uid)throw Error('Only the class’s own teacher can delete it.');
    if(c.status!=='deleted')throw Error('Move the class to Recently deleted first.');
    const authUsers=JSON.parse(localStorage.getItem('mockauth')||'{}');
    for(const [path,row] of Object.entries<any>(read())){
      if(!path.startsWith(`classes/${d.classId}/`))continue;
      if(/^classes\/[^/]+\/learners\/[^/]+$/.test(path)&&row.authUid){delete authUsers[row.authUid];await deleteDoc(doc(db,`users/${row.authUid}`));}
      await deleteDoc(doc(db,path));
    }
    localStorage.setItem('mockauth',JSON.stringify(authUsers));
    await deleteDoc(doc(db,`classCodes/${c.classCode}`));
    await deleteDoc(doc(db,`classes/${d.classId}`));
    return {data:{deleted:true}};
  }
  if(name==='adminAiCosts')return (await import('./ai-costs')).aiCosts(d);
  if(name==='appliedLinguistics')return (await import('./linguistics')).linguistics(d);
  if (d.action === 'activities' && localStorage.getItem('mockAiPause')) await new Promise<void>(resolve => { const timer=setInterval(()=>{if(!localStorage.getItem('mockAiPause')) {clearInterval(timer);resolve();}},50); });
  // A picture from a description: a small drawing, or a problem when the words say FAIL_TEST.
  if(name==='briefImage') {
    localStorage.setItem('mockBriefImage',JSON.stringify([...JSON.parse(localStorage.getItem('mockBriefImage')||'[]'),d.brief]));
    if(localStorage.getItem('mockBriefImageDelayMs'))await new Promise(r=>setTimeout(r,Number(localStorage.getItem('mockBriefImageDelayMs'))));
    if(d.brief.scene.includes('FAIL_TEST'))throw Object.assign(Error('internal'),{code:'functions/unavailable'});
    if(d.brief.scene.includes('LIMIT_TEST'))throw Object.assign(Error('Lesson images: you have used your 12 daily uses.'),{code:'functions/resource-exhausted'});
    const canvas=document.createElement('canvas');canvas.width=480;canvas.height=320;
    const g=canvas.getContext('2d')!;g.fillStyle='#bcd8e6';g.fillRect(0,0,480,320);g.fillStyle='#8fb27f';g.fillRect(0,210,480,110);
    g.fillStyle='#f0c14b';g.beginPath();g.arc(390,70,34,0,7);g.fill();g.fillStyle='#c8764a';g.fillRect(150,170,180,70);
    return {data:{data:canvas.toDataURL('image/jpeg',0.9),alt:d.brief.alt}};
  }
  if(name==='teachingDefinition') {
    const canvas=document.createElement('canvas');canvas.width=480;canvas.height=360;
    const g=canvas.getContext('2d')!,box=(c:string,x:number,y:number,w:number,h:number)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    box('#cfe3ee',0,0,480,150);box('#7fa56b',0,110,480,250);box('#6aa5c9',150,130,150,230);g.fillStyle='#8fb87a';g.beginPath();g.ellipse(80,330,190,120,0,0,7);g.fill();g.fillStyle='#f2c14e';g.beginPath();g.arc(390,56,28,0,7);g.fill();box('#c8764a',60,250,90,44);box('#f6efe2',72,258,66,28);
    const picture={status:'ready',style:d.classId?'bright':'editorial',data:canvas.toDataURL('image/jpeg')};
    const {fields}=await import('../../functions/definitions/contract.js');
    return {data:{requestId:d.requestId,picture,illustration:{useful:true,prompt:'A grassy bank beside a river.',alt:'A grassy bank beside a river.',reason:'A picture makes this meaning clear.'},data:{...Object.fromEntries(fields.map(k=>[k,''])),pos:'noun',meaning:'The land at the side of a river.',example:'We sat on the river bank.',ipa:'/bæŋk/',collocations:'river bank',mistakes:'Here, bank is land beside water, not a place for money.'},translations:[],needsContext:false,note:'The river context selects the land meaning; wording is kept simple for A1.',level:'A1',ageGroup:'Young learners'}};
  }
  // The weekly allowance (functions/ai/weekly.js), off unless a test turns it on. `mockWeek` in localStorage: { amount,
  // used } in millionths of a dollar, `shared` or `noLimit`. The estimates are the real ones.
  if (name === 'aiWeek') {
    const set = (await getDoc(doc(db, 'aiWeeklySettings', 'control'))).data();
    if (!set?.on) return { data: { on: false } };
    const m = { amount: set.plans.teacher, used: 0, ...JSON.parse(localStorage.getItem('mockWeek') ?? '{}') }, share = (n: number) => (m.amount ? (n / m.amount) * 100 : 0);
    if (m.noLimit) return { data: { on: true, noLimit: true } };
    return { data: { on: true, noLimit: false, none: !m.amount, shared: !!m.shared, startsAgainAt: Date.now() + 3 * 864e5, ...(m.monthOut ? { monthOut: true, monthStartsAgainAt: nextMonth() } : {}), usedPercent: Math.min(100, share(m.used)), jobs: Object.fromEntries(Object.entries(JOB_RATES).map(([k, r]) => [k, [share(r.base), share(r.unit)]])) } };
  }
  if (name === 'adminAiUsage') {
    const START = 1150000, control = doc(db, 'aiWeeklySettings', 'control'), worth = { task: JOB_RATES.taskMake.base, picture: JOB_RATES.picture.base, plan: JOB_RATES.lessonPlan.base };
    const week = { on: false, plans: { free: START, teacher: START, ai: START, video: START, school: START }, version: 0, monthCapMicroUsd: 20000000, ...((await getDoc(control)).data() ?? {}) } as { on: boolean; plans: Record<string, number>; version: number; monthCapMicroUsd: number };
    if (d.action === 'weekSave') {
      if (d.version !== week.version) throw Error('Another super admin changed the weekly allowance. Reload it before saving.');
      await setDoc(doc(db, 'publicSettings', 'aiWeek'), { on: d.on });
      const cap = d.on ? { monthCapMicroUsd: week.on ? d.monthCapMicroUsd ?? week.monthCapMicroUsd : 100000000 } : {};
      await setDoc(control, { on: d.on, plans: d.plans, version: week.version + 1, ...cap });
      Object.assign(week, { on: d.on, plans: d.plans, version: week.version + 1, monthCapMicroUsd: 20000000, ...cap });
    }
    if (d.action === 'weekGet' || d.action === 'weekSave') return { data: { ...week, worth, startMicroUsd: START, capBeforeMicroUsd: 20000000, capOnMicroUsd: 100000000, ...((n) => ({ monthUsedMicroUsd: n, sharedUsedMicroUsd: n, monthOut: week.monthCapMicroUsd - n < 440000, monthStartsAgainAt: nextMonth(), pricesGoodUntil: Date.now() + Number(localStorage.getItem('mockPriceDays') ?? 90) * 864e5, modelsClosing: closingSoon(JSON.parse(localStorage.getItem('mockAiRouting') || '{}').routes ?? {}, Number(localStorage.getItem('mockAiNow')) || Date.parse('2026-12-29T12:00:00Z')) }))(Number(localStorage.getItem('mockMonthUsed') ?? 6240000)) } };
    if (d.action === 'weekLookBack') return { data: { complete: true, unknown: 2, weeks: [['2026-11-30', 6, 0, 910000, 240000], ['2026-12-07', 9, 1, 1480000, 310000], ['2026-12-14', 8, 1, 1220000, 290000], ['2026-12-21', 3, 0, 400000, 120000]].map(([week, teachers, over, highestMicroUsd, typicalMicroUsd]) => ({ week, teachers, over, highestMicroUsd, typicalMicroUsd })) } };
    if(d.action==='releaseGet'||d.action==='releaseSave'){const r=doc(db,'aiFeatureReleases','settings');const prev=(await getDoc(r)).data()??{};if(d.action==='releaseSave')await setDoc(r,{states:d.states,version:(prev.version??0)+1});const value=(await getDoc(r)).data()??{};return {data:{features:AI_FEATURES,states:value.states??{},version:value.version??0}};}

    const ref=doc(db,'aiAllowances',d.uid),old=(await getDoc(ref)).data()??{};
    if(d.action==='save'){
      if(d.limits.song===999)throw Error('Test save unavailable. Your changes have not been saved.');
      await setDoc(ref,{limits:d.limits,testingAccess:d.testingAccess??[],version:(old.version??0)+1,weeklyMicroUsd:d.weeklyMicroUsd??null});
    }
    const current=(await getDoc(ref)).data()??{},has=(await getDoc(doc(db,'accounts',d.uid))).data() as {plan?:string;org?:string}|undefined,plan=has?.org?'school':has?.plan??'free';
    return {data:{features:AI_FEATURES,limits:current.limits??{},testingAccess:current.testingAccess??[],version:current.version??0,counts:{song:2,lyrics:4},day:new Date().toISOString().slice(0,10),isAdmin:d.uid==='teacher1',week:{worth,on:week.on,plan,planMicroUsd:week.plans[plan],ownMicroUsd:current.weeklyMicroUsd??null,amountMicroUsd:current.weeklyMicroUsd??week.plans[plan],usedMicroUsd:week.on?460000:0,heldMicroUsd:0,kinds:week.on?[{kind:'Lesson plans',microUsd:300000},{kind:'Pictures',microUsd:160000}]:[],startsAgainAt:Date.now()+3*864e5}}};
  }
  // The owner's Cantonese app: a made-up voice and a small list of phrases (mock/cantonese.ts).
  if (name.startsWith('cantonese')) return { data: await (await import('./cantonese')).answer(name, d) };
  // The AI voice (functions/speech/spoken-words.js): a short tone for everything, already made unless a test says so.
  // `mockSpoken` in localStorage: 'down' never answers with a sound, 'new' has nothing ready, a number is how long a new
  // sound takes. window.__spokenWords lists what was asked for.
  if (name === 'spokenWords') {
    const how = localStorage.getItem('mockSpoken') ?? '';
    ((window as any).__spokenWords ??= []).push(...d.items.map((i: any) => ({ ...i, action: d.action, ...(d.code ? { code: d.code } : {}) })));
    if (d.action === 'look' && how) return { data: { sounds: d.items.map(() => ({})) } };
    if (/^\d+$/.test(how)) await new Promise((r) => setTimeout(r, Number(how)));
    if (how === 'down') return { data: { sounds: d.items.map(() => ({ why: 'unavailable' })) } };
    // A quarter of a second, a little longer for each new thing said: its length says which one it is (test/heard.mjs).
    const saidBy: any[] = ((window as any).__saidBy ??= []);
    const tone = (item: any) => {
      const key = JSON.stringify(item); let at = saidBy.findIndex((x) => x && JSON.stringify(x) === key);
      if (at < 0) { at = Math.max(1000, saidBy.length); saidBy[at] = item; }
      const n = at * 4, wav = new DataView(new ArrayBuffer(44 + n * 2)), word = (p: number, w: string) => [...w].forEach((c, i) => wav.setUint8(p + i, c.charCodeAt(0)));
      word(0, 'RIFF'); wav.setUint32(4, 36 + n * 2, true); word(8, 'WAVEfmt '); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, 16000, true); wav.setUint32(28, 32000, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); word(36, 'data'); wav.setUint32(40, n * 2, true);
      for (let i = 0; i < n; i++) wav.setInt16(44 + i * 2, Math.sin(i / 6) * 3000, true);
      let bytes = ''; for (const b of new Uint8Array(wav.buffer)) bytes += String.fromCharCode(b);
      return btoa(bytes);
    };
    return { data: { sounds: d.items.map((i: any) => ({ sound: tone(i) })) } };
  }
  if (name === 'recordingVoiceOptions') {
    if (localStorage.getItem('mockVoiceOptionsError')) throw Error('Voice catalogue temporarily unavailable.');
    const model = localStorage.getItem('mockSpeechModel') || 'gpt-realtime-2.1-mini';
    const eleven = model.startsWith('eleven_'), google = model.startsWith('gemini-');
    return { data: { provider: eleven ? 'ElevenLabs' : google ? 'Google Cloud' : 'OpenAI', model, supportsAccent: !eleven, supportsDirections: !eleven,
      voices: eleven ? [{ id: 'elevenlabs:fixture-voice-a', label: 'Alex', nativeAccent: 'British', previewURL: 'https://voices.example.test/alex.mp3' }, { id: 'elevenlabs:fixture-voice-b', label: 'Sam', nativeAccent: 'American' }] : google ? [{ id: 'google:Kore', label: 'Kore' }, { id: 'google:Puck', label: 'Puck' }] : ['marin','cedar','coral','ash','sage','verse','alloy','ballad','echo','shimmer'].map(id => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
    } };
  }
  if (name === 'recordingSpeech') {
    const model = localStorage.getItem('mockSpeechModel') || 'gpt-realtime-2.1-mini';
    if (d.expectedModel && d.expectedModel !== model) throw Object.assign(Error('The voice model changed. Reload the available voices.'), { code: 'functions/failed-precondition' });
    if (model.startsWith('eleven_') !== d.voice.startsWith('elevenlabs:') || model.startsWith('gemini-') !== d.voice.startsWith('google:')) throw Error('Choose a voice from the current provider.');
    if (localStorage.getItem('mockVoiceDelayMs')) await new Promise(r => setTimeout(r, Number(localStorage.getItem('mockVoiceDelayMs'))));
    localStorage.setItem('mockSpeechRequest', JSON.stringify(d));
    localStorage.setItem('mockVoiceCallCount',String(Number(localStorage.getItem('mockVoiceCallCount')||0)+1));
    if (d.text.includes('FAIL_TEST') || d.text === localStorage.getItem('mockVoiceFailOn')) throw Object.assign(Error('We couldn’t make this voice.'), { details: { charged: false } });
    // One second a line, or as long as the words take when a test needs people over each other.
    const n=localStorage.getItem('mockVoiceByLength')?Math.round(24000*Math.max(0.4,d.text.length/14)):24000,bytes=new Uint8Array(n*2), view=new DataView(bytes.buffer);
    for(let i=0;i<n;i++)view.setInt16(i*2,Math.sin(i/24000*Math.PI*440)*8000,true);
    let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
    return {data:{pcm:btoa(binary),rate:24000,transcript:model.startsWith('gemini-')?'':d.text}};
  }
  // The same talk made messy. The stand-in uses the version made in code.
  if (name === 'recordingDialogue' && d.rewrite) {
    if (localStorage.getItem('mockRewriteFail')) { localStorage.removeItem('mockRewriteFail'); throw Error('No answer.'); }
    localStorage.setItem('mockRewrite', JSON.stringify(d.rewrite));
    const {messyScript}=await import('../../functions/speech/messy.js');
    return {data:{lines:messyScript(d.rewrite.lines,d.rewrite.keep),by:'ai'}};
  }
  if (name === 'recordingDialogue') return {data:{lines:Array.from({length:d.turns},(_,i)=>({speaker:d.speakers[i%d.speakers.length].id,text:i%2?'Of course. I meant this Friday, not Thursday.':'Sorry, could you clarify which day you mean?',direction:d.name?'':'Natural conversational English'})),
    ...(d.name?{title:'Moving the meeting',people:d.speakers.map((s,i)=>({id:s.id,name:d.name.includes(s.id)?['Alex','Priya','Sam','Maya','Leo','Nina','Tom','Ana'][i]:s.name,voice:i%2?'higher':'lower'}))}:{})}};
  if (name === 'convertVideo') {
    // The stand-in gives back the same file under the name of an MP4, or refuses when a test asks it to.
    if (localStorage.getItem('mockConvertFail')) { localStorage.removeItem('mockConvertFail'); throw Error('Conversion failed.'); }
    await new Promise(r => setTimeout(r, Number(localStorage.getItem('mockConvertMs') || 0)));
    const {getDoc,collection}=await import('./firestore');
    const from=(await getDoc(doc(db,'videoAssets',d.assetId))).data();
    if(!from?.temp||from.type!=='video/webm')throw Error('Not a video to convert.');
    const ref=doc(collection(db,'videoAssets'));
    await setDoc(ref,{...from,type:'video/mp4'});
    for(let n=0;n<from.parts;n++)await setDoc(doc(db,'videoAssets',ref.id,'parts',String(n)),(await getDoc(doc(db,'videoAssets',d.assetId,'parts',String(n)))).data());
    localStorage.setItem('mockConverted',JSON.stringify({assetId:d.assetId,size:from.size,duration:from.duration}));
    return {data:{assetId:ref.id,parts:from.parts}};
  }
  if (name === 'videoStudio') {
    if(d.action==='generate'&&localStorage.getItem('mockVideoDelayMs'))await new Promise(r=>setTimeout(r,Number(localStorage.getItem('mockVideoDelayMs'))));
    const {getAuth}=await import('./auth'); const uid=getAuth().currentUser?.uid||'teacher1';
    if(d.action==='status') return {data:{enabled:true,plannerEnabled:true,simulated:true,model:'gen4.5',usdPerSecond:.12}};
    if(d.action==='plan') return {data:{status:'complete',plan:{title:'At the fruit shop',learningAim:'Ask politely for fruit using Can I have…?',scenes:[{title:'Meet the shopkeeper',prompt:'A friendly original fox and rabbit at a colourful fruit shop. The fox points at apples.',script:'Can I have an apple, please?',duration:5,question:'What does the fox want?',answer:'An apple.',teacherNotes:'Pause and let learners answer with a partner.'},{title:'Your turn',prompt:'The same fox smiles as the rabbit offers an apple at the fruit shop.',script:'Here you are. Thank you!',duration:5,question:'Ask for your favourite fruit.',answer:'Can I have a banana, please?',teacherNotes:'Pairs take turns being the customer and shopkeeper.'}]}}};
    if(d.action==='share'){await setDoc(doc(db,'videoAssets',d.assetId),{org:d.org,readers:d.readers},{merge:true});return {data:{saved:true}};}
    if(d.action==='cancel') return {data:{status:'cancelled'}};
    if(d.action==='generate') return {data:{jobId:d.requestId,status:'working'}};
    if(d.action==='poll') return {data:{status:'complete',assetId:localStorage.getItem('videoTestSource')}};
    if(d.action==='character'||d.action==='scene') {
      const {getDocs,collection}=await import('./firestore');
      const found=(await getDocs(collection(db,'videoAssets'))).docs.find(x=>x.data().owner===uid&&x.data().kind==='character');
      if(!found)throw Error('Make fixture media first.');
      const data=found.data(),ref=doc(collection(db,'videoAssets'));await setDoc(ref,{...data,name:d.name,description:d.prompt,visualStyle:d.visualStyle,kind:d.action==='scene'?'image':'character',provenance:{provider:'Test stand-in',prompt:d.prompt,references:d.references}});
      for(let n=0;n<data.parts;n++){const part=await getDoc(doc(db,'videoAssets',found.id,'parts',String(n)));await setDoc(doc(db,'videoAssets',ref.id,'parts',String(n)),part.data());}
      return {data:{assetId:ref.id,status:'complete'}};
    }
  }
  if(name==='recordingSongLesson'){
    if(sessionStorage.getItem('mockSongLessonFailure')){sessionStorage.removeItem('mockSongLessonFailure');throw Error('We couldn’t find this lesson. Choose another one.');}
    const data=JSON.parse(localStorage.getItem('mockfs')||'{}'),c=data['classes/'+d.lesson.classId],l=data['classes/'+d.lesson.classId+'/items/'+d.lesson.itemId];
    if(!c||!l)throw Error('We couldn’t find this lesson. It may have been deleted.');
    return {data:{reference:d.lesson,title:l.title,className:c.name,level:c.level,audience:classProfile(c as never)?.ageGroup||'',focus:l.speakingFocus||'Practise the language from this lesson.',tasks:[{title:'Lesson vocabulary',instructions:'Use target words.',text:'Morning routines and daily activities.'}]}};
  }
  if(name==='recordingSongStems'){
    const key='mockSongs',jobs=JSON.parse(sessionStorage.getItem(key)||'{}'),job=jobs[d.id];if(!job)throw Error('Song not found.');
    job.stems={status:'working',progress:.25};sessionStorage.setItem(key,JSON.stringify(jobs));
    const delay=Number(sessionStorage.getItem('mockStemDelayMs')||0);if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
    if(sessionStorage.getItem('mockStemFail')){sessionStorage.removeItem('mockStemFail');job.stems={status:'failed',error:'Track preparation failed. Your original song is kept.',progress:0};}else job.stems={status:'complete',progress:1};
    sessionStorage.setItem(key,JSON.stringify(jobs));return {data:{status:job.stems.status}};
  }
  if (['recordingLyrics','recordingSong','recordingSongResult'].includes(name)) {
    const key='mockSongs', jobs=JSON.parse(sessionStorage.getItem(key)||'{}');
    if(name!=='recordingSongResult'){
      localStorage.setItem('mockSongLastRequest',JSON.stringify({name,...d}));
      const delay=Number(sessionStorage.getItem('mockSongDelayMs')||0);if(delay>0)await new Promise(resolve=>setTimeout(resolve,Math.min(delay,5000)));
      if(d.brief.style.includes('FAIL_TEST'))throw Object.assign(Error('The song couldn’t be made just now.'),{details:{charged:false}});
      jobs[d.id]={kind:name==='recordingLyrics'?'lyrics':'song',lyrics:d.brief.lyrics};sessionStorage.setItem(key,JSON.stringify(jobs));return {data:{status:'complete'}};
    }
    const job=jobs[d.id];if(!job)throw Object.assign(Error('Creation not found. Your lyrics are kept.'),{code:'functions/not-found'});
    if(job.kind==='lyrics')return {data:{status:'complete',title:'Here we go',lyrics:'Every morning, here we go!\nTime to learn and time to grow!'}};
    if(d.metaOnly)return {data:{status:'complete',stems:job.stems||null}};
    const bytes=new Uint8Array(44+240000),view=new DataView(bytes.buffer),write=(at:number,s:string)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);};
    write(0,'RIFF');view.setUint32(4,bytes.length-8,true);write(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,240000,true);
    for(let i=0;i<120000;i++)view.setInt16(44+i*2,Math.sin(i*(d.stem==='instrumental'?.05:.1))*(d.stem?1500:3000),true);
    let binary='';for(const byte of bytes)binary+=String.fromCharCode(byte);
    return {data:{status:'complete',audio:btoa(binary),mime:'audio/wav',providerLyrics:job.lyrics,stems:job.stems||null}};
  }
  if (name === 'recordingTranscript') return {data:{segments:[{speaker:'A',text:'Could you explain that?',start:0,end:.4},{speaker:'B',text:'Of course.',start:.5,end:1}]}};
  if (name === 'writingFeedback') {
    // The service's own checks on the draft (functions/writing/index.js), with a stand-in for what the model sends.
    const {setDoc,doc,getDoc}=await import('./firestore'),{checkDraft}=await import('../../functions/ai/writing-feedback.js'),{cleanFeedback}=await import('../../functions/ai/feedback-choice.js'),{textOf}=await import('../../src/lib/questions'),{lineOf}=await import('../../functions/ai/class-mistakes.js'),{DEFAULT_CODES}=await import('../../src/lib/annotations');
    const cls=['classes',d.classId] as const,task=(await getDoc(doc({},...cls,'items',d.itemId,'tasks',d.taskId))).data(),a=(await getDoc(doc({},...cls,'answers',`${d.taskId}_${d.learnerUid}`))).data();
    let node:{attrs:Record<string,unknown>}|null=null;const visit=(n:{attrs?:Record<string,unknown>;content?:never[]})=>{if(n?.attrs?.id===d.qid)node=n as never;n?.content?.forEach(visit);};visit(task!.content);
    const text=textOf(a!.responses[d.qid]),choice=cleanFeedback(node!.attrs.getsBack)!,fixture=JSON.parse(localStorage.getItem('writingFixture')||'{}')[d.learnerUid]??{};
    const value={well:'You give a clear reason for your opinion.',next:'Check the verb after “he”, “she” or a name.',task:{parts:[{asks:'Say what you think',done:'yes',quote:text.split(/\s+/).slice(0,3).join(' ')}],tip:''},marks:[],rest:[],forTeacher:'A clear text. The verbs are the thing to work on.',checked:[],criteria:(choice.guide?.criteria??[]).map(c=>({name:c.name,mark:Math.round(c.max*.66),why:'The ideas are easy to follow.',quote:''})),...fixture};
    const draft=checkDraft(value,{text,minWords:Number(node!.attrs.minWords)||0,choice,codes:DEFAULT_CODES,full:choice.guide});
    const mistakes=draft.marks.filter((m:{codes:string[]})=>m.codes[0]!=='✓').map((m:{codes:string[];quote:string;fix:string})=>({label:DEFAULT_CODES.find(c=>c.code===m.codes[0])?.meaning,quote:m.quote,fix:m.fix,line:lineOf(text,m.quote)}));
    const id=`write_${d.taskId}_${d.learnerUid}_${d.qid}`;
    await setDoc(doc({},...cls,'feedbackChecks',id),{kind:'write',taskKey:`write_${d.taskId}_${d.qid}`,link:`/writing-feedback/read/${d.classId}/${d.itemId}/${d.taskId}/${d.qid}`,title:task!.title,uid:d.learnerUid,name:'Learner',itemId:d.itemId,taskId:d.taskId,qid:d.qid,draft,mistakes,state:'waiting',opened:false,edit:null,at:Date.now()});
    return {data:{id}};
  }
  if (name === 'speakingTask') {
    const {setDoc,doc,getDoc}=await import('./firestore');
    if(d.action==='configure'){await setDoc(doc({},'classes',d.classId,'speakingActivities',d.activityId),{...d.config,enabled:d.enabled!==false});return {data:{saved:true}};}
    if(d.action==='wake')return {data:{awake:true}};
    if(d.action==='start'&&localStorage.getItem('mockTeachersAiUsed'))throw Object.assign(Error('Your teacher’s AI help has run out for this week. Your work is safe. Your teacher can tell you what to do next.'),{code:'functions/resource-exhausted',details:{weekly:true,learner:true}});
    if(d.action==='start'){
      const config=(await getDoc(doc({},'classes',d.classId,'speakingActivities',d.activityId))).data();
      const focus=config.feedbackMode==='learner'?config.focusOptions[d.focusChoice]:config.focus;
      const deadline=Date.now()+(new URLSearchParams(location.search).has('fakeRtc')?(Number(new URLSearchParams(location.search).get('talkFor'))||4)*1000:config.seconds*1000);
      const {getAuth}=await import('./auth');const uid=getAuth().currentUser?.uid;
      await setDoc(doc({},'classes',d.classId,'speakingActivities',d.activityId,'sessions','test-session'),{uid,name:'Mia',preview:d.preview===true,config:{...config,focus},startedAt:Date.now(),deadline,status:'connecting',turns:[]});
      return {data:{sdp:'test-answer',sessionId:'test-session',deadline,seconds:config.seconds,focus}};
    }
    if(d.action==='progress'){await setDoc(doc({},'classes',d.classId,'speakingActivities',d.activityId,'sessions',d.sessionId),{turns:d.turns,status:d.status,help:d.help},{merge:true});return {data:{saved:true}};}
    if(d.action==='give'){
      const {givenFeedback}=await import('../../functions/speaking/feedback.js');
      for(const g of d.give as {sessionId:string;edit?:unknown}[]){
        const held=doc({},'classes',d.classId,'feedbackChecks','talk_'+g.sessionId),c=(await getDoc(held)).data();
        const feedback=givenFeedback(c!.draft,g.edit??c!.edit) as {crit?:Record<string,number|null>};
        await setDoc(doc({},'classes',d.classId,'speakingActivities',d.activityId,'sessions',g.sessionId),{feedback,...(feedback.crit?{teacherCrit:feedback.crit}:{}),feedbackState:'complete',status:'complete',checkedBy:'teacher-1'},{merge:true});
        await setDoc(held,{state:'given',givenAt:Date.now(),...(g.edit?{edit:g.edit}:{})},{merge:true});
      }
      return {data:{sent:d.give.length}};
    }
    if(d.action==='mark'){const ref=doc({},'classes',d.classId,'speakingActivities',d.activityId,'sessions',d.sessionId),was=(await getDoc(ref)).data();const crit={...was?.teacherCrit,...d.crit};await setDoc(ref,{teacherCrit:crit},{merge:true});return {data:{crit}};}
    if(d.action==='finish'){
      // The real check on the reply, with a stand-in for what the model sends.
      // As the service does (functions/speaking/index.js, keepForTeacher): a learner's feedback waits for their teacher.
      const hold=async(value:Record<string,unknown>)=>{
        if(kept?.preview){await setDoc(ref,{feedback:value,status:'complete',feedbackState:'complete'},{merge:true});return {feedback:value};}
        const {mistakes,...draft}=value;
        await setDoc(doc({},'classes',d.classId,'feedbackChecks','talk_'+d.sessionId),{kind:'talk',taskKey:'talk_'+d.activityId,link:`/ai-conversation/check/${d.classId}/${d.activityId}`,title:kept?.config?.title??'AI conversation',uid:kept?.uid,name:kept?.name,itemId:'',sessionId:d.sessionId,activityId:d.activityId,turns:d.turns?.length?d.turns:kept?.turns??[],draft,mistakes:mistakes??[],state:'waiting',opened:false,edit:null,at:Date.now()});
        await setDoc(ref,{status:'complete',feedbackState:'waiting'},{merge:true});return {waiting:true};
      };
      const ref=doc({},'classes',d.classId,'speakingActivities',d.activityId,'sessions',d.sessionId),kept=(await getDoc(ref)).data(),{cleanFeedback}=await import('../../functions/ai/feedback-choice.js'),choice=cleanFeedback(kept?.config?.feedback);
      if(!(d.turns??kept?.turns??[]).some((t:{role:string;text:string})=>t.role==='learner'&&t.text.trim())){await setDoc(ref,{status:'complete',feedbackState:'silent',...(d.unopened?{unopened:true}:{})},{merge:true});return {data:{silent:true}};}
      if(choice){const {checkChoice,readCriteria}=await import('../../functions/speaking/feedback.js'),said=(d.turns?.length?d.turns:kept?.turns??[]).filter((t:{role:string})=>t.role==='learner').map((t:{text:string})=>t.text),turns=d.turns?.length?d.turns:kept?.turns??[];
        const feedback=checkChoice({mistakes:[],well:'You gave a clear reason for your choice.',quotes:said.slice(0,1),fix:null,next:'Give a second reason next time.',nextUse:'',situation:'',task:{parts:[{asks:'Give a reason',done:'yes',quote:said[0]??''}],tip:''},checked:(choice.areas??[]).map((area:string)=>({area,uses:said.slice(0,1).map((quote:string)=>({quote,right:true,better:'',why:''}))})),criteria:readCriteria(choice.guide).map((c:{name:string;max:number})=>({name:c.name,mark:Math.round(c.max*.66),why:'You explained your choice.'}))},turns,choice,kept?.config?.seconds??0);
        return {data:await hold(feedback)};}
      const feedback={focusFeedback:'You gave a reason for your choice using because.',evidence:['I would choose the park because it is quieter.'],communication:'You kept the conversation moving.',nextStep:'Add a second reason to develop your answer.',retryPrompt:'Another reason is…'};return {data:await hold(feedback)};}
  }
  if (name !== 'lessonAssistant') throw Error('Unsupported test callable');
  if (/^(taskTools|fileTaskAi)/.test(d.action)) {
    const { forHelp, mockHelp } = await import('./task-help');
    if (forHelp(d) || JSON.parse(localStorage.getItem('mockHelpJobs') ?? '{}')[d.requestId]) return mockHelp(d);
  }
  if (['fileTaskAiDraft', 'fileTaskAiStatus', 'fileTaskAiApply'].includes(d.action)) {
    const fixture = JSON.parse(localStorage.getItem('fileAi.fixture') || 'null');
    if (!fixture) throw Error('No file AI fixture');
    const jobKey = `fileAi.job:${d.requestId}`;
    if (d.action === 'fileTaskAiDraft') {
      localStorage.setItem('fileAi.request', JSON.stringify(d));
      localStorage.setItem(jobKey, JSON.stringify({ result: fixture.result, error: fixture.error, applied: false, until: Date.now() + (fixture.waitMs ?? 0) }));
      if (fixture.waitMs) return { data: { status: 'running', requestId: d.requestId } };
      if (fixture.error) {
        if (fixture.throwDraft) throw Error(fixture.error);
        return { data: { status: 'failed', error: fixture.error, requestId: d.requestId } };
      }
      return { data: { status: 'completed', result: fixture.result, requestId: d.requestId } };
    }
    const job = JSON.parse(localStorage.getItem(jobKey) || 'null');
    if (!job) throw Error('Draft not found');
    if (d.action === 'fileTaskAiStatus') {
      localStorage.setItem('fileAi.statusChecks', String(Number(localStorage.getItem('fileAi.statusChecks') || '0') + 1));
      if (Date.now() < job.until) return { data: { status: 'running' } };
      return { data: job.error ? { status: 'failed', error: job.error } : { status: 'completed', result: job.result } };
    }
    if (!job.applied) {
      const { mergeKey } = await import('../../src/lib/questions');
      job.taskIds = [];
      for (const [i, made] of [job.result, ...(job.result.more ?? [])].filter((_, i) => !d.leaveOut?.includes(i)).entries()) {
        const id = 'ai_' + d.requestId + (i ? '_' + i : ''); job.taskIds.push(id);
        await setDoc(doc(db, 'sharedDocs', d.fileId, 'tasks', id), { kind: 'task', order: i + 1, title: made.title, instructions: made.instructions, content: mergeKey(made.content, made.key) });
        await setDoc(doc(db, 'sharedDocs', d.fileId, 'taskNotes', id), { text: made.notes });
      }
      job.applied = true; localStorage.setItem(jobKey, JSON.stringify(job));
    }
    return { data: { applied: true, taskId: 'ai_' + d.requestId, taskIds: job.taskIds } };
  }
  if(d.action==='readiness')return (await import('./learning')).mockReadiness(d);
  if(['taskTools','taskToolsIdeas','taskToolsStatus','taskToolsApply','taskToolsRetryMedia'].includes(d.action))return (await import('./lesson-tools')).mockLessonTools(d);
  if(['rebuild','rebuildStatus','importCreate','rebuildPicture','rebuildPictureStatus'].includes(d.action)) {
    const jobs=JSON.parse(localStorage.getItem('mockMaterialJobs')||'{}');
    if(d.action==='rebuild') {let {rebuilt}=await import('../ai/material-fixture.mjs');if(d.source.text.includes('NATIVE_IMPORT_VERIFICATION')){const {importLesson,importElements}=await import('../ai/import-types-fixture.mjs');rebuilt=importLesson(['radio','wordform','pq-highlight','pq-transform','pq-categorise','pq-matching','pq-wordsearch'].map(k=>importElements[k]));}if(d.source.text.includes('SEVERAL_IMPORT_VERIFICATION'))rebuilt=(await import('../ai/several-tasks-fixture.mjs')).severalTasks;if(d.source.text.includes('NOKEY_IMPORT_VERIFICATION')){const {importLesson,importElements}=await import('../ai/import-types-fixture.mjs');rebuilt=importLesson([{...importElements.gap,data:{answers:[]}}]);rebuilt.tasks[0].title='Listening without a key';}if(d.source.name==='import-shapes.jpg'||(d.scope==='task'&&d.source.images?.length&&!d.source.text?.trim())){const {importLesson,importElements}=await import('../ai/import-types-fixture.mjs');rebuilt=importLesson([{...importElements.picture,data:{...importElements.picture.data,x:0,y:0,width:100,height:100,alt:'One red circle and one blue square.',recreationPrompt:'Retain one red circle on the left and one blue square on the right.'}},importElements.gap]);}const checks=rebuilt.tasks.map(t=>({stageId:t.stageId,status:'passed',summary:'Instructions, interaction and keys compared against the source.',issues:[]}));jobs[d.requestId]={rebuilt,checks,sourcePreviews:d.source.images,pictures:{},creationType:d.creationType,scope:d.scope};localStorage.setItem('mockMaterialJobs',JSON.stringify(jobs));localStorage.setItem('mockMaterialRequest',JSON.stringify(d));return {data:{rebuilt,checks}};}
    const job=jobs[d.requestId];if(!job)throw Error('Import not found');
    if(['rebuildPicture','rebuildPictureStatus'].includes(d.action)){const pictureId='a'.repeat(64),r={pictureId,status:'ready',preview:job.sourcePreviews[d.picture.sourceImage-1],qualityPassed:true,summary:'Source illustration details compared.',issues:[]};job.pictures[pictureId]=r;jobs[d.requestId]=job;localStorage.setItem('mockMaterialJobs',JSON.stringify(jobs));return {data:r};}
    if(d.action==='rebuildStatus')return {data:{...job,status:'completed'}};
    if(d.moves?.length){localStorage.setItem('mockMaterialMoves',JSON.stringify(d.moves));const {regroup}=await import('../../functions/ai/task-scope.js');job.rebuilt={...job.rebuilt,tasks:regroup(job.rebuilt.tasks,d.moves)};}
    if(JSON.stringify(d.rebuilt.tasks)!==JSON.stringify(job.rebuilt.tasks)){const put=JSON.parse(localStorage.getItem('mockImportReview')||'null');job.rebuilt=put?JSON.parse(JSON.stringify(d.rebuilt).replace(put.from,put.to)):d.rebuilt;localStorage.removeItem('mockImportReview');jobs[d.requestId]=job;localStorage.setItem('mockMaterialJobs',JSON.stringify(jobs));return {data:{rebuilt:job.rebuilt,checks:job.checks,needsReview:true}};}
    const id=d.fileId||d.itemId||'import-'+d.requestId,taskId='import-task-'+d.requestId;
    const {nativeTask}=await import('../../functions/ai/activities.js');
    const {importPicturePlans,resolveImportPictures}=await import('../../functions/ai/import-pictures.js');const plans=importPicturePlans(d.rebuilt),assetUrls:Record<string,string>={};for(const plan of plans){if(plan.asset&&job.pictures[plan.asset]){assetUrls[plan.asset]='media:import_'+plan.asset;await setDoc(d.fileId?doc(db,'users','teacher1','media','import_'+plan.asset):doc(db,'classes',d.classId,'media','import_'+plan.asset),{data:job.pictures[plan.asset].preview,type:'image/jpeg',public:false});}}
    // A lesson file in My Files: its answers are in the task, and it has no learners to hide it from.
    if(d.fileId){const {mergeKey}=await import('../../src/lib/questions');for(const [i,t]of d.rebuilt.tasks.entries()){const n=nativeTask(t,i,taskId);await setDoc(doc(db,'sharedDocs',id,'tasks',taskId+'_'+i),{kind:'task',title:t.title,instructions:t.instructions,content:mergeKey(resolveImportPictures(n.content,plans,assetUrls),n.key),order:20+i,hidden:false,locked:false});await setDoc(doc(db,'sharedDocs',id,'taskNotes',taskId+'_'+i),{text:n.notes});}}
    else if(!d.itemId)await setDoc(doc(db,'classes',d.classId,'items',id),{type:job.creationType,title:d.rebuilt.title,topicId:null,order:20,hidden:true,locked:false,taskCount:d.rebuilt.tasks.length});
    if(!d.fileId)for(const [i,t]of d.rebuilt.tasks.entries()){const n=nativeTask(t,i,taskId);await setDoc(doc(db,'classes',d.classId,'items',id,'tasks',taskId+'_'+i),{kind:'task',title:t.title,instructions:t.instructions,content:resolveImportPictures(n.content,plans,assetUrls),order:20+i,hidden:true,locked:false});await setDoc(doc(db,'classes',d.classId,'items',id,'tasks',taskId+'_'+i,'private','key'),n.key);await setDoc(doc(db,'classes',d.classId,'items',id,'tasks',taskId+'_'+i,'private','notes'),{text:n.notes});}
    const taskIds=d.rebuilt.tasks.map((_:unknown,i:number)=>taskId+'_'+i);jobs[d.requestId]={...job,createdItemId:id,taskId:taskIds[0],taskIds};localStorage.setItem('mockMaterialJobs',JSON.stringify(jobs));return {data:{createdItemId:id,taskId:taskIds[0],taskIds}};
  }
  localStorage.setItem('mockAiLastRequest',JSON.stringify(d));
  // Adapt for my class on a published Hub activity, or one communicative activity in it (tracker 3.07, 4.03).
  // The answer comes from localStorage.mockHubAdapt ({ title, changeSummary, changes }) and is checked the way the server checks it.
  if (d.action === 'resourceAdapt' && (d.editionId !== undefined || d.nodeId !== undefined)) {
    const { hubAdaptSections, checkHubAdaptation } = await import('../../functions/ai/hub-adapt.js');
    const edition = d.editionId ? (await getDoc(doc(db, 'resourceHubPublished', d.editionId))).data() : null;
    if (d.editionId && !edition) throw Error('This activity isn’t in the Resource Hub any more.');
    const sections = hubAdaptSections(edition as any, { nodeId: d.nodeId });
    if (!sections) throw Error('We couldn’t find that activity in the Resource Hub.');
    await new Promise(resolve => setTimeout(resolve, 250));
    const fixture = JSON.parse(localStorage.getItem('mockHubAdapt') || 'null');
    if (!fixture) throw Error('We couldn’t adapt this activity. The original is still here. Start again.');
    const checked = checkHubAdaptation(sections, fixture);
    localStorage.setItem('mockHubAdaptCalls', String(Number(localStorage.getItem('mockHubAdaptCalls') || '0') + 1));
    return { data: { status: 'completed', adaptation: { kind: 'edition', title: checked.title || edition?.title || '', changeSummary: checked.changeSummary, changes: checked.changes.map(({ path, before, after }) => ({ path, before, after })) } } };
  }
  if(d.action==='memories') return {data:{memories:[{id:'a:q',name:'Alex',text:'I visited Rome last year.',item:'Travel stories',task:'Your experience'}]}};
  const store = JSON.parse(localStorage.getItem('mockAiDrafts') || '{}');
  if(d.action==='mediaStatus') return {data:{media:[]}};
  if (d.action === 'context') {const c=(await getDoc(doc(db,'classes',d.classId))).data()||{};return {data:{classContext:{name:c.name||'Demo class',level:c.level||'B1',kind:c.kind||'language',profile:classProfile(c as never),trainingProfile:c.trainingProfile||null},evidence:{recent:[],skillLevels:{},counts:{items:0,submittedTasks:0,portfolioRecords:0},limitations:'No recorded evidence yet.'}}};}
  if (d.action === 'profile') {const c=(await getDoc(doc(db,'classes',d.classId))).data();await setDoc(doc(db,'classes',d.classId),c?.kind==='training'?{trainingProfile:d.trainingProfile,level:d.trainingProfile.programme}:{learningProfile:d.profile,level:d.level},{merge:true});return {data:{profileSaved:true}};}
  if(d.revision){const current=structuredClone(d.revision.current);current.title='Revised travel choice';if(d.action==='activities')localStorage.setItem('mockAiActivities',JSON.stringify({activities:current,type:d.creationType}));return {data:{[d.action]:current,revisionSummary:'Changed the title; kept all other content.'}};}
  const stage = { id: 's1', title: 'Compare options', aim: 'Agree on a choice using reasons', minutes: d.brief.duration, interaction: 'Pairs', activityType:'Speaking · decision', learnerAction:'Compare the two routes and agree on one.', material:'Two travel option cards', outcome:'A shared choice with two reasons' };
  if (d.action === 'outline') return { data: { outline: { title: 'Choose a trip', outcomes: ['Give reasons for a choice'], methodology: 'Task-based', rationale: 'Learners use English to reach a shared decision.', stages: [stage] } } };
  if (d.action === 'plan') return { data: { plan: { title: 'Choose a trip', mainAim: 'Agree on a trip and explain why', subsidiaryAims: 'Ask for a reason', assumedKnowledge: 'Basic comparatives', materials: 'Option cards', methodology: 'Task-based', rationale: 'A decision gives the task a purpose', assessment: 'Partners explain their decision', adaptations: 'Offer sentence starters', languageAnalysis: 'We could go by train. Modal could + base verb; weak form of could.', stages: [{ ...stage, procedures: 'Compare the two options. Agree on one. Report reasons.', instructions: 'Choose one trip together. Give two reasons.', instructionChecks: 'Do you choose one or both?', monitoring: 'Listen for reasons and shared decisions', feedback: 'Compare choices, then discuss useful language', transition: 'Share the decision', anticipatedProblems: 'One partner dominates', solutions: 'Assign each partner one option to explain', materialIds: ['m1'] }], learnerMaterials: [{ id: 'm1', title: 'Trip options', instructions: 'Compare these trips. Choose one and give reasons.', task: 'Train: £20, 40 minutes. Bus: £10, 70 minutes.', answerKey: 'Either option is acceptable with justified reasons.', script: 'Not applicable — speaking task', attribution: 'Original task', accessibleAlternative: 'Read the options aloud.' }] }, review: { checks: [{ criterion: 'Timing', score: 3, evidence: 'Test fixture only, not a model evaluation.' }], criticalErrors: [], suggestions: ['Check timing with the class.'] } } };
  if(d.action==='activities') { const activities={title:d.plan.title,rationale:'A complete decision task.',differentiation:'No recorded evidence: offer optional support.',recycling:'No history.',tasks:[{...(d.brief.level==='Foundation'?{trainingTool:'rehearsal'}:{}),stageId:'s1',title:'Choose and explain',format:'writing',minutes:d.brief.duration,instructions:'Choose a trip and explain.',input:'Train: £20. Bus: £10.',questions:[{prompt:'Which trip?',options:[],answer:'Either with reasons.',explanation:'Assess the reasons.'}],visuals:[{title:'Travel options',headers:['Transport','Price'],rows:[['Train','£20'],['Bus','£10']]}],versions:[{label:'Supported',reason:'A sentence frame supports the same choice.',instructions:'Choose a trip. Complete the sentence.',input:'I prefer the … because …',visuals:[],questions:[{prompt:'Which trip do you prefer?',options:[],answer:'Either with a reason.',explanation:'Listen for a reason.'}]}],teacherNotes:'Monitor reasons.',support:'I prefer… because…',challenge:'Compare environmental impact.'}]};localStorage.setItem('mockAiActivities',JSON.stringify({activities,type:d.creationType}));return {data:{activities}}; }
  if(d.action==='create') {const {activities,type}=JSON.parse(localStorage.getItem('mockAiActivities')!);const id='ai-test';await setDoc(doc(db,'classes',d.classId,'items',id),{type,title:activities.title,topicId:null,order:10,hidden:true,locked:false,taskCount:1});await setDoc(doc(db,'classes',d.classId,'items',id,'tasks','a1'),{kind:'task',title:'Choose and explain',instructions:'Choose a trip and explain.',content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Train: £20. Bus: £10.'}]},...(activities.tasks[0].trainingTool?[{type:'tt',attrs:{id:'training-test',kind:'rehearsal',title:'Microteaching rehearsal',mode:'complete',data:{}}}]:[])]},order:0,hidden:false,locked:false});return {data:{createdItemId:id}};}
  if (d.action === 'save') {
    if ((store[d.draftId]?.version ?? 0) !== d.version) throw Error('This plan changed in another window.');
    store[d.draftId] = { brief: d.brief, plan: d.plan, creationType: d.creationType, version: d.version + 1 };
    localStorage.setItem('mockAiDrafts', JSON.stringify(store));
    return { data: { version: d.version + 1 } };
  }
  if (d.action === 'list') return { data: { drafts: Object.entries(store).map(([id, v]: [string, any]) => ({ id, title: v.plan.title, version: v.version, creationType: v.creationType ?? 'lesson' })) } };
  if (d.action === 'load') return { data: { draft: store[d.draftId] } };
  if (d.action === 'delete') { delete store[d.draftId]; localStorage.setItem('mockAiDrafts', JSON.stringify(store)); return { data: {} }; }
  throw Error('Unknown action');
};
