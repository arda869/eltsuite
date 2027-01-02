import { useFollowPdf } from '../lib/pdfPlace';
import { openedHere } from '../lib/openedHere';
import { allUnheard } from '../lib/pack';
import { isMarked } from '../lib/needs';
import { usePagePrint } from '../components/ContextMenu';
import { isBlankTask } from '../editor/LessonStart';
import type { JSONContent } from '@tiptap/react';
import { FlashItemLearner } from '../flash/FlashItem';
import { ClassOver } from '../flash/DeckPlayer';
import { GivenPdfLearner } from '../pdf/given/LearnerPdf';
import { LearnerVersionComparison } from '../communicative/VersionComparison';
import { useLearningTime } from '../lib/learningTime';
import { lessonStyleOf, miniLookOf } from '../lib/lessonStyle';
import { useNewFeedback } from '../lib/newFeedback';
import { LessonEnd } from '../lessons/LessonEnd';
import { YoungBuddy, YoungInstr, YoungProgress, YoungScore } from '../lessons/young';
import { ExamPartLine } from '../lessons/examStyle';
import { strongAccent } from '../lib/lessonStyle';
import { questionCount } from '../components/TaskRenderer';
import '../lessons/youngLesson.css';
import '../lessons/examLesson.css';
import '../lessons/themeLayers.css';
import '../lessons/density.css';
import { densityOf } from '../lib/density';
import { LearnerLiveVideo } from '../components/LiveVideo';
import { LearnerCall } from '../components/rooms/LearnerCall';
import { Safe } from '../components/rooms/Safe';
import { joinClassVideo } from '../components/VideoCall';
import { openCallNow } from '../lib/calls';
import { useLessonScreen } from '../lib/roomsSwitch';
import { tr, useClassTerms } from '../lib/terms';
import { ExamEnd } from '../lessons/ExamEnd';
import { LessonOver } from '../lessons/LessonOver';
import { useLessonMoves, useLessonOver } from '../lessons/useLessonOver';
import { allSent, NOT_SENT, toCorrect } from '../lib/toCorrect';
import { leadsTo, stepUp } from '../lib/phoneWay';
import { pageBefore } from '../lib/backStep';
import { ask, askChoice, tell } from '../lib/ask';
import { InstrView } from '../editor/InstrEditor';
import { IdentityMark, RefsContext, VersionName } from '../components/Identity';
import { isLevel, refTargets, versionLetter } from '../lib/identity';
import { Loader } from '../components/Loader';
import { UiIcon } from '../components/UiIcon';
import { LiveLine } from '../components/LiveWho';
import { recordMistakes } from '../lib/mistakes';
import { LearnerQuizBanner } from '../quiz/LearnerQuizBanner';
import { RacePhone } from '../flash/RacePhone';
import { useRace } from '../flash/raceLive';
import { NotebookDrawer, SelectionNote } from '../components/NotebookDrawer';
// The class notebook is switched off for now; its parts stay for later.
const NOTEBOOK = false as boolean;
/** In an answer’s `flags`, with the questions a learner marked on a computer: the whole task, marked on a phone. */
const WHOLE = 'task';
import type { Prefill } from '../components/Notebook';
import { LessonNotebook, useLearnerNotebook } from '../notebook/inLesson';
import { isProxyTab } from '../lib/proxy';
import { collection } from 'firebase/firestore';
import type { Topic } from '../lib/classes';
import { PollCard } from '../components/Poll';
import { sharedWith } from '../lib/examResults';
import { serverNow, useServerOffset } from '../lib/serverTime';
import { useSoundsReady } from '../media/soundReady';
import { AnswersIn, HearAlike, KeepPlays } from '../media/HearAlike';
import { SoundFoot, useLessonSounds } from '../media/SoundFoot';
import { minutesFor } from '../../functions/learning/extra-time.js';
import { useMySupport } from '../lib/support';
import { EXAM_GRACE_MS, examScope, fmt, loadMyRun, startExam, submitExam, timeLeft, useMyRun } from '../lib/exam';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { byTouch, useBackCloses } from '../lib/touch';
import { useAskToLeave } from '../lib/askToLeave';
import { nearTap } from '../lib/nearTap';

/** The list opens with the task the learner is in. */
const inView = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'center' });
import { showToast } from '../components/Window';
import { caught, glide, useSwipe, type Way } from '../lib/touch';
import { NoGestures } from '../pdf/given/PhonePages';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { doc, getDoc, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { WorksheetDialog, type LearnerCopy } from '../components/WorksheetDialog';
import { trainerForms } from '../training/whoFills';
import { learnerPaper, learnerPrinting, paperAnswers } from '../lib/learnerPrint';
import { keyForWork, keyWithSame, shownAnswers, shownContent, standing } from '../lib/keptPlaces';
import { hasVideoRoom, learnersOpenIt, modeOfItem } from '../lib/lessonMode';
import { ItemTile } from '../components/LessonModeSwitch';
import { useMyAnswersState } from '../lib/reports';
import { isGame, isHandedIn, isMarkedByHand, mergeKey } from '../lib/questions';
import { outcomeSays } from '../lib/outcomeSay';
import { lookAt, rightSay, type LookAt } from '../lib/rightSay';
import { TICK } from '../components/TheAnswer';
import { handsIn, taskEnd, workWord } from '../lib/lessonEnd';
import { forOthers, lessonWork, stillDone, tasksSay, unitDone } from '../lib/lessonWork';
import type { ExportTask } from '../lib/textformat';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { CLASS_OVER, classIsOver, type ClassDoc, type Item } from '../lib/classes';
import {
  answerRef,
  isAnswered,
  scoreQuestion,
  scoreTask,
  loadKey,
  questionIds, shortWriting, wordsShort,
  saveChanged,
  saveResponses,
  tasksCol,
  textOf,
  type AnswerDoc,
  type Mark,
  type Correction,
  type AnswerKey,
  type Responses,
  type Task,
} from '../lib/tasks';
import { answeredOf, unansweredIn } from '../lib/questionNames';
import { PhoneSheet, SheetRow, usePhone } from '../components/phone';
import './learner-lesson-phone.css';
import { theme } from '../lib/themes';
import { useLiveAudioSetup } from '../lib/liveAudio';
import { changedAnswers, groupCopy, groupsFor } from '../lib/copies';
import { isLive, isSynced, joinTo, liveRef, revealedCount, revealedSingles, revealedSubset, type LiveState } from '../lib/live';
import { keepOwnPlace, keepPlace, keptPlace } from '../lib/livePlace';
import { LearnerBar } from '../components/LearnerBar';
import { NotHere } from '../components/NotHere';
import { NoticeToasts } from '../components/NoticeToasts';
import { AnnouncementCards } from '../components/AnnouncementCards';
import { LiveDock, PickedBanner, SignalBar, SpotlightCard, TimerChip } from '../components/LiveExtras';
import { DEFAULT_CODES, useAnnotations } from '../lib/annotations';
import { AnnotationLayer } from '../components/AnnotationLayer';
import { ClassAvatarsContext, useLearnerAvatars } from '../lib/avatars';
import { useLearnerLessonChat } from '../messages/classChat/LessonChat';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { TEXT_SCALE } from '../lib/auth';
import { drawShared, useSharedPicks } from '../lib/picks';
import { interactionOf } from '../lib/interaction';
import { useClassmates } from '../lib/learners';
import { useThreads } from '../lib/discussion';
import { IconBtn, IconLink } from '../components/UiIcon';
import { sendFeedback, useReceivedFeedback } from '../lib/feedback';
import { deliver, keepWaiting, waitingFor } from '../lib/feedbackOutbox';
import { isMaterial, isSelfPractice, opensAlone, SELF_PRACTICE, toolOf } from '../lib/itemKind';
import { BesideLearner, besidePage } from '../beside/BesidePage';
import { HandInHere, OpensWhole } from '../beside/opens';
import '../lessons/lesson-alone.css';
import { NOT_IN_CLASS } from '../lib/joining';
import { shutBy, type Shut } from '../lib/lessonOpen';
import { usePresenceBeat } from '../lib/presenceBeat';
import { Wordmark } from '../components/Wordmark';
import { firstPage, LessonBoard } from '../components/LessonBoard';
import { chooseLevel, familyOf, isVariant, roomOf, useGroupSets, useMyLevels, useTaskBodies } from '../lib/groups';
import { TaskRenderer, type Sides } from '../components/TaskRenderer';
import { PictureCredits } from '../components/PictureCredits';
import { creditedIn } from '../lib/pictureCredits';
import { SayLesson } from '../pronunciation/SayActivity';
import { unsentTries } from '../pronunciation/keptTries';
import { subTasksOf } from '../editor/SubTask';
import { checkSubTask } from '../lib/subtaskCheck';
import { assessCopy, assessTask, resubmitCorrection, sendAtEnd } from '../lib/assessment';
import { ResponseSaveQueue, sameAnswer } from '../lib/responseSaveQueue';
import { thisDevice } from '../lib/useMedia';
import { readProxy } from '../lib/proxy';
import { beforeLeaving } from '../lib/learningTab';
import { Chevron } from '../components/Chevron';
import { liveLearner, useOfflineWords } from '../lib/offlineWords';
import { useOffline } from '../lib/useOffline';
import { useCloseGuard } from '../components/SaveState';
import { CopyCursors, TaughtNote, Faces, facesIn } from '../components/Copies';
import { useGroupIn, useKeepShared, useLearnCopies } from '../lib/learnCopies';
import { MiniFlow, useLessonGames } from '../minigames/phone/flow';
import { MiniFace, MiniFinals, type MiniFinalsNow, MiniStyle, MiniTogether, type MiniTogetherNow } from '../minigames/together';
import { calledName } from '../lib/shortNames';
import { TeacherPlays } from '../lib/playWith';
import { notesNow, versionsOf } from '../lib/versions';
import { afterCheck, buzz } from '../lib/buzz';

function feedbackFailure(error: unknown) {
  const code = (error as { code?: string })?.code ?? '';
  if (code.includes('permission-denied') && readProxy()?.token)
    return 'Answers aren’t checked when you view this as a learner from Super Admin. Sign in as the learner to check them.';
  if (code.includes('failed-precondition') && String((error as Error)?.message ?? '').includes('Check each part'))
    return 'Check each part of this activity separately.';
  return 'Your answers are saved, but we couldn’t load the feedback. Try again.';
}

export function LearnerLesson() {
  usePagePrint(null);
  const { itemId = '' } = useParams();
  const { user, profile } = useAuth();
  const classId = profile?.role === 'learner' ? profile.classId : '';
  useClassTerms(classId);
  const learnerId = profile?.role === 'learner' ? profile.learnerId : '';
  const [c, setC] = useState<ClassDoc | null>(null), classOver = classIsOver(c); // everything can be read, and nothing is sent any more
  const [savedItem, setItem] = useState<Item | null>(null);
  const [savedLoadState, setItemLoadState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [rawTasks, setTasks] = useState<Task[]>([]);
  const [loadedTaskScope, setLoadedTaskScope] = useState('');
  const [taskLoadError, setTaskLoadError] = useState(false);
  const [current, setCurrent] = useState('');
  const [ownResponses, setResponses] = useState<Responses>({});
  const [ownChecked, setChecked] = useState(false);
  const [checkedParts, setCheckedParts] = useState<string[]>([]);
  const [checkingPart, setCheckingPart] = useState('');
  const [readyAnswer, setReadyAnswer] = useState('');
  const [taskListOpen, setTaskListOpen] = useState(false);
  const [checkError,setCheckError] = useState('');
  const [ownKey, setKey] = useState<AnswerKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [submittingExam, setSubmittingExam] = useState(false);
  // The next try at handing in an exam whose time is up, and whether its last words came too late.
  const [examTry, setExamTry] = useState(0);
  const [examCut, setExamCut] = useState(false);
  const submittingExamRef = useRef(false), pressedCheck = useRef(''), answerDue = useRef('');
  // Check pressed with no internet: done by itself when the internet is back, once, for these answers only.
  const checkWaits = useRef<{ task: string; part?: string; answers: Responses } | null>(null);
  const [reconnectTick, setReconnectTick] = useState(0);
  const [live, setLiveState] = useState<LiveState | null>(null);
  const [liveKnown, setLiveKnown] = useState(false);
  // A lesson is hidden or locked with its topic, unless the teacher is teaching it now. One that opened that way
  // stays open while the learner is on it, to finish and see how it went.
  const [topic, setTopic] = useState<{ id: string; shut: Shut } | null>(null);
  const [taught, setTaught] = useState('');
  useEffect(() => { if (isLive(live) && live?.itemId === itemId) setTaught(itemId); }, [live, itemId]);
  const underTopic = savedItem?.topicId || '', shut = !underTopic || taught === itemId || (isLive(live) && live?.itemId === itemId) ? '' : topic?.id !== underTopic ? 'loading' : topic.shut;
  const outOfClass = c?.status === 'deleted';
  const item = useMemo(() => (!savedItem || outOfClass || shut === 'loading' || shut === 'hidden' ? null : shut === 'locked' ? { ...savedItem, locked: true } : savedItem), [savedItem, shut, outOfClass]);
  const itemLoadState = outOfClass ? 'missing' : savedLoadState !== 'ready' || !shut || shut === 'locked' ? savedLoadState : shut === 'hidden' ? liveKnown ? 'missing' : 'loading' : 'loading';
  // It is opened, so it is no longer New in their lists.
  const isOpen = itemLoadState === 'ready' && !!item && !item.locked && !!user;
  useEffect(() => { if (isOpen) openedHere(user!.uid, classId, itemId); }, [isOpen, classId, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!classId || !underTopic) return;
    // The database doesn't let a learner read a hidden topic, and says so instead of giving it.
    return onSnapshot(doc(db, 'classes', classId, 'topics', underTopic), (s) => setTopic({ id: underTopic, shut: shutBy(s.data() as Topic | undefined) }), () => setTopic({ id: underTopic, shut: 'hidden' }));
  }, [classId, underTopic]);
  useLiveAudioSetup(classId, isLive(live) && live?.itemId === itemId, false);
  const panels = usePanels('ll.learnerPanels');
  const timer = useRef<number>();
  const dirty = useRef(false);
  const [, setSaveTick] = useState(0);
  // An exam is often finished on another device, so each of its saves looks at what is there first.
  const inExam = useRef(false);
  const saves = useMemo(() => new ResponseSaveQueue(
    `${classId}:${itemId}:${user?.uid ?? ''}`,
    (base, value, change) => saveChanged(classId, base, value, { ...change, held: change.held || inExam.current }),
    () => setSaveTick(n => n + 1),
    localStorage,
    serverNow,
    (_task, mine) => {
      const words = Object.values(mine).map((r) => (typeof r === 'number' ? '' : textOf(r))).filter((w) => w.trim());
      const one = Object.keys(mine).length === 1;
      void tell(`You also changed ${one ? 'an answer' : 'some answers'} on another device. We kept ${one ? 'that one' : 'those'}.${words.length ? ' You wrote this here:' : ''}`, { list: words });
    },
  ), [classId, itemId, user?.uid]);
  useEffect(() => {
    saves.activate();
    const reconnect = () => { setSaveTick(n => n + 1); setReconnectTick(n => n + 1); saves.reconnect(); };
    const disconnect = () => setSaveTick(n => n + 1);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    const all = () => saves.flushAll();
    beforeLeaving.add(all);
    return () => {
      beforeLeaving.delete(all);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
      // Leaving the lesson saves what is still waiting, so the answers are there on any
      // device when the learner comes back. The local draft stays until the save lands.
      void saves.flushAll();
      saves.dispose();
    };
  }, [saves]);

  useEffect(() => {
    setItem(null);
    setItemLoadState(classId && itemId ? 'loading' : 'missing');
    if (!classId || !itemId) return;
    const u1 = onSnapshot(doc(db, 'classes', classId), (s) => s.exists() && setC({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }));
    const u2 = onSnapshot(doc(db, 'classes', classId, 'items', itemId), (s) => {
      setItem(s.exists() ? { id: s.id, ...(s.data() as Omit<Item, 'id'>) } : null);
      setItemLoadState(s.exists() ? 'ready' : 'missing');
    }, (e) => {
      setItem(null);
      // Open a moment ago and not theirs to read now: the teacher has hidden it.
      setItemLoadState((was) => was === 'ready' && e.code === 'permission-denied' ? 'missing' : 'error');
    });
    // A stalled listener must not leave an old lesson link on a loading screen forever.
    const timeout = window.setTimeout(() => setItemLoadState((state) => state === 'loading' ? 'error' : state), 15000);
    return () => { window.clearTimeout(timeout); u1(); u2(); };
  }, [classId, itemId]);

  useEffect(() => {
    setLoadedTaskScope('');
    setTaskLoadError(false);
    if (!classId || !item || item.id !== itemId || item.hidden || item.locked) {
      setTasks([]);
      if (item?.id === itemId && (item.hidden || item.locked)) setLoadedTaskScope(`${classId}:${itemId}`);
      return;
    }
    // Task documents can contain full content, so the database returns only shown, unlocked
    // tasks. Clear cached content if access changes while this page is open.
    return onSnapshot(query(tasksCol(classId, itemId), where('hidden', '==', false), where('locked', '==', false)), (s) => {
      setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }))
        .filter((t) => t.print?.show !== 'paper').sort((a, b) => a.order - b.order));
      setLoadedTaskScope(`${classId}:${itemId}`);
    }, () => {
      setTasks([]);
      setTaskLoadError(true);
      setLoadedTaskScope(`${classId}:${itemId}`);
    });
  }, [classId, itemId, item?.id, item?.hidden, item?.locked]);
  const tasksLoading = itemLoadState === 'loading' || (itemLoadState === 'ready' && loadedTaskScope !== `${classId}:${itemId}`);
  const itemUnavailable = itemLoadState === 'missing' || itemLoadState === 'error';

  // Groups and versions: each learner sees one version of a task, in the main task's place.
  const myLevels = useMyLevels(classId, user?.uid);
  const canOpen = (t: Task) => !t.restricted || !!t.allowed?.includes(learnerId);
  const withBodies = useTaskBodies(classId, itemId, rawTasks, (t) => !t.locked && canOpen(t));
  const tasks = useMemo(() => {
    const out: (Task & { needsLevel?: boolean; levels?: Task[] })[] = [];
    for (const m of withBodies) {
      if (m.starter && isBlankTask(m)) continue; // task 1 of a blank lesson, not written yet
      if (isVariant(m) && withBodies.some((x) => x.id === m.family)) continue;
      const fam = familyOf(withBodies, m).filter(canOpen);
      if (!fam.length) continue;
      if (fam.length > 1 && m.dist?.mode === 'choose') {
        const pick = fam.find((f) => f.id === myLevels[m.id]);
        out.push({ ...(pick ?? fam[0]), title: m.title, needsLevel: !pick, levels: fam, order: m.order });
      } else out.push({ ...fam[0], title: m.title, order: m.order });
    }
    return out;
  }, [withBodies, myLevels, learnerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const taskList = useMemo(() => [
    ...tasks,
    ...(item?.lockedTaskOutlines ?? []).filter((outline) => !tasks.some((t) => t.id === outline.id))
      .map((outline) => ({ ...outline, locked: true })),
  ].sort((a, b) => a.order - b.order), [tasks, item?.lockedTaskOutlines]);
  // The entry in the list for a task id (the teacher may be on another version of it).
  const entryFor = (id?: string) => {
    if (!id) return undefined;
    const t = rawTasks.find((x) => x.id === id);
    const fam = t?.family ?? id;
    return tasks.find((x) => x.id === id || (x.family ?? x.id) === fam);
  };
  // A link to another task, in the instruction or the task: open it, unless it is still locked.
  const openLinkedTask = (id: string) => {
    const t = entryFor(id);
    if (t && !t.locked) setCurrent(t.id);
  };
  const linkedTaskState = (id: string): 'open' | 'locked' | 'missing' => {
    const t = entryFor(id);
    return !t ? 'missing' : t.locked ? 'locked' : 'open';
  };
  // A task whose versions are being given out again is closed to a learner for a moment: they go back to
  // it as soon as their version is there, unless they have chosen another task by then.
  const away = useRef<{ family: string; to: string; at: number } | null>(null);
  useEffect(() => {
    const at = (id: string) => { const t = entryFor(id); return t && !t.locked && t.kind !== 'section' ? t.id : ''; };
    const left = away.current, back = left && left.to === current && Date.now() - left.at < 15000 ? at(left.family) : '';
    if (left && (back || left.to !== current)) away.current = null;
    const next = back || at(current) || (!current && at(keptPlace(user?.uid, itemId))) || (tasks.find((t) => !t.locked && t.kind !== 'section')?.id ?? '');
    if (current && !back && !at(current) && next) away.current = { family: rawTasks.find((t) => t.id === current)?.family ?? current, to: next, at: Date.now() };
    // Next pressed in the moment between the new list being drawn and this: the press wins.
    setCurrent((now) => (now !== current && at(now)) || next);
  }, [tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupSets = useGroupSets(classId);

  useEffect(() => {
    if (!classId) return;
    return onSnapshot(liveRef(classId), (s) => { setLiveState(s.exists() ? (s.data() as LiveState) : null); setLiveKnown(true); }, () => setLiveKnown(true));
  }, [classId]);
  const soundsReady = useSoundsReady(isLive(live) && live?.itemId === itemId);
  usePresenceBeat(classId, user?.uid, { name: profile?.role === 'learner' ? profile.displayName : '', learnerId, itemId, taskId: current, avatar: profile?.avatar, live: isLive(live) && live?.itemId === itemId, sound: soundsReady });
  const myRoom = live?.groupSetId ? roomOf(groupSets.find((g) => g.id === live.groupSetId), learnerId) : undefined;
  const roomTarget = isLive(live) && live?.itemId === itemId && myRoom ? live.roomTask?.[myRoom.id] : undefined;
  // Self-practice is self-paced: the class never pulls a learner along.
  const selfPaced = item?.type === 'homework' || item?.type === 'practice';
  const synced = !selfPaced && ((isSynced(live, itemId) && !live?.syncRoom) || !!roomTarget);
  const syncTo = entryFor(roomTarget ?? live?.taskId)?.id;
  const liveHere = isLive(live) && live?.itemId === itemId;
  // Taught live, a learner who reloads or comes back is in the task they were in (keptPlace), until the lesson ends.
  useEffect(() => {
    if (liveKnown && user && itemId && (current || !liveHere)) keepPlace(user.uid, itemId, liveHere ? current : '');
    // On their own, a reload does the same. A test has its own rule, where its state is known (below).
    if (liveKnown && user && itemId && current && !liveHere && item && item.type !== 'exam') keepOwnPlace(user.uid, itemId, current);
  }, [liveKnown, liveHere, current, itemId, user?.uid, item?.type]); // eslint-disable-line react-hooks/exhaustive-deps
  // A Flashcards race the teacher started in this live lesson: the questions come to this screen.
  const race = useRace(classId);
  const callScreenOn = useLessonScreen() !== false;
  const [callFailed, setCallFailed] = useState(false);
  const [callStrip, setCallStrip] = useState(false); // the call's strip is on: it has the hand and the group's time
  // The teacher's connection went while this learner was in a group's room: back to the class's room. When
  // the lesson ends the video ends too, wherever they are (Calls in components/Rooms).
  useEffect(() => {
    if (live?.teaching && live.itemId === itemId && !liveHere && c && openCallNow()?.classId === c.id && openCallNow()?.group) void joinClassVideo(c, false);
  }, [!live, liveHere, !c]); // eslint-disable-line react-hooks/exhaustive-deps
  const boardOpen = liveHere && !!live?.board?.open;
  const [onBoard, setOnBoard] = useState(false);
  const [boardNote, setBoardNote] = useState(false);
  // Following the teacher: the board opens for you. Working on your own: a note says it is open.
  useEffect(() => {
    if (!boardOpen) return setOnBoard(false), setBoardNote(false);
    if (synced) setOnBoard(true);
    else setBoardNote(true);
  }, [boardOpen, synced]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const teacherAt = (isLive(live) && live?.itemId === itemId && live?.showMarker !== false) || synced ? entryFor(live!.taskId)?.id ?? '' : '';
  // When the teacher syncs the class, everyone follows the teacher's task.
  useEffect(() => {
    if (synced && syncTo) setCurrent(syncTo);
  }, [synced, syncTo]);
  useFollowPdf(synced && !roomTarget, syncTo, live?.pdf);
  const [params, setParams] = useSearchParams();
  // A lesson joined with a code (lib/lessonSession.ts): no video call, no class around it, and an end.
  const session = c?.session;
  const [sessionSeen, setSessionSeen] = useState(false);
  const sessionOver = !!session?.endedAt && !sessionSeen;
  // Somebody who joined with a code has no end of the lesson with their tasks on it: their last words go to the teacher here.
  useEffect(() => { if (session?.endedAt && classId) void saves.flushAll().then((ok) => (ok ? sendAtEnd(classId, itemId) : 0)).catch(() => {}); }, [session?.endedAt, classId, itemId, saves]);
  const leaveEnd = () => { if (params.has('end')) setParams({}, { replace: true }); };
  // An exam handed in, and its results, are a page of their own until the learner opens a part (ExamEnd).
  const [examSeen, setExamSeen] = useState(''), [linked, setLinked] = useState(false);
  const examStateNow = useRef('');
  const leave = useNavigate();
  const goingOn = useRef(''); // the task Next or Previous was pressed for: the keyboard and a screen reader go to its title
  const goOn = (id: string) => { if (!synced) goingOn.current = id; go(id); };
  const go = (id: string) => { if (!synced) { setCurrent(id); leaveEnd(); setExamSeen(examStateNow.current); setSessionSeen(!!session?.endedAt); nb.close(); } setTaskListOpen(false); };
  const playable = useMemo(() => tasks.filter((t) => !t.needsLevel), [tasks]);
  const flow = useLessonGames(itemId, playable, miniLookOf(c), !!item && item.type !== 'exam' && !liveHere && !synced, go, toolOf(item) === 'minigame' && !item?.locked);
  // The end of the lesson has its own address, so Back returns to the last task. A teacher who
  // starts leading takes the learner back into the lesson. An exam has its own hand-in instead.
  const ended = params.has('end') && !synced && !!item && item.type !== 'exam' && !item.locked && tasks.some((t) => !t.locked && t.kind !== 'section');
  useEffect(() => { if (synced) leaveEnd(); }, [synced]); // eslint-disable-line react-hooks/exhaustive-deps
  // The teacher ends the live lesson: the same page says so, once this learner has stopped writing.
  const moving = useLessonMoves({ live, itemId, here: liveHere, stays: () => selfPaced || !!session || examStateNow.current === 'running', go: async (to) => {
    await Promise.race([saves.flushAll(), new Promise((go) => window.setTimeout(go, 3000))]);
    const next = (await getDoc(doc(db, 'classes', classId, 'items', to.itemId))).data() as Item | undefined;
    if (!next || next.hidden || next.locked) return false;
    leave(joinTo(to), { replace: true });
    showToast(tr(`Your teacher has started another lesson: “${next.title}”.`), true);
    return true;
  } });
  const over = useLessonOver({ live, itemId, here: liveHere, moving, shown: params.get('end') === 'over', on: !!item && !selfPaced && item.type !== 'exam' && !session && !ended, within: () => bodyRef.current, show: () => setParams({ end: 'over' }), leave: leaveEnd });
  // Arriving from a notification or link: open that task, unless the teacher is moving the class.
  // Once for each link: a list of tasks that comes while the link is being cleared never takes a learner back.
  const linkTaken = useRef<URLSearchParams | null>(null);
  useEffect(() => {
    const to = params.get('task'), entry = to ? entryFor(to) : undefined, t = entry && !entry.locked ? entry.id : '';
    if (t && linkTaken.current !== params) {
      linkTaken.current = params;
      seeAnswer.current = params.get('see') ?? '';
      if (!(synced && syncTo)) setCurrent(t);
      setLinked(true);
      setParams({}, { replace: true });
    }
  }, [params, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  // Answers the teacher has revealed to the class for this task.
  const revealN = revealedCount(live, itemId, current);
  const singles = revealedSingles(live, itemId, current);
  const [revealKey, setRevealKey] = useState<AnswerKey | null>(null);
  const showing = revealN !== 0 || singles.length > 0;
  useEffect(() => { setRevealKey(null); }, [showing, classId, itemId, current]);
  // The teacher may put a right answer right while the answers are showing, or after a learner has checked: the
  // answers are read again when the task changes, once the teacher pauses.
  const changed = tasks.find((t) => t.id === current)?.updatedAt?.toMillis?.() ?? 0;
  const lastSeen = useRef({ task: '', changed: 0 }), checkedNow = useRef(false);
  checkedNow.current = ownChecked;
  useEffect(() => {
    const again = lastSeen.current.task === current && lastSeen.current.changed !== changed;
    lastSeen.current = { task: current, changed };
    if (!classId || !current || (!showing && !(again && checkedNow.current))) return;
    let active = true;
    const timer = window.setTimeout(() => {
      loadKey(classId, itemId, current).then((answerKey) => {
        if (!active) return;
        if (showing) setRevealKey(answerKey);
        if (checkedNow.current) setKey(answerKey);
      }).catch(() => {});
    }, again ? 600 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [showing, changed, classId, itemId, current]);

  // The task that is open now. A hand-in takes a moment, and the learner may have gone on to another task: what comes
  // back is only for the task it was asked for, or that other one would show as handed in with nothing in it.
  const openNow = useRef('');
  openNow.current = `${classId}:${itemId}:${current}`;
  const stillOn = (taskId: string) => openNow.current === `${classId}:${itemId}:${taskId}`;
  const sayFor = (taskId: string, title: string, message: string) => setCheckError(stillOn(taskId) ? message : `“${title}”: ${message}`);

  const [work, setWork] = useState<AnswerDoc | null>(null);
  // Load this learner's saved answers for the current task.
  useEffect(() => {
    if (!classId || !current || !user) return;
    setReadyAnswer('');
    setKey(null);
    setChecked(false);
    setCheckedParts([]);
    setCheckError('');
    checkWaits.current = null;
    setReadyAnswer('');
    setResponses({});
    setFlags([]);
    dirty.current = false;
    const answerBase = { learnerUid: user.uid, learnerId, itemId, taskId: current };
    const localDraft = saves.draft(current, answerBase);
    if (localDraft) setResponses(localDraft);
    let active = true;
    let version = 0;
    const unsubscribe = onSnapshot(answerRef(classId, current, user.uid), { includeMetadataChanges: true }, async (s) => {
      if (!active) return;
      const snapshotVersion = ++version;
      const d = s.data() as (AnswerDoc & { flags?: string[] }) | undefined;
      setFlags(d?.flags ?? []);
      setWork(d ?? null);
      setMarks(d?.marks ?? {});
      setCorrections(d?.corrections ?? {});
      setToMark(d?.toMark ?? []);
      setReadyAnswer(`${classId}:${current}:${user.uid}`);
      if (!s.metadata.hasPendingWrites) {
        // Answers from another device show here too, while this one is still saving its own.
        const shown = saves.seen(current, d?.responses ?? {});
        if (saves.hasUnsaved(current)) setResponses(shown);
      }
      if (dirty.current || saves.hasUnsaved(current) || s.metadata.hasPendingWrites) return;
      setResponses(d?.responses ?? {});
      setChecked(!!d?.checked);
      setCheckedParts(d?.checkedParts ?? []);
      if (d?.checked) {
        const answerKey = await loadKey(classId, itemId, current).catch(() => null);
        if (active && snapshotVersion === version) setKey(answerKey);
      }
      else if (d?.checkedParts?.length) {
        const result = await checkSubTask(classId, itemId, current, '', 'read').catch(() => null);
        if (active && snapshotVersion === version) setKey(result?.key ?? null);
      } else setKey(null);
    }, () => setCheckError('We couldn’t load your saved answers. Reload the lesson to try again.'));
    return () => { active = false; unsubscribe(); };
  }, [classId, itemId, current, user, saves]);

  const task = item?.locked ? undefined : tasks.find((t) => t.id === current);
  // Taught live: their own copy, their group's or the whole class's (lib/learnCopies.ts). Never an exam.
  const me = useMemo(() => (user ? { uid: user.uid, n: profile?.role === 'learner' ? profile.displayName : '', a: profile?.avatar ?? null, l: learnerId } : null), [user?.uid, profile, learnerId]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownReady = readyAnswer === `${classId}:${current}:${user?.uid ?? ''}`;
  const copies = useLearnCopies({ classId, itemId, task, me, on: liveHere && !selfPaced && !!task && !task.needsLevel && !examScope(item, task), ready: ownReady, own: ownResponses, checked: ownChecked, change: (id, v) => change(id, v) });
  const responses = copies.shared ? copies.responses : ownResponses;
  // For a learner whose own words made room for a shared copy.
  const others = copies.group ? Object.entries(copies.people).filter(([id, p]) => id !== user?.uid && !p.teacher).map(([, p]) => p.n) : [], names = others.map((n) => calledName(n, others));
  const group = copies.group && task ? [groupsFor({ task, tasks, sets: groupSets, liveSet: live?.groupSetId }), ...groupSets].flatMap((s) => s?.groups ?? []).find((g) => groupCopy(g.id) === copies.place) : undefined, there = Object.values(copies.people).map((p) => p.l);
  const allIn = useGroupIn(copies.group ? copies.place ?? '' : '', !group || group.members.some((id) => id !== learnerId && !there.includes(id)));
  const withWhom = !copies.group ? 'the whole class' : names.length && allIn ? [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(' and ') : 'your group';
  // Who plays a minigame with them. Alone, a teacher who looks in is not a player.
  // One who plays with them (lib/playWith.tsx) is, in their own copy too.
  const teacherPlays = Object.values(copies.people).some((p) => p.teacher && p.plays);
  const playing = JSON.stringify(copies.shared || teacherPlays ? Object.entries(copies.people).map(([id, p]) => ({ id, name: calledName(p.n, Object.values(copies.people).map((x) => x.n)), ...(p.teacher ? { teacher: true, ...(p.plays ? { plays: p.plays } : {}) } : {}), ...(p.a ? { avatar: p.a } : {}) })) : []), boards = JSON.stringify(copies.boards ?? null);
  const together = useMemo<MiniTogetherNow | null>(() => (liveHere && user ? { me: user.uid, people: JSON.parse(playing), shared: copies.shared, boards: JSON.parse(boards) ?? undefined } : null), [liveHere, user, playing, copies.shared, boards]);
  const finalsNow = JSON.stringify(liveHere ? copies.finals ?? null : null), finals = useMemo<MiniFinalsNow | null>(() => { const of = JSON.parse(finalsNow); return of && { of }; }, [finalsNow]);
  const checked = copies.shared ? copies.done : ownChecked;
  // Marked as its saved score was, so this page and the results say the same.
  const keyRead = copies.shared ? copies.key : ownKey, key = useMemo(() => keyRead && keyForWork(keyWithSame(task?.content, keyRead), copies.shared || !ownChecked ? null : work), [keyRead, task?.content, copies.shared, ownChecked, work]);
  useKeepShared({ classId, itemId, uid: user?.uid ?? '', learnerId, tasks, on: !liveHere && !!item && !selfPaced && item.type !== 'exam', saves, kept: (id, answers) => { if (id === current) setResponses(answers); } });
  // A message about one copy says nothing about the next.
  useEffect(() => setCheckError(''), [copies.shared, copies.group]);
  // A lesson with printouts has no tasks to open here, except for a learner who answered it on screen
  // before it became one: their answers stay open to them.
  const onPaper = !!item && !learnersOpenIt(modeOfItem(item)) && !liveHere;
  const before = useMyAnswersState(onPaper ? classId : '', user?.uid);
  // Printing a lesson as a worksheet, when the class lets learners (Class settings → Printing).
  const printing = learnerPrinting(c, item);
  const [printOpen, setPrintOpen] = useState(false);
  const printCopy: LearnerCopy = {
    key: printing.key,
    load: async () => {
      const out: ExportTask[] = [];
      for (const t of tasks) {
        if (t.locked) continue;
        if (t.kind === 'section') {
          out.push({ id: t.id, title: t.title, kind: 'section', content: { type: 'doc' } });
          continue;
        }
        // What the learner wrote: this task as it is now, others as last saved.
        const kept = user && t.id !== current ? ((await getDoc(answerRef(classId, t.id, user.uid)).catch(() => null))?.data() as AnswerDoc | undefined) : undefined;
        const mine = t.id === current ? ownResponses : saves.latest(t.id) ?? kept?.responses ?? {};
        const theirs = t.id === current ? (sealed ? {} : marks) : t.exam && !t.examReleased ? {} : kept?.marks ?? {};
        // The key only when the class allows it. Never for an exam task.
        const key = printing.key && !t.exam ? await loadKey(classId, itemId, t.id).catch(() => null) : null;
        out.push({ id: t.id, ...(t.fromHub ? { fromHub: true } : {}), family: null, variant: null, print: t.print ?? null, ylIcon: t.ylIcon, title: t.title, instructions: t.instructions, instrDoc: t.instrDoc ?? null, layout: t.layout, kind: t.kind, exam: t.exam ?? null, content: learnerPaper((key ? t.content : shownContent(t.content)) ?? { type: 'doc' }, key ? (content) => mergeKey(content, key) : null), mine: paperAnswers(shownContent(t.content), shownAnswers(t.content, mine), theirs) });
      }
      return { title: item?.title ?? 'Lesson', tasks: out };
    },
  };
  // References inside tasks find their activity by its anchor; the link opens the version this
  // learner has. A target the learner can't see yet shows its name without a link.
  const refsValue = useMemo(() => {
    const mains = withBodies.filter((t) => !isVariant(t) || !withBodies.some((x) => x.id === t.family));
    const seen = new Set(tasks.map((t) => t.family || t.id));
    const targets = refTargets(mains.filter((m) => m.kind === 'section' || seen.has(m.id))).map((rt) => ({ ...rt, id: tasks.find((x) => x.id === rt.id || x.family === rt.id)?.id ?? rt.id }));
    return { targets, versions: [] };
  }, [withBodies, tasks]);
  useLearningTime(classId,itemId,current,user?.uid??'',learnerId,!!task&&!task.locked&&!classOver&&!checked&&!ended,!!examScope(item,task));
  const index = tasks.findIndex((t) => t.id === current);
  const shared = useSharedPicks(classId, current);
  const classmates = useClassmates(c?.classCode);
  const [nbOpen, setNbOpen] = useState(false);
  const [nbPrefill, setNbPrefill] = useState<Prefill | null>(null);
  const [nbFocus, setNbFocus] = useState<string | null>(null);
  const [nbItems, setNbItems] = useState<Item[]>([]);
  const [nbTopics, setNbTopics] = useState<Topic[]>([]);
  useEffect(() => {
    if (!classId) return;
    const u1 = onSnapshot(query(collection(db, 'classes', classId, 'items'), where('hidden', '==', false)), (s) => setNbItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Item).sort((a, b) => a.order - b.order)), () => setNbItems([]));
    const u2 = onSnapshot(query(collection(db, 'classes', classId, 'topics'), where('hidden', '==', false)), (s) => setNbTopics(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Topic).sort((a, b) => a.order - b.order)), () => {});
    return () => (u1(), u2());
  }, [classId]);
  const nbMe = user ? { uid: user.uid, name: profile?.role === 'learner' ? profile.displayName : '', learnerId, teacher: false } : null;
  const toNotebook = (p: Prefill) => {
    setNbPrefill({ ...p, itemId, taskId: current });
    setNbOpen(true);
  };
  const classAvatars = useLearnerAvatars(classId);
  const received = useReceivedFeedback(classId, current, learnerId);
  const withShared = useMemo(() => ({ ...responses, ...Object.fromEntries(Object.values(shared).map((p) => [p.pickId, { h: p.h, b: p.b }])) }), [responses, shared]);
  const qs = useMemo(() => questionIds(task?.content ?? null, withShared), [task, withShared]);
  const subTasks = useMemo(() => subTasksOf(task?.content), [task]);
  const partIds = subTasks.map((node, i) => String(node.attrs?.id || `st${i}`));
  const partQuestionIds = subTasks.map((node) => questionIds(node, withShared).map((q) => q.id));
  const groupedChecking = !copies.shared && !qs.every(isGame) && subTasks.length > 0 && qs.length > 0 && qs.every((q) => partQuestionIds.some((part) => part.includes(q.id)));
  const checkedQuestionIds = groupedChecking ? checkedParts.flatMap((id) => partQuestionIds[partIds.indexOf(id)] ?? []) : undefined;
  const answerReady = ownReady && copies.ready;
  // Counted as the task is numbered: each row of a matching set is one (src/lib/questionNames.ts).
  const games = qs.length > 0 && qs.every(isGame);
  const counted = qs.length > 0 && !qs.every((q) => q.type === 'tt' || isGame(q));
  const { answered, of: numbered } = useMemo(() => answeredOf(task?.content, responses, withShared), [task, responses, withShared]);
  const base = user && task ? { learnerUid: user.uid, learnerId, itemId, taskId: task.id } : null;

  const phone = usePhone(), [flags, setFlags] = useState<string[]>([]);
  const seeAnswer = useRef(''); // the answer a link leads to, in the task it opens
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [corrections, setCorrections] = useState<Record<string, Correction>>({}), [sending, setSending] = useState(false);
  const [toMark, setToMark] = useState<string[]>([]);
  const anns = useAnnotations(classId, current, { teacher: false, uid: user?.uid });
  // What was handed in before, with its own mark and notes. What is left are the notes on the answer there now.
  const versions = useMemo(() => (Object.fromEntries([...new Set([...Object.keys(work?.earlier ?? {}), ...(work?.checked ? [] : Object.keys(work?.handedIn?.responses ?? {}))])].map((q) => [q, versionsOf(work, q, anns.filter((n) => n.target === 'answer' && n.qid === q))]))), [work, anns]);
  const annsNow = useMemo(() => anns.filter((n) => n.target !== 'answer' || !n.qid || notesNow([n], work, n.qid).length > 0), [work, anns]);
  const allThreads = useThreads(classId, user && profile?.role === 'learner' ? { uid: user.uid, name: profile.displayName, learnerId: profile.learnerId, teacher: false } : null);
  const discussions = allThreads.filter((t) => t.approved && !t.hidden && t.link?.itemId === itemId);
  const sendCorrections = async () => {
    if (!base || !user || sending) return;
    setSending(true); setCheckError('');
    window.clearTimeout(timer.current);
    if (!(await saves.flush(base.taskId))) { setSending(false); setCheckError('We couldn’t save your corrections, so they are not sent yet. Check your internet and try again.'); return; }
    try {
      await saveResponses(classId, base, responses, checked);
      for (const qid of toSend) await resubmitCorrection(classId, base.taskId, qid);
      setHeard('Corrections sent. Your teacher will check them.');
    } catch {
      setCheckError('We couldn’t send your corrections. Your writing is still here. Check your internet and try again.');
    }
    setSending(false);
  };
  // On a phone the whole task is marked to look at again, in the list of tasks, where its row says so.
  const [again, setAgain] = useState<Record<string, boolean>>({}), canLookAgain = phone && !!base && !!task && !task.locked && !classOver && !checked && answerReady;
  useEffect(() => { if (answerReady && current) setAgain((was) => (!!was[current] === flags.length > 0 && current in was ? was : { ...was, [current]: flags.length > 0 })); }, [answerReady, current, flags]);
  useEffect(() => {
    if (!phone || !taskListOpen || !user) return;
    let on = true;
    for (const t of tasks) if (t.kind !== 'section' && !(t.id in again)) void getDoc(answerRef(classId, t.id, user.uid)).then((s) => { if (on) setAgain((was) => ({ [t.id]: !!(s.data()?.flags as string[] | undefined)?.length, ...was })); }, () => {});
    return () => { on = false; };
  }, [phone, taskListOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  function toggleFlag(id: string) { keepFlags(flags.includes(id) ? flags.filter((f) => f !== id) : [...flags, id]); }
  function keepFlags(next: string[]) {
    if (!base) return;
    setFlags(next);
    setDoc(answerRef(classId, base.taskId, base.learnerUid), { ...base, flags: next }, { merge: true }).catch((e) => console.error(e));
  }

  const examLockedRef = useRef(false);
  function change(id: string, v: Responses[string]) {
    if (copies.shared) {
      if (!answerReady || task?.locked || classOver || checked) return;
      copies.write(id, v);
      sendPeerFeedback(id, v);
      return;
    }
    if (!base || !answerReady || task?.locked || classOver || checkingPart || examLockedRef.current || (checkedQuestionIds?.includes(id) && corrections[id]?.status !== 'open') || (checked && corrections[id]?.status !== 'open')) return;
    const next = { ...(saves.hasUnsaved(base.taskId) ? saves.latest(base.taskId) ?? responses : responses), [id]: v };
    // A file can come back after they have gone on to another task: it belongs to the one it was sent in.
    if (stillOn(base.taskId)) setResponses(next);
    saves.update(base, next, [id]);
    sendPeerFeedback(id, v);
  }

  // Peer feedback the teacher shares with the classmate goes to them as it is written.
  const fbTimer = useRef<number>();
  const sendWaiting = () => { if (user) for (const w of waitingFor(localStorage, user.uid)) void deliver(localStorage, w, sendFeedback).catch((e) => console.error(e)); };
  useEffect(sendWaiting, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  function sendPeerFeedback(id: string, v: Responses[string]) {
    if (!base || !user) return;
    let block: { attrs?: Record<string, unknown> } | undefined;
    const walk = (n: { attrs?: Record<string, unknown>; type?: string; content?: unknown[] }) => {
      if (n.type === 'reflect' && n.attrs?.id === id) block = n;
      (n.content as typeof n[] | undefined)?.forEach(walk);
    };
    if (task?.content) walk(task.content as never);
    if (!block?.attrs?.share || block.attrs.about !== 'peer') return;
    const a = v as unknown as { peer?: string; ratings?: Record<string, number | number[] | string> };
    const pairs = (block.attrs.pairs ?? {}) as Record<string, string>;
    const to = block.attrs.pairing === 'teacher' ? pairs[learnerId] : a.peer;
    if (!to) return;
    window.clearTimeout(fbTimer.current);
    keepWaiting(localStorage, { classId, f: { taskId: base.taskId, itemId, blockId: id, from: learnerId, fromName: profile?.role === 'learner' ? profile.displayName : '', fromUid: user.uid, to, ratings: a.ratings ?? {} } });
    fbTimer.current = window.setTimeout(sendWaiting, 900);
  }

  // The marks fade in where the answers are, once, for the answers just checked (src/motion.css).
  // On a phone a marked gap takes the room it had, so the lines stay where they were (learner-lesson-phone.css).
  const gapSizes = useRef<Record<string, number>>({});
  useLayoutEffect(() => { for (const el of bodyRef.current?.querySelectorAll<HTMLElement>('.gap-result[data-qid]') ?? []) { const w = gapSizes.current[el.dataset.qid!]; if (phone && w) el.style.setProperty('--gap-w', `${w}px`); } });
  const marking = () => {
    const sheet = bodyRef.current?.closest<HTMLElement>('.lesson-layout');
    if (!sheet) return;
    if (phone) for (const el of sheet.querySelectorAll<HTMLElement>('.gap-wrap[data-qid]')) gapSizes.current[el.dataset.qid!] = el.getBoundingClientRect().width;
    sheet.dataset.marking = '';
    window.setTimeout(() => { delete sheet.dataset.marking; }, 600);
  };
  async function finishCheck() {
    if (!base) return;
    const result = await assessTask(classId, itemId, base.taskId);
    const k = result.key ?? {};
    if (item?.type === 'practice' || item?.type === 'homework') recordMistakes(classId, { learnerUid: base.learnerUid, learnerId }, itemId, base.taskId, task?.content ?? null, qs, k, responses).catch(() => {});
    if (!stillOn(base.taskId)) return;
    marking();
    setKey(k);
    setChecked(true);
  }
  async function retryFeedback() {
    setBusy(true);setCheckError('');
    try { await finishCheck(); }
    catch (error) { setCheckError(feedbackFailure(error)); }
    finally { setBusy(false); }
  }
  // Writing shorter than the teacher asked for: the learner says whether it goes in now. For a task and for one part of it.
  async function handInShort(of: JSONContent | null | undefined) {
    const short = shortWriting(of ?? null, responses);
    return !short || ask(`You wrote ${short.words} ${short.words === 1 ? 'word' : 'words'}. Your teacher asked for ${short.min} or more. Hand it in now?`, { ok: 'Hand in now', cancel: 'Keep writing', danger: false, stay: true });
  }
  // A recording that was made and not sent (src/pronunciation/keptTries.ts): handing in without it is theirs to say.
  async function handInWithoutIt(ids: string[]) {
    const left = (await unsentTries(user?.uid ?? '', classId, itemId)).filter((x) => ids.includes(x.taskId));
    return !left.length || ask('You have a recording you didn’t send. Hand in without it?', { ok: 'Hand in without it', cancel: 'Go back', danger: false, stay: true });
  }
  /** The answers can't go now. Said beside the button, and it is done when they can. */
  function checkLater(part?: string) {
    if (!base || !stillOn(base.taskId)) return;
    checkWaits.current = { task: base.taskId, part, answers: responses };
    setCheckError(`No internet. Stay here. We’ll ${!part && handsIn(task?.content, qs) ? 'hand in' : 'check'} your answers when the internet is back.`);
  }
  // Not sent, or sent and not marked: with no connection both wait. Work that was turned down doesn't.
  const waitsForNet = () => !navigator.onLine || (!!base && saves.hasUnsaved(base.taskId) && !saves.refused());
  useEffect(() => {
    const wait = checkWaits.current;
    if (!wait || wait.task !== current) return;
    if (checked) { checkWaits.current = null; setCheckError(''); return; }
    // An answer changed since: they are still working, so they press the button again when they are ready.
    if (task?.locked || !sameAnswer(wait.answers, responses)) { checkWaits.current = null; setCheckError(''); return; }
    if (!navigator.onLine || !base || !answerReady || busy || checkingPart || saves.hasUnsaved(current)) return;
    checkWaits.current = null;
    void (wait.part ? checkPart(wait.part, true) : check(false, true));
  });
  // An exam's answers are checked by themselves when its results are released: it is handed in already.
  /** False when the learner chose to go on writing, so nothing was sent. */
  async function check(released?: unknown, waited = false): Promise<boolean> {
    if (!base || busy) return false;
    if (released !== true && !waited && !((await handInShort(task?.content)) && (await handInWithoutIt([base.taskId])))) return false;
    setBusy(true);setCheckError('');checkWaits.current = null;pressedCheck.current = current;answerDue.current = released === true ? '' : current;
    if (copies.shared) {
      // Checking closes the copy for the whole group; the key comes to each of them (useLearnCopies).
      try { await assessCopy(classId, itemId, base.taskId, 'check'); }
      catch { answerDue.current = ''; setCheckError('We couldn’t check your answers. They’re still here. Check your connection and try again.'); }
      finally { setBusy(false); }
      return true;
    }
    if (!(await saves.flush(base.taskId)) || (!navigator.onLine && released !== true)) {
      if (waitsForNet() && released !== true) checkLater();
      else sayFor(base.taskId, task?.title ?? '', `Your answers are saved on this ${thisDevice()} only. Connect to the internet and try again before you hand them in.`);
      answerDue.current = '';
      setBusy(false);
      return true;
    }
    // The server marks and scores the stored answer before returning its protected key.
    if (stillOn(base.taskId)) dirty.current = true;
    window.clearTimeout(timer.current);
    try {
      await finishCheck();
    } catch (error) {
      answerDue.current = '';
      if (!navigator.onLine && released !== true) checkLater();
      else sayFor(base.taskId, task?.title ?? '', feedbackFailure(error));
    } finally {
      if (stillOn(base.taskId)) dirty.current = false;
      setBusy(false);
    }
    return true;
  }

  async function checkPart(partId: string, waited = false) {
    if (!base || !answerReady || checked || busy || checkingPart) return;
    if (!waited && !(await handInShort(subTasksOf(task?.content).find((p, i) => String(p.attrs?.id || `st${i}`) === partId)))) return;
    const empty = waited ? 0 : qs.filter((q) => partQuestionIds[partIds.indexOf(partId)]?.includes(q.id) && !isAnswered(responses[q.id])).length;
    if (empty && !(await ask(`${empty === 1 ? '1 question has' : `${empty} questions have`} no answer. Check now?`, { ok: 'Check now', cancel: 'Go back', danger: false, stay: true }))) return;
    setCheckingPart(partId);
    setCheckError('');
    checkWaits.current = null;
    if (!(await saves.flush(base.taskId)) || !navigator.onLine) {
      if (waitsForNet()) checkLater(partId);
      else sayFor(base.taskId, task?.title ?? '', 'Your answers are saved on this device only. Connect to the internet and try again before you check this part.');
      setCheckingPart('');
      return;
    }
    if (stillOn(base.taskId)) dirty.current = true;
    window.clearTimeout(timer.current);
    let saved = false;
    try {
      await saveResponses(classId, base, responses, false);
      saved = true;
      const result = await checkSubTask(classId, itemId, base.taskId, partId);
      if (stillOn(base.taskId)) {
        marking();
        const part = qs.filter((q) => partQuestionIds[partIds.indexOf(partId)]?.includes(q.id)), felt = afterCheck({ exam: !!scope, told: showScore, ...scoreTask(part, keyWithSame(task?.content, result.key), responses) });
        if (felt) buzz(felt);
        setCheckedParts(result.checkedParts);
        setKey(result.key);
        setChecked(result.complete);
      }
      if (result.complete && (item?.type === 'practice' || item?.type === 'homework'))
        recordMistakes(classId, { learnerUid: base.learnerUid, learnerId }, itemId, base.taskId, task?.content ?? null, qs, result.key, responses).catch(() => {});
    } catch (error) {
      const reason = feedbackFailure(error);
      if (!navigator.onLine) checkLater(partId);
      else sayFor(base.taskId, task?.title ?? '', !saved ? 'We couldn’t save your answers. Check your connection and try again.'
        : reason.startsWith('Your answers are saved') ? 'We couldn’t check this part. Your answers are saved. Try again.'
          : reason);
    } finally {
      if (stillOn(base.taskId)) dirty.current = !saved;
      setCheckingPart('');
    }
  }

  async function tryWrongAgain(all = false) {
    if (!base || !key) return;
    setCheckError('');
    try {
      if (copies.shared) { await assessCopy(classId, itemId, base.taskId, 'reset'); return; }
      const reset = await assessTask(classId, itemId, base.taskId, 'reset', all);
      if (!stillOn(base.taskId)) return;
      const kept = reset.responses ?? {};
      setResponses(kept);
      setChecked(false);
      setCheckedParts([]);
      setKey(null);
    } catch {
      setCheckError('We couldn’t start a new try. Your checked answers are still here. Check your connection and try again.');
    }
  }

  // A copy shared with others is not kept on this device: then the line promises nothing about answers.
  const offline = useOffline();
  useOfflineWords(liveHere && liveLearner(!copies.shared));
  // Everything saves by itself, so only a save that is held up says so.
  const notSaved = !copies.shared && (saves.status(current) === 'error' || saves.status(current) === 'waiting') && (
    <span className="save-dot pending"><button type="button" onClick={() => void saves.retry(current)}>{saves.status(current) === 'waiting' ? ' · No connection. Try again' : ' · Not saved. Try again'}</button></span>
  );
  useCloseGuard(copies.shared ? !copies.settled : saves.hasUnsaved(current));
  const openQuestionIds = useMemo(() => {
    const ids = new Set<string>();
    const walk = (node: JSONContent) => { if (node.attrs?.noCorrectAnswer && node.attrs.id) ids.add(node.attrs.id); node.content?.forEach(walk); };
    if (task?.content) walk(task.content);
    return ids;
  }, [task?.content]);
  const scored = key ? scoreTask(qs, key, responses) : { score: 0, total: 0, hasWriting: false };
  // The foot says the teacher has a learner's work only when there is some.
  const theyHave = qs.filter((q) => (isMarkedByHand(q) || q.type === 'reflect') && isAnswered(responses[q.id])), result = { ...scored, hasWriting: theyHave.length > 0 };
  // “Your teacher has your writing”, until they have looked at all of it.
  const looked = theyHave.length > 0 && theyHave.every((q) => isMarked(marks[q.id])), theirWork = workWord(theyHave, responses), markers = [...new Set(theyHave.map((q) => marks[q.id]?.by ?? ''))], marker = looked && markers.length === 1 ? markers[0] : '', hasIt = `${looked ? 'has looked at' : 'has'} your ${theirWork}`;
  const neutralResult = checked && key && result.total === 0 && qs.some(q => key[q.id]?.ungraded || q.type === 'miniGame' || openQuestionIds.has(q.id));
  const score = result.score;
  const unmarked = key ? qs.filter((q) => !['writing', 'reflect', 'upload', 'pronunciation', 'miniGame'].includes(q.type) && !key[q.id]?.ungraded && !allUnheard(responses[q.id]) && isAnswered(standing(task?.content, responses)[q.id]) && scoreQuestion(key[q.id], responses[q.id]).max === 0).length : 0;
  const retryMode = task?.afterCheck === 'retry';
  const prevOpen = [...tasks.slice(0, Math.max(0, index))].reverse().find((t) => !t.locked && t.kind !== 'section');
  const nextOpen = tasks.slice(index + 1).find((t) => !t.locked && t.kind !== 'section');
  const closedTasks = taskList.filter((t) => t.locked && t.kind !== 'section').length;
  const th = theme(c?.themeColor);
  const showScore = task?.showScore !== false;

  // Exams: Start, a timer, no checking, locked after submitting, results when the teacher releases them.
  const scope = examScope(item, task);
  const [, rightBig = '', rightRest] = /^([\d.]+)?(.*)$/.exec(rightSay(score, result.total))!;
  // Which to look at again, while nothing else follows on the line. An exam says how many only.
  const looks = checked && key && !scope && item?.type !== 'exam' && !result.hasWriting && !unmarked && score < result.total ? lookAt(task?.content, key, responses, withShared) : [];
  inExam.current = !!scope;
  const [run, lookAtRun, extraMine] = useMyRun(classId, scope?.id, user?.uid, learnerId);
  // The time is the server's, or a device whose clock is ahead would have less of it.
  const offset = useServerOffset();
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    if (!scope || !run || run.submittedMs) return;
    setNow(serverNow());
    const t = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(t);
  }, [scope?.id, run?.startMs, run?.submittedMs, offset]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = timeLeft(run, scope?.minutes ?? null, now);
  // What this is called: a test, or an exam when it was made as one.
  const sitting = scope?.word ?? 'exam';
  // Extra time the teacher has given this learner: said before they start, and at once while they write.
  const helps = useMySupport();
  const minutesMine = minutesFor(scope?.minutes, run ? run.extra : extraMine ?? (helps?.extra ? { percent: helps.extra } : null)), minutesWere = useRef({ run: 0, minutes: 0 });
  const timeRanOut = !!run && !!minutesMine && (run.submittedMs ?? 0) >= run.startMs + minutesMine * 60_000;
  useEffect(() => {
    const was = minutesWere.current, now = { run: run?.startMs ?? 0, minutes: minutesMine ?? 0 };
    minutesWere.current = now;
    if (!run || run.submittedMs || !was.run || was.run !== now.run || !was.minutes || now.minutes <= was.minutes) return;
    const more = now.minutes - was.minutes;
    showToast(tr(`Your teacher has given you ${more} more ${more === 1 ? 'minute' : 'minutes'}.`));
  }, [run?.startMs, run?.submittedMs, minutesMine]); // eslint-disable-line react-hooks/exhaustive-deps
  // Opened again after the results, this learner's wait until they are released once more.
  const examShared = !!scope && sharedWith(scope.released, run);
  const examState = !scope ? 'none' : run === undefined ? 'loading' : run === null || (run.waits && scope.minutes && !run.submittedMs) ? 'before' : run.submittedMs ? (examShared ? 'released' : 'submitted') : 'running';
  const lessonChat = useLearnerLessonChat(classId, live, liveHere && !session && examState !== 'running');
  examStateNow.current = examState;
  // A reload in the middle of a test goes back to the part they were in. Once it is handed in, its results start at the first.
  const testPlace = item?.type !== 'exam' || liveHere ? null : examState === 'running' ? current : examState === 'submitted' ? '' : null;
  useEffect(() => { if (user && itemId && testPlace !== null && current) keepOwnPlace(user.uid, itemId, testPlace); }, [testPlace, current, itemId, user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // The clock doesn't wait, so one press of a phone's Back is never enough to leave (as while teaching live).
  useBackCloses(examState === 'running', () => showToast(left === null ? 'Press Back again to leave. Your answers are kept.' : 'Press Back again to leave. Your time keeps running.', true), 3000);
  const examIn = scope?.kind === 'item' && (examState === 'submitted' || examState === 'released');
  useEffect(() => { if (linked && examState !== 'loading') { if (examIn) setExamSeen(examState); setLinked(false); } }, [linked, examState]); // eslint-disable-line react-hooks/exhaustive-deps
  const examEnd = examIn && !synced && !linked && !item?.locked && examSeen !== examState;
  useAskToLeave(examState === 'running' && byTouch(), `Leave the ${sitting}? ${left === null ? 'Your answers are kept.' : 'Your time keeps running.'}`);
  // An exam is done without the notebook.
  const canNotebook = !session && !!c && !!user && !!item && !item.locked && item.type !== 'exam' && examState !== 'running' && examState !== 'before';
  const nb = useLearnerNotebook(live, liveHere, synced, canNotebook);
  useBackCloses(nb.open && !synced, nb.back);
  useBackCloses(taskListOpen && !phone, () => setTaskListOpen(false)); // a phone's sheet has its own
  const examLocked = (examState === 'running' && left === 0) || examState === 'before' || examState === 'submitted' || examState === 'loading' || (examState === 'released' && !checked);
  examLockedRef.current = examLocked;
  // Until Start, an exam shows only what it is: its first part, the list and the arrows wait. A task that is an exam in
  // a lesson hides itself, not the lesson around it.
  const notBegun = !!scope && (examState === 'before' || examState === 'loading'), allNotBegun = notBegun && scope?.kind === 'item';
  // Closed as handed in with nothing in it: the server opens it again, and the learner can write.
  // Whose recordings may go on while the learner is at another task: not one that is locked, hidden or handed in.
  const quietExam = !!scope && examState !== 'running' && examState !== 'released';
  const soundTasks = ended || sessionOver || examEnd ? [] : tasks.filter((t) => t.kind !== 'section' && !t.locked && !item?.locked && !(quietExam && (scope!.kind === 'item' || t.id === task?.id))).map((t) => t.id);
  useLessonSounds(itemId, soundTasks);
  const closedEmpty = !scope && !copies.shared && ownReady && ownChecked && !!ownKey && qs.length > 0 && qs.every((q) => isHandedIn(q) && !isAnswered(withShared[q.id]));
  useEffect(() => {
    if (closedEmpty && base && !classOver) void assessTask(classId, itemId, base.taskId, 'reset').catch((e) => console.error(e));
  }, [closedEmpty, classOver, classId, itemId, current]); // eslint-disable-line react-hooks/exhaustive-deps
  // The teacher's marks and comments in an exam wait for its results.
  const sealed = !!scope && !examShared;
  const formsHere = c?.kind === 'training' ? trainerForms(task?.content) : [];
  const trainerDone = !sealed && checked && formsHere.length > 0 && formsHere.every((id) => isMarked(marks[id]));
  // The words that came too late go from the page too, so it shows what the teacher has.
  async function showHandedIn() {
    if (!user) return;
    const late = await Promise.all(Object.entries(saves.letGo()).map(async ([id, mine]) => {
      const there = ((await getDoc(answerRef(classId, id, user.uid)).catch(() => null))?.data() as AnswerDoc | undefined)?.responses ?? {};
      return Object.keys(mine).some((q) => !sameAnswer(mine[q], there[q]));
    }));
    setExamCut(late.some(Boolean));
    const kept = await getDoc(answerRef(classId, current, user.uid)).catch(() => null);
    if (kept && stillOn(current)) setResponses((kept.data() as AnswerDoc | undefined)?.responses ?? {});
  }
  /** How many questions of the exam have no answer, and the first part with one. Nothing when the answers to its other
   *  parts can't be read just now. */
  async function emptyInExam(): Promise<{ n: number; first: string } | null> {
    if (!scope || !user) return null;
    const parts = (scope.kind === 'item' ? tasks : task ? [task] : []).filter((t) => t.kind !== 'section' && t.content);
    const read = async (id: string) => {
      if (id === current) return responses;
      const here = saves.draft(id, { learnerUid: user.uid, learnerId, itemId, taskId: id }) ?? saves.latest(id);
      return here ?? ((await getDoc(answerRef(classId, id, user.uid))).data() as AnswerDoc | undefined)?.responses ?? {};
    };
    // Without a connection the question is asked at once, without the count.
    const slow = new Promise<null>((done) => window.setTimeout(() => done(null), 2500));
    const all = Promise.all(parts.map(async (t) => { const given = await read(t.id), { answered, of } = answeredOf(t.content, given, given); return { id: t.id, n: of - answered }; }));
    return Promise.race([all.then((list) => ({ n: list.reduce((sum, x) => sum + x.n, 0), first: list.find((x) => x.n > 0)?.id ?? '' })), slow]).catch(() => null);
  }
  const askingExam = useRef(false);
  // “Answer the rest” in an exam: every empty question is marked until it has an answer, and the first one is opened.
  const [answerRest, setAnswerRest] = useState(false), [restTurn, setRestTurn] = useState(0), restFirst = useRef('');
  useEffect(() => {
    if (!answerReady || restFirst.current !== current) return;
    const timer = window.setTimeout(() => { restFirst.current = ''; toMissing(); }, 80); // after the window has given the focus back
    return () => window.clearTimeout(timer);
  }, [answerReady, current, restTurn]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submitNow(auto = false) {
    if (!scope || !user || submittingExamRef.current) return;
    if (!auto) {
      if (askingExam.current) return;
      askingExam.current = true;
      const empty = await emptyInExam(), question = scope.kind === 'item' ? `Hand in the whole ${sitting}?` : 'Hand in this exam?', last = 'You can’t change your answers after you hand in.';
      // With answers empty, the main button goes to the first of them, as Check does in a lesson.
      const said = empty?.n ? await askChoice(`${question} ${empty.n === 1 ? '1 answer is' : `${empty.n} answers are`} empty. ${last}`, { ok: 'Answer the rest', alt: 'Hand in anyway', cancel: '' }) : (await ask(`${question} ${last}`, { ok: 'Hand in' })) ? 'alt' : 'cancel';
      const going = said === 'alt' && (await handInWithoutIt((scope.kind === 'item' ? tasks : task ? [task] : []).map((t) => t.id)));
      askingExam.current = false;
      if (said === 'ok') { restFirst.current = empty!.first; setAnswerRest(true); if (empty!.first !== current) go(empty!.first); else setRestTurn((n) => n + 1); }
      if (!going || submittingExamRef.current) return;
    }
    submittingExamRef.current = true;
    setSubmittingExam(true);
    setCheckError('');
    try {
      // A whole-lesson exam includes every task; a single-task exam includes only that task.
      const examTasks = scope.kind === 'item' ? tasks : task ? [task] : [];
      for (const examTask of examTasks) saves.draft(examTask.id, { learnerUid: user.uid, learnerId, itemId, taskId: examTask.id });
      const saved = scope.kind === 'item' ? await saves.flushAll() : await saves.flush(current);
      const over = minutesMine && run ? serverNow() - run.startMs - minutesMine * 60000 : -1;
      const refused = saves.refused();
      // The time is over and the last words can't be saved any more: the exam goes in with what is saved.
      const without = !saved && (refused || over > EXAM_GRACE_MS) && navigator.onLine;
      if (!saved && !without) {
        setCheckError(over >= 0 ? `Your time is up. We’re still saving your last answers. Stay on this page and we’ll hand in your ${sitting}.` : `We couldn’t save some of your answers, so your ${sitting} isn’t handed in yet. Check your connection and try again.`);
        if (over >= 0) window.setTimeout(() => setExamTry((n) => n + 1), 3000);
        return;
      }
      // By itself, the exam goes in only when the time is over by the server's clock: this device's may be wrong,
      // and the teacher may just have given more time.
      if ((await submitExam(classId, scope.id, user.uid, itemId, auto || (refused && over < 0))) === null) {
        if (auto && !refused) { window.setTimeout(() => setExamTry((n) => n + 1), 5000); return; }
        setCheckError(`We couldn’t save some of your answers, so your ${sitting} isn’t handed in yet. Check your connection and try again.`);
        return;
      }
      buzz('done'); // handed in, whatever the answers are
      if (without) await showHandedIn();
    } catch {
      setCheckError(auto ? `Your time is up, but we couldn’t hand in your ${sitting}. Stay on this page and we’ll try again.` : `Your answers are saved, but your ${sitting} isn’t handed in yet. Check your connection and try again.`);
      if (auto) window.setTimeout(() => setExamTry((n) => n + 1), 5000);
    } finally {
      submittingExamRef.current = false;
      setSubmittingExam(false);
    }
  }
  // A closed lesson takes no answers, and neither does an archived class. What was written in that moment, or without a connection, is kept on this device
  // and goes in when the lesson is open again: here at once, or the next time it is opened. An exam's own rules decide
  // for its answers, so only one that is running sends them.
  const closedNow = !!item?.locked || classOver, takes = !!item && !closedNow && !tasksLoading && !!user && (item.type === 'exam' ? examState === 'running' : true);
  const examTaskIds = rawTasks.filter((t) => t.exam).map((t) => t.id).join();
  useEffect(() => {
    if (!takes || !user) return;
    for (const id of saves.waiting()) if (rawTasks.some((t) => t.id === id && !t.exam)) saves.draft(id, { learnerUid: user.uid, learnerId, itemId, taskId: id });
    saves.reconnect();
  }, [takes, saves, examTaskIds, rawTasks.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const keptHere = (closedNow || itemUnavailable) && saves.waiting().length > 0;
  const savesRefused = examState === 'running' && !classOver && saves.refused();
  useEffect(() => {
    if (examState === 'running' && (left === 0 || savesRefused)) void submitNow(true);
  }, [examState, left === 0, savesRefused, reconnectTick, examTry]); // eslint-disable-line react-hooks/exhaustive-deps
  // Handed in while this device was away: its unsaved words were too late.
  useEffect(() => {
    if ((examState === 'submitted' || examState === 'released') && !submittingExamRef.current && saves.hasUnsaved(current)) void showHandedIn();
  }, [examState, current, answerReady]); // eslint-disable-line react-hooks/exhaustive-deps
  // When results are released, mark this task so the learner sees how they did.
  // Only once their answers are here, or the page would show the task empty.
  useEffect(() => {
    if (examState === 'released' && answerReady && !checked && !busy && base && qs.length) void check(true);
  }, [examState, answerReady, checked, current]); // eslint-disable-line react-hooks/exhaustive-deps

  // Under the words on a computer, and where every phone screen has its main button on a phone.
  const startIt = scope && !classOver && <button type="button" className="btn primary tall" disabled={examState === 'loading'} onClick={() => { setCheckError(''); if (user) startExam(classId, scope.id, user.uid, learnerId, profile?.role === 'learner' ? profile.displayName : '', itemId).then(lookAtRun, () => setCheckError(`We couldn’t start your ${sitting}. Check your connection and try again.`)); }}>Start the {sitting}</button>;
  // On the last task Next is Finish, unless the teacher is leading or an exam is being written.
  // Check says first what has no answer, as nobody can go on after it. Those questions are marked until they have one.
  const [asked, setAsked] = useState<{ task: string; answered: number; open: boolean; finish?: boolean } | null>(null), justChecked = useRef(0);
  const looking = !!asked && asked.task === current && !checked, askingNow = looking && asked!.open && asked!.answered === answered && answered < numbered;
  const checkFirst = () => { if (counted && answered < numbered) setAsked({ task: current, answered, open: true, finish: false }); else void check(); };
  const answerThem = () => { setAsked({ ...asked!, open: false }); toMissing(); };
  const [sides, setSides] = useState<Sides | null>(null);
  // A tab that has just opened needs a moment before anything in it can be found, longer on a slow phone.
  const whenThere = (find: string, then: (el: HTMLElement) => void, tries = 30) => {
    const el = bodyRef.current?.querySelector<HTMLElement>(find);
    if (el) then(el); else if (tries > 0) window.setTimeout(() => whenThere(find, then, tries - 1), 50);
  };
  function toQuestion({ id, row }: LookAt) {
    sides?.show(id);
    whenThere(`[data-qid="${CSS.escape(id)}"]`, (box) => {
      const el = (row === undefined ? null : box.querySelectorAll<HTMLElement>('.match-left > li, .pq-mm-row')[row]) ?? box;
      el.scrollIntoView({ block: 'center' }); el.tabIndex = -1; el.focus({ preventScroll: true });
      el.classList.remove('look-here'); void el.offsetWidth; el.classList.add('look-here'); el.addEventListener('animationend', () => el.classList.remove('look-here'), { once: true });
    });
  }
  function toQuestions() {
    sides?.questions();
    whenThere('.task-tabs', (el) => el.scrollIntoView({ block: 'nearest' }));
  }
  function toMissing() {
    if (sides && !bodyRef.current?.querySelector('[data-missing]')) sides.questions();
    whenThere('[data-missing]', (first) => {
      first.scrollIntoView({ block: 'center' });
      first.querySelector<HTMLElement>('input, textarea, [contenteditable="true"]')?.focus({ preventScroll: true });
    });
  }
  const showEmpty = looking || (answerRest && examState === 'running');
  useEffect(() => {
    const at = showEmpty ? new Set(unansweredIn(task?.content, responses, withShared)) : new Set<string>();
    bodyRef.current?.querySelectorAll<HTMLElement>('[data-qid]').forEach((el) => el.toggleAttribute('data-missing', at.has(el.dataset.qid!)));
  }, [showEmpty, answerReady, task?.content, responses, withShared, sides?.at]);
  // The way on comes where Check was: a second tap on Check is not a tap on it. A task that opens checked has no such tap.
  useEffect(() => { if (checked && pressedCheck.current === current) justChecked.current = performance.now(); pressedCheck.current = ''; }, [checked, current]);
  // The phone answers this learner's own Check once the marks show. In a group the key comes a moment after. Never in an exam.
  useEffect(() => {
    if (answerDue.current !== current) { answerDue.current = ''; return; } // they went to another task
    if (!checked || !key) return;
    answerDue.current = '';
    const felt = afterCheck({ exam: !!scope || item?.type === 'exam', told: showScore && !neutralResult, score: result.score, total: result.total });
    if (felt) buzz(felt);
  }, [checked, key, current]); // eslint-disable-line react-hooks/exhaustive-deps
  // The tab says where you are: the task, then the lesson.
  const here = ended || examEnd || notBegun ? '' : task?.title;
  useEffect(() => { if (item?.title) document.title = [here, item.title, 'ELT Suite'].filter(Boolean).join(' · '); }, [itemId, item?.title, here]);
  // Next takes the keyboard to the new task’s title, which says where you are. The button that was pressed may have gone.
  const toTitle = () => { const h = frame.current?.querySelector<HTMLElement>('h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } };
  useEffect(() => {
    if (!goingOn.current || goingOn.current !== task?.id || !answerReady) return;
    goingOn.current = '';
    toTitle();
  }, [task?.id, answerReady]);
  // The result of a check is said once. The Check button goes with the check: the keyboard moves to the result, which reads
  // it out. Someone who is already somewhere else on the page stays there, and hears it. Never in an exam (scope).
  const outcome = !scope && item?.type !== 'exam' && checked && !!key ? (neutralResult || (qs.length > 0 && !counted) ? tr(trainerDone ? 'Your teacher has filled in their part.' : 'Your teacher has your answers.') : showScore ? outcomeSays({
    score, total: result.total, looks: looks.map((l) => l.n),
    rest: [result.hasWriting ? tr(`${marker || 'your teacher'} ${hasIt}`) : '', unmarked > 0 ? tr(`your teacher will check ${unmarked === 1 ? '1 answer' : `${unmarked} answers`}`) : ''].filter(Boolean).join(' and '),
  }) : 'Your answers are checked.') : '';
  const [heard, setHeard] = useState('');
  const openHere = useRef('');
  useEffect(() => {
    if (answerReady && !checked) { openHere.current = current; setHeard(''); return; }
    if (openHere.current !== current) { openHere.current = ''; setHeard(''); return; } // it was already checked when it opened
    if (!outcome) return;
    openHere.current = '';
    const at = document.activeElement, box = frame.current?.querySelector<HTMLElement>('.frame-foot [data-result]');
    if (box && (!at || at === document.body || !!at.closest('.frame-foot'))) box.focus({ preventScroll: true }); else setHeard(outcome);
  }, [answerReady, checked, current, outcome]); // eslint-disable-line react-hooks/exhaustive-deps
  const onwards = (then: () => void) => { if (!phone || performance.now() - justChecked.current > 1000) then(); };
  // Home doesn't ask for a picture straight after work finished alone: the next visit does. After a live lesson it asks.
  const wasLive = useRef(false);
  if (liveHere) wasLive.current = true;
  useEffect(() => { if (user && !session && !wasLive.current && (ended || examEnd)) try { sessionStorage.setItem(`ll.pictureLater:${user.uid}`, '1'); } catch { /* it asks today */ } }, [user, session, ended, examEnd]);
  const canFinish = !!task && !nextOpen && !synced && scope?.kind !== 'item' && (!scope || examState !== 'running' && examState !== 'loading');
  // Writing the teacher asked them to correct: until the corrections are sent, sending them is the one main button, and the lesson isn't finished.
  const toSend = classOver || sealed || copies.shared || !answerReady ? [] : toCorrect({ checked, corrections });
  const corrected = toSend.some((q) => textOf(responses[q] ?? '').replace(/\s+/g, ' ').trim() !== (corrections[q].before ?? '').replace(/\s+/g, ' ').trim());
  // Leaving the lesson by a link at the top with corrections written and not sent: they are told first.
  const tellBeforeLeaving = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest?.<HTMLAnchorElement>('.topbar a[href], .pho-back');
    if (!corrected || ended || examEnd || !a || a.target === '_blank' || e.metaKey || e.ctrlKey || a.origin !== window.location.origin) return;
    e.preventDefault(); e.stopPropagation();
    const to = a.pathname + a.search;
    void ask('Leave this lesson? Your corrections are not sent yet. What you wrote is saved, and you can send it later.', { cancel: 'Stay here', stay: true }).then((yes) => { if (yes && !stepUp(to)) leave(to); });
  };
  // Self-practice has a list of its own on the class page: back to that, unless Home itself was the page before.
  const wayBack = isSelfPractice(item?.type) && !leadsTo('/', pageBefore()) ? { label: SELF_PRACTICE, to: '/?show=lessons&part=self' } : { label: 'Home', to: '/' };
  const savesItself = qs.length > 0 && !scope && (task?.afterCheck === 'none' || (!groupedChecking && qs.every((q) => q.type === 'reflect' || isGame(q))));
  // Sending a recording hands the task in when it is all there is in it (src/pronunciation/SayActivity.tsx).
  const sayAlone = !scope && !copies.shared && !checked && task?.afterCheck !== 'none' && qs.length === 1 && qs[0].type === 'pronunciation';
  const sayLesson = { exam: !!scope && examState !== 'released', ...(sayAlone ? { handIn: () => void check() } : {}) };
  // Self-practice can always be done again: the wrong answers first, and the whole task once there are none.
  const practising = item?.type === 'practice' && !copies.shared, someWrong = checked && !classOver && (practising || retryMode) && score < result.total;
  // A phone, when nothing else is left to press here: the way on is the wide button. So it is after self-practice that is all right.
  // Finish checks this task too, when it has a Check and some answers. What has no answer is asked about first.
  const finishChecks = !classOver && !checked && qs.length > 0 && !savesItself && !scope && !copies.shared && !groupedChecking && !task?.needsLevel && !task?.locked && answered > 0;
  const toEnd = () => setParams({ end: '1' });
  const checkAndFinish = async () => {
    if (await check()) toEnd();
  };
  const finish = () => {
    if (!finishChecks) return toEnd();
    if (counted && answered < numbered) setAsked({ task: current, answered, open: true, finish: true });
    else void checkAndFinish();
  };
  // Handing in is one button: Finish comes once the work is in.
  const handInFirst = finishChecks && handsIn(task?.content, qs);
  // One piece of writing: the foot counts its words while there are fewer than the teacher asked for.
  const wordsOf = !checked && qs.length === 1 && qs[0].type === 'writing' && answered > 0 ? wordsShort(task?.content, responses) : null;
  const wideNext = (phone || (checked && practising)) && !!nextOpen && !synced && scope === null && (qs.length === 0 || savesItself || (checked && !someWrong));
  // An exam: the wide button goes to the next part, and handing in is on the last one only.
  const nextPart = scope?.kind === 'item' && examState === 'running' && !!nextOpen && !synced;
  const finishNext = checked || qs.length === 0 || savesItself || examState === 'submitted' || examState === 'released';

  // The task's number in the lesson, sections not counted: the same number on screen and on paper.
  // A task's number, as in the teacher's list and on paper: headings have none, and a locked task keeps its own.
  const numberOf = (id?: string) => taskList.filter((t) => t.kind !== 'section').findIndex((t) => t.id === id) + 1;
  const taskNo = numberOf(task?.id), numberedTasks = taskList.filter((t) => t.kind !== 'section').length;
  // What is done, counted as the end of the lesson and Home count it (lib/lessonWork). In an exam nothing is checked before
  // it is handed in, so there a part is done when every question in it has an answer: never whether it is right.
  const wholeExam = item?.type === 'exam';
  const myWork = useMyAnswersState(!sessionOver && user && item && !onPaper ? classId : '', user?.uid, false, itemId).list;
  // What the teacher wrote on this task is read once it is on the screen. A PDF shows all of its tasks at once.
  const feedback = useNewFeedback(!sessionOver && item && !onPaper ? classId : '', user?.uid, myWork);
  const onShow = feedback.list.find((f) => (item?.givenPdf ? true : f.taskId === current && answerReady && !sealed && !copies.shared && !ended && !examEnd && !nb.open))?.taskId;
  // Left open behind another window or on a phone in a pocket, nobody has read it.
  useEffect(() => {
    if (!onShow) return;
    const see = () => { if (document.visibilityState === 'visible') feedback.read(onShow); };
    see();
    document.addEventListener('visibilitychange', see);
    return () => document.removeEventListener('visibilitychange', see);
  }, [onShow, feedback.list]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!answerReady || !seeAnswer.current) return;
    const id = seeAnswer.current;
    seeAnswer.current = '';
    toQuestion({ id } as LookAt);
  }, [current, answerReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const examsIn = tasks.filter((t) => t.exam).map((t) => t.id).join(' '), [handed, setHanded] = useState<string[]>([]);
  useEffect(() => {
    if (!examsIn || !user) return;
    let on = true;
    void Promise.all(examsIn.split(' ').map(async (id) => ((await loadMyRun(classId, 't_' + id, user.uid).catch(() => null))?.submittedMs ? id : ''))).then((l) => on && setHanded(l.filter(Boolean)));
    return () => { on = false; };
  }, [examsIn, examState, classId, user?.uid]);
  const doneNow = useMemo(() => {
    const open = tasks.filter((t) => t.kind !== 'section' && !t.locked && t.content), units = lessonWork(itemId, 0, open)?.units ?? [];
    const of = (id: string) => {
      const saved = myWork.find((a) => a.taskId === id);
      return id === current && answerReady ? { checked: !!saved?.checked, responses: { ...saved?.responses, ...responses } } : saved;
    };
    const isDone = (t: Task) => {
      if (wholeExam) return examIn || ['done', 'check'].includes(taskEnd({ ...t, exam: t.exam ?? { minutes: null } }, of(t.id)).state);
      return handed.includes(t.id) || unitDone(units.find((u) => u.t.includes(t.id))!, stillDone(item, allSent(myWork)));
    };
    const todo = open.filter((t) => units.some((u) => u.t.includes(t.id)));
    return { todo: new Set(todo.map((t) => t.id)), done: new Set(todo.filter(isDone).map((t) => t.id)) };
  }, [tasks, itemId, myWork, handed, wholeExam, examIn, wholeExam && responses, current, answerReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const doneSay = !doneNow.todo.size ? '' : wholeExam ? `${doneNow.done.size} of ${doneNow.todo.size} ${doneNow.todo.size === 1 ? 'part' : 'parts'} answered` : tasksSay({ done: doneNow.done.size, of: doneNow.todo.size, all: tasks.filter((t) => t.kind !== 'section').length });
  const pieceOf = (id: string) => (doneNow.done.has(id) ? 'is-done' : doneNow.todo.has(id) ? '' : tasks.some((t) => t.id === id && !t.locked && t.content) ? 'is-read' : '') + (id === current && !ended && !examEnd && !nb.open ? ' is-now' : '');
  /** What another task is called: its title, or its number when it has none. */
  const nameOf = (id: string) => { const title = tasks.find((t) => t.id === id)?.title?.trim(), n = numberOf(id); return title ? `“${title}”` : n ? `Task ${n}` : 'another task'; };
  // A finger sideways: the task before or after, as the two arrows. Never in an exam, nor while the teacher moves the class.
  const frame = useRef<HTMLElement>(null), swiped = useRef<Way>(0), quick = useRef(0);
  const words = () => [...(frame.current?.querySelectorAll<HTMLElement>(':scope > .frame-inner > :is(.frame-head, .frame-body)') ?? [])];
  const swipeable = !!task && !scope && item?.type !== 'exam' && !synced && !ended && !examEnd && !sessionOver && !nb.open && !(boardOpen && onBoard);
  useSwipe(frame, swipeable, {
    axis: 'x', can: (way) => !!(way > 0 ? prevOpen : nextOpen),
    hold: () => { const l = words(), was = l.map((el) => caught(el, 'x')).find(Boolean) ?? null; if (was) l.forEach((el) => { el.style.translate = `${was.at}px 0`; }); return was; },
    move: (d) => words().forEach((el) => { el.style.translate = `${d}px 0`; }),
    end: (way, d, speed) => {
      const all = words(), to = way > 0 ? prevOpen : way < 0 ? nextOpen : undefined, wide = frame.current?.offsetWidth ?? 0;
      all.forEach((el, i) => { el.style.translate = ''; if (d) glide(el, { from: { translate: `${d}px 0` }, to: { translate: `${to ? way * wide : 0}px 0` }, speed, leaves: !!to }, i ? undefined : () => { if (to) { swiped.current = way; quick.current = speed; go(to.id); } }); });
      if (!all.length && to) go(to.id);
    },
  }, itemLoadState);
  useLayoutEffect(() => {
    const way = swiped.current;
    swiped.current = 0;
    if (way) words().forEach((el) => glide(el, { from: { translate: `${-way * (frame.current?.offsetWidth ?? 0)}px 0` }, to: { translate: '0px 0' }, speed: quick.current }));
  }, [current]);
  // A conversation, a writing task or a pronunciation practice on its own in the class opens as just that.
  const solo = !session && opensAlone(item, taskList, tasksLoading);
  // A conversation and a game have their own start and end, and nothing to check: no row at the foot.
  // What is only read, watched or listened to has nothing to hand in either.
  const endsItself = solo && (['talk', 'minigame'].includes(toolOf(item) ?? '') || isMaterial(item));
  // A document on its own opens as the document: one they only read closes to the class, one they write in to its Hand in.
  const wholeDoc = solo && toolOf(item) === 'doc' ? (isMaterial(item) ? () => leave('/') : !checked) : false;
  const inSheet = (list: ReactNode) => (!phone ? list : taskListOpen && <PhoneSheet title={wholeExam ? 'Parts' : 'Tasks'} sub={doneSay || undefined} className="lp-tasks" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text }} onClose={() => setTaskListOpen(false)}>{list}</PhoneSheet>);
  if (item?.type === 'flashcards') return <FlashItemLearner c={c} item={item} />;
  if (item && besidePage(item)) return <BesideLearner key={item.id} c={c} item={item} />;
  if (item?.givenPdf) return <GivenPdfLearner key={item.id} c={c} item={item} />;
  if (onPaper && item && !item.locked) {
    if (!before.loaded) return <Loader full label="Opening the lesson" />;
    if (!before.list.some((a) => a.itemId === itemId)) {
      return (
        <div className="shell paper-lesson" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text }}>
          <header className="topbar"><Link to="/" style={{ textDecoration: 'none' }}><Wordmark /></Link></header>
          <main className="paper-lesson-card">
            <ItemTile item={item} />
            <h1 className="page-title">{item.title}</h1>
            {item.schedule?.at && <p className="hint">{new Date(item.schedule.at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>}
            <p>{tr('This lesson is on paper. Your teacher will give it to you in class.')}</p>
            <span className="paper-lesson-acts">
              <Link className="btn primary" to="/">Back to your class</Link>
              {printing.print && <button type="button" className="btn" disabled={tasksLoading} onClick={() => setPrintOpen(true)}>Print this lesson</button>}
            </span>
          </main>
          {printOpen && printing.print && <WorksheetDialog classId={classId} itemId={itemId} learner={printCopy} onClose={() => setPrintOpen(false)} />}
        </div>
      );
    }
  }
  // Where the teacher is. On a phone it is just above the row at the foot, so it is in sight wherever the learner has scrolled to.
  const teacherOn = !synced && task && teacherAt && teacherAt !== task.id && (
    <button type="button" className="teacher-banner" onClick={() => go(teacherAt)}>
      <span className="live-dot" aria-hidden="true" />
      <span>{live?.teacherName ?? tr('Your teacher')} is on {nameOf(teacherAt)}. Go there</span>
    </button>
  );
  // Beside the button that was pressed, or at the top where a task has no row at its foot.
  const hasFoot = !!task && !allNotBegun && !endsItself;
  const checkSaid = !sessionOver && !ended && !examEnd && answerReady && checkError && <div role="alert" className="check-error"><p>{checkError}</p>{checked && <button className="btn" disabled={busy} onClick={() => void retryFeedback()}>Load feedback again</button>}</div>;
  return (
    <ClassAvatarsContext.Provider value={classAvatars}>
    <RefsContext.Provider value={refsValue}>
    <div className="shell wide lesson-shell" onClickCapture={tellBeforeLeaving} data-spelling={JSON.stringify([c?.spelling])} style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}>
      {task && <a className="skip-task" href="#task" onClick={(e) => { e.preventDefault(); toTitle(); }}>Skip to the task</a>}
      <LearnerBar classId={classId} c={c} title={item?.title ?? '…'} note={liveHere ? <LiveLine classId={classId} itemId={itemId} teacherName={live?.teacherName} selfId={learnerId} /> : undefined}
        inside back={wayBack} noNotebook={!canNotebook} notebook={{ open: nb.open, there: nb.teacherThere, disabled: synced ? tr('Your teacher is moving the class') : undefined, toggle: nb.toggle }} chat={lessonChat.bar} quiet={examState === 'running'} print={printing.print ? () => setPrintOpen(true) : undefined}>
          {!session && hasVideoRoom(modeOfItem(item)) && c?.meeting?.url && c.meeting.visibility === 'always' && <IconLink icon="call" label="Join the call" href={c.meeting.url} />}
          {/* The row at the foot goes while the keyboard is open; the time doesn't. */}
          {phone && scope && examState === 'running' && left !== null && <span className={'exam-left' + (left < 60000 ? ' soon' : '')} role="timer" aria-label={`${fmt(left)} left`}>{fmt(left)}</span>}
      </LearnerBar>

      <AnnouncementCards live={live} classId={classId} learnerId={learnerId} exam={examState === 'running'} />
      {live?.liveQuiz && serverNow() - (live.liveQuiz.at || 0) < 4 * 3600 * 1000 && <LearnerQuizBanner quiz={live.liveQuiz} />}
      {item && !session && hasVideoRoom(modeOfItem(item)) && (callScreenOn && !callFailed && c && learnerId
        ? liveHere && <Safe onFail={() => { setCallFailed(true); setCallStrip(false); }}><LearnerCall c={c} live={live} itemId={itemId} uid={user?.uid} learnerId={learnerId} openTask={(id) => { const t = entryFor(id); if (t && !t.locked) setCurrent(t.id); }} onStrip={setCallStrip} /></Safe>
        : <LearnerLiveVideo c={c} live={live} myRoomId={myRoom?.id} itemId={itemId} />)}
      {NOTEBOOK && nbMe && <NotebookDrawer open={nbOpen} onClose={() => (setNbOpen(false), setNbPrefill(null), setNbFocus(null))} classId={classId} c={c} me={nbMe} items={nbItems.filter((i) => !i.topicId || nbTopics.some((t) => t.id === i.topicId))} topics={nbTopics} prefill={nbPrefill} onPrefillDone={() => setNbPrefill(null)} focus={nbFocus} context={{ itemId, taskId: current }} />}
      {liveHere && race && user && learnerId && <RacePhone classId={classId} itemId={itemId} race={race} uid={user.uid} learnerId={learnerId} />}
      {liveHere && live?.poll && user && <PollCard classId={classId} itemId={itemId} poll={live.poll} me={{ uid: user.uid, learnerId, name: profile?.role === 'learner' ? profile.displayName : '' }} />}
      <NoticeToasts classId={classId} to={learnerId} link={(i, t) => (i === 'disc' ? `/discuss/${t}` : `/learn/${i}?task=${t}`)} />
      <div className={'lesson-layout learner' + (solo ? ' no-left is-alone' : panels.cls)} data-still={scope ? '' : undefined}>
        {!allNotBegun && !solo && <><button type="button" className="mobile-task-toggle" aria-expanded={taskListOpen} aria-haspopup={phone ? 'dialog' : undefined} aria-controls={phone ? undefined : 'learner-task-list'} onClick={() => setTaskListOpen((open) => !open)}>
          {phone ? <span className="lp-at"><b><span className="sr-only">Task </span>{taskNo && !ended && !examEnd && !nb.open ? `${taskNo} of ${numberedTasks}` : nb.open ? 'Class notebook' : 'Tasks'}</b><span className="lp-line" aria-hidden="true">{taskList.filter((t) => t.kind !== 'section').map((t) => <i key={t.id} className={pieceOf(t.id)} />)}</span>{doneSay && <span className="sr-only">, {doneSay}</span>}</span>
            : <span><strong>Tasks</strong><span>{examEnd ? 'Choose a part' : ended ? 'Choose a task' : nb.open ? 'Class notebook' : task?.title || 'Choose a task'}</span></span>}
          <Chevron open={taskListOpen} />
        </button>
        {inSheet(<nav id="learner-task-list" className={'task-list' + (taskListOpen ? ' mobile-open' : '')} aria-label="Tasks">
          {doneSay && !phone && <span className="task-count">{doneSay}</span>}
          {taskList.map((t) =>
            t.kind === 'section' ? (
              <span key={t.id} className="section-label">
                {t.title}
              </span>
            ) : (
            <div key={t.id} ref={phone && t.id === current ? inView : undefined} className={'task-row' + (t.id === current && !ended && !examEnd && !nb.open ? ' on' : '')}>
              <button type="button" className={'task-pick' + (t.locked ? ' is-locked' : '')} aria-current={t.id === current && !ended && !examEnd && !nb.open ? 'step' : undefined} disabled={t.locked || (synced && (t.id !== current || nb.open))} title={t.locked ? tr('Your teacher will open this task soon') : synced ? tr('Your teacher is leading the class') : undefined} onClick={() => go(t.id)}>
                <span className="n">{numberOf(t.id)}</span>
                <span>{t.title}</span>
                {feedback.list.some((f) => f.taskId === t.id) && <span className="task-read"><UiIcon name="message" size={16} /><span className="sr-only">feedback to read</span></span>}
                {doneNow.done.has(t.id) && <span className="task-done"><UiIcon name="check" size={16} /><span className="sr-only">{wholeExam ? 'answered' : 'done'}</span></span>}
                {t.locked && (
                  <svg className="lock-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-label="locked">
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                )}
                {phone && again[t.id] && <span className="lp-again"><UiIcon name="flag" size={16} /><span className="sr-only">to look at again</span></span>}
                {teacherAt === t.id && (
                  <span className="teacher-here" title={`${live?.teacherName ?? tr('Your teacher')} is on this task`}>
                    <span className="live-dot" aria-hidden="true" />
                    {live?.teacherName ?? 'Teacher'}
                  </span>
                )}
              </button>
            </div>
            ),
          )}
          {taskList.length === 0 && <span className="hint" style={{ padding: '0 10px' }}>{itemUnavailable || item?.locked ? '' : tasksLoading ? 'One moment…' : taskLoadError ? 'We couldn’t load the tasks. Open the page again.' : 'No tasks yet.'}</span>}
          {canLookAgain && !ended && !examEnd && !nb.open && <SheetRow icon="flag" label={taskNo ? `Look at task ${taskNo} again` : 'Look at this task again'} hint="The list shows a flag beside the task" checked={flags.length > 0} onClick={() => keepFlags(flags.length ? [] : [WHOLE])} />}
        </nav>)}</>}

        <div className="center-col">
        {!allNotBegun && !solo && <div className="panel-toggles">
          <PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the task list" />
        </div>}
        {item?.locked && (
          <div className="locked-lesson">
            {examState === 'running' ? <>
              <strong>Your teacher has closed this {sitting} for now.</strong>{' '}
              {keptHere ? 'Your last answers are saved on this device only. Stay on this page.' : 'What you wrote is saved.'}{' '}
              {left !== null ? `Your time is still running: ${fmt(left)}. When it ends, we hand in your ${sitting}.` : 'You can go on when your teacher opens it again.'}
            </> : examState === 'submitted' ? <><strong>Your {sitting} is handed in.</strong> The lesson is closed for now.</> : <>
              <strong>This lesson is closed for now.</strong> Your teacher can open it again.
              {keptHere && ' Your last answers are saved on this device only. When it’s open again, come back on this device and we’ll save them.'}
            </>}
          </div>
        )}
        {classOver && item && !item.locked && (
          <div className="locked-lesson" role="status">
            <strong>{CLASS_OVER}.</strong>{' '}
            {item.type === 'exam' && notBegun ? `You can’t start this ${sitting} any more.` : tr('You can read your work and what your teacher wrote, but you can’t answer any more.')}
            {keptHere && ' Your last answers are saved on this device only.'}
          </div>
        )}
        {nb.open && user && item && <LessonNotebook classId={classId} me={{ uid: user.uid, name: profile?.role === 'learner' ? profile.displayName : '', teacher: false }} item={item} archived={c?.status !== 'active' || isProxyTab()} follow={nb.follow} onBack={synced ? undefined : nb.back} />}
        <main ref={frame} data-over={classOver || undefined} data-lesson-style={lessonStyleOf(c)} data-density={densityOf(item)} data-activity-number={taskNo || undefined} className="task-frame" style={{ ['--ts' as string]: TEXT_SCALE[profile?.textSize ?? 'M'] }}>
          {!hasFoot && checkSaid}
          {sessionOver ? (
            <div className="frame-inner"><LessonOver young={lessonStyleOf(c) === 'young'} onBack={() => setSessionSeen(true)} /></div>
          ) : ended && user && item ? (
            <LessonEnd classId={classId} uid={user.uid} learnerId={learnerId} name={profile?.role === 'learner' ? profile.displayName : ''} item={item} tasks={tasks} closed={closedTasks} saves={saves} young={lessonStyleOf(c) === 'young'} over={params.get('end') === 'over'} onBack={leaveEnd} />
          ) : examEnd && user && item ? (
            <ExamEnd classId={classId} uid={user.uid} name={profile?.role === 'learner' ? profile.displayName : ''} item={item} tasks={tasks} shared={examState === 'released'} young={lessonStyleOf(c) === 'young'}
              late={examCut ? 'cut' : timeRanOut ? 'over' : ''} onBack={() => setExamSeen(examState)} />
          ) : task && !answerReady ? (
            <div className="frame-inner"><p className="hint" role={checkError ? 'alert' : 'status'}>{checkError || 'Loading your answers…'}</p></div>
          ) : task ? (
            <div className="frame-inner">
              {!notBegun && <div className={'frame-head' + (copies.shared || copies.visiting ? ' has-faces' : '')}>
                {(copies.shared || copies.visiting) && <span className="task-tools"><Faces size={30} label="In this copy" people={facesIn(copies.people, user?.uid, classAvatars.byLearner)} /></span>}
                {!task.levels && !isLevel(task.variant) && (task.variant || task.family || (task.variants?.length ?? 0) > 0) && (
                  <span className="ver-badge">
                    {versionLetter(task.variant) || !task.variant ? <VersionName word={/^learner/i.test(task.variant ?? '') ? 'Learner' : 'Version'} v={versionLetter(task.variant) || 'A'} /> : <><i aria-hidden="true" />{task.variant}</>}
                  </span>
                )}
                {task.identity && <div className="aid-row"><IdentityMark identity={task.identity} /></div>}
                {lessonStyleOf(c) === 'exam' && <ExamPartLine n={taskNo} count={questionCount(task.content)} />}
                <h1 className={solo ? 'sr-only' : 'task-title'}>{!solo && lessonStyleOf(c) === 'young' && <span className="yl-activity-number" aria-hidden="true">{taskNo}</span>}{task.title}</h1>
                {lessonStyleOf(c) === 'young' && (task.instrDoc || task.instructions) ? (
                  <YoungInstr content={task.content} icon={task.ylIcon} instructions={task.instructions}>
                    <InstrView classId={classId} doc={task.instrDoc} text={task.instructions} onOpenTask={openLinkedTask} taskState={linkedTaskState} />
                  </YoungInstr>
                ) : (
                  <InstrView classId={classId} doc={task.instrDoc} text={task.instructions} onOpenTask={openLinkedTask} taskState={linkedTaskState} />
                )}
                {discussions.filter((d) => d.link?.taskId === task.id || (!d.link?.taskId && d.link?.itemId === itemId)).map((d) => (
                  <Link key={d.id} className="disc-chip" to={`/discuss/${d.id}`}>
                    Talk about it: {d.title} · {d.replyCount} {d.replyCount === 1 ? 'reply' : 'replies'} →
                  </Link>
                ))}
                {task.levels && !task.needsLevel && rawTasks.find((t) => t.id === (task.family ?? task.id))?.dist?.canChange !== false && (
                  <span className="seg small-seg level-tabs" role="radiogroup" aria-label="Level">
                    {task.levels.map((l) => (
                      <button key={l.id} type="button" role="radio" aria-checked={l.id === task.id} className={l.id === task.id ? 'on' : ''} onClick={() => user && chooseLevel(classId, task.family ?? task.id, user.uid, learnerId, l.id).then(() => setCurrent(l.id))}>
                        {l.variant ?? 'Standard'}
                      </button>
                    ))}
                  </span>
                )}
                {boardOpen && (
                  <span className="seg small-seg board-tabs" role="tablist" aria-label="Task or board">
                    <button type="button" role="tab" aria-selected={!onBoard} className={!onBoard ? 'on' : ''} onClick={() => setOnBoard(false)}>
                      Task
                    </button>
                    <button type="button" role="tab" aria-selected={onBoard} className={onBoard ? 'on' : ''} onClick={() => setOnBoard(true)}>
                      Board
                    </button>
                  </span>
                )}

              </div>}
              {boardOpen && !onBoard && boardNote && (
                <div className="board-note" role="status">
                  <UiIcon name="board" size={18} />
                  <span>
                    <strong>{live?.teacherName ?? tr('Your teacher')} opened the board.</strong>
                  </span>
                  <span style={{ flex: 1 }} />
                  <button type="button" className="btn small-btn primary" onClick={() => (setOnBoard(true), setBoardNote(false))}>
                    Open the board
                  </button>
                  <button type="button" className="board-note-x" aria-label="Not now" onClick={() => setBoardNote(false)}>
                    ×
                  </button>
                </div>
              )}
              {boardOpen && onBoard && user && item && <div className="board-pane"><LessonBoard classId={classId} item={item} uid={user.uid} teacher={false} page={live?.board?.page || firstPage(item)} /></div>}
              <div className="frame-body" {...(solo && isMaterial(item) ? { tabIndex: 0, role: 'region', 'aria-label': task.title } : {})} ref={bodyRef} hidden={boardOpen && onBoard} onClick={phone ? nearTap : undefined}>
                {liveHere && <SpotlightCard spotlight={live?.spotlight} taskId={task.id} />}
                {NOTEBOOK && nbMe && <SelectionNote container={bodyRef} c={c} me={nbMe} onAdd={toNotebook} />}
                <AnnotationLayer itemId={itemId} container={bodyRef} annotations={anns} classId={classId} taskId={task.id} canAnnotate={false} me={{ uid: user?.uid ?? '', name: profile?.role === 'learner' ? profile.displayName : '', teacher: false }} />
                {(copies.shared || copies.visiting) && <CopyCursors body={bodyRef} people={copies.people} self={user?.uid ?? ''} version={task.id} onMove={copies.move} sig={responses} point={copies.point} pointers={copies.pointers} />}
                {copies.visiting && <TaughtNote body={bodyRef} people={copies.people} taught={copies.taught} />}
                {synced && (
                  <div className="sync-banner" role="status">
                    {offline ? 'Your screen will change with the class again when you’re back online.' : <><span className="live-dot" aria-hidden="true" />
                    You’re following {live?.teacherName ?? tr('your teacher')}. Your screen changes with the class.</>}
                  </div>
                )}
                {copies.shared && ownReady && !copies.done && changedAnswers(copies.responses, ownResponses).some((q) => isAnswered(ownResponses[q])) && (
                  <div className="sync-banner own-kept" role="status">{tr(`You’re working with ${withWhom} now. What you wrote before is saved. You’ll see it here again after the lesson.`)}</div>
                )}
                {over.waiting && (
                  <div className="sync-banner over-banner" role="status">
                    <span>{tr('The lesson is over. You can finish what you are doing.')}</span>
                    <button type="button" className="btn small-btn" onClick={over.now}>Leave the lesson</button>
                  </div>
                )}
                {!(phone && hasFoot) && teacherOn}
                {scope && (examState === 'running' || (notBegun && run?.waits)) && run?.reopened?.length ? (
                  <div className="exam-again" role="status">
                    <b>{tr(`Your teacher opened this ${sitting} again`)}</b>
                    <span>{run.reopened.at(-1)!.why ? `“${run.reopened.at(-1)!.why}” ` : ''}Your answers are here and you can change them.{scope.minutes ? (run.waits ? ` Your time starts when you press Start.` : ' The time is running.') : ''} Hand it in when you finish.</span>
                  </div>
                ) : null}
                {scope && notBegun ? (
                  <div className="exam-start">
                    <span className="eyebrow exam-label">{sitting === 'test' ? 'Test' : 'Exam'}</span>
                    <h1>{scope.title}</h1>
                    <dl className="exam-facts">
                      <dt>Time</dt>
                      <dd>{scope.minutes ? ((n) => `You have ${n} ${n === 1 ? 'minute' : 'minutes'}, from when you start`)(run?.waits ?? minutesMine!) : 'No time limit'}</dd>
                      <dt>Parts</dt>
                      <dd>{(() => { const parts = scope.kind === 'item' ? tasks.filter((t) => t.kind !== 'section').length : 1; return parts === 1 ? '1 part' : `${parts} parts`; })()}</dd>
                      <dt>Results</dt>
                      <dd>{tr(scope.released && !run?.held ? 'You’ll see them when you hand in.' : 'Your teacher will share the answers. You won’t see them before then.')}</dd>
                    </dl>
                    <p className="exam-note">{run?.waits ? '' : 'You have one try. '}When you hand in the {sitting}{scope.minutes ? ' or the time is up' : ''}, you can’t change your answers any more.</p>
                    {!phone && startIt}
                  </div>
                ) : task.needsLevel && task.levels ? (
                  <div className="lvl-choose">
                    <span className="eyebrow">Choose your level</span>
                    <p>Choose the best level for you today.</p>
                    <span className="level-pick-row">
                      {task.levels.map((l) => (
                        <button key={l.id} type="button" className="level-card" onClick={() => user && chooseLevel(classId, task.family ?? task.id, user.uid, learnerId, l.id).then(() => setCurrent(l.id))}>
                          <span className="level-bars" aria-hidden="true">
                            {[0, 1, 2].map((b) => (
                              <span key={b} className={b <= Math.max(0, ['Easier', 'Standard', 'Challenge'].indexOf(l.variant ?? 'Standard')) ? 'on' : ''} />
                            ))}
                          </span>
                          {l.variant ?? 'Standard'}
                        </button>
                      ))}
                    </span>
                  </div>
                ) : (
                <>{(task.family || task.variants?.length) && <LearnerVersionComparison classId={classId} itemId={itemId} taskId={task.family ?? task.id} />}
                <ClassOver.Provider value={classOver}><MiniStyle.Provider value={miniLookOf(c)}><MiniFace.Provider value={profile?.avatar}><TeacherPlays.Provider value={liveHere && teacherPlays}><MiniTogether.Provider value={together}><MiniFinals.Provider value={finals}><SayLesson.Provider value={sayLesson}><NoGestures.Provider value={!!scope}><HearAlike.Provider value={!!scope && examState !== 'released'}><KeepPlays.Provider value={user?.uid ?? ''}><AnswersIn.Provider value={!scope && (qs.length ? checked : 'none')}><MiniFlow.Provider value={flow}><OpensWhole.Provider value={wholeDoc}><HandInHere.Provider value={wholeDoc === true && task ? { off: !answerReady || !!task.locked || answered === 0 || !!task.needsLevel, busy, run: checkFirst } : null}><TaskRenderer
                  content={task.content}
                  responses={responses}
                  onChange={change}
                  revealed={revealKey ? revealedSubset(revealKey, questionIds(task.content), revealN, singles) : null}
                  results={key}
                  checkedQuestionIds={!scope && groupedChecking && !checked ? checkedQuestionIds : undefined}
                  checkedSubTasks={!scope && groupedChecking ? (checked ? partIds : checkedParts) : undefined}
                  checkingSubTask={checkingPart}
                  onCheckSubTask={!classOver && !scope && groupedChecking && !checked && task.afterCheck !== 'none' ? checkPart : undefined}
                  disabled={task.locked || classOver || examLocked || !!checkingPart || !answerReady}
                  hideAnswers={task.afterCheck === 'retry' && sitting !== 'test'}
                  layout={task.layout ?? 'single'}
                  colScroll={task.colScroll ?? 'separate'}
                  gaps={task.print?.gap}
                  flags={flags}
                  teacherMarks={sealed ? {} : marks}
                  versions={sealed || copies.shared ? undefined : versions}
                  writingReview={{ anns: sealed ? [] : annsNow, corrections: sealed ? {} : corrections, codes: c?.codes ?? DEFAULT_CODES }}
                  shared={shared}
                  pickTogether={interactionOf(familyOf(tasks, task)[0] ?? task) === 'class'}
                  classmates={classmates}
                  classId={classId}
                  itemId={itemId}
                  taskId={task.id}
                  selfId={learnerId}
                  received={received}
                  boardMe={user && profile?.role === 'learner' ? { classId, taskId: current, itemId, uid: user.uid, name: profile.displayName, selfId: learnerId, people: classmates, practice: isSelfPractice(item?.type) } : undefined}
                  onSharedReset={(pickId) => drawShared(classId, itemId, current, pickId, [], [], (shared[pickId]?.seq ?? 0) + 1, '').catch((e) => console.error(e))}
                  onOpenNotebook={(id) => (setNbFocus(id), setNbOpen(true))}
                  onOpenTask={openLinkedTask}
                  taskState={linkedTaskState}
                  onSharedDraw={(pickId, next, seq) => drawShared(classId, itemId, current, pickId, next.h, next.b, seq, (profile?.role === 'learner' ? profile.displayName : '').split(' ')[0] || tr('A learner')).catch((e) => console.error(e))}
                  notSentUntil={checked || (copies.shared && !copies.group) ? undefined : groupedChecking ? 'parts' : scope?.kind === 'item' ? `Hand in the ${sitting}` : scope || handsIn(task.content, qs) ? 'Hand in' : 'Check'}
                  liveHere={liveHere}
                  onToggleFlag={task.locked || classOver ? undefined : toggleFlag} fingers={phone}
                  onSides={setSides}
                /></HandInHere.Provider></OpensWhole.Provider></MiniFlow.Provider></AnswersIn.Provider></KeepPlays.Provider></HearAlike.Provider></NoGestures.Provider></SayLesson.Provider></MiniFinals.Provider></MiniTogether.Provider></TeacherPlays.Provider></MiniFace.Provider></MiniStyle.Provider></ClassOver.Provider>
                {!nextOpen && <PictureCredits contents={creditedIn(tasks)} />}</>
                )}
              </div>
              {allNotBegun && phone ? startIt && <div className="frame-foot"><span className="foot-acts">{startIt}</span></div> : !allNotBegun && !endsItself && <div className="frame-foot">
                {phone && teacherOn}
                {checkSaid}
                <SoundFoot itemId={itemId} onOpen={(id) => id !== current && go(id)} />
                <span className="sr-only" role="status" data-heard="">{heard}</span>
                {askingNow ? <span className="hint foot-status" role="status"><b>{numbered - answered} not answered.</b> {asked!.finish ? 'Finish anyway?' : handsIn(task.content, qs) ? 'Hand in anyway?' : 'Check now?'}</span> : toSend.length > 0 ? <span className="hint foot-status" role="status">{NOT_SENT}{notSaved}</span> : scope && examState === 'running' ? (
                  <span className="foot-status"><span className={'exam-clock' + (left !== null && left < 60000 ? ' soon' : '')} role="timer">
                    {phone && left !== null && numbered > 0 ? '' : left !== null ? `${fmt(left)} left` : sitting === 'test' ? 'Test' : 'Exam'}{numbered > 0 && `${phone && left !== null ? '' : ' · '}${answered} of ${numbered} answered`}
                  </span>{notSaved}</span>
                ) : scope && examState === 'submitted' ? (
                  <span className="hint" role="status">{tr(examCut ? `${timeRanOut ? 'Your time is up and your' : 'Your'} ${sitting} is handed in. We couldn’t save the last words you wrote. Tell your teacher.` : 'Handed in. Your teacher will share the results soon.')}</span>
                ) : neutralResult || (checked && qs.length > 0 && !counted) ? (
                  <span className="hint" {...(outcome ? { role: 'group', 'aria-label': outcome, tabIndex: -1, 'data-result': '' } : { role: 'status' })}><span className="foot-long">{tr(trainerDone ? 'Your teacher has filled in their part.' : 'Your teacher has your answers.')}</span><span className="foot-short">{trainerDone ? 'Your trainer has finished' : 'Handed in'}</span></span>
                ) : examState === 'released' && checked && toMark.some((id) => !isMarked(marks[id])) ? (
                  <span className="hint" role="status">{tr('Your teacher is still marking this part.')}</span>
                ) : checked && key && showScore ? (
                  <YoungScore on={lessonStyleOf(c) === 'young'} got={score} total={result.total} say={outcome}>
                    {result.total > 0 ? (
                      <>{score >= result.total && <span className="foot-tick" aria-hidden="true">{TICK}</span>}{rightBig && <span className="big">{rightBig}</span>}{rightRest}{looks.length > 0 && <>. Look at {looks.length === 1 ? 'number' : 'numbers'} {looks.map((l, i) => <Fragment key={l.n}>{i > 0 && ' and '}<button type="button" className="foot-num" onClick={() => toQuestion(l)}>{l.n}</button></Fragment>)}.</>}</>
                    ) : null}
                    {result.hasWriting && <span className="hint">{result.total > 0 ? ' · ' : ''}<span className="foot-long">{tr(`${marker || `${result.total > 0 ? 'your' : 'Your'} teacher`} ${hasIt}`)}</span><span className="foot-short">{result.total > 0 ? 'handed in' : 'Handed in'}</span></span>}
                    {unmarked > 0 && <span className="hint">{result.total > 0 || result.hasWriting ? ' · ' : ''}{result.total > 0 || result.hasWriting ? 'your' : 'Your'} {tr('teacher')} will check {unmarked === 1 ? '1 answer' : `${unmarked} answers`}</span>}
                  </YoungScore>
                ) : notBegun ? null : (
                  <span className="hint foot-status">
                    {lessonStyleOf(c) === 'young' && <YoungBuddy key={task.id} mood={counted && answered >= numbered ? 'happy' : 'hello'} size={46} />}
                    {counted && lessonStyleOf(c) === 'young' && <YoungProgress done={answered} total={numbered} />}
                    {/* A form is one answer however many boxes it has, so “1 of 1” would say it is finished. */}
                    {wordsOf ? <span>{`${wordsOf.words} of ${wordsOf.min} words`}</span> : <>{counted && !solo && <span className="foot-short">{answered}/{numbered}</span>}
                    {counted && !solo ? <span className="foot-long">{`${answered} of ${numbered} answered`}</span> : ''}</>}
                    {notSaved}
                    {flags.filter((f) => qs.some((q) => q.id === f)).length > 0 && ` · ${flags.filter((f) => qs.some((q) => q.id === f)).length} to look at again`}
                    {phone && flags.includes(WHOLE) && ' · to look at again'}
                  </span>
                )}
                {askingNow ? <span className="foot-acts is-asking">
                  <button type="button" className="btn" disabled={busy} onClick={() => { setAsked({ ...asked!, open: false }); void (asked!.finish ? checkAndFinish() : check()); }}>{asked!.finish ? 'Finish anyway' : handsIn(task.content, qs) ? 'Hand in anyway' : 'Check now'}</button>
                  <button type="button" className="btn primary" onClick={answerThem}>Go back</button>
                </span> : <span className="foot-acts">
                  {!solo && <IconBtn icon="prev" label={synced ? tr('Your teacher is moving the class') : 'Previous task'} className="nav-arrow foot-prev" disabled={!prevOpen || synced} onClick={() => prevOpen && goOn(prevOpen.id)} />}
                  {toSend.length > 0 ? (
                    <button type="button" className="btn primary foot-send" disabled={sending} onClick={() => void sendCorrections()}>{sending ? 'Sending…' : 'Send my corrections'}</button>
                  ) : scope ? (
                    examState === 'running' ? (
                      nextPart || classOver ? null : <button className="btn primary" disabled={submittingExam} onClick={() => submitNow()}>
                        {submittingExam ? 'One moment…' : scope.kind === 'item' ? `Hand in the ${sitting}` : 'Hand in'}
                      </button>
                    ) : notBegun && phone ? startIt : null
                  ) : sides?.unseen && !checked ? (
                    <button type="button" className="btn primary" onClick={toQuestions}>Go to the questions</button>
                  ) : savesItself ? (
                    <span className="hint saved-auto">{Object.keys(responses).length ? tr(games ? 'Your teacher can see your score.' : 'Your teacher can see your answers.') : ''}</span>
                  ) : qs.length > 0 &&
                    (checked ? (
                      someWrong ? (
                        <button className="btn primary" onClick={() => tryWrongAgain()}>
                          Try the wrong ones again
                        </button>
                      ) : practising && !classOver && (
                        <button className="btn" onClick={() => tryWrongAgain(true)}>
                          Do it again
                        </button>
                      )
                    ) : groupedChecking || classOver ? null : copies.shared && !copies.group ? (
                      <span className="hint">{tr('Your teacher will show the answers.')}</span>
                    ) : (
                      <button className="btn primary" disabled={busy || !answerReady || task.locked || answered === 0 || !!task.needsLevel} onClick={checkFirst}>
                        {busy ? 'One moment…' : handsIn(task.content, qs) ? 'Hand in' : (<span>Check{!phone && <span className="foot-long"> answers</span>}</span>)}
                      </button>
                    ))}
                  {canFinish && (toSend.length > 0 || handInFirst || (solo && counted && !checked)) ? null : canFinish ? (
                    <button type="button" className={'btn foot-finish' + (finishNext && !someWrong ? ' primary' : '')} disabled={busy} onClick={() => onwards(finish)}>Finish</button>
                  ) : toSend.length === 0 && examIn && !nextOpen && !synced ? (
                    <button type="button" className="btn primary foot-finish" onClick={() => setExamSeen('')}>{examState === 'released' ? 'See all my results' : 'Finish'}</button>
                  ) : toSend.length === 0 && (wideNext || nextPart) ? (
                    <button type="button" className="btn primary foot-on" onClick={() => onwards(() => goOn(nextOpen!.id))}>{nextPart ? 'Next part' : 'Next task'}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg></button>
                  ) : !solo && <IconBtn icon="next" label={synced ? tr('Your teacher is moving the class') : 'Next task'} className={'nav-arrow foot-next' + (checked || qs.length === 0 ? ' pulse' : '')} disabled={!nextOpen || synced} onClick={() => nextOpen && onwards(() => goOn(nextOpen.id))} />}
                </span>}
              </div>}
            </div>
          ) : (
            itemUnavailable ? (
              <div className="frame-inner" role="alert">
                <NotHere title={itemLoadState === 'missing' ? 'You can’t open this lesson now' : 'We couldn’t open this lesson'} home={!session && itemLoadState === 'missing'} action={itemLoadState !== 'missing' && <button className="btn primary" type="button" onClick={() => window.location.reload()}>Try again</button>}>
                  {outOfClass ? tr(NOT_IN_CLASS) : itemLoadState === 'missing' ? 'Ask your teacher.' : 'Check your internet, then try again.'}{keptHere && ' Your last answers are saved on this device only. When the lesson is open again, come back on this device and we’ll save them.'}
                </NotHere>
              </div>
            ) : tasksLoading ? (
              <div className="frame-loading"><Loader label="Loading tasks" /></div>
            ) : taskLoadError ? (
              <p className="placeholder" style={{ padding: 24 }}>We couldn’t load the tasks. Check your internet, then open the page again.</p>
            ) : item?.locked ? null : tasks.length === 0 ? (
              <p className="placeholder" style={{ padding: 24 }}>
                {item && forOthers(item, learnerId) ? 'There is nothing for you to do here.' : 'Your teacher hasn’t added tasks to this lesson yet.'}
              </p>
            ) : (
              <div className="frame-loading">
                <Loader label="Opening the task" />
              </div>
            )
          )}
        </main>
        {liveHere && (
          <LiveDock>
            {!(callStrip && live?.groupsOn) && <TimerChip timer={live?.timer} />}
            <PickedBanner picked={live?.picked} me={learnerId} />
            <SignalBar classId={classId} uid={user?.uid} name={profile?.role === 'learner' ? profile.displayName : ''} learnerId={learnerId} />
          </LiveDock>
        )}
        </div>
        {lessonChat.side}
      </div>
      {lessonChat.sheet({ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) })}
      {printOpen && printing.print && <WorksheetDialog classId={classId} itemId={itemId} learner={printCopy} onClose={() => setPrintOpen(false)} />}
    </div>
    </RefsContext.Provider>
    </ClassAvatarsContext.Provider>
  );
}
