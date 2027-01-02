import { copyName } from '../lib/copyName';
import { useLeadPdf } from '../lib/pdfPlace';
import { saidOr } from '../lib/saidOr';
import { lessonOpen, lessonSpace } from '../lib/media';
import { SoundFoot, useLessonSounds } from '../media/SoundFoot';
import { firstSaid } from '../lib/teacherName';
import { useClassHere } from '../media/soundReady';
import { MissedInTask } from '../media/CaughtUi';
import { OwnScreen } from '../media/HearAlike';
import { TitleField } from '../predict/TitleField';
import { onlyMine, onlyMyClass, questionIn } from '../predict/reading';
import { useOwnTasks } from '../predict/useOwnTasks';
import { tapWords } from '../lib/tapWords';
import { MoreButton } from '../components/MoreButton';
import { fileLinkRows, learnersLinkRow } from '../lib/shareLink';
import { asHow, dateRow, lessonRows, type LessonCan } from '../lib/lessonMenu';
import { setHidden, setSeen } from '../lib/lessonSeen';
import { LessonSeen } from '../components/LessonSeen';
import { useWorkedAt } from '../lib/workedAt';
import { useLessonWords } from '../search/lessonIndex';
import { byTouch, PageSwipe, useBackCloses } from '../lib/touch';
import { E, T, lessMotion } from '../lib/motion';
import { useLeaving } from '../lib/leaving';
import { SaveState } from '../components/SaveState';
import { AddTaskSheet, NotesSheet, NotesStrip, PenBar, TaskPlace, TasksSheet, type ListRow } from '../components/LessonOnPhone';
import { FixContext, FixSpot, type Fixing } from '../components/FixSpot';
import { FixPick, FixSheet, wordsAt } from '../components/FixWords';
import { correct, findLine, linesOf, tidy, withPlaces } from '../lib/fixWords';
import { openMenuAt } from '../components/ContextMenu';
import { FoldTop } from '../components/FoldTop';
import { LessonTaskSurface, LessonEditorShell, useLessonPaperSplit, LessonPaperDivider } from '../editor/LessonEditorShell';
import { useHideMessages } from '../components/messagesList';
import { hasUnresolvedActivities, showsTeachersBox } from '../lib/questions';
import { FlashItemTeacher } from '../flash/FlashItem';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { TeacherVersionComparison } from '../communicative/VersionComparison';
import { AiMark } from '../components/AiMark';
import { TaskInsert, type InsertKind } from '../components/TaskInsert';
import { LearnerInsights } from '../ai/LearnerInsights';
import { ActionsPanel, placeActionsMenu, type ActionTile } from '../ai/ActionsPanel';
import { useAiGrant } from '../ai/pilot';
import { lessonStyleOf, miniLookOf } from '../lib/lessonStyle';
import '../lessons/youngLesson.css';
import '../lessons/examLesson.css';
import '../lessons/themeLayers.css';
import '../lessons/density.css';
import { YoungIconPicker, YoungInstr } from '../lessons/young';
import { ExamPartLine } from '../lessons/examStyle';
import { strongAccent } from '../lib/lessonStyle';
import { questionCount } from '../components/TaskRenderer';
import { isAnswered, isGame } from '../lib/questions';
import { NSelect } from '../components/Select';
import { TeacherLiveVideo } from '../components/LiveVideo';
import { RecordButton } from '../components/LessonRecording';
import { useHasRecordings } from '../components/Recordings';
import type { Stage } from '../components/rooms/LessonCall';
import { Safe } from '../components/rooms/Safe';
import { useLessonScreen } from '../lib/roomsSwitch';
import { callElsewhere, leaveCall, useOpenCall, wasInVideo } from '../lib/calls';
import { clearReady, endGroups, useRooms } from '../lib/groupRooms';
import { setActivity } from '../lib/status';
import { tr, useClassTerms } from '../lib/terms';
import { LIVE_BEAT } from '../lib/live';
import { keptBefore } from '../lib/lastTime';
import { useCallTeaching } from '../lib/callLesson';
import { TeachButton, useTeach } from '../callLesson/CallLesson';
import { ask, askChoice, askText, tell } from '../lib/ask';
import './teacher-lesson-phone.css';
import { askDelete } from '../lib/askDelete';
import { mayClose, mayCloseTasks } from '../lib/closingExam';
import { lessonSessionApi } from '../lib/lessonSession';
import { onPhone, useMedia, usePhone } from '../lib/useMedia';
import { teachNeedsRoom } from '../lib/lessonRoom';
import { PresenterNotes, useFoldEmpty, usePresenterNotes } from '../components/PresenterNotes';
import { headingKeys } from '../editor/headingKeys';
import { InstrEditor, InstrView } from '../editor/InstrEditor';
import { PaperInstrLine } from '../editor/PaperInstrLine';
import { savedPaperInstruction, withoutPaperInstruction } from '../lib/paperInstruction';
import { lastKnown } from '../lib/lastKnown';
import { TaskComing } from '../components/Coming';
import { Loader } from '../components/Loader';
import { Opening, useDrawn } from '../components/Opening';
import { Fragment, lazy, startTransition, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { draftsFromLesson, draftsFromSelection, type CardDraft } from '../flash/drafts';
import { doc, getDoc, getDocs, writeBatch, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { renameDoc, type SharedDoc } from '../lib/sharedDocs';
import { LESSON_VIEW_EVENT, type LessonView } from '../lessons/lessonView';
import { AddToClassButton, CopyToClass, FileLessonMenu, InClasses } from '../lessons/LessonFile';
import { FileLessonAi, FILE_AI_NEXT, type AiDraft } from '../lessons/FileLessonAi';
import { DraftLine } from '../ai/DraftLine';
import { aroundOf, putAiChange, type Around } from '../editor/aiChange';
import { InPlace } from '../ai/inPlace/InPlace';
import { withChange, type TaskPage } from '../ai/inPlace/pages';
import { InPlaceStore, useProposal, type InPlaceWork } from '../ai/inPlace/proposal';
import { quietFocus } from '../lib/quietFocus';
import { TaskLine, printOfTask } from '../lessons/TaskLine';
import { TaskIdeas } from '../lessons/TaskIdeas';
import { checkWork, finishWork, keyWork, suggestedWork, versionWork, type Place as HelpPlace } from '../lessons/taskHelp';
import type { FileMenuRows } from '../lessons/LessonFile';
import { RowUndo } from '../editor/RowUndo';
import { changedWithUndo, deleteSeveralWithUndo, deleteTaskWithUndo, deleteVersionsWithUndo, madeWithUndo, settingsWritten, severalWithUndo, useLastTaskRedo, useLastTaskUndo } from '../lib/lessonUndo';
import { carry, usePicks } from '../lib/filePicks';
import { BarButton, canHover, PickBox, PickHow, SelectionBar } from '../components/FileTile';
import { useAhead } from '../lib/ahead';
import { mainOf, placeFor, placesAfterMove, placesFor, tasksAhead, type Keep, type TaskStep } from '../lib/taskAhead';
import type { Editor, JSONContent } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import { db } from '../lib/firebase';
import { deleteWithUndo } from '../lib/deletedLessons';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { sentLink } from '../start/steps';
import { useAccessibilityCheck } from '../collab/AccessibilityPanel';
import { QuickNote, useQuickNotes } from '../editor/QuickNotes';
import { useLessonTime } from '../editor/LessonTime';
import { placeInDoc, selectPlace, showSpot, spanInDoc, useLessonCheck } from '../editor/LessonCheck';
import type { LessonFind } from '../collab/DocumentEditingTools';
import { replacementFor, replaceRange } from '../collab/findText';
import { replaceInTask, type Spot } from '../lib/lessonFind';
import { answeredTasks, replacedSaid, replaceInLesson, wholeLesson } from '../lib/wholeLesson';
import type { Place } from '../lib/lessonCheck';
import { useCommandsHere, type HereCommand } from '../search/here';
import { askToJoin, joinClassVideo, previewTeaching } from '../components/VideoCall';
import { noVideoUntil, startsAgain, VIDEO_USED } from '../lib/videoStop';
import { external } from '../lib/meetings';
import { isNow, isSeries, occurrences, useClassSessionsState } from '../lib/sessions';
import {
  addTask,
  deleteTask,
  loadKey,
  cachedKey,
  flagsShownBy,
  prefetchKeys,
  rememberKey,
  withActivities,
  mergeKey,
  setTaskFlags,
  splitKey,
  questionIds,
  tasksCol,
  FILE_LESSON,
  loadNoteDoc,
  saveNotes,
  addVersion,
  type AnswerKey,
  type Responses,
  type Task,
} from '../lib/tasks';
import { theme } from '../lib/themes';
import { useLiveAudioSetup } from '../lib/liveAudio';
import { isLive, liveRef, revealable, revealedCount, revealedSingles, revealedSubset, setLive, startsFollowing, toOpen, type LiveState, type Opened } from '../lib/live';
import { serverNow } from '../lib/serverTime';
import { TEXT_SCALE } from '../lib/auth';
import { resolveSpelling } from '../spelling/model';
import { ShowAnswers } from '../components/ShowAnswers';
import { nextTurn } from '../lib/turns';
import { OVER_FOR, moreTime } from '../lib/liveTimer';
import { PickedBanner, SpotlightCard, TimerChip, TimerLeft, TimerMenu } from '../components/LiveExtras';
import { ReactionBurst } from '../components/ReactionBurst';
import { claimClass, clearAllHands, clearSignal, useSignals } from '../lib/session';
import { Icon } from '../editor/Icons';
import { DEFAULT_CODES, useAnnotations } from '../lib/annotations';
import { AnnotationLayer } from '../components/AnnotationLayer';
import { AiOffLine, LessonStart, hasItemIn, isBlankTask, useLessonStartHidden } from '../editor/LessonStart';
import { appendTasksFromImport, visibleTaskCount } from '../lib/transfer';
import type { ImportedTask } from '../lib/textformat';
import { coverOver } from '../lib/cover';
import { keepsClass, roleIn } from '../lib/coteach';
import { lessonWork, sameWork } from '../lib/lessonWork';
import { Chevron } from '../components/Chevron';
import { IconBtn, UiIcon } from '../components/UiIcon';
import { NotesEditor, NotesView, textToDoc } from '../editor/NotesEditor';
import { EndLesson, LiveChip } from '../components/LiveBar';
import { ClassMissing } from '../components/ClassMissing';
import { JoinHelp } from '../components/JoinHelp';
import { LIVE_TEACHER, useOfflineWords } from '../lib/offlineWords';
import { useOffline } from '../lib/useOffline';
import { useInTeams } from '../communicative/teamsOn';
import { PhoneSheet, SheetRow } from '../components/phone/PhoneSheet';
import { PhoneMain } from '../components/phone/PhoneMain';
import { TextChoices, WritingBar } from '../components/phone/WritingBar';
import { scrollerOf } from '../comments/model';
import type { DocumentMenuItem } from '../components/DocumentMenuBar';
import { NeedYou, PhoneTeach, type TeachSheet } from '../components/PhoneTeach';
import { ClassTools, type ClassTool } from '../components/ClassTools';
import type { PaneTab } from '../components/PaneTabs';
import { ModeMenu, type Mode } from '../components/ModeMenu';
import { chatForLesson, useTeacherLessonChat } from '../messages/classChat/LessonChat';
import { useAppOn } from '../lib/admin';
import { kindChoices } from '../components/LessonModeSwitch';
import { canPrint, canSendPdf, canTeachLive, canTryAsLearner, checksAnswers, hasReports, hasVideoRoom, modeOfItem, plansOnPaper, storedModeOf, type LessonMode } from '../lib/lessonMode';
import { lessonOpened } from '../lib/lessonPages';
import { changeKind, switchLessonMode } from '../lib/lessonModeSwitch';
import { BesideTeacher, besidePage } from '../beside/BesidePage';
import { examWord, feedbackOf, isAlone, isMaterial, isTest, kindOfItem, opensAlone, opensReady, toolOf } from '../lib/itemKind';
import { aloneGame, gameChanged } from '../minigames/alone';
import { miniNeeds } from '../minigames/needs';
import { miniOf } from '../minigames/MiniTask';
import { useAloneResults } from '../tools/news';
import { FileLink } from '../lib/openFile';
import type { FoundTask } from '../components/TaskFinder';
import { lockWhileTeaching, typingIn } from '../lib/keys';
import { covered, pressed, tipOf, useNewHere, useShortcutPlace } from '../lib/shortcuts';
import { copiesOf, copyLesson, copyTask as copyTaskIn, duplicateTasks, hasCollab } from '../lib/copy';
import { copyBeside } from '../lib/copyFile';
import { recordResourceMetric } from '../resourceHub/usageMetrics';
import { LessonModeContext } from '../lib/lessonModeContext';
import { onAskDesk, type DeskAsk } from '../devices/ask';
import { ActivityHalfContext, TaskInteractionContext } from '../communicative/wayContext';
import { communicativeIn, hasHalves, interactionOf, ownVersionsLine } from '../lib/interaction';
import { Avatar } from '../components/avatars';
import { ClassAvatarsContext, useLearnerAvatars } from '../lib/avatars';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { useAuth } from '../lib/auth';
import { isOnline, usePresence } from '../lib/presence';
import { TopBar } from '../components/TopBar';
import { IdleToolRow, TaskEditor, type TaskEditorApi } from '../editor/TaskEditor';
import { ToolRowContext, useRowField } from '../editor/toolRow';
import { CHECK_KEYS, LessonMenus } from '../editor/LessonMenus';
import { useDocumentTools } from '../collab/DocumentEditingTools';
import { wordCount } from '../collab/documentStats';
import { useNoCalm } from '../typing/calm';
import { sameParts } from '../typing/look';
import { afterDrawn } from '../typing/after';
import { typing, useAheadState } from '../typing/later';
import { INSTR_PICTURES } from '../editor/Picture';
import { showToast } from '../components/Window';
import { useLessonPaste } from '../things/paste';
import { EditingNow } from '../components/EditingNow';
import { editingSaid, useEditingNow } from '../lib/editingNow';
import { listenForRemarks } from '../lib/remarked';
import { keepBoxesApart, knownFrom, savedBy, saveTogether, whatIsNew, type Known } from '../lib/saveTogether';
import { clashSaid, mergeTask, printOf, type Words } from '../lib/taskMerge';
import { asEditorWrites, bringIn } from '../editor/bringIn';
import type { Transaction } from '@tiptap/pm/state';
import type { OwnAiFound, OwnAiSend } from '../lib/ownAi';
import { addTasks, changeTasks, holdsTasks, lessonNodes, matchTasks, readPasted, tasksAsText, type Put } from '../lessons/plainTasks';
import { finder, lessonContent } from '../editor/plainPaste';
import { showPasteNotes } from '../components/PasteNotes';
import { withFormatting } from '../lib/plain/html';
import { taskRef } from '../lib/tasks';
import { mayAddTask } from '../lib/testChoice';
import { DOTS } from '../editor/nodes';
import { OPEN_TASK, setLessonTask } from '../comments/LessonNotes';
import { TaskRenderer } from '../components/TaskRenderer';
import { IdentityDialog, IdentityMark, RefsContext, VersionName } from '../components/Identity';
import { titleFromActivity, untouchedTitle } from '../lib/taskName';
import { anchorOf, lessonIdentities, refTargets, versionLetter, type ActivityIdentity } from '../lib/identity';
import { placeChoice, type PlaceChoice } from '../communicative/paperKinds';
import { leaveUndo, showDone, showUndo } from '../components/UndoToast';
import type { Zoom } from '../lessons/SheetView';
import { PaperSettings } from '../components/PaperSettings';
import { fewerQuestions, wantsWordBox } from '../lib/easier';
import { wordBoxForGaps } from '../editor/gapQuick';
import { SchwaSpot } from '../schwa/SchwaSpot';
import { useSchwaLesson } from '../schwa/hooks';
import { notice } from '../schwa/store';
import { densityOf, saveDensity } from '../lib/density';
import type { Density, PaperBreak } from '../lib/worksheet';
import { useSheet } from '../lessons/useSheet';
import { firstPage, LessonBoard } from '../components/LessonBoard';
import { liveAnswersPlace, useLivePopout } from '../components/LivePopout';
import { LIVE_POPOUT_SIZES, PopoutSizeSwitch } from '../components/PopoutSizeSwitch';
import { useEngine } from '../lib/callEngine';
import { drawShared, useSharedPicks } from '../lib/picks';
import { followWay, picksIn, setTaskHasWay, spacesIn, VisitedSpace } from '../lib/followWay';
import { PickPlay } from '../components/PickPlay';
import { useClassmates } from '../lib/learners';
import { applyAccess, familyOf, isVariant, LEVELS, makeVariant, newVariant, roleOf, ROLE_NAMES, useClassLevels, useGroupSets, useTaskBodies } from '../lib/groups';
import { PictureCredits } from '../components/PictureCredits';
import { creditedIn } from '../lib/pictureCredits';
import { FileName } from '../components/FileName';
import { TaskPane } from '../components/TaskPane';
import { ElementPaneOpener } from '../editor/ElementTab';
import { SettingsPane } from '../components/SettingsPane';
import { saysPairs } from '../lib/interactionChoice';
import { useChooseInteraction } from '../lib/chooseInteraction';
import { startedLine, useLiveGroups } from '../lib/liveGroups';
import { AloneLine, VersionLine } from '../components/InteractionChoice';
import { InteractionButton } from '../components/InteractionChoice';
import { CopiesFold, CopyCursors, CopyRow, Faces, facesIn, FEW_COPIES } from '../components/Copies';
import { CLASS_COPY, groupsFor, isLearnerCopy } from '../lib/copies';
import { clearCopy } from '../lib/copyStore';
import { useTaskNotes } from '../lib/lessonPlanStore';
import { setTaskGroups, setTaskWay, useTeachCopies, VisitedRoom } from '../lib/teachCopies';
import { PlayWith, PlayWithSwitch, usePlayWith } from '../lib/playWith';
import { cardsForLearners } from '../communicative/newActivity';
import { playsForTwo } from '../communicative/partnerKinds';
import { MiniTools, useMiniBoards, useMiniFinals } from '../minigames/MiniTeach';
import { MiniFace, MiniFinals, MiniStyle, MiniTogether, type MiniTogetherNow } from '../minigames/together';
import type { Interaction } from '../lib/interaction';
import { openMenu, usePagePrint, type MenuItem } from '../components/ContextMenu';
import { inEachGroup, paneParts } from '../lib/taskPane';
import { ExamSettings } from '../components/ExamSettings';
import { endQuiz } from '../lib/quiz';
import { decksIn, RaceBoard, RaceSetup } from '../flash/RaceHost';
import { endRace, useRace } from '../flash/raceLive';
import { DeletedLessons } from '../components/DeletedLessons';
import { NotebookDrawer, SelectionNote } from '../components/NotebookDrawer';
// The class notebook is switched off for now; its parts stay for later.
const NOTEBOOK = false as boolean;
import type { Prefill } from '../components/Notebook';
import { LessonNotebook, useTeacherNotebook } from '../notebook/inLesson';
import { collection } from 'firebase/firestore';
import type { Topic } from '../lib/classes';
import { examScope, useRuns } from '../lib/exam';
import { type InkMode } from '../components/PresentInk';
import { openShortcuts } from '../components/Shortcuts';
import { calledName, shortName } from '../lib/shortNames';
import { fetchLessonWindows, fetchNextPage } from '../lib/fetchAhead';
import { later } from '../components/later';
const MaterialImport = later(() => import('../materials/MaterialImport').then((m) => m.MaterialImport));
const MakeTaskDialog = later(() => import('../ai/LessonTools').then((m) => m.MakeTaskDialog));
const LessonToolDialog = later(() => import('../ai/LessonTools').then((m) => m.LessonToolDialog));
const ShareDialog = later(() => import('../components/ShareDialog').then((m) => m.ShareDialog));
const AnnounceDialog = later(() => import('../components/AnnounceDialog').then((m) => m.AnnounceDialog));
const LessonDateWindow = later(() => import('../components/ItemDate').then((m) => m.LessonDateWindow), true);
const CopyDialog = later(() => import('../components/CopyDialog').then((m) => m.CopyDialog));
const ImportTasksDialog = later(() => import('../components/ImportTasksDialog').then((m) => m.ImportTasksDialog));
const HubPicker = later(() => import('../resourceHub/HubPicker').then((m) => m.HubPicker));
const VersionsDialog = later(() => import('../components/VersionsDialog').then((m) => m.VersionsDialog));
const WorksheetDialog = later(() => import('../components/WorksheetDialog').then((m) => m.WorksheetDialog));
const RecapDialog = later(() => import('../components/Recap').then((m) => m.RecapDialog));
const OwnAiWindow = later(() => import('../editor/OwnAiWindow').then((m) => m.OwnAiWindow));
const LessonPlanDialog = later(() => import('../lessonPlan/LessonPlanDialog').then((m) => m.LessonPlanDialog));
const GroupsDialog = later(() => import('../components/GroupsDialog').then((m) => m.GroupsDialog));
const TaskVersionsDialog = later(() => import('../components/TaskDialogs').then((m) => m.TaskVersionsDialog));
const WhoSeesDialog = later(() => import('../components/TaskDialogs').then((m) => m.WhoSeesDialog));
const JoinProjector = later(() => import('../components/JoinProjector').then((m) => m.JoinProjector));
const SpecialChars = later(() => import('../collab/docExtras').then((m) => m.SpecialChars));
const PaperPane = later(() => import('../lessons/PaperPane').then((m) => m.PaperPane), true);
const LessonPlanView = later(() => import('../lessonPlan/LessonPlan').then((m) => m.LessonPlanView), true);
const LivePanel = later(() => import('../components/LivePanel').then((m) => m.LivePanel), true);
const PollPane = later(() => import('../components/Poll').then((m) => m.PollPane), true);
const LessonRecordingsDialog = later(() => import('../components/Recordings').then((m) => m.LessonRecordingsDialog));
const LessonCall = lazy(() => import('../components/rooms/LessonCall').then((m) => ({ default: m.LessonCall }))); // not `later`: a call that can’t be shown here goes to its own window (Safe)

const svg = (d: React.ReactNode) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
const EYE = svg(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>);
const EYE_OFF = svg(<><path d="M9.9 5.2A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.7 3.6M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 5.4-1.6" /><path d="M3 3l18 18" /></>);
const LOCK = svg(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>);
const UNLOCK = svg(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>);
const COPY = svg(<><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></>);
const PEOPLE = svg(<><circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.8 3 6" /></>);
const TRASH = svg(<><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></>);

type Draft = { title: string; instructions: string; instrDoc?: JSONContent | null; content: JSONContent };
// The check before cards are made from the lesson (src/flash/DraftReview.tsx), loaded when it opens.
const DraftReview = lazy(() => import('../flash/DraftReview'));
const PlayInClass = lazy(() => import('../minigames/PlayInClass').then((m) => ({ default: m.PlayInClass })));
const SlidesDialog = lazy(() => import('../slides/SlidesDialog').then((m) => ({ default: m.SlidesDialog })));

// In the lesson's menu once this teacher may record, or the class has recordings.
function RecordingsItem({ classId, onOpen, role = 'menuitem', icon }: { classId: string; onOpen: () => void; role?: 'menuitem'; icon?: React.ReactNode }) {
  return useHasRecordings(classId) ? (
    <button role={role} onClick={onOpen}>{icon}
      Lesson recordings
      <span className="hint" style={{ display: 'block' }}>
        Watch, share with the class or delete
      </span>
    </button>
  ) : null;
}

// One lesson editor. In a class (/class/:classId/lesson/:itemId) it is the whole screen; for a lesson file
// in My Files (`file`) the file page keeps its own top bar and this editor's controls go into it. A lesson
// file has no learners of its own: no live class, groups, exams or answers. It is taught with a code or a
// QR code instead, and can be added to any class.
/** How much larger the task is in full screen. Its foot stays near its usual size (styles.css, [data-big]). */
const FULL_SCREEN_SCALE = 1.5;

// As a learner: the desk of devices, fetched when it is first opened.
const deskPage = () => import('../devices/LearnerDesk');
const LearnerDesk = lazy(() => deskPage().then((m) => ({ default: m.LearnerDesk })));
const PhoneDesk = lazy(() => import('../devices/PhoneDesk').then((m) => ({ default: m.PhoneDesk })));
/** The teacher points at the button: what the devices need is on its way before it is pressed. */
const deskSoon = () => void deskPage().then((m) => m.soon());

const NO_IDS: string[] = [];
export function LessonEditor({ file, canEdit = true, headerSlot, viewSlot, menuSlot, besideSlot, addSlot, onShare }: { addSlot?: HTMLElement | null; file?: SharedDoc; canEdit?: boolean; headerSlot?: HTMLElement | null; viewSlot?: HTMLElement | null; menuSlot?: HTMLElement | null; besideSlot?: HTMLElement | null; /** A lesson file: its Share window, which its page has. */ onShare?: () => void } = {}) {
  const routeParams = useParams();
  const isFile = !!file;
  const classId = file ? FILE_LESSON + file.id : routeParams.classId ?? '';
  const itemId = file ? file.id : routeParams.itemId ?? '';
  // Class-only parts (learners, live teaching, groups) are given no class for a lesson file.
  const cls = isFile ? '' : classId;
  // Pictures, sound and links: a class's own, or a lesson file's owner's.
  const media = file ? lessonSpace(file.id, file.owner) : classId;
  useEffect(() => { if (file) lessonOpen(file.id, file.owner); }, [file?.id, file?.owner]); // eslint-disable-line react-hooks/exhaustive-deps
  useClassTerms(cls);
  const [classDoc, setC] = useState<ClassDoc | null>(null);
  const fileClass = useMemo(() => (file ? ({ id: classId, name: '', lessonStyle: lessonStyleOf(file) } as unknown as ClassDoc) : null), [file?.id, file?.lessonStyle]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = file ? fileClass : classDoc;
  useEffect(() => { cardsForLearners(c?.learnerCount ?? 0); return () => cardsForLearners(0); }, [c?.learnerCount]);
  const [classItem, setItem] = useState<Item | null | undefined>(undefined);
  const fileItem = useMemo(() => (file ? ({ id: file.id, title: file.title, type: 'lesson', order: 0 } as unknown as Item) : undefined), [file?.id, file?.title]); // eslint-disable-line react-hooks/exhaustive-deps
  const item = file ? fileItem : classItem;
  // Hiding or locking a task that is an exam learners are writing now says so first.
  // A setting shows at once (flagsShownBy above). One that can't be kept goes back, and it says so.
  const setFlags = (id: string, patch: Parameters<typeof setTaskFlags>[3]) => setTaskFlags(classId, itemId, id, patch).catch(() => setCopyMsg('We couldn’t save your changes. Check your connection and try again.'));
  const closeTask = async (t: Task, patch: { hidden?: boolean; locked?: boolean }) => {
    if ((patch.hidden || patch.locked) && item && !(await mayCloseTasks(classId, item, [t], patch.locked ? 'Lock' : 'Hide'))) return;
    await setTaskFlags(classId, itemId, t.id, patch).catch(() => setCopyMsg(`We couldn’t ${'locked' in patch ? (patch.locked ? 'lock' : 'unlock') : patch.hidden ? 'hide' : 'show'} “${t.title || 'Untitled task'}”. Check your connection and try again.`));
  };
  // The lesson's type (lib/lessonMode): online, with devices or with printouts; null for self-practice and
  // older exams, which keep every option.
  const lessonMode = file ? modeOfItem(file) : modeOfItem(item);
  const videoHere = !c?.session && hasVideoRoom(lessonMode); // a lesson joined with a code has no video call
  // The tasks as they are kept, and as the teacher has just made them (lib/taskAhead.ts): what is added, copied, moved,
  // hidden or deleted shows at once, and goes back with a message if it can't be kept.
  const [keptTasks, setTasks] = useState<Task[]>([]);
  const { steps, run } = useAhead<TaskStep>('.task-row');
  // What is done to a task that is itself still on its way goes after it.
  const noteWork = useWorkedAt(classId, itemId, useAuth().user?.uid), newWords = useRef(() => {}), worked = useCallback(() => { noteWork(); newWords.current(); }, [noteWork]);
  const keep = useCallback<Keep>((step, work, now) => { const done = run(step, work, now && ![...Object.keys(step.change ?? {}), ...(step.gone ?? [])].some((id) => making.current.has(id))); done.then(worked, () => {}); return done; }, [run, worked]);
  const rawTasks = useMemo(() => tasksAhead(keptTasks, steps), [keptTasks, steps]);
  useEffect(() => flagsShownBy((c, i, id, patch, write) => (c === classId && i === itemId ? keep({ change: { [id]: patch } }, write, true) : write())), [classId, itemId, keep]);
  // Tasks on their way to being kept: what is written in one waits for it.
  const cameFrom = useRef(new Map<string, string>()); // a new task that can't be kept gives its place back to the one open before it
  const making = useRef(new Map<string, Promise<unknown>>());
  const beingMade = (ids: string[], work: Promise<unknown>) => {
    for (const id of ids) making.current.set(id, work);
    const over = () => ids.forEach((id) => making.current.get(id) === work && making.current.delete(id));
    work.then(() => (over(), ids.forEach((id) => cameFrom.current.delete(id))), over);
  };
  const [loadedTaskScope, setLoadedTaskScope] = useState('');
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [groupsStart, setGroupsStart] = useState<string | undefined>(undefined);
  // Who sees this and Versions: small windows from the Teach menu.
  const [taskDialog, setTaskDialog] = useState<'who' | 'versions' | null>(null);
  const [selected, setSelected] = useState<string>('');
  // The words of the open task. `draftRef` has the newest; a letter among others shows in the page around it when the typing pauses (typing/later.ts).
  const { shown: draft, now: draftRef, set: setDraft, soon: setDraftSoon, next: setDraftNext } = useAheadState<Draft | null>(null);
  const [editorKey, setEditorKey] = useState('');
  const [status, setStatus] = useState<'saved' | 'unsaved' | 'saving' | 'waiting' | 'error'>('saved');
  const [preview, setPreview] = useState(false);
  const [boardView, setBoardView] = useState(false);
  const [boardPageLocal, setBoardPageLocal] = useState('');
  const [inkMode, setInkMode] = useState<InkMode>('off');
  const [pollOpen, setPollOpen] = useState(false);
  const [copiesOpen, setCopiesOpen] = useState(false);
  const [raceOpen, setRaceOpen] = useState(false);
  const [raceWanted, setRaceWanted] = useState(false), [asOpen, setAsOpen] = useState(false);
  const [nbOpen, setNbOpen] = useState(false);
  const [nbPrefill, setNbPrefill] = useState<Prefill | null>(null);
  const [nbFocus, setNbFocus] = useState<string | null>(null);
  const [nbItems, setNbItems] = useState<Item[]>([]);
  const [nbTopics, setNbTopics] = useState<Topic[]>([]), [dating, setDating] = useState(false), [addingFile, setAddingFile] = useState(false), withClasses = useAppOn()('classes');
  useEffect(() => {
    if (!cls) return;
    const classId = cls;
    const u1 = onSnapshot(collection(db, 'classes', classId, 'items'), (s) => setNbItems(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Item).sort((a, b) => a.order - b.order)), () => {});
    const u2 = onSnapshot(collection(db, 'classes', classId, 'topics'), (s) => setNbTopics(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Topic).sort((a, b) => a.order - b.order)), () => {});
    return () => (u1(), u2());
  }, [cls]);
  const toNotebook = (p: Prefill) => {
    setNbPrefill({ ...p, itemId, taskId: selected });
    setNbOpen(true);
  };
  const [previewResponses, setPreviewResponses] = useState<Responses>({});
  const [previewChecked, setPreviewChecked] = useState(false);
  const [editWhileTeaching, setEditWhileTeaching] = useState(false);
  const { user, profile } = useAuth();
  const keeps = isFile || keepsClass(c, user?.uid); // a cover teacher shares and deletes no lesson
  const viewer = isFile ? !canEdit : roleIn(c, user?.uid) === 'viewer'; // read-only access (observer, substitute, or a file shared to view)
  // Use your own AI: the window that copies a task and takes the answer.
  const [ownAi, setOwnAi] = useState<false | 'ask' | 'answer'>(false); // 'answer': opened to bring an answer back (LessonStart)
  // As a learner stays open from task to task, until the teacher leaves it. Another lesson opens for editing.
  useEffect(() => { if (!viewer) setPreview(false); }, [classId, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a phone a lesson opens to be looked at, and words with a mistake can be corrected there (`fix`, the line that is open). Edit takes
  // the pen: the task is written as on a computer. Turned on its side meanwhile, it stays a phone until the line is closed.
  const [fix, setFix] = useState<{ at: string; was: string; text: string; quiet: boolean } | null>(null), [fixPick, setFixPick] = useState(false);
  const phone = usePhone() || !!fix, [pen, setPen] = useState(false), writing = phone && pen;
  // Opened from its class on a phone, its name is known: the bar has it at once, in place of a screen that says it opens.
  const cameTo = useMemo(() => { const it = phone && !isFile ? lastKnown<Item[]>(`rows classes/${classId}/items`)?.find((x) => x.id === itemId) : undefined; return it && { title: it.title, of: lastKnown<ClassDoc>(`class ${classId}`)?.name }; }, [classId, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [phoneOpen, setPhoneOpen] = useState<'' | 'tasks' | 'settings' | 'notes' | 'text'>(''), [boxesHost, setBoxesHost] = useState<HTMLDivElement | null>(null); // the sheet that is open, and where the computer's row of tools stays
  const [finding, setFinding] = useState(false); // Search, in Add a task
  const field = useRowField();
  useEffect(() => {
    if (viewer) setPreview(true);
  }, [viewer]);
  const [live, setLiveState] = useState<LiveState | null>(null);
  const timer = useRef<number>();
  // What isn't saved yet, for each task: the teacher can go on to another task while one is on its way.
  const pending = useRef(new Map<string, Partial<Draft>>());
  const sending = useRef(new Map<string, Promise<boolean>>()); // the tasks being saved now
  const failed = useRef(new Set<string>()); // tasks whose last save didn't go in
  // Each task as it was last here. A task opened again before its save is back in the list opens from this.
  const lastHere = useRef(new Map<string, Draft>());
  const olderSaves = useRef(new Map<string, Set<string | undefined>>()); // what a task's `save` was before this page's own
  const unsaved = (id: string) => pending.current.has(id) || sending.current.has(id);
  const onlyWords = useRef(new Map<string, boolean>()); // whether what isn't saved is only typing mistakes put right, from a phone
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const isReworded = (taskId: string) => { try { return localStorage.getItem(draftStorageKey(taskId) + ':reworded') === '1'; } catch { return false; } };
  const draftStorageKey = (taskId: string) => `ll.teacherDraft:${classId}:${itemId}:${user?.uid ?? ''}:${taskId}`;
  useEffect(() => {
    const online = () => { if (pending.current.size) void flush(true); };
    const offline = () => { if (pending.current.size || saveInFlight.current) setStatus('waiting'); };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline); };
  });

  // Somebody who stops teaching the class while its lesson is open (they left its organisation, or a colleague removed
  // them) goes to the class's page, which says so. The rules refuse everything here by then.
  useEffect(() => {
    if (!cls) return;
    let timer = 0;
    const stop = onSnapshot(doc(db, 'classes', cls), (s) => s.exists() && setC({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }), (e) => {
      console.error('class', cls, e);
      if (isFile || e.code !== 'permission-denied') return;
      timer = window.setTimeout(() => void getDoc(doc(db, 'classes', cls)).catch((again) => again.code === 'permission-denied' && navigate(`/class/${cls}`, { replace: true })), 900);
    });
    return () => (stop(), clearTimeout(timer));
  }, [cls, isFile]); // eslint-disable-line react-hooks/exhaustive-deps
  // A saved link, after the days as cover teacher: the class's page says that they have ended.
  const coverGone = !isFile && coverOver(c, user?.uid);
  useEffect(() => { if (coverGone) navigate(`/class/${cls}`, { replace: true }); }, [coverGone, cls]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => isFile ? undefined :
      onSnapshot(
        doc(db, 'classes', classId, 'items', itemId),
        (s) => setItem(s.exists() ? ({ id: s.id, ...(s.data() as Omit<Item, 'id'>) }) : null),
        () => setItem(null),
      ),
    [classId, itemId],
  );
  useEffect(
    () =>
      onSnapshot(query(tasksCol(classId, itemId), orderBy('order')), (s) => {
        const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) }));
        setTasks(list);
        setLoadedTaskScope(`${classId}:${itemId}`);
      }),
    [classId, itemId],
  );

  // Versions sit under their main task; restricted tasks get their content from private/body.
  const withBodies = useTaskBodies(classId, itemId, rawTasks, () => true);
  // Its words, for Search everything.
  newWords.current = useLessonWords({ classId, itemId }, withBodies, loadedTaskScope === `${classId}:${itemId}`, canEdit && !viewer && profile?.role === 'teacher', file ? file.searchAt ?? 0 : classItem?.id === itemId ? classItem.searchAt ?? 0 : undefined);
  const withBodiesRef = useRef(withBodies);
  withBodiesRef.current = withBodies;
  const tasks = useMemo(() => {
    const mains = withBodies.filter((t) => !isVariant(t) || !withBodies.some((m) => m.id === t.family));
    return mains.flatMap((m) => [m, ...(m.variants ?? []).map((id) => withBodies.find((x) => x.id === id)).filter((x): x is Task => !!x)]);
  }, [withBodies]);
  // A task that has gone (deleted here or by a colleague, or never kept) leaves its place to the one after it.
  // Loading the page again, or coming back to it, opens the task that was open.
  const openAt = useRef({ scope: '', id: '', at: 0 }), herePlace = `ll.at:${classId}:${itemId}:${useLocation().key}`;
  useLayoutEffect(() => {
    const scope = `${classId}:${itemId}`, open = tasks.filter((t) => t.kind !== 'section');
    if (loadedTaskScope !== scope) return;
    const at = open.findIndex((t) => t.id === selected), was = openAt.current;
    if (at >= 0) {
      openAt.current = { scope, id: selected, at };
      try { sessionStorage.setItem(herePlace, selected); } catch { /* It opens at the start. */ }
      return;
    }
    const before = was.scope === scope ? null : (() => { try { return sessionStorage.getItem(herePlace); } catch { return null; } })();
    if (selected && was.scope === scope && was.id !== selected && open.length) return; // made a moment ago: it is on its way into the list
    // It opens on the first task learners see: a page only the teacher sees (a Hub lesson's notes) comes after it.
    setSelected((was.scope === scope && was.id ? open.find((t) => t.id === cameFrom.current.get(was.id)) ?? open[Math.min(was.at, open.length - 1)] : open.find((t) => t.id === before) ?? open.find((t) => !t.hidden) ?? open[0])?.id ?? '');
  }, [herePlace, tasks, selected, loadedTaskScope, classId, itemId]);
  // Keep the number of tasks on the lesson, so learner home screens can show progress.
  useEffect(() => {
    if (isFile || !item || !tasks.length) return;
    // Self-practice with only its empty first task has nothing to do yet, so learners aren't offered it.
    const n = tasks.filter((t) => t.kind !== 'section' && !t.hidden && !isVariant(t) && (item.type === 'lesson' || !t.starter || !isBlankTask(t))).length;
    // And what there is to do in them and for whom, so that Reports and Home know when a learner has finished.
    const work = lessonWork(itemId, n, tasks) ?? item.work, same = sameWork(work, item.work);
    if (item.id === itemId && !viewer && loadedTaskScope === `${classId}:${itemId}` && (item.taskCount !== n || !same)) updateItem(classId, itemId, { taskCount: n, ...(same ? {} : { work }) }).catch(() => {});
  }, [tasks, item?.id, item?.taskCount, item?.work, viewer, isFile, loadedTaskScope]); // eslint-disable-line react-hooks/exhaustive-deps
  // A task document contains its answers and teaching material. Publish only the title of a
  // locked task on the readable lesson document so learners can see it without opening it.
  useEffect(() => {
    if (isFile || !item || item.id !== itemId || loadedTaskScope !== `${classId}:${itemId}` || viewer) return;
    const outlines = rawTasks.filter((t) => t.locked && !t.hidden && !isVariant(t) && t.print?.show !== 'paper')
      .map((t) => ({ id: t.id, title: t.title, order: t.order, kind: t.kind ?? 'task' }));
    if (JSON.stringify(item.lockedTaskOutlines ?? []) !== JSON.stringify(outlines)) {
      updateItem(classId, itemId, { lockedTaskOutlines: outlines }).catch(() => {});
    }
  }, [rawTasks, item?.lockedTaskOutlines, loadedTaskScope, viewer, classId, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  const groupSets = useGroupSets(cls);
  const activeSet = groupSets.find((g) => g.id === live?.groupSetId);
  const task = tasks.find((t) => t.id === selected);
  const selectedNow = useRef(selected);
  selectedNow.current = selected;
  // A lesson file's comments are on its tasks: they hear which one is open, and can open another.
  useEffect(() => { if (!isFile) return; setLessonTask(task ? { id: task.id, title: task.title } : null); }, [isFile, task?.id, task?.title]);
  const openIt = useRef<(id: string) => Promise<void>>(async () => {});
  useEffect(() => { if (!isFile) return; const f = (e: Event) => void openIt.current((e as CustomEvent<string>).detail); window.addEventListener(OPEN_TASK, f); return () => { window.removeEventListener(OPEN_TASK, f); setLessonTask(null); }; }, [isFile]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => leaveUndo(), [task?.id]);
  // The other tasks in this lesson, numbered as learners see them, for links in the task and its instructions.
  // Numbered as printed: a task's other versions are not places of their own, and the task itself is left out.
  const linkPlaces = refTargets(tasks).filter((r) => r.id !== (task?.family || task?.id)).map((r) => ({ id: r.id, title: r.title, n: r.n }));
  // Live grid with versions: only the learners on this version, each with their room, role or level.
  const fam = familyOf(tasks, task);
  const famMain = fam[0];
  const choices = useClassLevels(cls, famMain?.dist?.mode === 'choose' && fam.length > 1 ? famMain.id : undefined);
  const vLabel = (t?: Task) => (!t ? '' : t.variant && /^[A-Z]$/.test(t.variant) ? `Version ${t.variant}` : t.variant ?? 'Version A');
  const gridOnly: string[] | null = !task || task.kind === 'section' ? null : fam.length > 1 && famMain?.dist?.mode === 'choose' ? Object.entries(choices).filter(([, tid]) => tid === task.id).map(([lid]) => lid) : task.allowed ?? null;
  const examHere = examScope(item, task);
  const examRuns = useRuns(cls, examHere?.id);
  const examNow = useMemo(() => (examHere ? { released: examHere.released, handedIn: examRuns.filter((r) => r.submittedMs).map((r) => r.learnerId), ...(!viewer && item ? { reopen: { scope: examHere, itemId: item.id } } : {}) } : undefined), [examHere?.id, examHere?.released, examHere?.minutes, examRuns, viewer, item?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // References inside tasks: the lesson's activities by their anchors, and this activity's versions.
  const refList = useMemo(() => refTargets(tasks), [tasks]);
  // Learner A, B, C… can be referred to anywhere in the lesson once any task has those versions.
  const lessonVersions = useMemo(() => {
    const letters = new Set<string>();
    for (const t of tasks) {
      if (t.family) letters.add(versionLetter(t.variant));
      else if (t.variants?.length) letters.add(versionLetter(t.variant) || 'A');
    }
    letters.delete('');
    return [...letters].sort();
  }, [tasks]);
  const refsValue = useMemo(
    () => ({ targets: refList, versions: lessonVersions.length > 1 ? lessonVersions : fam.map((t, i) => versionLetter(t.variant) || (i === 0 ? 'A' : '')).filter(Boolean), here: famMain ? anchorOf(famMain) : undefined, strict: true }),
    [refList, lessonVersions.join(), fam.map((t) => t.id + (t.variant ?? '')).join(), famMain?.id], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // Choosing a version is lesson-wide: open Learner B of one activity and every activity with a B opens on
  // B, here and on paper. Activities without that version show their A version.
  const [lessonLetter, setLessonLetter] = useState('A');
  useEffect(() => { if (task && fam.length > 1) setLessonLetter(versionLetter(task.variant) || 'A'); }, [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const versionFor = (main: Task) => {
    if (lessonLetter === 'A') return main;
    return familyOf(tasks, main).find((t) => t.id !== main.id && versionLetter(t.variant) === lessonLetter) ?? main;
  };
  // Spot the difference, compare two accounts and paired crossword are one activity holding learner A's and
  // learner B's halves. They show in the same switcher as versions; the lesson's letter chooses the half.
  const halvesIn = (t?: Task | null) => !!t && t.kind !== 'section' && !t.family && !t.variants?.length && hasHalves(t.id === selected && draft && editorKey.startsWith(t.id + ':') ? draft.content : t.content);
  const half: 'A' | 'B' = lessonLetter === 'B' ? 'B' : 'A';
  const HALF_ID = /~half-([AB])$/;
  const [idOpen, setIdOpen] = useState(false);
  // An activity type belongs to the activity and its versions. "All" changes every activity of that type.
  async function saveIdentity(v: ActivityIdentity | null, scope: 'here' | 'all') {
    if (!task) return;
    const cur = task.identity;
    const these = scope === 'all' && cur && v ? tasks.filter((t) => t.identity?.id === cur.id) : familyOf(tasks, task);
    try {
      await Promise.all(these.map((t) => setTaskFlags(classId, itemId, t.id, { identity: v })));
      setIdOpen(false);
    } catch {
      void tell('We couldn’t change the label. Check your connection and try again.');
    }
  }
  const vBadge = (t?: Task) => { const l = versionLetter(t?.variant) || (t && !t.variant ? 'A' : ''); return <span className="ver-badge">{l ? <VersionName word={/^learner/i.test(t?.variant ?? '') ? 'Learner' : 'Version'} v={l} /> : <><i aria-hidden="true" />{vLabel(t)}</>}</span>; };
  const tagOf = (lid: string) => {
    const parts: string[] = [];
    const er = examRuns.find((r) => r.learnerId === lid);
    if (er) parts.push(er.submittedMs ? 'submitted' : `in ${examWord(item)}`);
    if (fam.length > 1) {
      const d = famMain.dist;
      if (d?.mode === 'role') {
        const set = groupSets.find((g) => g.id === d.groupSetId);
        const r = roleOf(set, lid, d.roleMap?.length ?? fam.length);
        if (r >= 0) parts.push(tr(`Learner ${ROLE_NAMES[r]}`));
      } else if (d?.mode === 'choose') parts.push(vLabel(fam.find((f) => f.id === choices[lid])) || 'not chosen');
      else parts.push(vLabel(fam.find((f) => !f.restricted || f.allowed?.includes(lid))));
    }
    return parts.join(' · ');
  };
  const sharedPicks = useSharedPicks(cls, selected);
  const classmates = useClassmates(isFile ? undefined : c?.classCode);
  // Work out who may open each task whenever audiences, versions, groups or the class list change.
  const accessSig = JSON.stringify([keptTasks.map((t) => [t.id, t.kind, t.audience, t.family, t.variants, t.dist, t.restricted, t.allowed]), groupSets.map((g) => [g.id, g.groups]), classmates.map((m) => m.id)]);
  useEffect(() => {
    if (isFile || (!classmates.length && !keptTasks.some((t) => t.restricted))) return;
    const t = window.setTimeout(() => applyAccess(classId, itemId, withBodiesRef.current.filter((x) => keptTasks.some((k) => k.id === x.id)), groupSets, classmates.map((m) => m.id)).catch((e) => console.error(e)), 400);
    return () => window.clearTimeout(t);
  }, [accessSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const classAvatars = useLearnerAvatars(cls);

  useEffect(() => { if (!cls) return; return onSnapshot(liveRef(cls), (s) => setLiveState(s.exists() ? (s.data() as LiveState) : null), () => {}); }, [cls]);
  const teachingHere = isLive(live) && live?.itemId === itemId && item !== null; // a lesson that is gone isn't live
  const sessions = useClassSessionsState(videoHere && !teachingHere ? cls : undefined); // where this lesson is now, for its video
  // A lesson file taught live, in its hidden class (lib/lessonSession.ts): the same screen, with a code for
  // learners to join, no video call, and an end that closes the code.
  const session = c?.session;
  useShortcutPlace(teachingHere ? ['teaching'] : ['lesson', 'writing', 'paper']);
  useEffect(() => { if (!teachingHere) return; lockWhileTeaching(true); return () => lockWhileTeaching(false); }, [teachingHere]);
  // Colleagues see that this teacher is in class while the lesson is live.
  useEffect(() => {
    if (!teachingHere || !c?.name) return;
    setActivity({ cls: c.name });
    return () => setActivity({ cls: null });
  }, [teachingHere, c?.name]);
  useLiveAudioSetup(cls, teachingHere, true);
  // While this screen teaches, it checks in every minute, so the lesson stays live for the class.
  const mineLive = teachingHere && (!live?.teacherUid || live.teacherUid === user?.uid);
  // The older team quiz is no longer offered. Clear sessions left by that version
  // when the teacher returns, so learners are not trapped on its lobby screen.
  useEffect(() => {
    if (!mineLive || !live?.quiz) return;
    void endQuiz(classId).catch(() => {});
    void setLive(classId, { quiz: null }).catch(() => {});
  }, [mineLive, live?.quiz, classId]);
  useEffect(() => {
    if (!mineLive && !(teachingHere && session?.call)) return; // in a call, a teacher the organiser made carries on when they have gone
    const beat = () => void setLive(classId, {}).catch(() => {});
    const id = window.setInterval(beat, LIVE_BEAT);
    document.addEventListener('visibilitychange', beat);
    return () => (window.clearInterval(id), document.removeEventListener('visibilitychange', beat));
  }, [mineLive, teachingHere && !!session?.call, classId]);
  const lessonChat = useTeacherLessonChat(classId, live, teachingHere && !isFile);
  const presence = usePresence(cls, teachingHere);
  const online = presence.filter(isOnline).sort((a, b) => a.name.localeCompare(b.name));
  const inLesson = online.filter((p) => p.itemId === itemId);
  useClassHere(teachingHere ? inLesson : null);
  const hereIds = teachingHere ? inLesson.map((p) => p.learnerId) : undefined; // who groups made now are made from
  const away = classmates.filter((m) => !online.some((p) => p.learnerId === m.id));
  // Flashcards race: the sets in this lesson, and the learners in it now.
  const race = useRace(isFile ? '' : classId);
  useEffect(() => { if (raceWanted && teachingHere) { setRaceWanted(false); setRaceOpen(true); } }, [raceWanted, teachingHere]);
  const raceDecks = useMemo(() => decksIn(tasks), [tasks]);
  const racePeople = useMemo(() => inLesson.map((p) => ({ id: p.learnerId, name: p.name })).filter((p) => p.id), [inLesson]);
  const onTask = (taskId: string) => inLesson.filter((p) => p.taskId === taskId).length;
  // Class settings → While teaching.
  const seeLearners = c?.teaching?.seeLearners !== false;
  const showMarkerSetting = c?.teaching?.showMarker !== false;
  useEffect(() => {
    if (teachingHere && (live?.showMarker !== false) !== showMarkerSetting) setLive(classId, { showMarker: showMarkerSetting }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teachingHere, showMarkerSetting]);

  // While teaching, tell learners which task the teacher is on. Coming back to a lesson that is on opens the task the class
  // is on, not the first one: `settled` once that is done, or when it started here or a link asked for a task.
  const settled = useRef(new URLSearchParams(window.location.search).has('task'));
  useEffect(() => {
    if (teachingHere && selected && !settled.current) {
      settled.current = true;
      if (live?.taskId && live.taskId !== selected && tasks.some((t) => t.id === live.taskId && t.kind !== 'section')) return setSelected(live.taskId);
    }
    if (teachingHere && selected && live?.taskId !== selected) setLive(classId, { taskId: selected, ...(live?.sync && live.syncRoom ? { roomTask: { ...(live.roomTask ?? {}), [live.syncRoom]: selected } } : {}) }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teachingHere, selected]);

  // Follow me: a learner's PDF goes where the teacher's goes.
  useLeadPdf(teachingHere && !!live?.sync && !live?.syncRoom, selected, live?.pdf, (pdf) => void setLive(classId, { pdf }).catch(() => {}));
  const [params, setParams] = useSearchParams(), teachTaken = useRef<URLSearchParams | null>(null);
  // Home and the lesson's card show its pages: this one may change until the teacher leaves it.
  useEffect(() => {
    const say = () => lessonOpened(itemId), away = () => { if (document.hidden) say(); };
    say();
    document.addEventListener('visibilitychange', away);
    return () => { document.removeEventListener('visibilitychange', away); say(); };
  }, [itemId]);
  useEffect(() => {
    const t = params.get('task');
    if (t && tasks.some((x) => x.id === t)) {
      setParams(current => { const next = new URLSearchParams(current); next.delete('task'); return next; }, { replace: true });
      select(t);
      return;
    }
    // Once for each link: its parts come in any order, and a second one never starts the lesson twice.
    if (params.get('teach') === '1' && teachTaken.current !== params && selected && live !== undefined && item !== undefined && (!videoHere || teachingHere || (classDoc && sessions))) {
      teachTaken.current = params;
      if (params.get('race') === '1' && (teachingHere || !onPhone())) setRaceWanted(true); // Race in class, from a flashcard set
      staying.current = params.get('stay') === '1';
      setParams({}, { replace: true });
      if (!teachingHere && !session?.endedAt && item?.type === 'lesson' && canTeachLive(lessonMode)) void startTeaching(params.get('video') === 'no');
      return;
    }
    // Print on Home opens the lesson with its print window.
    if (params.get('print') === '1' && selected && item !== undefined) {
      setParams({}, { replace: true });
      if (item && canPrint(lessonMode)) setWorksheet(true);
    }
    // `params` too: a link with a task and teach=1 opens the task first. When that task is already the open one, nothing else changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, selected, item, live !== undefined, !videoHere || teachingHere || !!(classDoc && sessions)]);

  // Sync and reveal while teaching.
  const qCount = useMemo(() => { if (!draft) return 0; const { content, key } = splitKey(draft.content); return revealable(key, questionIds(content)).length; }, [draft]);
  const revealN = task ? revealedCount(live, itemId, task.id) : 0;
  const setReveal = (n: number) => task && setLive(classId, { revealed: { ...(live?.revealed ?? {}), [task.id]: n } });
  const revealNext = () => setReveal(revealN < 0 ? -1 : Math.min(qCount, revealN + 1));
  const hideAnswers = () => task && setLive(classId, { revealed: { ...(live?.revealed ?? {}), [task.id]: 0 }, revealedQs: { ...(live?.revealedQs ?? {}), [task.id]: [] } });
  const singles = task ? revealedSingles(live, itemId, task.id) : [];
  const teachBodyRef = useRef<HTMLDivElement>(null);
  const teacherAnns = useAnnotations(cls, task?.id ?? '', { teacher: true });
  // Classroom tools
  const [timerMenu, setTimerMenu] = useState(false);
  const [picking, setPicking] = useState('');
  const [announcing, setAnnouncing] = useState(false);
  const sent = useSignals(teachingHere ? classId : '');
  const hereNow = inLesson.map((p) => p.id).join(' ');
  const signals = useMemo(() => Object.fromEntries(Object.entries(sent).filter(([id]) => hereNow.split(' ').includes(id))), [sent, hereNow]); // only those who are here
  const signalUids = Object.keys(signals);
  const hands = Object.values(signals).filter((x) => x.hand).sort((a, b) => (a.handAt ?? 0) - (b.handAt ?? 0));
  // People: hands first, in the order they went up, then who is stuck, then everyone else by name.
  const turnOf = (id: string) => (signals[id]?.hand ? 0 : signals[id]?.stuck ? 1 : 2);
  const asking = [...online].sort((a, b) => turnOf(a.id) - turnOf(b.id) || (turnOf(a.id) === 0 ? (signals[a.id]?.handAt ?? 0) - (signals[b.id]?.handAt ?? 0) : 0));
  const stuckN = Object.values(signals).filter((x) => x.stuck).length;
  useEffect(() => {
    if (!isFile && user && c && roleIn(c, user.uid) !== 'viewer' && roleIn(c, user.uid) !== null) void claimClass(classId, user.uid).catch((error) => console.error('Could not connect live classroom controls', error));
  }, [user, c?.teacherId, c?.coTeachers, classId]);
  // Editing during a live lesson puts the pen and the tools away.
  useEffect(() => {
    if (!editWhileTeaching) return;
    setInkMode('off');
    setPhoneSheet(null);
    setTimerMenu(false);
    setToolsOpen(false);
  }, [editWhileTeaching]); // eslint-disable-line react-hooks/exhaustive-deps
  const startTimer = (secs: number) => {
    setTimerMenu(false); setPhoneSheet(null);
    setLive(classId, { timer: { endsAt: serverNow() + secs * 1000, total: secs } });
  };
  const startCountUp = () => {
    setTimerMenu(false); setPhoneSheet(null);
    setLive(classId, { timer: { endsAt: 0, total: 0, up: true, startedAt: serverNow() } });
  };
  const stopTimer = () => (setTimerMenu(false), setPhoneSheet(null), setLive(classId, { timer: null }));
  const addTime = (secs: number) => live?.timer && setLive(classId, { timer: moreTime(live.timer, secs, serverNow()) });
  // The class's tools: open from the bar when there is no pane for them; the timer's settings open among them.
  const [toolsOpen, setToolsOpen] = useState(false);
  // On a phone they are sheets, from the bar along the bottom (components/PhoneTeach.tsx).
  const [phoneSheet, setPhoneSheet] = useState<TeachSheet | null>(null), [seeWork, setSeeWork] = useState<{ id: string } | null>(null), onSide = useMedia('(orientation: landscape) and (max-height: 500px)');
  // A stray Back never leaves the class. A second one does, and the lesson stays on.
  useBackCloses(teachingHere, () => showToast('Press Back again to leave. The lesson stays on.'), 3000);
  useBackCloses(toolsOpen || timerMenu, () => (setTimerMenu(false), setToolsOpen(false)));
  // The tab of the pane while teaching, and a count that goes up when a key asks for the tools.
  const [paneTab, setPaneTab] = useState<PaneTab>('task');
  const [popTab, setPopTab] = useState<PaneTab>('task'); // the same tabs, in the live answers' own window
  useEffect(() => { if (!lessonChat && paneTab === 'chat') setPaneTab('people'); }, [!lessonChat, paneTab]); // eslint-disable-line react-hooks/exhaustive-deps
  const toolsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!timerMenu && !toolsOpen) return;
    const shut = () => (setTimerMenu(false), setToolsOpen(false));
    const close = (e: MouseEvent) => toolsRef.current && !toolsRef.current.contains(e.target as Node) && shut();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && shut();
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => (document.removeEventListener('mousedown', close), document.removeEventListener('keydown', esc));
  }, [timerMenu, toolsOpen]);
  const pickLearner = () => {
    const pool = (inLesson.length ? inLesson.map((p) => ({ id: p.learnerId, name: p.name })) : classmates).filter((p) => p.name);
    const turn = picking ? null : nextTurn(pool, live?.turns ?? []);
    if (!turn) return;
    const { winner, had } = turn;
    let n = 0;
    const spin = window.setInterval(() => {
      setPicking(shortName(pool[n++ % pool.length].name, pool.map((p) => p.name)));
      if (n > 14) {
        window.clearInterval(spin);
        setPicking('');
        setLive(classId, { picked: { name: winner.name, learnerId: winner.id, at: serverNow() }, turns: had });
      }
    }, 90);
  };
  const toggleSingle = (qid: string) => {
    if (!task || !teachingHere) return;
    const cur = live?.revealedQs?.[task.id] ?? [];
    setLive(classId, { revealedQs: { ...(live?.revealedQs ?? {}), [task.id]: cur.includes(qid) ? cur.filter((x) => x !== qid) : [...cur, qid] } });
  };
  const taskList = tasks.filter((x) => x.kind !== 'section');
  // A task's number in the list on the left: headings have none, and a version has its task's.
  const numberInList = (id?: string) => { const t = tasks.find((x) => x.id === id); return taskList.filter((x) => !isVariant(x)).findIndex((x) => x.id === (t?.family ?? id)) + 1; };
  const ti = taskList.findIndex((x) => x.id === selected);
  const prevTask = ti > 0 ? taskList[ti - 1] : undefined;
  const nextTask = ti >= 0 && ti < taskList.length - 1 ? taskList[ti + 1] : undefined;
  // Who made the lesson's pictures, after its last task: as learners see it, and here while it is written.
  const lessonCredits = task && !nextTask ? <PictureCredits contents={creditedIn(taskList.map((t) => (t.id === task.id && draft ? { ...t, instrDoc: draft.instrDoc, content: draft.content } : t)))} /> : null;
  const toggleSync = () => setLive(classId, live?.sync ? { sync: false, follow: false, syncRoom: null, roomTask: null } : { sync: true, follow: true, taskId: selected, ...(live?.syncRoom ? { roomTask: { [live.syncRoom]: selected } } : {}) });
  // The lesson board: one board with pages for the whole lesson. While teaching, learners follow the page.
  const boardPage = (teachingHere && live?.board?.page) || boardPageLocal || firstPage(item);
  const goBoardPage = (id: string) => {
    setBoardPageLocal(id);
    if (teachingHere) setLive(classId, { board: { open: true, page: id } });
  };
  const showBoard = (on: boolean) => {
    setBoardView(on);
    if (teachingHere) setLive(classId, { board: on ? { open: true, page: boardPage } : null });
  };
  // Groups work without following (startGroups). When they are back, Follow me is as the teacher chose it.
  const grouped = useRef(false);
  useEffect(() => {
    const were = grouped.current;
    grouped.current = teachingHere && !!live?.groupsOn;
    if (were && teachingHere && live && !live.groupsOn && !live.sync && startsFollowing(live)) void setLive(classId, { sync: true, taskId: selected }).catch(() => {});
  }, [teachingHere, !!live?.groupsOn]); // eslint-disable-line react-hooks/exhaustive-deps
  // With breakout rooms, sync can move one room with the teacher; other rooms stay where they are.
  const syncWho = (room: string | null) => setLive(classId, room ? { syncRoom: room, ...(live?.sync ? { roomTask: { ...(live?.roomTask ?? {}), [room]: selected } } : {}) } : { syncRoom: null, roomTask: null });

  // Teaching shortcuts (not while typing).
  const [exportOpen, setExportOpen] = useState(false);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [worksheet, setWorksheet] = useState(false);
  const [slides, setSlides] = useState(false);
  // Worksheet view: how big the page is shown, and how much of the screen it takes (remembered here).
  const [sheetZoom, setSheetZoomState] = useState<Zoom>(() => {
    try {
      return localStorage.getItem('ll.sheetZoom') === 'page' ? 'page' : 'width';
    } catch {
      return 'width';
    }
  });
  const setSheetZoom = (z: Zoom) => {
    setSheetZoomState(z);
    try {
      localStorage.setItem('ll.sheetZoom', z);
    } catch {
      /* fine */
    }
  };
  const [paperLarge, setPaperLarge] = useState(false); // on a phone
  const paperSplit = useLessonPaperSplit();
  // Worksheet view: the lesson as A4 pages, remembered on this device.
  const [sheet, setSheetState] = useState(() => {
    try {
      return localStorage.getItem('ll.sheetView') === '1';
    } catch {
      return false;
    }
  });
  const setSheet = (on: boolean) => {
    setSheetState(on);
    try {
      localStorage.setItem('ll.sheetView', on ? '1' : '');
    } catch {
      /* fine */
    }
  };
  // Screen or Paper is set by the lesson's own settings (lessonView.ts), not by a switch in the bar.
  useEffect(() => {
    const on = (e: Event) => setSheet((e as CustomEvent<LessonView>).detail === 'paper');
    window.addEventListener(LESSON_VIEW_EVENT, on);
    return () => window.removeEventListener(LESSON_VIEW_EVENT, on);
  });
  // The view follows the lesson's type: a lesson with printouts opens on paper, the others on screen.
  // Self-practice and older exams have no type and keep the view they had.
  useEffect(() => {
    if (!lessonMode) return;
    const on = plansOnPaper(lessonMode);
    setSheetState(on);
    try { localStorage.setItem('ll.sheetView', on ? '1' : ''); } catch { /* fine */ }
  }, [lessonMode]);
  // The lesson plan (src/lessonPlan), from the View menu: the lesson as a plan, over the task until the teacher leaves it.
  const [planOpen, setPlanOpen] = useState(false);
  const [planPrint, setPlanPrint] = useState(false);
  // The Paper view, from the View menu: any lesson as it is, whatever its type, for this look only.
  const showPaper = (on: boolean) => { setPlanOpen(false); if (on && mode === 'preview') void changeMode('edit').then(() => setSheet(true)); else setSheet(on); };
  const [recapOpen, setRecapOpen] = useState(false);
  const [recordingsOpen, setRecordingsOpen] = useState(false);
  const [cardDrafts, setCardDrafts] = useState<{ heading: string; drafts: CardDraft[] } | null>(null);
  const navigate = useNavigate();
  useSchwaLesson({ path: isFile ? `/doc/${classId.slice(5)}` : `/class/${classId}/lesson/${itemId}`, canPrint: canPrint(lessonMode), canSend: canSendPdf(lessonMode), own: !viewer && !phone, words: () => draftsFromLesson(tasks.filter((t) => t.kind !== 'section' && !isVariant(t) && t.content).map((t) => ({ title: t.title, content: t.content }))).length });
  // Flashcards from the lesson: every task's gap answers, word bank, glossary and definitions, with the
  // open task as it is now (saved or not). Answers are kept apart from a task's words, so each task's
  // key is read first: without it a gap has no answer to make a card from.
  const lessonCards = async () => {
    const list = tasks.filter((t) => t.kind !== 'section' && !isVariant(t));
    const whole = await Promise.all(list.map(async (t) => {
      if (t.id === task?.id && draft) return { title: draft.title || t.title, content: draft.content };
      if (!t.content) return { title: t.title, content: null };
      const key = await loadKey(classId, itemId, t.id).catch(() => ({} as AnswerKey));
      return { title: t.title, content: mergeKey(t.content, key) };
    }));
    notice(['lesson-cards']);
    setCardDrafts({ heading: 'Make flashcards from this lesson', drafts: draftsFromLesson(whole) });
  };
  const exportRef = useRef<HTMLDivElement>(null), exportMenu = useRef<HTMLDivElement>(null);
  useLeaving(exportMenu, exportOpen);
  useBackCloses(exportOpen && !toolsOpen && !phone, () => setExportOpen(false));
  // The AI tools menu closes when a tool is picked, on a click elsewhere and on Escape.
  const aiMenuRef = useRef<HTMLDetailsElement>(null);
  const [actionTool, setActionTool] = useState<'edit' | 'answers' | null>(null);
  const [insightsOpen, setInsightsOpen] = useState(false);
  useEffect(() => {
    const away = (e: Event) => { const d = aiMenuRef.current; if (d?.open && !(e.target instanceof Node && d.contains(e.target))) d.open = false; };
    const esc = (e: KeyboardEvent) => { const d = aiMenuRef.current; if (e.key === 'Escape' && d?.open) { d.open = false; d.querySelector('summary')?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => (document.removeEventListener('pointerdown', away), document.removeEventListener('keydown', esc));
  }, []);
  useEffect(() => {
    if (!exportOpen) return;
    // On a phone it is a sheet, over the page.
    const close = (e: MouseEvent) => !(e.target as Element).closest?.('.pho-over') && !exportRef.current?.contains(e.target as Node) && !toolsRef.current?.contains(e.target as Node) && setExportOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setExportOpen(false);
    // One menu at the top is open at a time: this one, the apps or you.
    window.dispatchEvent(new CustomEvent('top-menu', { detail: 'lesson-more' }));
    const other = (e: Event) => { if ((e as CustomEvent).detail !== 'lesson-more') setExportOpen(false); };
    window.addEventListener('top-menu', other);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => (window.removeEventListener('top-menu', other), document.removeEventListener('mousedown', close), document.removeEventListener('keydown', esc));
  }, [exportOpen]);
  const [copyTask, setCopyTask] = useState<Task | null>(null);
  const taskUndo = useLastTaskUndo(classId, itemId), taskRedo = useLastTaskRedo(classId, itemId);
  const [copyMsg, setCopyMsg] = useState('');
  const [importing, setImporting] = useState(false);
  const aiGrant=useAiGrant(),aiPilot=aiGrant===true;
  // A lesson file's AI is its owner's: what is made and its pictures are kept as theirs.
  const canMakeHere=aiPilot&&(!file||file.owner===user?.uid);
  // Said on a lesson's first task only.
  const aiFirst=aiGrant===false&&rawTasks.length<=1;
  const [materialImport,setMaterialImport]=useState<boolean|'page'>(false);
  // On a phone, the ••• menu imports a task from a picture: its camera opens at once.
  const phoneImport=phone&&canMakeHere&&canEdit&&!viewer&&!session&&(isFile||c?.status==='active')?()=>{setExportOpen(false);insertBefore.current=null;setMaterialImport(true);}:undefined;
  const [hubOpen,setHubOpen]=useState(false);
  const [taskStart,setTaskStart]=useState<boolean|string>(false); // or the task it comes after
  const [openTaskInsert,setOpenTaskInsert]=useState<string|null>(null);
  // Made in AI Language Feedback and on its own in the class (lib/itemKind.ts): no list of tasks beside it, and its results
  // one press away. With a second task added it is ordinary self-practice.
  const solo = !isFile && opensAlone(item, rawTasks, loadedTaskScope !== `${classId}:${itemId}`), sides = usePanels('ll.teacherPanels', 1100);
  const panels = solo ? { ...sides, left: false, cls: sides.cls.replace(' no-left', '') + ' no-left is-alone' } : sides;
  const aloneResults = useAloneResults(solo && !viewer ? feedbackOf(item) : null, solo && rawTasks[0] ? { classId, itemId, taskId: rawTasks[0].id, nodeId: (rawTasks[0].content?.content?.find((n) => n.attrs?.id)?.attrs?.id as string) ?? '' } : null);
  const resultsLink = aloneResults && <FileLink className={'btn' + (aloneResults.n ? ' primary' : '')} to={aloneResults.to} label={item?.title}>{aloneResults.n ? `${aloneResults.n} to check` : 'Results'}</FileLink>;
  // A minigame on its own: who has played is in Reports, and on a computer the class can play it together on one screen.
  const gameAlone = solo && toolOf(item) === 'minigame' ? aloneGame(rawTasks) : null, [classPlays, setClassPlays] = useState(false);
  const noPaper = !!gameAlone || (solo && isMaterial(item)); // a game, a recording or a PDF beside the lessons never prints
  // A minigame is played, never printed.
  const prints = canPrint(lessonMode) && !noPaper;
  const playedLink = gameAlone && !viewer && <Link className="btn" to={`/class/${classId}?tab=reports&item=${itemId}`}>Who has played</Link>;
  const gameNow = solo && !viewer && toolOf(item) === 'minigame' ? gameChanged(item?.game, rawTasks) : '';
  useEffect(() => { if (gameNow) void updateItem(classId, itemId, { game: gameNow }).catch(() => {}); }, [gameNow, classId, itemId]);
  const grown = !isFile && !viewer && !!toolOf(item) && loadedTaskScope === `${classId}:${itemId}` && rawTasks.length > 1;
  useEffect(() => { if (grown) void updateItem(classId, itemId, { tool: null }).catch(() => {}); }, [grown, classId, itemId]);
  // The open task's editor, for the menus; and Find and replace and the formatting painter on it, as in Collab.
  const [taskApi, setTaskApi] = useState<TaskEditorApi | null>(null);
  // The lesson's one row of text tools, under its menus: the task's editor puts its bar there.
  const [rowHost, setRowHost] = useState<HTMLDivElement | null>(null);
  // A lesson file's AI jobs and its own rows (going live, its look), shown in the lesson's menus.
  const [fileAiTiles, setFileAiTiles] = useState<ActionTile[]>([]);
  const [fileRows, setFileRows] = useState<FileMenuRows>({ teach: [], format: [] });
  const [charsOpen, setCharsOpen] = useState(false);
  const hereCommands = useRef<HereCommand[]>([]);
  useCommandsHere(() => hereCommands.current);
  const a11yOthers = useMemo(() => tasks.filter((t) => t.kind !== 'section' && t.id !== selected && t.content).map((t) => ({ id: t.id, title: t.title, content: t.content })), [tasks, selected]);
  const lessonA11y = useAccessibilityCheck(taskApi?.editor ?? null, () => canEdit && !viewer, {}, { list: a11yOthers, open: (id) => void select(id) });
  // An element of a task to select, once that task is open to write in.
  const goPlace = useRef<{ task: string; place?: Place; spot?: Spot } | null>(null);
  const goTo = (id: string, place?: Place, spot?: Spot) => { goPlace.current = { task: id, place, spot }; if (mode === 'preview') void changeMode('edit'); if (planOpen) setPlanOpen(false); if (id !== selected) void select(id); else arrive(); };
  const arrive = () => { const to = goPlace.current; if (!to || !taskApi || !editorKey.startsWith(to.task + ':')) return; goPlace.current = null; window.setTimeout(() => { if (taskApi.editor.isDestroyed) return; if (to.spot) showSpot(taskApi.editor, frameInner.current, to.spot); else selectPlace(taskApi.editor, to.place); }, 60); };
  useEffect(arrive, [taskApi, editorKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Find and replace looks in every task, with its questions and their answers.
  const answeredHere = useRef<Promise<Set<string>> | null>(null);
  const findAt = `${editorKey} ${draft?.title} ${draft?.instructions}`, findVersion = useMemo(() => ({}), [tasks, draft?.content, draft?.instrDoc, findAt]);
  const lessonFind: LessonFind = {
    version: findVersion, open: task?.id ?? '',
    read: () => wholeLesson(classId, itemId, tasks, task && draft && task.kind !== 'section' ? { id: task.id, words: { title: draft.title, instructions: draft.instructions, instrDoc: draft.instrDoc ?? null, content: draft.content } } : null),
    place: (s) => { const t = tasks.find((x) => x.id === s.taskId), n = numberInList(s.taskId); return `${t?.kind === 'section' ? 'A heading' : `Task ${n}${t && isVariant(t) ? `, ${vLabel(t)}` : ''}`}${s.where === 'title' ? t?.kind === 'section' ? '' : ', title' : s.where === 'instruction' ? ', instruction' : ''}`; },
    show: (s) => { goPlace.current = null; if (s) goTo(s.taskId, undefined, s); else showSpot(null, null, null); },
    answered: async (ids) => { const done = await (answeredHere.current ??= answeredTasks(classId, itemId).catch((e) => { answeredHere.current = null; throw e; })); return ids.filter((id) => done.has(id)).length; },
    replace: async (f, to, spots, all) => {
      const one = all ? undefined : spots[0], open = one && one.taskId === task?.id && (one.where === 'text' || one.where === 'field') ? openEditor() : null;
      // One match in the text that is open: a step of its editor, like any other typing.
      if (one && open && draft) {
        const span = one.where === 'text' ? spanInDoc(open.state.doc, one) : null, next = replaceInTask({ id: one.taskId, words: { ...draft, instrDoc: draft.instrDoc ?? null } }, f, to, [one]);
        if (next.kept) return 'That match wasn’t changed, because the question would have no answer.';
        if (span) { const tr = open.state.tr; replaceRange(tr as never, open.schema as never, span.from, span.to, replacementFor(to, one, !!f.options.wildcards)); open.view.dispatch(tr); return '1 match replaced.'; }
        const at = one.where === 'field' ? placeInDoc(open.state.doc, { path: one.path }) : -1, node = one.path.reduce<JSONContent | undefined>((n, i) => n?.content?.[i], next.words.content);
        if (at >= 0 && node && open.state.doc.nodeAt(at)?.type.name === node.type) { open.view.dispatch(open.state.tr.setNodeMarkup(at, undefined, { ...open.state.doc.nodeAt(at)!.attrs, ...node.attrs })); return '1 match replaced.'; }
      }
      if (!(await flush())) throw new Error('unsaved');
      const done = await replaceInLesson({ classId, itemId, by: user?.uid ?? '', norm: asWritten(), before: () => saveFirst.current(), after: () => setTaskTry((n) => n + 1) }, f, to, spots, all);
      if (done.tasks.includes(openId.current ?? '')) setTaskTry((n) => n + 1);
      const { back } = done;
      if (back) showUndo(`${done.done === 1 ? '1 match' : `${done.done} matches`} replaced${done.tasks.length > 1 ? ` in ${done.tasks.length} tasks` : ''}.`, back);
      const answered = done.keys.length ? await lessonFind.answered(done.keys).catch(() => 0) : 0;
      return replacedSaid(done, answered);
    },
  };
  const lessonTools = useDocumentTools(taskApi?.editor ?? null, canEdit && !viewer, canEdit && !viewer, true, undefined, lessonFind);
  const lessonCheck = useLessonCheck({ classId, itemId, home: media, tasks, open: task && draft ? { id: task.id, title: draft.title, instructions: draft.instructions, content: draft.content } : null, marks: checksAnswers(item ? modeOfItem(item) : null), exam: item?.type === 'exam' ? { minutes: item.exam?.minutes ?? null } : null, number: (id) => numberInList(id), canEdit: canEdit && !viewer, goTo });
  const [copyingLesson, setCopyingLesson] = useState(false);
  const [sharingLesson, setSharingLesson] = useState(false);
  const [present, setPresent] = useState(false);
  const [projectQr, setProjectQr] = useState(false);
  const { popout, popOut, dock, blocked: popoutBlocked, size: popoutSize, resize: resizePopout } = useLivePopout(`${classId}-${itemId}`, { sizes: LIVE_POPOUT_SIZES, sizeKey: 'live' });
  // While the teacher shares their screen in a call, the docked live answers stay off it.
  const sharingScreen = useEngine().sharing;
  // An online lesson's call sits in the lesson (components/rooms). The hosts are where it draws.
  const callScreenOn = useLessonScreen() !== false;
  const [callFailed, setCallFailed] = useState(false);
  const callOpen = useOpenCall();
  // The class's call docked here: another lesson, game or file can be chosen from its bar.
  const callTeaching = useCallTeaching(callOpen?.classId === classId ? callOpen : null), callTeach = useTeach(callOpen, callTeaching);
  useNoCalm(teachingHere);
  const [callPane, setCallPane] = useState<HTMLElement | null>(null);
  const [callWindow, setCallWindow] = useState<HTMLElement | null>(null);
  const [callCenter, setCallCenter] = useState<HTMLElement | null>(null);
  const [callStrip, setCallStrip] = useState<HTMLElement | null>(null);
  const [callStage, setCallStage] = useState<Stage>('task');
  const nb = useTeacherNotebook(classId, live, mineLive, () => { setCallStage('task'); setInkMode('off'); });
  // Another task opened or made: that is what the teacher sees.
  const taskWas = useRef(selected);
  useEffect(() => { if (taskWas.current && taskWas.current !== selected) nb.close(); taskWas.current = selected; }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const [nbPane, setNbPane] = useState<HTMLElement | null>(null); // where its page's settings go, in the pane at the right
  const canNotebook = !isFile && !session && !!user && item?.type === 'lesson';
  const groupRooms = useRooms(isFile ? '' : classId, teachingHere && !!live?.groupsOn);
  // Everyone's copy of the task being taught, and the one the teacher is in (lib/teachCopies.ts).
  // The teacher can play a game or an activity with one learner (lib/playWith.tsx): since when they do.
  const [playsSince, setPlaysSince] = useState<number | null>(null);
  const copyMe = useMemo(() => (user ? { uid: user.uid, n: live?.teacherName ?? profile?.displayName ?? 'Teacher', a: profile?.avatar ?? null, teacher: true, plays: playsSince } : null), [user?.uid, live?.teacherName, profile?.displayName, profile?.avatar, playsSince]); // eslint-disable-line react-hooks/exhaustive-deps
  const copies = useTeachCopies({ classId, itemId, tasks, task, sets: groupSets, liveSet: live?.groupSetId, rooms: groupRooms, exam: item?.type === 'exam', on: teachingHere && !isFile, mine: mineLive, me: copyMe, onFail: () => void tell('We couldn’t save your changes. Check your connection and try again.') });
  const way = copies.copies?.way;
  const playing = JSON.stringify(copies.active ? Object.entries(copies.here).map(([id, p]) => ({ id, name: calledName(p.n, Object.values(copies.here).map((x) => x.n)), ...(p.teacher ? { teacher: true, ...(p.plays ? { plays: p.plays } : {}) } : {}), ...(p.a ? { avatar: p.a } : {}) })) : []);
  const miniTogether = useMemo<MiniTogetherNow | null>(() => (copies.active && user ? { me: user.uid, people: JSON.parse(playing), shared: !copies.own } : null), [!!copies.active, user, playing, copies.own]); // eslint-disable-line react-hooks/exhaustive-deps
  const forTwo = useMemo(() => !!draft?.content && playsForTwo(draft.content), [draft?.content]);
  const playWith = usePlayWith({ classId, taskId: copies.main?.id ?? '', copies, me: user?.uid ?? '', on: teachingHere && !isFile && forTwo && item?.type !== 'exam' && !task?.exam, lead: mineLive, size: c?.learnerCount ?? classmates.length, say: setPlaysSince, open: copies.open });
  useMiniBoards({ classId, content: draft?.content, version: task?.id ?? '', copies, on: teachingHere && !isFile && mineLive });
  const finals = useMiniFinals({ classId, content: draft?.content, copies, on: teachingHere && !isFile && item?.type !== 'exam' && !task?.exam, lead: mineLive, inLesson: inLesson.map((p) => p.id) });
  const avatarOf = (learnerId: string) => classAvatars.byLearner[learnerId];
  const openCopy = async (id: string) => {
    nb.close();
    const copy = copies.copies?.list.find((x) => x.id === id);
    if (!copy || !task) return;
    // A copy opens on a version its people have.
    if (!copy.versions.includes(task.id)) await select(copy.versions[0]);
    copies.open(id);
  };
  const taskHasWay = item?.type === 'lesson' && !task?.exam && canTeachLive(modeOfItem(item));
  const changeWay = (to: Interaction) => void setTaskWay(classId, itemId, fam, to, { file: isFile, sets: groupSets, learners: classmates.map((m) => m.id), here: hereIds, liveSet: live?.groupSetId }).catch(() => tell('We couldn’t save your changes. Check your connection and try again.'));
  // Nobody has chosen the Interaction: it is chosen for the teacher, from the task's words (lib/chooseInteraction.ts).
  useChooseInteraction({ classId, itemId, file: isFile, on: taskHasWay && canEdit && !viewer && !session && loadedTaskScope === `${classId}:${itemId}`, teaching: teachingHere, mine: mineLive, tasks, task,
    now: task && task.kind !== 'section' && draft && editorKey.startsWith(task.id + ':') ? draft : null, names: classmates.map((m) => m.name), sets: groupSets, learners: classmates.map((m) => m.id), here: hereIds, liveSet: live?.groupSetId });
  const company = useLiveGroups({ classId, itemId, on: mineLive && !isFile && taskHasWay && !live?.groupsOn, tasks, task, sets: groupSets, liveSet: live?.groupSetId, here: hereIds, copies: copies.data, uidOf: (id) => online.find((p) => p.learnerId === id)?.id });
  const called = (id: string) => calledName(classmates.find((m) => m.id === id)?.name ?? '', classmates.map((m) => m.name));
  // Who plays a pack of cards is the task's Interaction: chosen under Teach live, not in its settings (lib/followWay.ts).
  const pickMain = task ? fam[0] ?? task : undefined;
  const pickWayNow: Interaction | undefined = way ?? (pickMain ? interactionOf(pickMain) : undefined);
  const wayGroups = task ? groupsFor({ task, tasks, sets: groupSets, liveSet: live?.groupSetId })?.id : undefined;
  const inTeams = useInTeams(task?.id); // the menu of who works together does nothing then
  useEffect(() => { setTaskHasWay(taskHasWay); return () => setTaskHasWay(false); }, [taskHasWay]);
  // Its drawing boards and shared documents are for the same people as the task, in every version, whichever
  // menu the way was chosen in. Nothing is written until the teacher has chosen a way.
  useEffect(() => {
    if (!taskHasWay || !canEdit || viewer || !pickMain?.interaction || !task || !draft) return;
    const to = interactionOf(pickMain), next = followWay(draft.content, to, wayGroups);
    if (next !== draft.content) { change({ content: next }); setEditorKey(task.id + ':' + Date.now() + ':way'); }
    void Promise.all([
      // A version kept private has its words elsewhere: it catches up when the teacher opens it.
      ...fam.filter((f) => f.id !== task.id && f.content && !f.restricted).map((f) => { const c = followWay(f.content!, to, wayGroups); return c === f.content ? undefined : setTaskFlags(classId, itemId, f.id, { content: c }); }),
      // Who may open each document (functions/collab/access.js) goes by the class's list of them.
      ...(isFile ? [] : spacesIn(next).filter((n) => n.type === 'collab' && n.attrs?.docKey).map((n) => setDoc(doc(db, 'classes', classId, 'collabs', String(n.attrs!.docKey)), { scope: n.attrs!.scope, groupSet: n.attrs!.groupSet || '' }, { merge: true }))),
    ]).catch(() => tell('We couldn’t save your changes. Check your connection and try again.'));
  }, [taskHasWay, pickMain?.interaction, wayGroups, task?.id, fam.length, !!draft, canEdit, viewer]); // eslint-disable-line react-hooks/exhaustive-deps
  const clearCopyNow = async () => {
    if (!copies.active || !copies.main) return;
    const name = copies.active.id === CLASS_COPY ? 'the class’s' : `${copies.active.name}’s`;
    if (!(await ask(`Clear ${name} answers to this task? Everything written in this copy will be deleted. You can’t undo this.`, { ok: 'Clear the answers' }))) return;
    await clearCopy(classId, copies.main.id, copies.active.id).catch(() => tell('We couldn’t clear the answers. Check your connection and try again.'));
  };
  useEffect(() => { if (!teachingHere) dock(); }, [teachingHere, dock]);
  // The separate window's own title says what it shows, for the taskbar and window switcher.
  useEffect(() => { if (popout) popout.window.document.title = `${callDocked ? 'Call and live answers' : 'Live answers'} · ${task?.title || 'Task'} · ELT Suite`; }, [popout, task?.title, callOpen?.url]);
  const [fullscreen, setFullscreen] = useState(false);
  const presentRef = useRef(present);
  presentRef.current = present;
  useEffect(() => {
    const on = () => {
      setFullscreen(!!document.fullscreenElement);
      // leaving full screen (Esc) leaves the full-screen teaching view too
      if (!document.fullscreenElement && presentRef.current) setPresent(false);
    };
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);
  useEffect(() => {
    if (!present && !projectQr && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [present, projectQr]);
  // Teacher notes for the selected task (only the teacher can read them).
  const [notes, setNotes] = useState('');
  const [notesDoc, setNotesDoc] = useState<JSONContent | null>(null);
  const [notesFor, setNotesFor] = useState('');
  const [notesEditing, setNotesEditing] = useState(false);
  const ordinaryNotes = usePresenterNotes();
  // While a communicative activity runs in Teach live its notes start folded, so the activity has the height.
  // The teacher can open them; their choice for ordinary tasks is kept apart.
  const activityNotes = usePresenterNotes('ll.notesPane.activity', 150, false);
  // While teaching, the notes are open or folded for the whole lesson, so the buttons above them stay in one place from task to task.
  const runsActivity = useMemo(() => teachingHere && tasks.some((t) => JSON.stringify(t.content ?? '').includes('"communicativeActivity"')), [teachingHere, tasks]);
  const teachIds = teachingHere && !viewer ? tasks.filter((t) => t.kind !== 'section').map((t) => t.id) : NO_IDS, { notes: lessonNotes } = useTaskNotes(classId, itemId, teachIds, teachIds.length > 0);
  const noNotes = !teachIds.every((id) => lessonNotes[id]) ? null : !teachIds.some((id) => (id === task?.id && notesFor === id ? notes : lessonNotes[id].text).trim());
  const notesPane = useFoldEmpty(runsActivity ? activityNotes : ordinaryNotes, noNotes, teachingHere ? itemId : '');
  const notesTimer = useRef<number>();
  // A note typed just before moving to another task (or leaving) is saved then, not dropped.
  const notesPending = useRef<(() => void) | null>(null);
  const flushNotes = () => {
    window.clearTimeout(notesTimer.current);
    const f = notesPending.current;
    notesPending.current = null;
    f?.();
  };
  useEffect(() => () => flushNotes(), [task?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setNotes('');
    setNotesDoc(null);
    setNotesFor('');
    setNotesEditing(false);
    const id = task?.id;
    if (id)
      loadNoteDoc(classId, itemId, id)
        .then((n) => (setNotes(n.text), setNotesDoc(n.doc), setNotesFor(id)))
        .catch(() => setNotesFor(id));
    // Read again on leaving the lesson plan, where the same notes may have changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id, planOpen]);
  const changeNotes = (doc: JSONContent, text: string) => {
    setNotes(text);
    setNotesDoc(doc);
    window.clearTimeout(notesTimer.current);
    const id = task?.id;
    notesPending.current = id ? () => void saveNotes(classId, itemId, id, text, doc).then(worked, () => {}) : null;
    notesTimer.current = window.setTimeout(flushNotes, 700);
  };
  const notesEditor = (cls: string, placeholder: string, writeNow = false) =>
    task && notesFor === task.id ? <NotesEditor key={task.id} className={cls} doc={notesDoc} text={notes} onChange={changeNotes} placeholder={placeholder} writeNow={writeNow} /> : <span className="hint">Loading…</span>;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape leaves As a learner, also from an answer box, unless it is closing something on top.
      if (e.key === 'Escape' && preview && !viewer && !phone && !e.defaultPrevented && !document.querySelector('.wn-back:not(.wn-hidden), [role=menu], [role=listbox], [role=dialog]')) { e.preventDefault(); void changeMode('edit'); return; }
      if (e.defaultPrevented || typingIn(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') return (present && changeMode('teach'), setInkMode('off'));
      if (!teachingHere || nb.open || covered()) return; // the task's own keys wait while the notebook is open
      if (pressed(e, 'fullScreen') && !editWhileTeaching) return (e.preventDefault(), changeMode(present ? 'teach' : 'present'));
      const list = tasks.filter((x) => x.kind !== 'section');
      const i = list.findIndex((x) => x.id === selected);
      // Nothing here shows the class more by one plain key: the next answer is Shift+R, and the rest are buttons.
      if (pressed(e, 'next')) { if (i < list.length - 1) select(list[i + 1].id, true); }
      else if (pressed(e, 'previous')) { if (i > 0) select(list[i - 1].id, true); }
      else if (pressed(e, 'nextAnswer')) { if (!e.repeat && revealN >= 0 && revealN < qCount) revealNext(); }
      else if (pressed(e, 'hideAnswers')) { if (task) hideAnswers(); }
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The mode menu at the top right.
  // A phone shows the learner view instead of the editor.
  // A window made wide again goes back to editing, unless the teacher chose As a learner themselves.
  const phoneView = useRef(false);
  useEffect(() => {
    if (pen) return; // written on this phone: its own Done puts it back
    if (phone && !preview && !(teachingHere && !editWhileTeaching)) (phoneView.current = true, setEditWhileTeaching(false), setPreview(true));
    // Opening a lesson that is on now goes back to teaching, once the class says so. As a learner, chosen while teaching, stays.
    if (phone && teachingHere && preview && phoneView.current && !viewer) { phoneView.current = false; setPreview(false); return; }
    if (!phone && phoneView.current) { phoneView.current = false; if (!viewer) setPreview(false); }
  }, [phone, preview, teachingHere, editWhileTeaching, viewer, pen]);
  const mayWrite = phone && canEdit && !viewer && (isFile || c?.status === 'active');
  /** Edit: the writing starts where they are reading, and with the press itself, or the phone keeps its keyboard down. */
  const takePen = (at = 0) => {
    if (!mayWrite) return;
    const page = document.querySelector<HTMLElement>('.lesson-editor-shell .center-col'), from = scrollerOf(page).scrollTop;
    flushSync(() => { setPen(true); setFix(null); setPreview(false); setPlanOpen(false); setPresent(false); setPhoneOpen(''); if (teachingHere) setEditWhileTeaching(true); });
    scrollerOf(document.querySelector<HTMLElement>('.lesson-editor-shell .center-col')).scrollTop = from;
    if (nameTask.current || goPlace.current || paperView) return; // that has the cursor
    const dom = frameInner.current?.querySelector<HTMLElement & { editor?: Editor }>('.lesson-task-surface__editor .ProseMirror[contenteditable="true"]'), ed = dom?.editor;
    if (!dom || !ed) return;
    // The end of the line of words nearest to where they are reading. What an element keeps out of sight isn't a line.
    let spot = -1, near = Infinity; const y = at || window.innerHeight * .3;
    ed.state.doc.descendants((n, pos) => {
      if (!n.isTextblock) return;
      const el = ed.view.nodeDOM(pos), b = el instanceof HTMLElement && el.isContentEditable ? el.getBoundingClientRect() : null, far = b && b.height ? Math.max(b.top - y, y - b.bottom, 0) : Infinity;
      if (far < near) { near = far; spot = pos + 1 + n.content.size; }
      return false;
    });
    if (spot < 0) return;
    ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, spot)));
    ed.view.focus();
    // The editor is new, and a browser types nothing at the cursor it was given while it was being made: it is put there once more.
    requestAnimationFrame(() => { if (ed.isDestroyed || !ed.view.hasFocus()) return; getSelection()?.removeAllRanges(); ed.view.focus(); });
  };
  const putPen = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); void flush(true); setPen(false); setPhoneOpen(''); setOpenTaskInsert(null); setSheet(false); if (teachingHere) setEditWhileTeaching(false); else setPreview(true); };
  useBackCloses(writing, putPen);
  const onPaper = writing && sheet, leavePaper = () => setSheet(false);
  useBackCloses(onPaper, leavePaper);
  useEffect(() => { setPen(false); setPhoneOpen(''); }, [classId, itemId]);
  // A lesson with printouts opens on paper on a computer. A phone opens it to be written, and Paper view is asked for.
  useEffect(() => { if (!writing) return; setSheetState(false); document.documentElement.setAttribute('data-lop-pen', ''); return () => document.documentElement.removeAttribute('data-lop-pen'); }, [writing, lessonMode]);
  const mode: Mode = preview ? 'preview' : teachingHere && !editWhileTeaching ? (present ? 'present' : 'teach') : 'edit';
  // The lesson plan takes the task's place while it is open; anything that changes what you are doing closes it.
  const planOffered = !!item && item.type === 'lesson' && !session && !teachingHere;
  const lessonTime = useLessonTime(classId, itemId, tasks, planOffered && canEdit && !viewer && (phone || mode === 'edit'));
  const quickNotes = useQuickNotes({ classId, itemId, uid: user?.uid, on: !!item && !isFile && !session && !viewer && !sharingScreen && (phone || mode === 'edit') && !teachingHere });
  const [noteOpen, setNoteOpen] = useState(false), noteDraft = useRef('');
  const planShown = planOpen && planOffered && !boardView && !nb.open && (mode === 'edit' || phone || viewer);
  const showPlan = (on: boolean) => {
    if (!on) return setPlanOpen(false);
    void flush().then((ok) => {
      if (ok === false) return;
      flushNotes(); // the plan shows the same notes, and saves them itself
      nb.close();
      if (boardView) showBoard(false);
      if (mode === 'preview' && !phone && !viewer) setPreview(false);
      setPlanOpen(true);
    });
  };
  useEffect(() => { if (planOpen && !planShown) setPlanOpen(false); }, [planOpen, planShown]);
  // On a phone the plan is over the lesson: Back and the arrow close it first.
  const planOver = phone && planShown;
  useBackCloses(planOver, () => showPlan(false));
  useBackCloses(phone && !teachingHere && nb.open, () => nb.close());
  // Face-to-face lessons have no As a learner view: switching mode leaves it. Someone who can only look has no other view.
  useEffect(() => { if (preview && !viewer && !canTryAsLearner(lessonMode)) setPreview(false); }, [preview, lessonMode, viewer]); // eslint-disable-line react-hooks/exhaustive-deps
  // Chats stay out of the way while you teach or present.
  useHideMessages(mode === 'teach' || mode === 'present');
  // A recording goes on while the teacher moves to another task, where there is a foot to stop it from.
  useLessonSounds(itemId, mode === 'edit' || phone ? [] : tasks.map((t) => t.id));
  // A blank lesson or self-practice opens with task 1 ready to type in. Its id is fixed, so two teachers opening it at once make one task.
  const startMade = useRef('');
  useEffect(() => {
    const scope = `${classId}:${itemId}`;
    if (viewer || mode !== 'edit' || !item || item.id !== itemId || !opensReady(item) || loadedTaskScope !== scope || keptTasks.length || steps.length || startMade.current === scope) return;
    startMade.current = scope;
    addTask(classId, itemId, 0, 'task', { title: '', instructions: '', content: { type: 'doc', content: [{ type: 'paragraph' }] } }, { id: 'start', starter: true })
      .then(id => setSelected(id))
      .catch(() => { startMade.current = ''; });
  }, [viewer, mode, item, itemId, classId, loadedTaskScope, keptTasks.length, steps.length]);
  // One press starts the lesson with the class's usual settings. The only thing asked first: whether to
  // take the class from a colleague who is teaching it now.
  // Online, the video starts with the lesson: the teacher sees themselves first, and one press starts both. Not when
  // the class meets in a room or in another tool now, and not when they are in the class's video already.
  async function startTeaching(noVideo = false) {
    if (teachingHere || item?.type !== 'lesson') return true;
    if (teachNeedsRoom()) return false;
    if (isLive(live) && live?.teacherUid && live.teacherUid !== user?.uid
      && !(await ask(`${live.teacherName || 'A colleague'} is teaching this class now. Start this lesson instead? Learners will follow you here, and the other lesson will end.`, { ok: 'Start teaching' }))) return false;
    const now = occurrences(sessions ?? [], Date.now() - 6 * 3600e3, Date.now() + 3600e3).find((o) => isNow(o, 20) && (isSeries(o.s) || !o.s.itemId || o.s.itemId === itemId));
    const room = !noVideo && !viewer && videoHere && !!c?.video?.url && !item.schedule?.url && !(now && (!now.s.online || external(now.s)));
    const here = callOpen?.classId === classId, there = callElsewhere()?.classId === classId;
    let video = here;
    if (room && !here && noVideoUntil(c)) showToast(`The lesson is on without video. ${VIDEO_USED}. ${startsAgain(noVideoUntil(c)!)}.`);
    else if (room && !here && c.video?.paused) showToast('The lesson is on without video. Your organisation has used its call minutes for this month.');
    else if (room && !here) {
      if (there) await joinClassVideo(c, true);
      const how = there ? 'video' : await previewTeaching(c);
      if (!how) return false;
      video = how === 'video';
    }
    try {
      await toggleTeaching(video);
    } catch (e) {
      console.error(e);
      if (video && !here) leaveCall();
      setCopyMsg('We couldn’t start the lesson. Check your connection and try again.');
      return false;
    }
    return true;
  }
  useEffect(() => () => askToJoin(null), [itemId]); // the preview goes with the lesson it is for
  // The button in the bar asks first when learners are here, or when a colleague is the one teaching.
  async function askEnd() {
    if (session) return endSession();
    const others = live?.teacherUid && live.teacherUid !== user?.uid ? live.teacherName : '';
    const n = inLesson.length;
    if ((n || others) && !(await ask(`End ${others ? `${others}’s live lesson` : 'the lesson'}? ${n ? `${n} ${n === 1 ? 'learner is' : 'learners are'} here. ` : ''}${!live?.stay && (live?.video || callOpen?.classId === classId) ? 'The video ends for everyone too. ' : live?.stay ? 'The call goes on. ' : ''}Learners’ screens stop following yours and the live tools close. You get everything they’ve answered.`, { ok: 'End the lesson' }))) return;
    await endTeaching();
  }
  const [ending, setEnding] = useState(false);
  async function endSession() {
    if (!session || ending) return;
    const n = inLesson.length;
    if (!(await ask(session.call ? `Stop teaching “${session.title}”? Everyone goes back to the call, and the call goes on. ${n ? 'Learners can’t answer any more. ' : ''}${c?.teacherId === user?.uid && session.fileId ? 'You can see their names and answers in Teaching history for 30 days.' : ''}` : `End the lesson? ${n ? `${n} ${n === 1 ? 'learner is' : 'learners are'} here. ` : ''}The code stops working and learners can’t answer any more. You can see their names and answers in Teaching history for 30 days.`, { ok: session.call ? 'Stop teaching' : 'End the lesson' }))) return;
    setPresent(false);
    setEnding(true);
    try {
      if (!(await flush())) throw new Error('We couldn’t save your last change. Check your connection and try again.');
      if (teachingHere) await toggleTeaching();
      const done = await lessonSessionApi<{ fileId: string; learners: number; changed: number }>('end', { classId });
      if (done.changed && await ask(`You changed ${done.changed === 1 ? 'a task' : `${done.changed} tasks`} while teaching. Keep these changes in your lesson? You can go back to the earlier version in Version history.`, { ok: 'Keep these changes', cancel: 'Leave my lesson as it was' }))
        await lessonSessionApi('keep', { classId }).catch((e) => tell(`${saidOr(e, 'Check your connection and try again.')} Your lesson hasn’t changed.`));
      if (session.call && !(done.learners && done.fileId && c?.teacherId === user?.uid)) return navigate('/', { replace: true });
      navigate(done.learners ? `/lesson-file/${encodeURIComponent(done.fileId)}/history?lesson=${encodeURIComponent(classId)}` : `/doc/${encodeURIComponent(done.fileId)}`, { replace: true });
    } catch (e) {
      setEnding(false);
      void tell(`We couldn’t end the lesson. ${saidOr(e, 'Check your connection and try again.')} Learners’ answers are safe.`);
    }
  }
  // Opened again after it ended: its answers are in Teaching history.
  useEffect(() => {
    if (!session?.endedAt || ending) return;
    // In a call something else may be on instead, and the call takes its teachers there. Nothing else on: Home.
    if (session.call) { const t = window.setTimeout(() => navigate('/', { replace: true }), 1500); return () => window.clearTimeout(t); }
    navigate(`/lesson-file/${encodeURIComponent(session.fileId)}/history?lesson=${encodeURIComponent(classId)}`, { replace: true });
  }, [!!session?.endedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  const recapHere = !isFile && !session && item?.type === 'lesson' && !!c && hasReports(lessonMode);
  async function endTeaching() {
    setPresent(false);
    if (teachingHere) notice(['lesson-ended'], { cls: classId, item: itemId });
    if (!teachingHere) return;
    const opened = live?.opened ?? null;
    await toggleTeaching();
    // It was hidden or locked before: learners may still be finishing, so the teacher says when it closes again.
    const close = opened && !item?.hidden && !item?.locked ? { act: opened.hidden ? 'Hide the lesson again' : 'Lock the lesson again', run: () => void closeAgain(opened) } : undefined;
    // What was done is fresh now: the recap is one press away.
    if (recapHere) showDone('The lesson is over.', 'Open the lesson recap', () => setRecapOpen(true), close);
    else if (close) showDone('The lesson is over.', close.act, close.run);
  }
  async function closeAgain(opened: Opened) {
    if (!item || !(await mayClose(classId, [item], opened.hidden ? 'Hide' : 'Lock'))) return;
    await updateItem(classId, itemId, opened).then(() => showToast(`“${item.title}” is ${opened.hidden ? 'hidden from learners' : 'locked'} again.`),
      () => setCopyMsg(`We couldn’t ${opened.hidden ? 'hide' : 'lock'} the lesson. Check your connection and try again.`));
  }
  const notSavedYet = () => setCopyMsg('We couldn’t save your last change, so we can’t start yet. Check your connection and try again. Your work is still here.');
  // Printing, the notebook and the like start from what is saved. A wait that shows says so, and one that can't end says why.
  const whenSaved = async (run: () => void) => {
    const wait = window.setTimeout(() => showToast('One moment…'), 600), ok = await flush();
    window.clearTimeout(wait);
    if (ok) run(); else notSavedYet();
  };
  async function changeMode(m: Mode) {
    if (viewer && m === 'edit') return; // they look at the lesson as learners see it
    // Full screen while teaching fills the whole screen, like F11. It must be asked for straight away, inside the click.
    if (m === 'present' && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    // Words still being typed in a field of their own (a square of a board, a title) are kept when the field is left, and a
    // button in the pane or a shortcut doesn't leave it: leave it here, before the lesson is saved and the editor goes.
    if (m !== 'edit' && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    // Learners read what is saved, so teaching waits for it. As a learner and Edit show what is on this screen.
    if (m === 'edit' || m === 'preview') void flush(true);
    else if (!(await flush())) return notSavedYet();
    if (m === 'edit' && phone) return takePen();
    if (m === 'preview' && writing) return putPen();
    if (m === 'edit') {
      setPreview(false);
      setPresent(false);
      if (teachingHere) setEditWhileTeaching(true); // keep the class live while you fix something
    } else if (m === 'preview') {
      setPresent(false);
      setPreview(true);
    } else {
      if (!(await startTeaching())) return void (m === 'present' && document.fullscreenElement && document.exitFullscreen().catch(() => {}));
      setPreview(false);
      setEditWhileTeaching(false);
      setPresent(m === 'present');
    }
  }
  // Chosen from inside the class's call: the call was there before the lesson, and goes on after it.
  const staying = useRef(false);
  useEffect(() => {
    const stop = (e: Event) => { if (!teachingHere) return; e.preventDefault(); void askEnd(); };
    window.addEventListener('call-lesson-stop', stop);
    return () => window.removeEventListener('call-lesson-stop', stop);
  });
  async function toggleTeaching(video = false) {
    if (!teachingHere && (!canTeachLive(lessonMode) || onPhone())) return; // never from a phone; a lesson with printouts is never live
    // Always come back to the read-only teaching view, not an editing or preview state left over.
    if (!(await flush())) return;
    setEditWhileTeaching(false);
    setPreview(false);
    setBoardView(false);
    // A Flashcards race ends with the lesson, so phones go back to it.
    // The video ends with the lesson for everyone (Calls in components/Rooms sees it end), groups in their own
    // rooms too, and the rooms are given back.
    if (teachingHere) { await setLive(classId, { teaching: false, sync: false, board: null, notebook: null, groupsOn: null, compare: null, video: null }); if (live?.groupsOn) await endGroups(classId, groupRooms).catch((e) => console.error(e)); void clearReady(classId).catch(() => {}); setCallStage('task'); void endRace(classId).catch(() => {}); }
    else {
      settled.current = true;
      const opened = isFile || session ? null : toOpen(item);
      await setLive(classId, {
        opened,
        stay: staying.current || null,
        sync: startsFollowing(live),
        before: keptBefore(live),
        groupsOn: null, compare: null, show: null, mics: null, notebook: null, taskTimer: null,
        teaching: true, video, // learners are told once: the lesson, with its video if the teacher is in it
        chat: videoHere && !isFile ? await chatForLesson(c) : null,
        itemId,
        taskId: selected,
        teacherName: firstSaid(user?.displayName),
        teacherUid: user?.uid ?? '',
      });
      if (opened) showToast(opened.hidden ? 'This lesson was hidden. Your learners can see it now.' : 'This lesson was locked. Your learners can open it now.', true);
    }
  }

  // Load the selected task (with its answer key) into the editor once per selection.
  const [taskErr, setTaskErr] = useState('');
  const [taskTry, setTaskTry] = useState(0);
  // The task being opened: the editor shows a loading veil until its content is in. A task whose
  // answer key this tab has already read (see prefetchKeys) opens before the screen is painted, with no
  // veil; its key is read again behind it and replaces the copy only if it changed and nothing was typed.
  const [opening, setOpening] = useState('');
  // A task open in the editor stays open when its words move apart (versions given to partners, or only some
  // learners see it): the task's own copy is empty for a moment, but the draft on screen is the same words.
  const openedTask = useRef('');
  const contentHere = !!task && (!task.restricted || task.content !== null);
  if (contentHere && task) openedTask.current = task.id;
  const contentIn = contentHere || (!!task && openedTask.current === task.id);
  useLayoutEffect(() => {
    setTaskErr('');
    if (!task) {
      setDraft(null);
      return;
    }
    if (task.restricted && task.content === null) return setDraft(null);
    let cancelled = false;
    const open = (key: AnswerKey) => {
      const content = mergeKey(task.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }, key);
      if(hasUnresolvedActivities(content)) throw new Error('We couldn’t load the activity cards. Open the task again. Your saved cards haven’t changed.');
      const fromServer = { title: task.title, instructions: task.instructions ?? '', instrDoc: task.instrDoc ?? null, content };
      // It was here a moment ago, and what was written in it is on its way or isn't in the list yet: it opens as it was left.
      const left = lastHere.current.get(task.id), knew = known.current.get(task.id);
      if (left && knew && (unsaved(task.id) || (task.save !== knew.save && olderSaves.current.get(task.id)?.has(task.save)))) {
        seenSave.current.set(task.id, { save: knew.save, at: 0 });
        setDraft(left);
        setEditorKey(task.id + ':' + Date.now());
        return;
      }
      let recovered: Draft | null = null, from: Words | null = null;
      try {
        const stored = localStorage.getItem(draftStorageKey(task.id));
        if (stored) {
          const value = JSON.parse(stored) as Draft;
          if (value && typeof value.title === 'string' && typeof value.instructions === 'string' && value.content?.type === 'doc') recovered = value;
          from = JSON.parse(localStorage.getItem(draftStorageKey(task.id) + ':from') ?? 'null') as Words | null;
        }
      } catch { /* Keep the server version if local storage is unavailable. */ }
      const read = knownFrom(task, task.content, key, fromServer);
      seenSave.current.set(task.id, { save: task.save, at: task.updatedAt?.toMillis?.() ?? 0 });
      // Words kept from before are a change to the task as it was then, not as a colleague may have made it since.
      known.current.set(task.id, recovered && from?.content ? { words: from, first: from, print: '' } : read);
      const next = recovered ?? fromServer;
      setDraft(next);
      if (recovered) {
        // Written before the page was closed and not kept then: it goes in now, beside anything a colleague has changed since.
        // Without the task as it was then, that can't be told apart, so the teacher is asked to save it.
        pending.current.set(task.id, recovered);
        failed.current.add(task.id);
        lastHere.current.set(task.id, recovered);
        onlyWords.current.set(task.id, isReworded(task.id));
        setStatus('error');
        if (from?.content) { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush(true), 1500); }
      } else showStatus();
      setEditorKey(task.id + ':' + Date.now());
    };
    const cached = cachedKey(classId, itemId, task.id);
    let shown = false;
    if (cached) {
      try { open(cached); shown = true; setOpening(''); } catch { /* Read it again below. */ }
    }
    if (!shown && draftRef.current) setOpening(task.id);
    setPreviewResponses({});
    setPreviewChecked(false);
    // The answers of a task on its way to being kept (a copy, a new version) are read once they are there.
    (making.current.get(task.id) ?? Promise.resolve()).catch(() => {}).then(() => loadKey(classId, itemId, task.id)).then((key: AnswerKey) => {
      if (cancelled) return;
      setOpening('');
      // Already open with the same key, or the teacher has started typing: keep what is on screen.
      if (shown && (printOf(key) === printOf(cached) || unsaved(task.id))) return;
      open(key);
    }, (e) => {
      if (cancelled || shown) return;
      console.error(e);
      setOpening('');
      setTaskErr((e as { code?: string }).code === 'permission-denied' ? tr('We couldn’t open this task. If you’re viewing it as a learner in another tab, close that tab and try again.') : 'We couldn’t open this task. Check your connection and try again.');
    });
    return () => {
      cancelled = true;
    };
    // Only when the selection changes, not on every remote update of the same task.
    // (A task whose content is kept apart waits until that content has arrived.)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, contentIn, taskTry]);

  // Once the open task is in, read the other tasks' keys quietly, so clicking one shows it at once.
  const taskIds = tasks.filter((t) => t.kind !== 'section' && !(t.restricted && t.content === null)).map((t) => t.id).join(' ');
  useEffect(() => {
    if (!taskIds || !draft) return;
    let stop = false;
    const t = window.setTimeout(() => void prefetchKeys(classId, itemId, taskIds.split(' ').filter((id) => !making.current.has(id)), () => stop), 600);
    return () => { stop = true; window.clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, itemId, taskIds, !!draft]);

  // A newly opened task settles in: a short fade from 0.6 and a 4 px rise. Not on the first task, and
  // not for anyone who has asked for less motion, or on the class's screen.
  const frameInner = useRef<HTMLDivElement>(null);
  const shownTask = useRef('');
  useLayoutEffect(() => {
    const id = editorKey.split(':')[0];
    if (!id || id === shownTask.current) return;
    const first = !shownTask.current;
    shownTask.current = id;
    if (first || lessMotion(frameInner.current)) return;
    frameInner.current?.animate?.([{ opacity: 0.6, translate: '0 4px' }, { opacity: 1, translate: '0 0' }], { duration: T.show, easing: E.out });
  }, [editorKey]);

  const lastVersion = useRef<Record<string, number>>({});
  // Another teacher can be changing the same task (saveTogether.ts): what this page last read or saved of each.
  const known = useRef(new Map<string, Known>());
  const undecided = useRef(new Set<string>()); // tasks with two ways of having one part, closed without choosing
  const lastEditor = useRef<TaskEditorApi['editor'] | null>(null); // for how the editor writes a task, also between two tasks
  const editingNow = useEditingNow(classId, itemId, task?.id, user && !viewer ? { uid: user.uid, name: user.displayName || 'Another teacher', avatar: profile?.avatar } : null);
  const seenSave = useRef(new Map<string, { save?: string; at: number }>()); // the last save of each that is on this page
  const openId = useRef('');
  openId.current = task && draft && editorKey.startsWith(task.id + ':') ? task.id : '';
  const others = useRef(editingNow.others);
  others.current = editingNow.others;
  const toldOf = useRef(''), fromKept = useRef<Words | null>(null);
  const openEditor = () => { const e = taskApiRef.current?.editor; return e && !e.isDestroyed ? (lastEditor.current = e) : null; };
  const asWritten = () => asEditorWrites(openEditor() ?? lastEditor.current);
  /** The open task as it is now with a colleague's changes in it. `sent`: how it was here when they were put together. */
  const showTogether = (taskId: string, words: Words, sent: Words) => {
    const p = pending.current.get(taskId), here = openId.current === taskId;
    const now: Words | null = here ? draftRef.current : { ...sent, ...p };
    if (!now) return;
    const editor = here ? openEditor() : null, norm = asWritten();
    const next: Words = { ...(printOf(now) === printOf(sent) ? words : mergeTask(sent, now, words, norm).mine) };
    if (editor && printOf(norm(next.content)) !== printOf(norm(now.content))) next.content = bringIn(editor, next.content);
    if (here) setDraft(next);
    lastHere.current.set(taskId, next);
    if (p) for (const k of Object.keys(p) as (keyof Draft)[]) Object.assign(p, { [k]: next[k] });
  };
  // Answer key boxes on a PDF, saved before they were kept from learners' browsers: they move once a teacher opens the lesson.
  const boxesMoved = useRef(new Set<string>());
  useEffect(() => {
    if (isFile || viewer || !canEdit) return;
    for (const t of tasks) if (!boxesMoved.current.has(t.id) && showsTeachersBox(t.content)) {
      boxesMoved.current.add(t.id);
      keepBoxesApart(classId, itemId, t.id).catch(() => boxesMoved.current.delete(t.id));
    }
  }, [tasks, isFile, viewer, canEdit, classId, itemId]);
  // A colleague has saved this task: it is here too, a moment later. What both changed waits for this page's own save.
  const savedAt = task?.updatedAt?.toMillis?.() ?? 0;
  useEffect(() => {
    if (!task || viewer || !openId.current) return;
    const id = task.id, seen = seenSave.current.get(id), now = { save: task.save, at: savedAt };
    if (seen && seen.save === now.save && seen.at === now.at) return;
    if (task.save && known.current.get(id)?.save === task.save && seen?.save !== task.save) return void seenSave.current.set(id, now); // this page's own
    const t = window.setTimeout(async () => {
      if (unsaved(id) || undecided.current.has(id)) return;
      const sent = draftRef.current, before = known.current.get(id);
      if (!sent || !before || openId.current !== id) return;
      const got = await whatIsNew(classId, itemId, id, before, sent, asWritten()).catch(() => null);
      if (!got || got.merged.clash.length || openId.current !== id || unsaved(id) || known.current.get(id) !== before) return;
      known.current.set(id, got.known);
      seenSave.current.set(id, now);
      showTogether(id, got.merged.mine, sent);
      // An older page put back the task as it had opened it: what was written here goes in again.
      const norm = asWritten(), all = (w: Words) => printOf([w.title, w.instructions, w.instrDoc ?? null, norm(w.content)]);
      if (all(got.merged.mine) !== all(got.known.words)) change(got.merged.mine);
    }, 1000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id, task?.save, savedAt, editorKey]);
  // AI changed the open task: the change goes into the editor as one step, so Undo takes it back and the typing before it is
  // still there to undo. True when it went in that way; otherwise the task is loaded again.
  const takeAiChange = async (id: string, edit: boolean): Promise<boolean> => {
    const editor = openEditor(), was = known.current.get(id), here = draftRef.current;
    const again = () => { setTaskTry((n) => n + 1); return false; };
    if (!editor || !was || !here || openId.current !== id || unsaved(id)) return again();
    const noted = notesFor === id ? { text: notes, doc: notesDoc } : null;
    const [got, now] = await Promise.all([whatIsNew(classId, itemId, id, { ...was, first: was.words }, here, asEditorWrites(editor)), noted && loadNoteDoc(classId, itemId, id)]).catch(() => [null, null] as const);
    if (openId.current !== id || editor.isDestroyed) return false;
    if (!got || got.merged.clash.length || unsaved(id)) return again();
    known.current.set(id, { ...got.known, first: was.first });
    void loadKey(classId, itemId, id).catch(() => {}); // so that the task opens with its new answers next time
    const around = (w: Words): Around => ({ title: w.title, instructions: w.instructions, instrDoc: w.instrDoc ?? null });
    const notesToo = noted && now && printOf(noted) !== printOf(now);
    putAiChange(editor, got.merged.mine.content, { ...around(here), ...(notesToo ? { notes: noted } : {}) }, { ...around(got.merged.mine), ...(notesToo ? { notes: now } : {}) });
    if (edit) showUndo('We’ve changed your task.', () => { editor.chain().focus().undo().run(); }, true);
    return true;
  };
  // The name, the instruction and the notes go with that step, also when it is undone or done again.
  const takeAround = useRef<(a: Around) => void>(() => {});
  takeAround.current = ({ notes: n, ...words }) => {
    change(words);
    if (n) changeNotes(n.doc ?? textToDoc(n.text), n.text);
  };
  useEffect(() => {
    const editor = taskApi?.editor;
    if (!editor) return;
    const on = ({ transaction }: { transaction: Transaction }) => { const a = aroundOf(transaction); if (a) takeAround.current(a); };
    editor.on('transaction', on);
    return () => void editor.off('transaction', on);
  }, [taskApi]);
  const [versionsOpen, setVersionsOpen] = useState(false), [binOpen, setBinOpen] = useState(false);

  // A minigame's own link: a class's teachers, or the owner of a lesson file, can turn it on.
  const saveFirst = useRef(flush);
  saveFirst.current = flush;
  const linkTask = task?.id, linkUid = user && !viewer && (!file || file.owner === user.uid) ? user.uid : '';
  const gamesHere = useMemo(() => (linkTask && linkUid ? {
    uid: linkUid, save: async () => { if (!(await saveFirst.current())) throw new Error('This lesson isn’t saved yet.'); },
    place: (gameId: string) => (isFile ? { docId: itemId, taskId: linkTask, gameId } : { classId, itemId, taskId: linkTask, gameId }),
  } : undefined), [linkTask, linkUid, isFile, classId, itemId]);

  // What was written in other tasks before the page was closed, and not kept then, goes in too. Not while this teacher
  // has the lesson in another tab: it may be being written there now.
  const sentLeft = useRef('');
  useEffect(() => {
    const scope = `${classId}:${itemId}`;
    if (viewer || mode !== 'edit' || !editorKey || sentLeft.current === scope) return;
    const t = window.setTimeout(() => {
      sentLeft.current = scope;
      if (others.current.some((o) => o.you)) return;
      for (const x of keptTasks) {
        if (x.id === openId.current || known.current.has(x.id)) continue;
        try {
          const words = JSON.parse(localStorage.getItem(draftStorageKey(x.id)) ?? 'null') as Draft | null, from = JSON.parse(localStorage.getItem(draftStorageKey(x.id) + ':from') ?? 'null') as Words | null;
          if (typeof words?.title !== 'string' || words.content?.type !== 'doc' || !from?.content) continue;
          known.current.set(x.id, { words: from, first: from, print: '' });
          lastHere.current.set(x.id, words);
          pending.current.set(x.id, words);
          onlyWords.current.set(x.id, isReworded(x.id));
        } catch { /* It is there when the task is opened. */ }
      }
      void flush(true);
    }, 2500);
    return () => window.clearTimeout(t);
  }); // it waits for the page to be still
  const showStatus = () => setStatus(failed.current.size ? (navigator.onLine ? 'error' : 'waiting') : !pending.current.size && !sending.current.size ? 'saved' : navigator.onLine ? 'unsaved' : 'waiting');
  /** Saves everything written that isn't kept yet, task by task. `quietly`: by itself, so a task whose two ways the
   *  teacher left undecided isn't asked about again. True when all of it is in. */
  async function flush(quietly = false): Promise<boolean> {
    window.clearTimeout(timer.current);
    if (saveInFlight.current) {
      const ok = await saveInFlight.current;
      return ok && pending.current.size ? flush(quietly) : ok;
    }
    if (!pending.current.size) return true;
    if (!navigator.onLine) { setStatus('waiting'); return false; }
    const operation = (async () => {
      let ok = true;
      for (const id of [...pending.current.keys()]) if (!quietly || !undecided.current.has(id)) ok = (await saveOne(id)) && ok;
      return ok;
    })();
    saveInFlight.current = operation;
    const ok = await operation;
    saveInFlight.current = null;
    showStatus();
    return ok && pending.current.size && !quietly ? flush() : ok;
  }

  /** One task's changes. A task on its way already goes again after that, with what was written since. */
  async function saveOne(taskId: string): Promise<boolean> {
    if (sending.current.has(taskId)) return (await sending.current.get(taskId)!) && saveOne(taskId);
    if (!pending.current.has(taskId)) return true;
    const work = sendOne(taskId);
    sending.current.set(taskId, work);
    return work;
  }
  async function sendOne(taskId: string): Promise<boolean> {
    const patch = pending.current.get(taskId), words = !!onlyWords.current.get(taskId);
    if (!patch) return true;
    const backAgain = () => { onlyWords.current.set(taskId, words && (!pending.current.has(taskId) || !!onlyWords.current.get(taskId))); pending.current.set(taskId, { ...patch, ...pending.current.get(taskId) }); failed.current.add(taskId); };
    pending.current.delete(taskId);
    undecided.current.delete(taskId);
    // A task just added is kept first. If it couldn't be, there is nothing to save it in: whoever added it says so.
    try { await making.current.get(taskId); } catch { return !sending.current.delete(taskId) || true; }
    try {
      if (!(await saveWith({ taskId, patch, reworded: words }))) {
        undecided.current.add(taskId);
        backAgain();
        return false;
      }
      failed.current.delete(taskId);
      worked();
      if (!pending.current.has(taskId)) {
        try { localStorage.removeItem(draftStorageKey(taskId)); localStorage.removeItem(draftStorageKey(taskId) + ':from'); localStorage.removeItem(draftStorageKey(taskId) + ':reworded'); } catch { /* Firestore has the saved copy. */ }
      }
      // Keep a version at most every 3 minutes of editing.
      const d = known.current.get(taskId)?.words;
      if (d && Date.now() - (lastVersion.current[taskId] ?? 0) > 3 * 60 * 1000) {
        lastVersion.current[taskId] = Date.now();
        addVersion(classId, itemId, taskId, { title: d.title, instructions: d.instructions, instrDoc: d.instrDoc ?? null, content: d.content, by: user?.displayName || 'A teacher' }).catch(() => {});
      }
      return true;
    } catch (e) {
      console.error(e);
      backAgain();
      // The connection went for a moment: it goes in when it is back, without anybody asking.
      if (/(unavailable|deadline-exceeded|aborted)$/.test(String((e as { code?: string } | null)?.code ?? ''))) timer.current = window.setTimeout(() => void flush(true), 5000);
      return false;
    } finally { sending.current.delete(taskId); }
  }

  /** Saves one task's changes. False when a colleague changed the same part and the teacher hasn't chosen: both stay. */
  async function saveWith(p: { taskId: string; patch: Partial<Draft>; reworded?: boolean }): Promise<boolean> {
    const was = known.current.get(p.taskId);
    if (!was) throw new Error('This task isn’t open.');
    const norm = asWritten(), by = user?.displayName || 'A teacher';
    const sent: Words = { ...was.words, ...p.patch };
    let mine = sent, from = was;
    for (;;) {
      const done = await saveTogether(classId, itemId, p.taskId, mine, from, user?.uid ?? '', norm, !!p.reworded && from === was);
      if (!done.clash) {
        olderSaves.current.set(p.taskId, (olderSaves.current.get(p.taskId) ?? new Set()).add(was.save));
        known.current.set(p.taskId, done.known);
        if (done.keyChanged) listenForRemarks(classId, itemId, p.taskId);
        if (done.brought || mine !== sent) showTogether(p.taskId, done.known.words, sent);
        return true;
      }
      leaveUndo(); // “Your words are corrected.” isn't so yet, and it would lie over the question
      const { clash, theirs } = done, said = clashSaid(clash.clash[0]), more = clash.clash.length - 1;
      const uid = savedBy(theirs), there = others.current.find((o) => (uid ? o.uid === uid : !o.you));
      const you = uid ? uid === user?.uid : !there && others.current.some((o) => o.you);
      const who = there?.name ?? (uid && (c?.coTeachers?.[uid]?.name ?? c?.coverTeachers?.[uid]?.name)) ?? '';
      const which = openId.current === p.taskId ? 'this task' : `“${mine.title || 'Untitled task'}”`; // the teacher may be in another task by now
      const pick = await askChoice(`${you ? `You changed the same part of ${which} in another tab or on another device.` : `${who || 'Another teacher'} changed the same part of ${which}.`} Which version should stay?`, {
        list: you ? [`There: ${said.theirs}`, `Here: ${said.mine}`] : [`Theirs: ${said.theirs}`, `Yours: ${said.mine}`],
        after: `${more ? `There ${more === 1 ? 'is' : 'are'} ${more} more ${more === 1 ? 'difference' : 'differences'}, and your choice applies to them all. ` : ''}You can find the other version in Version history.`,
        ok: you ? 'Use this one' : 'Use mine', alt: you ? 'Keep the other one' : 'Keep theirs', cancel: '',
      });
      if (pick === 'cancel') return false;
      // The one that isn't chosen is kept first. Then it is the same save again, over what is there now.
      const other = pick === 'ok' ? theirs.words : mine;
      await addVersion(classId, itemId, p.taskId, { title: other.title, instructions: other.instructions, instrDoc: other.instrDoc ?? null, content: other.content, by: `${pick === 'ok' ? who || (you ? by : 'Another teacher') : by} (not chosen)` });
      mine = pick === 'ok' ? clash.mine : clash.theirs;
      from = theirs;
    }
  }

  function change(patch: Partial<Draft>, reworded = false) {
    // Selection changes before the next task's answer key finishes loading. Never
    // apply an event from the previous editor to the newly selected task.
    if (!task || !draft || !editorKey.startsWith(task.id + ':')) return;
    // From the words as they are now: one change can bring two (the content, and what is around it).
    const was = draftRef.current ?? draft;
    // An activity added to a task nobody has named gives it its name: “New task” would be read by learners, and print.
    const named = patch.content && patch.title === undefined ? titleFromActivity(was.title, was.content, patch.content) : undefined;
    if (named) patch = { ...patch, title: named };
    const next = { ...was, ...patch };
    const letters = patch.title === undefined && !('content' in patch && !sameParts(was.content, patch.content)) && !('instrDoc' in patch && !sameParts(was.instrDoc, patch.instrDoc)) && !was.instructions === !next.instructions;
    // A plain box, such as the title, has its own words from here, so it has them at once.
    const after = patch.title === undefined && ('content' in patch || 'instrDoc' in patch) && typing();
    (letters ? setDraftSoon : after ? setDraftNext : setDraft)(next);
    lastHere.current.set(task.id, next);
    if (pending.current.has(task.id)) reworded &&= !!onlyWords.current.get(task.id);
    onlyWords.current.set(task.id, reworded);
    pending.current.set(task.id, { ...pending.current.get(task.id), ...patch });
    try {
      localStorage.setItem(draftStorageKey(task.id), JSON.stringify(next));
      if (reworded) localStorage.setItem(draftStorageKey(task.id) + ':reworded', '1'); else localStorage.removeItem(draftStorageKey(task.id) + ':reworded');
      const from = known.current.get(task.id)?.words;
      if (from && fromKept.current !== from) { localStorage.setItem(draftStorageKey(task.id) + ':from', JSON.stringify(from)); fromKept.current = from; }
    } catch { /* In-memory draft remains. */ }
    editingNow.changing();
    const also = editingNow.others.map((o) => task.id + o.id).join(' ');
    if (also && toldOf.current !== also) { toldOf.current = also; showToast(`${editingSaid(editingNow.others)} too. Your changes are put together. If you both change the same part, you choose which one to keep.`); }
    window.clearTimeout(timer.current);
    // Said once the letter is there to see.
    if (letters || after) { if (status !== 'unsaved') afterDrawn(() => startTransition(showStatus)); } else showStatus();
    if (undecided.current.has(task.id)) return; // it asks again when they save, not while they write
    timer.current = window.setTimeout(() => void flush(true), 700);
  }

  useEffect(() => {
    const beforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current.size || saveInFlight.current) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  });

  // follow: moving on (arrows, next and previous) keeps the lesson's version; a click on a row opens that row.
  // What was written is saved behind it. A task that already couldn't be saved is tried once more first.
  async function select(id: string, follow = false) {
    if (id !== task?.id && task && failed.current.has(task.id) && navigator.onLine) {
      if (!(await flush())) { setCopyMsg('We couldn’t save your changes to this task. Try saving again before you open another task.'); return; }
    } else void flush(true);
    setOpenTaskInsert(null);
    const target = tasks.find((t) => t.id === id);
    if (follow && target && !isVariant(target) && target.variants?.length) id = versionFor(target).id;
    setSelected(id);
    if (boardView) showBoard(false);
    nb.close();
  }

  openIt.current = async (id) => { if (tasks.some((t) => t.id === id)) await select(id); };

  // Text in and out of the lesson (lessons/plainTasks.ts): pasted anywhere in it, or brought back from the teacher’s own AI.
  const canPutText = () => !!user && !viewer && !preview && mode === 'edit' && !(teachingHere && !editWhileTeaching);
  const lessonNow = () => ({ classId, itemId, space: media, tasks, schema: taskApi?.editor.schema ?? null });
  const lessonNowRef = useRef(lessonNow); lessonNowRef.current = lessonNow;
  useEffect(() => { const mine = () => lessonNodes(lessonNowRef.current()); lessonContent.current = mine; return () => { if (lessonContent.current === mine) lessonContent.current = null; }; }, []);
  const taskApiRef = useRef(taskApi); taskApiRef.current = taskApi;
  const isBlankContent = !!task && !!draft && task.kind !== 'section' && isBlankTask({ content: draft.content, kind: task.kind });
  const putText = async (text: string, send: OwnAiSend = 'nothing') => {
    if (!(await flush())) throw new Error('This task has changes that aren’t saved yet. Check your connection, then paste again.');
    const l = lessonNow(), read = await readPasted(l, text);
    let put: Put;
    if (send === 'task' && task) put = await changeTasks(l, read, read.tasks.some((t) => t.version) ? familyOf(tasks, task) : [task]);
    else if (send === 'lesson') put = await changeTasks(l, read, tasks);
    else put = await addTasks(l, read, nextPlace());
    tasksPut(put);
    showPasteNotes(put.notes, (typed) => taskApiRef.current && finder(taskApiRef.current.editor)(typed));
  };
  // New tasks go after the open one, or in its place while there is nothing in it.
  const nextPlace = () => {
    const blank = isBlankContent && draft ? { ...task!, title: draft.title, instructions: draft.instructions, instrDoc: draft.instrDoc } : null;
    const after = task ? Math.max(...familyOf(tasks, task).map((f) => tasks.indexOf(f))) : tasks.length;
    return { before: tasks.slice(after + 1).find((t) => !isVariant(t))?.id ?? null, blank };
  };
  const tasksPut = (put: Put) => {
    const open = put.ids.includes(selected) ? selected : put.ids[0], back = task?.id;
    if (open === selected) setTaskTry((n) => n + 1); else if (open) setSelected(open);
    showUndo(put.said, async () => { await put.back(); if (back) setSelected(back); setTaskTry((n) => n + 1); });
  };
  // Something copied with “Copy to paste later”, or a link to it, pasted anywhere in the lesson.
  useLessonPaste(() => ({ can: canPutText, uid: user?.uid ?? '', lesson: lessonNow, done: tasksPut, open: () => task?.id ?? '',
    place: async () => { if (!(await flush())) throw new Error('unsaved'); return nextPlace(); } }));
  // Pasted text with whole tasks in it: true when the lesson takes it.
  const takeTasks = (text: string, html: string, list = false): boolean => {
    if (!canPutText()) return false;
    const given = withFormatting(text.replace(/\r\n?/g, '\n'), html);
    if (!holdsTasks(given, list ? 'list' : isBlankContent ? 'blank' : 'task')) return false;
    void putText(given).catch((e) => setCopyMsg(`We couldn’t paste the text. ${saidOr(e, 'Check your connection and try again.')}`));
    return true;
  };
  const takeTasksRef = useRef(takeTasks); takeTasksRef.current = takeTasks;
  // With nothing being written, a paste goes to the lesson: the task list, or anywhere on the page.
  useEffect(() => {
    const on = (e: ClipboardEvent) => {
      const at = e.target as HTMLElement | null;
      if (e.defaultPrevented || at?.closest?.('input, textarea, select, [contenteditable="true"], .ProseMirror, [role="dialog"], [role="menu"]') || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const html = e.clipboardData?.getData('text/html') ?? '';
      if (!/data-lessonlit/.test(html) && takeTasksRef.current(e.clipboardData?.getData('text/plain') ?? '', html, true)) e.preventDefault();
    };
    document.addEventListener('paste', on);
    return () => document.removeEventListener('paste', on);
  }, []);
  const copyAsText = (what: 'lesson' | 'task') => void flush().then(async (ok) => {
    if (!ok) throw new Error('unsaved');
    await navigator.clipboard.writeText(await tasksAsText(lessonNow(), what === 'lesson' ? tasks.map((t) => t.id) : task ? [task.id] : []));
    showToast(what === 'lesson' ? 'The lesson is copied as text.' : 'The task is copied as text.');
  }).catch(() => setCopyMsg('We couldn’t copy the text. Allow clipboard access for this site and try again.'));
  const ownAiAllowed = useRef(canPutText); ownAiAllowed.current = canPutText;
  const openOwnAi = () => { setExportOpen(false); if (canPutText()) setOwnAi('ask'); };
  const ownAiMaterial = async (send: OwnAiSend): Promise<string> => {
    if (!(await flush())) throw new Error('This task has changes that aren’t saved yet. Check your connection and try again.');
    return tasksAsText(lessonNow(), send === 'lesson' ? tasks.map((t) => t.id) : task ? [task.id] : []);
  };
  // What will happen with an answer, said before the teacher uses it.
  const ownAiAbout = (answer: OwnAiFound, send: OwnAiSend): string => {
    if (send === 'nothing') return `${isBlankContent ? 'The answer is added to your empty task.' : 'The answer is added after the open task.'} You can undo this.`;
    const hits = answer.old ? [] : matchTasks(send === 'lesson' ? tasks : task ? [task] : [], answer.tasks), changes = hits.filter(Boolean).length, adds = hits.length - changes;
    const said = [changes && send === 'lesson' ? `${changes === 1 ? 'One task changes' : `${changes} tasks change`}` : '', adds ? `${adds === 1 ? 'one is new' : `${adds} are new`}` : ''].filter(Boolean).join(' and ');
    return `${said ? `${said[0].toUpperCase()}${said.slice(1)}. ` : ''}Questions that stay the same keep your learners’ answers. You can undo this.`;
  };
  useEffect(() => {
    // Right-click “Use your own AI…” in any of this lesson’s editors opens the lesson’s window.
    const open = (event: Event) => { if (!ownAiAllowed.current()) return; event.preventDefault(); setOwnAi('ask'); };
    window.addEventListener('ll:own-ai', open);
    return () => window.removeEventListener('ll:own-ai', open);
  }, []);

  const insertBefore = useRef<string|null>(null);
  async function placeInserted(ids:string[],anchor:string|null) {
    if(!anchor||!ids.length)return;
    const saved=await getDocs(query(tasksCol(classId,itemId),orderBy('order')));
    const rows=saved.docs, moving=rows.filter(r=>ids.includes(r.id)||ids.includes(r.get('family'))), rest=rows.filter(r=>!moving.includes(r));
    const at=rest.findIndex(r=>r.id===anchor);if(at<0)return;
    rest.splice(at,0,...moving);const batch=writeBatch(db);rest.forEach((r,i)=>batch.update(r.ref,{order:i}));await batch.commit();
  }
  // A way to start chosen under an empty task 1: what it makes takes that task's place.
  const replaceBlank = useRef<string|null>(null);
  const dropBlank=async(ids:string[],blank:string|null)=>{
    if(!blank||ids.includes(blank))return;
    const snap=await getDoc(taskRef(classId,itemId,blank)).catch(()=>null);
    if(snap?.exists()&&isBlankTask(snap.data() as Task))await deleteTask(classId,itemId,blank).catch(()=>{});
  };
  // A lesson file's new task from AI (FileLessonAi): where it was asked for, kept while its window is closed.
  const aiPlace = useRef<{before:string|null;blank:string|null}|null>(null);
  const [fileDraft,setFileDraft]=useState<AiDraft|null>(null);
  const startHidden=useLessonStartHidden();
  // The line that says it is on its way is where the task will be: in the empty task it takes the place of, else in the list.
  const draftInTask=!!fileDraft&&mode==='edit'&&!startHidden&&isBlankContent&&(aiPlace.current?.blank??task?.id)===task?.id;
  const draftInList=!fileDraft||viewer||draftInTask?'':tasks.find(t=>t.id===aiPlace.current?.before)?.id??'end';
  /** A version AI made is in the lesson. In a class the list of learners opens with it, everyone on the task they had, so the
   *  teacher sees that nobody has the new one yet and clicks the names who get it. */
  const giveVersion=async(id:string)=>{
    const main=fam[0];
    if(!isFile&&main&&!main.dist)await setFlags(main.id,{dist:{mode:'pick',picks:{}}});
    await finishInserted([id],true,{before:null,blank:null});
  };
  const fileAiApplied=async(ids:string[],kind:string)=>{
    const id=ids[0];
    if(kind==='next'||kind==='differentiate'){
      const place=aiPlace.current,start=rawTasks.find(t=>t.id==='start');aiPlace.current=null;
      insertBefore.current=place?.before??null;replaceBlank.current=place?.blank??(start&&isBlankTask(start)?'start':null);
      return addedByAi(ids);
    }
    if(id!==task?.id&&tasks.some(t=>t.id===id))return void select(id);
    if(task)await takeAiChange(task.id,kind==='edit');
  };
  /** Tasks AI made or an import brought in: one Undo takes them all out again. */
  const addedByAi=async(ids:string[],hidden=false)=>{
    const from=selected;
    await finishInserted(ids);
    const one=ids.length===1;
    madeWithUndo(classId,itemId,one?'Take out the new task':`Take out the ${ids.length} new tasks`,`${one?'The task is':`The ${ids.length} tasks are`} in your lesson${hidden?', hidden from learners':''}.`,ids,keep,()=>{letGo(ids);if(ids.includes(selectedNow.current))setSelected(ids.includes(from)?'':from);},undefined,
      hidden?{act:one?'Show the task':'Show the tasks',run:()=>void setHidden(classId,itemId,ids,false).catch(()=>setCopyMsg(`We couldn’t show the ${one?'task':'tasks'}. Check your connection and try again.`))}:undefined);
  };
  /** Where what is being added goes, for whoever asked last: before a task, in place of an empty one, or at the end. */
  const takePlace=()=>{const at={before:insertBefore.current,blank:replaceBlank.current};insertBefore.current=replaceBlank.current=null;return at;};
  const finishInserted=async(ids:string[],select=true,at=takePlace())=>{try{await placeInserted(ids,at.before);await dropBlank(ids,at.blank);if(select&&ids[0])setSelected(ids[0]);}catch{setCopyMsg('We added the task but couldn’t save its place. Drag the task to its place.');}};
  // Tasks being copied in while the teacher goes on: the place they were asked for is kept until they are here. Whoever is
  // writing by then, or in another task or lesson, isn't taken away from it: the panel has Open.
  const isOpen=useRef('');isOpen.current=`${classId}:${itemId}:${task?.id??''}`;
  const copyingIn=()=>{
    const at=takePlace(),open=isOpen.current;
    return async(ids:string[])=>{
      const stayed=isOpen.current===open&&!typingIn(document.activeElement);
      await finishInserted(ids,stayed,stayed?at:{before:at.before,blank:null});
    };
  };
  // The Add window's Go to rows (SOW-016): Teacher's notes, A new task, Make a task with AI.
  useEffect(()=>{
    const go=(e:Event)=>{
      const id=(e as CustomEvent<string>).detail;
      if(id==='teacher-s-notes')notesPane.show();
      else if(id==='a-new-task')setOpenTaskInsert('end');
      else if(id==='make-a-task-with-ai')void insertAt(null,'ai');
    };
    window.addEventListener('ll:add-goto',go);
    return()=>window.removeEventListener('ll:add-goto',go);
  });
  const insertAt=async(before:string|null,kind:InsertKind,photo=false)=>{
    // The place an empty task keeps for what is made is asked about when that task is added.
    if(!isFile&&item?.type==='exam'&&kind!=='section'&&!replaceBlank.current&&!(await mayAddTask(classId,itemId,item)))return;
    try {
      void flush(true);insertBefore.current=before;setPlanOpen(false);
      if(kind==='blank'||kind==='section'){insertBefore.current=null;addHere(before,kind==='section'?'section':'task');}else if(kind==='ai'&&isFile){aiPlace.current={before,blank:replaceBlank.current};insertBefore.current=replaceBlank.current=null;window.dispatchEvent(new Event(FILE_AI_NEXT));}else if(kind==='ai')setTaskStart(true);else if(kind==='import')setMaterialImport(photo?true:'page');else if(kind==='own-ai')setOwnAi('answer');else if(kind==='hub')setHubOpen(true);else setImporting(true);
    } catch { insertBefore.current=null;setCopyMsg('We couldn’t add the task. Check your connection and try again. Your lesson hasn’t changed.'); }
  };
  async function addFromHub(chosen: ImportedTask[]) {
    const saved = await getDocs(tasksCol(classId, itemId));
    const order = saved.docs.reduce((max, t) => Math.max(max, Number(t.data().order) || 0), -1) + 1;
    const ids = await appendTasksFromImport(classId, itemId, chosen, order);
    const visible = saved.docs.filter(t => t.data().kind !== 'section' && !t.data().hidden && !(t.id === replaceBlank.current)).length;
    if (!isFile) await updateItem(classId, itemId, { taskCount: visible + visibleTaskCount(chosen) }).catch(() => {});
    setHubOpen(false);
    const first = ids[chosen.findIndex(t => !t.hidden && t.kind !== 'section')] ?? ids[0];
    await finishInserted(first ? [first, ...ids.filter(id => id !== first)] : ids);
    showToast(chosen.length === 1 ? 'Task added from the Resource Hub.' : `${chosen.length} tasks added from the Resource Hub.`);
  }
  const newTask = () => insertAt(null, 'blank');
  // N with the keyboard in the task list: what can go into the lesson, straight after the task being edited.
  const inTasks = (e: KeyboardEvent) => (e.target as Element | null)?.closest?.('.task-row, .task-list') ?? null;
  const canAddHere = !viewer && !preview && !teachingHere && mode === 'edit';
  const addAfter = (kind: InsertKind) => {
    const fam = task ? familyOf(tasks, task) : [];
    const last = fam.length ? Math.max(...fam.map(f => tasks.indexOf(f))) : tasks.length - 1;
    void insertAt(tasks.slice(last + 1).find(t => !isVariant(t))?.id ?? null, kind);
  };
  useNewHere([
    { label: 'Task', letter: 'T', icon: 'task', run: () => addAfter('blank') },
    ...(canMakeHere ? [{ label: 'Task with AI', letter: 'A', icon: 'ai', run: () => addAfter('ai') }] : []),
    { label: 'Section heading', letter: 'S', icon: 'textSize', run: () => addAfter('section') },
  ], (e) => canAddHere && !!inTasks(e));
  // In the task list, the keys that move a paragraph move the task.
  const listKeys = useRef<(e: KeyboardEvent) => void>(() => {});
  listKeys.current = (e) => {
    const step = pressed(e, 'moveUp') ? -1 : pressed(e, 'moveDown') ? 1 : 0, row = step && canAddHere && !e.defaultPrevented ? (e.target as Element).closest?.('.task-row') : null;
    if (!step || !row) return;
    const at = document.activeElement as HTMLElement | null, t = tasks[[...document.querySelectorAll('.task-row')].indexOf(row)];
    e.preventDefault();
    if (t && !isVariant(t)) { stepOf(picks.sel.has(t.id) ? chosen : [t], step)?.(); window.setTimeout(() => at?.isConnected && at.focus(), 0); }
  };
  // Ctrl+S: everything is saved already, or on its way. This sends the last words now.
  const saveNow = useRef(() => {});
  saveNow.current = () => void flush();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => listKeys.current(e), save = () => saveNow.current();
    window.addEventListener('keydown', onKey);
    window.addEventListener('elt:save-now', save);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('elt:save-now', save); };
  }, []);
  // A task found in Add a task (Search or From another lesson): copied in at the place chosen.
  async function addFound(found: FoundTask, before: string | null) {
    if ((await flush()) === false) return;
    insertBefore.current = before;
    try {
      if (found.kind === 'hub') { await addFromHub(found.tasks); recordResourceMetric(found.activity.id, 'copy'); return; }
      const id = await copyTaskIn(found.classId, found.itemId, found.taskId, classId, itemId, found.classId === classId && found.itemId === itemId, 'copy');
      await finishInserted([id]);
      showToast(`Added “${found.title}”.`);
    } catch (e) { insertBefore.current = null; throw e; }
  }
  // An empty task or a heading, in its place and ready to be named at once.
  function addHere(before: string | null, kind: 'task' | 'section') {
    const id = doc(tasksCol(classId, itemId)).id, { order, others } = placeFor(tasks.filter((t) => !isVariant(t)), before);
    const title = kind === 'section' ? 'New section' : 'New task', from = selected;
    rememberKey(classId, itemId, id, {}, {});
    if (kind === 'task') { nameTask.current = id; setSelected(id); if (boardView) showBoard(false); nb.close(); }
    else nameSection.current = id;
    const put = () => {
      const kept = keep({ add: [{ id, kind, title, instructions: '', content: { type: 'doc', content: [{ type: 'paragraph' }] }, order, hidden: false, locked: false, ...(kind === 'task' ? { interactionBy: 'open' as const } : {}) }], change: orders(others) }, () => addTask(classId, itemId, order, kind, undefined, { id, others }), true);
      cameFrom.current.set(id, from);
      beingMade([id], kept);
      kept.catch(() => {
        letGo([id]);
        // What was already written in it isn't lost: trying again puts it back with those words.
        const words = lastHere.current.get(id);
        showDone('We couldn’t add the task. Check your connection and try again. Your lesson hasn’t changed.', 'Try again', () => {
          if (words) { pending.current.set(id, words); void Promise.resolve().then(() => flush(true)); }
          if (kind === 'task') setSelected(id);
          put();
        });
      });
    };
    put();
  }
  const orders = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([id, order]) => [id, { order }]));
  /** Tasks that aren't there any more: nothing of them waits to be saved. */
  const letGo = (ids: string[]) => { for (const id of ids) { pending.current.delete(id); failed.current.delete(id); undecided.current.delete(id); } showStatus(); };
  // A new heading's name is chosen, so typing names it.
  const nameSection = useRef<string | null>(null);
  useEffect(() => {
    const input = nameSection.current ? document.querySelector<HTMLInputElement>(`[data-section="${nameSection.current}"]`) : null;
    if (!input) return;
    nameSection.current = null;
    input.focus();
    input.select();
  });
  const titleClicked = useRef('');
  // A new task opens with the cursor in its title, and its stand-in name selected, so typing names it. The first
  // click on the stand-in name leaves it selected.
  const nameTask = useRef<string | null>(null);
  useEffect(() => {
    if (!nameTask.current || task?.id !== nameTask.current || !editorKey.startsWith(task.id + ':')) return;
    const title = frameInner.current?.querySelector<HTMLInputElement>('.task-title');
    if (!title) return;
    nameTask.current = null;
    title.focus();
    title.select();
  });

  // Several tasks chosen, the way files are in My Files (lib/filePicks.ts). A section heading is chosen on its own; a task
  // takes its versions with it.
  // Nothing stays chosen where it can't be seen: with the list folded away, for one.
  const canPick = phone ? mayWrite && !teachingHere && phoneOpen === 'tasks' : mode === 'edit' && !viewer && !teachingHere && canEdit && panels.left;
  const rowIds = useMemo(() => tasks.filter((t) => mainOf(tasks, t) === t).map((t) => t.id), [tasks]);
  const picks = usePicks(rowIds, (id) => { copies.open(null); void select(id); }, canPick, { opens: true, from: task ? mainOf(tasks, task).id : '' });
  useEffect(() => {
    if (!canPick) picks.clear();
  }, [canPick]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = tasks.filter((t) => picks.sel.has(t.id)), real = chosen.filter((t) => t.kind !== 'section');
  const withVersions = (list: Task[]) => list.flatMap((t) => (t.kind === 'section' ? [t] : familyOf(tasks, t)));
  /** “3 tasks”, “2 tasks and 1 section heading”; the name when it is one. */
  const inWords = (list: Task[]) => {
    const heads = list.filter((t) => t.kind === 'section').length, n = list.length - heads;
    if (list.length === 1) return `“${list[0].title || 'Untitled task'}”`;
    return [n && (n === 1 ? '1 task' : `${n} tasks`), heads && (heads === 1 ? '1 section heading' : `${heads} section headings`)].filter(Boolean).join(' and ');
  };

  const [drag, setDrag] = useState<string[]>([]);
  const [dropAt, setDropAt] = useState<number | null>(null);

  // Drops tasks and headings at a new position, each with its versions, and renumbers the others.
  /** Where a task moved from a phone's menu is now: its list isn't on the screen there. */
  const placeNow = (id: string, places: Record<string, number>) => {
    const list = tasks.filter((t) => !isVariant(t)).map((t) => ({ t, at: places[t.id] ?? t.order })).sort((a, b) => a.at - b.at).map((x) => x.t), at = list.findIndex((t) => t.id === id), t = list[at];
    const n = list.slice(0, at + 1).filter((x) => x.kind !== 'section').length, of = list.filter((x) => x.kind !== 'section').length, under = list.slice(0, at).filter((x) => x.kind === 'section').at(-1);
    if (t.kind === 'section') return `Moved the section heading “${t.title}”.`;
    return `“${t.title || 'Untitled task'}” is now task ${n} of ${of}${n === numberInList(id) ? under ? `, under “${under.title}”` : ', above the first section heading' : ''}.`;
  };
  async function reorder(which: string[], to: number) {
    const ids = [...new Set(tasks.filter((t) => which.includes(t.id)).map((t) => mainOf(tasks, t).id))], what = inWords(tasks.filter((t) => ids.includes(t.id))), places = placesAfterMove(tasks, ids, to);
    if (!Object.keys(places).length) return;
    const was = Object.fromEntries(tasks.filter((t) => t.id in places).map((t) => [t.id, { order: t.order }]));
    const forget = severalWithUndo(classId, itemId, `Move ${what} back`, ids.length > 1 ? `Moved ${what}.` : phone ? placeNow(ids[0], places) : '', was, keep);
    try { await keep({ change: orders(places) }, () => settingsWritten(classId, itemId, orders(places), was), true); }
    catch { forget(); setCopyMsg(`We couldn’t move ${what}. Check your connection and try again.`); }
  }
  /** Hides or shows every task chosen, with its versions. */
  async function hideChosen(hidden: boolean) {
    const list = withVersions(real).filter((t) => !!t.hidden !== hidden), what = inWords(real);
    if (!list.length || (hidden && item && !(await mayCloseTasks(classId, item, list, 'Hide')))) return;
    const now = Object.fromEntries(list.map((t) => [t.id, { hidden }])), was = Object.fromEntries(list.map((t) => [t.id, { hidden: !!t.hidden }]));
    const forget = severalWithUndo(classId, itemId, hidden ? `Show ${what} again` : `Hide ${what} again`, `${what} ${tr(hidden ? 'hidden from learners.' : 'shown to learners.')}`, was, keep);
    try { await keep({ change: now }, () => settingsWritten(classId, itemId, now, was), true); }
    catch { forget(); setCopyMsg(`We couldn’t ${hidden ? 'hide' : 'show'} ${what}. Check your connection and try again.`); }
  }
  /** Copies of all of them, together after the last one chosen. They are chosen next, ready to be moved. */
  const copyChosen = () => void duplicate(chosen);

  // A copy right under the task, at once, with Undo. Several are copied together, after the last of them.
  async function duplicate(list: Task[]) {
    if (!isFile && item?.type === 'exam' && list.some((x) => x.kind !== 'section') && !(await mayAddTask(classId, itemId, item))) return;
    const t = list[0], one = list.length === 1, fams = list.map((x) => (x.kind === 'section' ? [x] : familyOf(tasks, x))), ids = fams.flat().map((f) => f.id);
    const next = tasks.slice(Math.max(...fams.flat().map((f) => tasks.indexOf(f))) + 1).find((x) => !isVariant(x));
    const { orders: places, others } = placesFor(tasks.filter((x) => !isVariant(x)), next?.id ?? null, fams.length);
    // The words as they are on this screen, saved or not yet. A shared document in a task gets a copy of its own, so a
    // task with one opens when its copy is made.
    const keys: Record<string, AnswerKey> = {};
    const now = fams.map((fam) => fam.map((f) => {
      const d = f.id === openId.current ? draftRef.current : unsaved(f.id) ? lastHere.current.get(f.id) : null, key = cachedKey(classId, itemId, f.id);
      if (!d) { if (key) keys[f.id] = key; return f; }
      const split = isFile ? null : splitKey(d.content, false, f.content);
      if (split) keys[f.id] = withActivities({ ...split.key }, split.activities);
      return { ...f, title: d.title, instructions: d.instructions, instrDoc: d.instrDoc ?? null, content: split?.content ?? d.content };
    }));
    const sets = now.map((fam, i) => copiesOf(classId, itemId, fam, places[i], rawTasks.map((x) => x.title ?? ''))), to = sets.flatMap((c) => c.to), opens = one && t.kind !== 'section' && !now.flat().some((f) => hasCollab(f.content));
    if (!isFile) ids.forEach((id, i) => keys[id] && rememberKey(classId, itemId, to[i], keys[id], {}));
    const work = keep({ add: sets.flatMap((c) => c.tasks), change: orders(others) }, async () => {
      for (const id of ids) if (!(await saveOne(id))) throw new Error('This task isn’t saved yet.');
      await duplicateTasks(classId, itemId, sets, others);
    });
    beingMade(to, work);
    if (opens) setSelected(to[0]);
    if (!one) picks.setSel(new Set(sets.map((c) => c.to[0])));
    const name = inWords(list), from = selected, back = () => { if (one && t.kind !== 'section') setSelected(t.id); else if (to.includes(selectedNow.current)) setSelected(from); };
    const forget = madeWithUndo(classId, itemId, one ? `Remove the copy of ${name}` : `Remove the copies of ${name}`, one ? `Copied ${name}. The copy is below the original.` : `Copied ${name}. The copies are after them.`, to, keep, () => { letGo(to); back(); });
    try { await work; if (one && !opens && t.kind !== 'section') setSelected(to[0]); }
    catch { forget(); letGo(to); if (to.includes(selectedNow.current)) setSelected(one ? t.id : from); setCopyMsg('We couldn’t make the copy. Check your connection and try again. Your lesson hasn’t changed.'); }
  }
  const copyRows = (t: Task): MenuItem[] => [
    { label: 'Duplicate', icon: 'duplicate', ...(isFile ? { swipe: 'Copy' } : {}), onClick: () => void duplicate([t]) },
    ...(!isFile && !session ? [{ label: 'Copy to another lesson…', icon: 'copyall', onClick: () => setCopyTask(t) }] : []),
  ];

  // A section heading goes at once, with Undo: its tasks stay.
  async function removeSection(t: Task) {
    try { await deleteTaskWithUndo(classId, itemId, tasks, [t], t, keep, () => {}); }
    catch { setCopyMsg('We couldn’t remove the section heading. Check your connection and try again.'); }
  }
  // Up or down past one task (with its versions) or heading. Several go together.
  function stepOf(list: Task[], step: -1 | 1) {
    const mains = tasks.filter((x) => mainOf(tasks, x) === x), at = list.map((t) => mains.indexOf(t)), rest = mains.filter((x) => !list.includes(x));
    const above = rest.filter((x) => mains.indexOf(x) < Math.min(...at)).at(-1), below = rest.find((x) => mains.indexOf(x) > Math.max(...at)), after = below && mains[mains.indexOf(below) + 1];
    const to = (t?: Task) => void reorder(list.map((x) => x.id), t ? tasks.indexOf(t) : tasks.length);
    return step < 0 ? above && (() => to(above)) : below && (() => to(after));
  }
  function moveRows(list: Task[]): MenuItem[] {
    const up = stepOf(list, -1), down = stepOf(list, 1), told = () => { if (list.length === 1) notice(['task-stepped', { id: list[0].id, mouse: !document.activeElement?.matches('.ctx-item:focus-visible') }]); };
    return [
      { label: 'Move up', icon: 'moveUp', disabled: !up, onClick: () => (told(), up?.()) },
      { label: 'Move down', icon: 'moveDown', disabled: !down, onClick: () => (told(), down?.()) },
    ];
  }
  async function renameHeading(t: Task) {
    const title = (await askText('Name the section heading', t.title, { ok: 'Save' }))?.trim();
    if (title && title !== t.title) void setFlags(t.id, { title });
  }
  function sectionMenu(t: Task): MenuItem[] {
    if ((preview && !phone) || viewer || teachingHere) return [];
    return [
      { label: 'Rename', icon: 'rename', onClick: () => phone ? void renameHeading(t) : window.setTimeout(() => { const input = document.querySelector<HTMLInputElement>(`[data-section="${t.id}"]`); input?.focus(); input?.select(); }, 0) },
      ...moveRows([t]),
      ...(phone ? [{ label: 'Add a task after this…', icon: 'plus', onClick: () => addNear(t) }] : []),
      'sep',
      { label: 'Remove', icon: 'trash', swipe: 'Remove', danger: true, onClick: () => void removeSection(t) },
    ];
  }

  // Deleted at once: Undo is the way back, and learners' answers come back with the task. Only an exam learners are
  // writing now asks first, because Undo can't give them their time back.
  async function remove(t: Task) {
    const fam = familyOf(tasks, t);
    await takeOut(isVariant(t) ? [t] : fam, inWords([t]), (k, onBack) => deleteTaskWithUndo(classId, itemId, tasks, fam, t, k, onBack), t.id);
  }
  async function removeChosen() {
    if (chosen.length === 1) return chosen[0].kind === 'section' ? removeSection(chosen[0]) : remove(chosen[0]);
    const out = withVersions(chosen), name = inWords(chosen);
    await takeOut(out, name, (k, onBack) => deleteSeveralWithUndo(classId, itemId, out, name, k, () => onBack('')), out.some((t) => t.id === selected) ? selected : '');
  }
  async function takeOut(list: Task[], name: string, run: (k: Keep, onBack: (id: string) => void) => Promise<void>, open: string) {
    if (item && !isFile && !(await mayCloseTasks(classId, item, list, 'Delete'))) return;
    // Its last words are saved first, behind the screen, so that Undo brings them back. Not saved, Undo puts them in again.
    const out = list.map((x) => x.id), left = new Map<string, Draft>();
    const first = async () => { for (const id of out) if (!(await saveOne(id).catch(() => false)) && lastHere.current.has(id)) left.set(id, lastHere.current.get(id)!); letGo(out); };
    try {
      await run((step, work, now) => keep(step, async () => { if (step.gone) await first(); return work(); }, now), () => {
        left.forEach((words, x) => { lastHere.current.set(x, words); pending.current.set(x, words); });
        if (open) setSelected(open);
        if (left.size) timer.current = window.setTimeout(() => void flush(true), 700);
      });
    } catch { setCopyMsg(`We couldn’t delete ${name}. Check your connection and try again.`); }
  }
  // Delete (Backspace too, as in My Files), anywhere but in the task itself: what is chosen. With nothing chosen, Delete: the task whose row has the keyboard.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (!pressed(e, 'remove') || (e.key === 'Backspace' && !picks.sel.size) || !canPick || e.defaultPrevented || (at !== document.body && !at.closest('.task-list')) || at.closest('input') || document.querySelector('.ctx-menu, .scrim')) return;
      const own = tasks.find((t) => t.id === at.closest<HTMLElement>('.task-row')?.dataset.task);
      if (picks.sel.size) void removeChosen(); else if (own && at.closest('.task-pick')) void remove(own); else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  // What can be done with everything that is chosen: in the bar, and with a right-click on one of them.
  const allHidden = real.length > 0 && withVersions(real).every((t) => t.hidden), hideWords = allHidden ? tr('Show to learners') : tr('Hide from learners');
  const chosenMenu = (): MenuItem[] => [
    ...(!isFile && real.length ? [{ label: hideWords, icon: allHidden ? 'eye' : 'hide', onClick: () => void hideChosen(!allHidden) }, 'sep' as const] : []),
    ...moveRows(chosen),
    'sep',
    { label: 'Duplicate', icon: 'duplicate', onClick: copyChosen },
    { label: 'Delete', icon: 'trash', danger: true, onClick: () => void removeChosen() },
  ];

  /** On a phone: Add a task, for the place right after this one (and its versions). */
  const addNear = (t: Task) => { const next = tasks.slice(tasks.indexOf(t) + 1).find((x) => !isVariant(x)); setPhoneOpen(''); setOpenTaskInsert(next?.id ?? 'end'); };
  // Right-click on a task in the list: what its small buttons do, in words, and the way to give a learner another one.
  function rowMenu(t: Task): MenuItem[] {
    if (t.kind === 'section') return sectionMenu(t);
    if ((preview && !phone) || viewer) return [];
    const others = familyOf(tasks, t).length > 1;
    // The action is for the task the menu was opened on, so that one opens first.
    const onIt = (run: 'who' | 'versions' | 'make') => () => { setRowNext({ id: t.id, run }); if (t.id !== selected) { copies.open(null); void select(t.id); } };
    return [
      ...(!teachingHere ? [{ label: others ? 'Versions…' : 'Make Version B', icon: 'groups', onClick: onIt(others ? 'versions' : 'make') }] : []),
      ...(!isFile ? [{ label: 'Who sees this…', icon: 'person', onClick: onIt('who') }, 'sep' as const,
        { label: t.hidden ? tr('Show to learners') : tr('Hide from learners'), icon: t.hidden ? 'eye' : 'hide', swipe: t.hidden ? 'Show' : 'Hide', onClick: () => void closeTask(t, { hidden: !t.hidden }) },
        { label: t.locked ? 'Unlock' : 'Lock', icon: t.locked ? 'unlock' : 'lock', onClick: () => void closeTask(t, { locked: !t.locked }) }] : []),
      ...(!teachingHere && !isVariant(t) ? [...(!isFile ? [] : ['sep' as const]), ...moveRows([t]), ...(lessonMode === 'printouts' && !viewer ? [{ label: 'Start on a new page', icon: t.print?.breakBefore === 'page' ? 'check' : 'pageBreak', onClick: () => setPaperBreak(t.id, t.print?.breakBefore === 'page' ? null : 'page') }] : []), ...(phone ? [{ label: 'Add a task after this…', icon: 'plus', onClick: () => addNear(t) }] : [])] : []),
      ...(!teachingHere ? ['sep' as const, ...(!isVariant(t) ? copyRows(t) : []), { label: 'Delete', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => void remove(t) }] : []),
    ];
  }

  // One click makes the next version, a copy of this one: Version B, then C. A name can be changed in Versions.
  async function newVersion(label: string, partners = false) {
    if (!task || !draft) return;
    void flush(true);
    // In a class nobody gets a second version by chance: everyone keeps the first until the teacher gives it out.
    const from = task, main = fam[0], first = !isFile && fam.length === 1 && !LEVELS.includes(label);
    const made = newVariant(classId, itemId, tasks, from, label, draft.content, first ? { mode: 'pick', picks: {} } : undefined), id = made.task.id;
    // Each person in a pair or group gets one of the two, by the groups the task is done in.
    if (partners) { const by = isFile ? undefined : groupsFor({ task: main, tasks, sets: groupSets, liveSet: live?.groupSetId })?.id; made.change.dist = { mode: 'role', roleMap: [main.id, id], ...(by ? { groupSetId: by } : {}) }; }
    if (made.split) rememberKey(classId, itemId, id, made.split.key, made.split.activities);
    const work = keep({ add: [made.task], change: { [main.id]: made.change } }, () => makeVariant(classId, itemId, from, made));
    beingMade([id], work);
    setSelected(id);
    const name = `“${main.title || 'Untitled task'}”`, called = LEVELS.includes(label) ? `“${label}”` : `Version ${label}`;
    const forget = madeWithUndo(classId, itemId, `Remove ${called} of ${name}`, `Made ${called} of ${name}.`, [id], keep, () => { letGo([id]); setSelected(from.id); }, { id: main.id, was: Object.fromEntries(Object.keys(made.change).map((k) => [k, main[k as keyof Task] ?? null])) });
    try { await work; }
    catch { forget(); letGo([id]); if (selectedNow.current === id) setSelected(from.id); setCopyMsg('We couldn’t make the version. Check your connection and try again. Your lesson hasn’t changed.'); }
  }

  // Everyone in a group has the same again: the other versions go, after asking.
  async function oneVersion() {
    const main = fam[0], rest = fam.slice(1);
    if (!main || !rest.length) return;
    const small = (t: Task) => vLabel(t).replace(/^Version /, 'version '), which = rest.length > 1 ? `versions ${rest.map((t) => vLabel(t).replace(/^Version /, '')).join(', ').replace(/, ([^,]+)$/, ' and $1')}` : small(rest[0]), name = `${which} of “${main.title || 'Untitled task'}”`;
    if (!(await ask(`Delete ${name}? Everyone in a group will have ${small(main)}, and any answers to ${which} go too. Undo brings ${rest.length > 1 ? 'them' : 'it'} back.`, { ok: `Delete ${which}`, danger: true }))) return;
    const open = selectedNow.current;
    if (rest.some((t) => t.id === open)) await select(main.id);
    await takeOut(rest, name, (k, onBack) => deleteVersionsWithUndo(classId, itemId, fam, name, k, onBack), main.id);
  }

  // Version B begins as a copy: two presses make it easier, each undone like anything typed.
  const easier = useMemo(() => {
    const ed = taskApi?.editor;
    if (!ed || !task || !draft || teachingHere || fam.length < 2 || fam[0].id === task.id) return undefined;
    const less = fewerQuestions(draft.content);
    const back = () => { ed.chain().focus().undo().run(); };
    return {
      fewer: less ? () => {
        const now = fewerQuestions(ed.getJSON());
        if (!now) return;
        ed.view.dispatch(ed.state.tr.replaceWith(0, ed.state.doc.content.size, ed.schema.nodeFromJSON(now.content).content));
        showUndo(now.gaps ? `${now.kept} gaps are left. The others show their words.` : `${now.kept} of the ${now.of} questions are left.`, back, true);
      } : undefined,
      wordBox: wantsWordBox(draft.content) ? () => wordBoxForGaps(ed) : undefined,
    };
  }, [taskApi, task?.id, draft?.content, teachingHere, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  // An action chosen from the right-click menu, once its task is the open one.
  const [rowNext, setRowNext] = useState<{ id: string; run: 'who' | 'versions' | 'make' } | null>(null);
  const rowDone = useRef<typeof rowNext>(null);
  useEffect(() => {
    // Once for each choice: another render can come before the state is empty, and two Version Bs were made.
    if (!rowNext || rowDone.current === rowNext || task?.id !== rowNext.id || !draft || !editorKey.startsWith(rowNext.id + ':')) return;
    rowDone.current = rowNext;
    setRowNext(null);
    if (rowNext.run === 'make') void newVersion('B'); else setTaskDialog(rowNext.run);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // On a phone, a teacher who may edit the lesson corrects plain words (components/FixWords.tsx): held, or picked after “Correct words”. Not while it
  // is taught, and not in a class that is archived.
  const mayFix = phone && preview && canEdit && !viewer && !teachingHere && !session && profile?.role === 'teacher' && (isFile || c?.status === 'active') && !!task && !!draft && editorKey.startsWith(task.id + ':');
  const openFix = (at: string, quiet: boolean) => {
    const was = draftRef.current && linesOf(draftRef.current).find((l) => l.at === at)?.text;
    // At once, inside the tap: a phone opens its keyboard only then.
    if (was) flushSync(() => setFix({ at, was, text: was, quiet }));
    setFixPick(false);
  };
  const fixing: Fixing | null = useMemo(() => (mayFix && draft ? { open: fix?.at ?? '', words: new Map(linesOf(draft).map((l) => [l.at, l.text])), press: (at) => openFix(at, false) } : null), [mayFix, draft, fix?.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const fixAt = fix && draft && mayFix ? findLine(draft, fix.at, fix.was) : null;
  const closeFix = () => {
    const at = fixAt ?? fix?.at, quiet = !!fix?.quiet;
    setFix(null);
    requestAnimationFrame(() => {
      const spot = document.querySelector<HTMLElement>(`.fix-spot[data-fix="${at}"]`);
      // Opened with a finger: the place is kept for a screen reader, with no ring around it.
      if (quiet && spot) { spot.classList.add('quiet'); spot.addEventListener('blur', () => spot.classList.remove('quiet'), { once: true }); }
      spot?.focus({ preventScroll: true });
    });
  };
  /** Words put right in the open task, the way everything else in it is changed and saved. False when they aren't there now. */
  const putWords = useRef<(at: string, was: string, text: string) => boolean>(() => false);
  putWords.current = (at, was, text) => {
    const now = draftRef.current, place = now && findLine(now, at, was), patch = place ? correct(now, place, text) : null;
    if (!patch) return false;
    change(patch, true);
    if (openEditor()) setEditorKey(task!.id + ':' + Date.now()); // the phone was turned, and the editor is here now
    return true;
  };
  const saveFix = () => {
    if (!fix || !fixAt) return;
    const { was } = fix, at = fixAt, now = tidy(fix.text, was);
    if (now !== was) {
      // A colleague's words for this line came in and aren't drawn yet: the window stays, with what was typed, and says so in a moment.
      if (!putWords.current(at, was, now)) return;
      showUndo(navigator.onLine ? 'Your words are corrected.' : 'Your words are corrected here. Learners see them when you’re back online.', () => {
        if (!putWords.current(at, now, was)) showToast('This line has been changed since, so it stays as it is.');
      }, true);
    }
    closeFix();
  };
  useEffect(() => { if (fix && !preview) setFix(null); }, [fix, preview]);
  useEffect(() => setFix(null), [classId, itemId, selected]);
  useEffect(() => setFixPick(false), [classId, itemId, selected, mayFix]);
  const previewKey = useMemo(() => (draft ? splitKey(mayFix ? withPlaces(draft.content, 'c') : draft.content, true, task?.content, mayFix) : null), [draft, task?.content, previewChecked, mayFix]); // eslint-disable-line react-hooks/exhaustive-deps
  const th = theme(c?.themeColor);
  // The worksheet view's printed pieces, from the saved tasks.
  // The worksheet on the left follows the task being edited as you type (a moment after each change).
  const [live1, setLive1] = useState<{ key: string; d: Draft } | null>(null);
  useEffect(() => {
    const t = window.setTimeout(() => setLive1(draft ? { key: editorKey, d: draft } : null), 250);
    return () => window.clearTimeout(t);
  }, [draft, editorKey]);
  const liveId = task && editorKey.startsWith(task.id + ':') ? task.id : '';
  const liveDraft = live1 && live1.key === editorKey ? live1.d : null;
  // Each task's answers, so a gap that fits its answer is as long on the page as it prints.
  const [sheetKeys, setSheetKeys] = useState<Record<string, AnswerKey>>({});
  const sheetOn = sheet && mode === 'edit';
  const keysAsked = useRef(new Set<string>());
  useEffect(() => {
    if (!sheetOn) return;
    for (const t of tasks) if (t.kind !== 'section' && t.content && !(t.id in sheetKeys) && !keysAsked.current.has(t.id)) {
      keysAsked.current.add(t.id);
      const got = (k: AnswerKey) => { keysAsked.current.delete(t.id); setSheetKeys((m) => ({ ...m, [t.id]: k })); };
      loadKey(classId, itemId, t.id).then(got, () => got({} as AnswerKey));
    }
  }, [sheetOn, tasks, sheetKeys, classId, itemId]);
  // A task's answers may have changed while it was open: read them again when you move on.
  const lastOpen = useRef('');
  useEffect(() => {
    const prev = lastOpen.current;
    lastOpen.current = task?.id ?? '';
    if (prev && prev !== task?.id) setSheetKeys((m) => {
      const n = { ...m };
      delete n[prev];
      return n;
    });
  }, [task?.id]);
  // The editor beside the worksheet: closed by clicking the paper around the tasks, open again
  // by clicking a task (here or in the list).
  const [sheetEdit, setSheetEdit] = useState(true);
  useEffect(() => setSheetEdit(true), [task?.id]);
  // The page shows the version you select in the list: Learner B selected, Learner B on the page.
  const shownVariant = task && isVariant(task) ? task : null;
  const sheetTasks = useMemo(
    () =>
      tasks
        .filter((t) => !isVariant(t))
        .map((main) => (shownVariant && shownVariant.family === main.id ? shownVariant : versionFor(main)))
        .map((t) => {
          return t.id === liveId && liveDraft ? { ...t, title: liveDraft.title, instructions: liveDraft.instructions, instrDoc: liveDraft.instrDoc, content: liveDraft.content } : t.content && sheetKeys[t.id] ? { ...t, content: mergeKey(t.content, sheetKeys[t.id]) } : t;
        }),
    [tasks, liveId, liveDraft, sheetKeys, shownVariant, lessonLetter], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // The task's number in the lesson, sections and versions not counted: the same in the list, on screen and on paper.
  const taskNo = numberInList(task?.id);
  // How tightly the lesson sits: one choice for the lesson, on screen (here, As a learner, in Teach live
  // and for learners) and on paper, the same as on the Print screen. Shown at once, then saved with the
  // lesson. The Paper view draws the page itself, so the screen's Density is off there.
  const storedDensity = densityOf(file ?? item);
  const [densityPick, setDensityPick] = useState<Density | null>(null);
  useEffect(() => setDensityPick(null), [storedDensity]);
  const density = densityPick ?? storedDensity;
  const chooseDensity = (d: Density) => {
    setDensityPick(d);
    saveDensity(classId, itemId, d).catch(() => (setDensityPick(null), setCopyMsg('We couldn’t save the density. Check your connection and try again.')));
  };
  // A paper break before a task (in the Paper view only, never on screen): it starts in the next
  // column or on a new page. Kept with the task's paper settings, not in its content.
  // Undo (or Ctrl+Z) puts back what was there.
  const setPaperBreak = (id: string, kind: PaperBreak | null) => {
    const t = tasks.find((x) => x.id === id);
    if (!t || t.kind === 'section') return;
    const was = t.print?.breakBefore ?? null;
    const put = (to: PaperBreak | null) => {
      const { breakBefore: _old, ...rest } = tasksToday.current.find((x) => x.id === id)?.print ?? {};
      return setTaskFlags(classId, itemId, id, { print: to ? { ...rest, breakBefore: to } : rest });
    };
    const saved = put(kind);
    // At once, not when the save has come back: Ctrl+Z straight after is about this.
    const forget = changedWithUndo(classId, itemId, kind ? 'Remove the break' : 'Restore the break', !kind ? 'Break removed.' : kind === 'page' ? 'Starts on a new page.' : 'Starts in the next column.', () => put(was), () => put(kind));
    void saved.catch(() => (forget(), setCopyMsg('We couldn’t save the break. Check your connection and try again.')));
  };
  // Where a task's activity prints. Moving it is one step, and Undo (or Ctrl+Z) puts it back.
  const tasksToday = useRef(tasks);
  tasksToday.current = tasks;
  const setPaperPlace = (id: string, place: PlaceChoice['on']) => {
    const was = tasksToday.current.find((x) => x.id === id)?.print?.place ?? null;
    const put = (to: PlaceChoice['on'] | null) => setTaskFlags(classId, itemId, id, { print: { ...tasksToday.current.find((x) => x.id === id)?.print, place: to } });
    const saved = put(place), forget = changedWithUndo(classId, itemId, 'Move the activity back', place === 'sheet' ? 'Moved to a worksheet.' : 'Moved back to the lesson.', () => put(was), () => put(place));
    void saved.catch(() => (forget(), setCopyMsg('We couldn’t save your changes. Check your connection and try again.')));
  };
  const sheetData = useSheet(item?.title ?? '', sheetTasks, { classId: media, itemId, accent: th.accent, className: c?.name, level: c?.level, cover: c?.cover, lessonStyle: lessonStyleOf(c), density, letter: lessonVersions.length > 1 ? lessonLetter : undefined, minutes: item?.type === 'exam' ? item.exam?.minutes : null }, sheet && mode === 'edit', () => { setSheetState(false); void tell('We couldn’t open the Paper view. Check your connection and try again. Your lesson is still here.'); });
  // In the Paper view, with a task selected and not while typing: Ctrl+Shift+Enter starts it in the
  // next column, Ctrl+Enter on a new page (again to take the break away). In a task's text the keys
  // keep doing what they do there.
  const paperKeys = useRef<(e: KeyboardEvent) => void>(() => {});
  paperKeys.current = (e) => {
    const kind: PaperBreak | null = e.defaultPrevented ? null : pressed(e, 'columnBreak') ? 'column' : pressed(e, 'pageBreak') ? 'page' : null;
    if (!kind) return;
    if (!sheet || mode !== 'edit' || !sheetData || !task || task.kind === 'section' || viewer) return;
    const at = e.target as HTMLElement | null;
    if (at?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"], .ProseMirror')) return;
    e.preventDefault();
    setPaperBreak(task.id, task.print?.breakBefore === kind ? null : kind);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => paperKeys.current(e);
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);

  // “Print…” in the right-click menus: the worksheet window, never a picture of the editor. Teaching live and as a
  // learner there is nothing to print.
  const printLesson = prints && !teachingHere && mode === 'edit' ? () => void whenSaved(() => { setWorksheet(true); }) : null;
  usePagePrint(printLesson);

  // Predictive typing in the title, the instruction and the task's own text (src/predict). It learns how they write from
  // the lessons of their own that they open.
  const mayPredict = !!user && !viewer, ownLesson = !!user && (isFile ? !!file && onlyMine(user.uid, file) : !!c && onlyMyClass(user.uid, c));
  const predictIn = (kind: 'title' | 'instruction' | 'text') => { const now = draftRef.current ?? draft; return mayPredict && now ? { uid: user!.uid, names: classmates.map((x) => x.name), about: { topic: kind === 'title' ? '' : now.title, names: [c?.name] }, ctx: { kind, level: c?.level, ...(kind === 'title' ? {} : { prev: kind === 'text' ? now.instructions : now.title, task: questionIn(now.content) }) } } : null; };
  const instrNow = () => draftRef.current && { doc: draftRef.current.instrDoc, text: draftRef.current.instructions };
  const predictInstr = () => predictIn('instruction'), predictText = () => predictIn('text');
  useOwnTasks(mayPredict && ownLesson ? user!.uid : '', itemId, rawTasks, c?.level, classmates.map((x) => x.name));

  // AI at the foot of the task: a quiet line of what could be done next, and, in an empty task, what it could be. The work is
  // written where the task is and changes nothing until it is kept. Not on paper, in a lesson being taught, or for somebody
  // who can't change this lesson.
  const [inPlace] = useState(() => new InPlaceStore());
  useEffect(() => () => inPlace.clear(), [inPlace, classId, itemId]);
  const atWork = useProposal(inPlace, task?.id ?? ''), [checkedAs, setCheckedAs] = useState<Record<string, string>>({});
  const lineHere = canMakeHere && canEdit && !viewer && !session && !preview && !sheet && mode === 'edit' && (isFile || c?.status === 'active') && item?.type !== 'flashcards' && !!task && task.kind !== 'section' && !!draft && editorKey.startsWith(task.id + ':');
  // The task’s own tools wait while what AI made is in its place.
  const held = lineHere && !!atWork;
  useEffect(() => {
    if (!held) return;
    const tools = [...document.querySelectorAll('.lesson-tools-row, .lop-tools')];
    document.documentElement.setAttribute('data-task-held', ''); tools.forEach((x) => x.setAttribute('inert', ''));
    return () => { document.documentElement.removeAttribute('data-task-held'); tools.forEach((x) => x.removeAttribute('inert'));
      // The keyboard's place was in what has gone: it goes on from the line under the task.
      requestAnimationFrame(() => { if (!document.activeElement || document.activeElement === document.body) quietFocus(document.querySelector<HTMLElement>('.task-line button') ?? document.querySelector<HTMLElement>('.task-line')); });
    };
  }, [held]);
  const pageNow = (): TaskPage => { const d = (draftRef.current ?? draft)!, { content, key, activities } = splitKey(d.content); return { title: d.title, instructions: d.instructions, content, key, activities }; };
  const readThrough = (id: string) => requestAnimationFrame(() => { const d = draftRef.current; if (d && openId.current === id) setCheckedAs((was) => ({ ...was, [id]: printOfTask(d) })); });
  /** Puts what was kept in the open task as one step, so Undo takes it back; what somebody else wrote meanwhile stays. */
  const putInPlace = (id: string, after?: () => void): InPlaceWork['put'] => async (to, { from }) => {
    const editor = openEditor(), here = draftRef.current;
    if (!editor || !here || openId.current !== id) return 'We couldn’t change this task just now. Try again.';
    const next = withChange(here, from, to, asEditorWrites(editor));
    if (!next) return 'Somebody else changed the same part of this task, so this doesn’t fit any more. Leave it out, then start again.';
    const around = (w: Words): Around => ({ title: w.title, instructions: w.instructions, instrDoc: w.instrDoc ?? null });
    const notesToo = !!to.notes?.trim() && !notes.trim() && notesFor === id;
    putAiChange(editor, next.content, { ...around(here), ...(notesToo ? { notes: { text: notes, doc: notesDoc } } : {}) }, { ...around(next), ...(notesToo ? { notes: { text: to.notes!, doc: null } } : {}) });
    showUndo('We’ve changed your task.', () => { editor.chain().focus().undo().run(); }, true);
    after?.();
    void flush();
  };
  const helpAt = (id: string): HelpPlace => ({ classId, itemId, taskId: id, file: isFile, save: async () => (await flush()) !== false });
  const startLine = (what: 'finish' | 'key' | 'check') => {
    if (!task) return;
    const id = task.id, at = helpAt(id), page = pageNow();
    inPlace.start(id, page, what === 'finish' ? finishWork(at, putInPlace(id)) : what === 'key' ? keyWork(at, () => page, putInPlace(id)) : checkWork(at, putInPlace(id, () => readThrough(id)), () => readThrough(id)));
  };
  const versionNames = isFile && task ? ['Supported', 'Stretch'].map((v) => `${v} · ${task.title}`) : [];
  const lineNow = useMemo(() => task && draft && { id: task.id, title: draft.title, instructions: draft.instructions, content: draft.content, hasVersion: fam.length > 1 || !!task.variant || /^(Supported|Stretch) · /.test(task.title) || versionNames.some((v) => tasks.some((t) => t.title === v)) }, [task?.id, task?.variant, task?.title, draft, fam.length, tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  const taskAsk = useMemo(() => {
    if (!task) return null;
    const all = tasks.filter((t) => t.kind !== 'section' && (!t.variant || t.family === t.id)), at = all.findIndex((t) => t.id === task.id);
    return at < 0 ? null : { id: task.id, lesson: item?.title ?? '', level: c?.level, ages: c?.learningProfile?.ageGroup, before: all.slice(Math.max(0, at - 3), at), after: all.slice(at + 1, at + 3), names: classmates.map((x) => x.name) };
  }, [task?.id, tasks, item?.title, c?.level, c?.learningProfile?.ageGroup, classmates]); // eslint-disable-line react-hooks/exhaustive-deps

  // The task being edited, in the digital view or on its worksheet page.
  const editFrame = task && draft && editorKey.startsWith(task.id + ':') ? (
              <div className="frame-inner" data-spelling-editor="true" ref={frameInner} onKeyDown={headingKeys}>
                <div className="frame-head">
                  {teachingHere && (
                    <button type="button" className="btn small-btn done-edit" onClick={() => void whenSaved(() => { setEditWhileTeaching(false); })}>
                      Done editing
                    </button>
                  )}
                  {fam.length > 1 && vBadge(task)}
                  {lessonStyleOf(c) === 'exam' && <ExamPartLine n={taskNo} count={questionCount(draft.content)} />}
                  {/* The title's box is as wide as its words: a click in the empty part of its line puts the cursor in it too. */}
                  <div className="task-title-row" onMouseDown={e => { if (e.button || e.target !== e.currentTarget) return; e.preventDefault(); const input = e.currentTarget.querySelector<HTMLInputElement>('.task-title'); input?.focus(); input?.setSelectionRange(input.value.length, input.value.length); }}>
                    {lessonStyleOf(c) === 'young' && taskNo > 0 && <span className="yl-activity-number" aria-hidden="true">{taskNo}</span>}
                    <TitleField writer={() => predictIn('title')} className="task-title input" value={draft.title} placeholder="Task title" aria-label="Task title" onMouseDown={(e) => { const el = e.currentTarget; if (e.button || !el.value || !untouchedTitle(el.value) || titleClicked.current === selected) return; titleClicked.current = selected; e.preventDefault(); el.focus(); el.select(); }} onChange={(e) => change({ title: e.target.value })} onPaste={(e) => { const text = e.clipboardData.getData('text/plain'); if (text.trim().includes('\n') && takeTasks(text, e.clipboardData.getData('text/html'), true)) e.preventDefault(); }} />
                    <div className="aid-row">
                      {task.identity ? <IdentityMark identity={task.identity} onClick={viewer ? undefined : () => setIdOpen(true)} /> : !viewer && (
                        <button type="button" className="aid-add" onClick={() => setIdOpen(true)}>
                          <span className="aid-add-ic" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></span> Add a tag
                        </button>
                      )}
                    </div>
                  </div>
                  {lessonStyleOf(c) === 'young' ? (
                    <div className="yl-instr-edit">
                      <YoungIconPicker value={task.ylIcon} content={draft.content} instructions={draft.instructions} onChange={(ylIcon) => void setFlags(task.id, { ylIcon })} />
                      <InstrEditor classId={media} lessonId={itemId} key={editorKey} pictures={INSTR_PICTURES} places={linkPlaces} onTasks={task.kind !== 'section' ? takeTasks : undefined} doc={(draftRef.current ?? draft).instrDoc} text={(draftRef.current ?? draft).instructions} latest={instrNow} predict={predictInstr} onChange={(instrDoc, instructions) => change({ instrDoc, instructions })} />
                    </div>
                  ) : (
                    <InstrEditor classId={media} lessonId={itemId} key={editorKey} pictures={INSTR_PICTURES} places={linkPlaces} onTasks={task.kind !== 'section' ? takeTasks : undefined} doc={(draftRef.current ?? draft).instrDoc} text={(draftRef.current ?? draft).instructions} latest={instrNow} predict={predictInstr} onChange={(instrDoc, instructions) => change({ instrDoc, instructions })} />
                  )}
                  {/* A paper instruction saved before tasks had one instruction still prints, so it is shown. Nothing adds one. */}
                  {task.kind !== 'section' && savedPaperInstruction(task.print) !== null && (
                    <PaperInstrLine text={savedPaperInstruction(task.print) ?? ''} onSame={viewer ? undefined : async () => {
                      if (await ask('Use the same instruction on paper? The separate paper instruction will be deleted. You can’t undo this.', { ok: 'Use the same on paper', danger: true })) void setFlags(task.id, { print: withoutPaperInstruction(task.print) }).catch(() => setCopyMsg('We couldn’t save your changes. Check your connection and try again.'));
                    }} />
                  )}
                </div>
                <div className="frame-body">
                  <LessonTaskSurface content={draft.content} classId={media} classmates={classmates} layout={task.layout} colScroll={task.colScroll} onExit={flush} after={!viewer && task.kind !== 'section' && opensReady(item) && <LessonStart
                    lesson={(isFile ? 'file/' + itemId : `${classId}/${itemId}`) + (rawTasks.length > 1 ? '/' + task.id : '')}
                    task={rawTasks.length > 1}
                    blank={isBlankTask({ content: draft.content, kind: task.kind, identity: task.identity })}
                    draft={draftInTask && fileDraft ? <DraftLine draft={fileDraft} /> : undefined}
                    onAi={canMakeHere ? () => { replaceBlank.current = task.id; void insertAt(task.id, 'ai'); } : undefined}
                    onImport={canMakeHere ? () => { replaceBlank.current = task.id; void insertAt(task.id, 'import'); } : undefined}
                    aiOff={aiFirst}
                    hasItem={hasItemIn(draft.content)}
                    ideas={lineHere && taskAsk && !draftInTask ? <TaskIdeas ask={taskAsk} onPick={(s) => inPlace.start(task.id, pageNow(), suggestedWork(helpAt(task.id), s, putInPlace(task.id)))} /> : undefined}
                    onOwnAi={canPutText() ? () => setOwnAi('answer') : undefined}
                    onLesson={isFile ? undefined : () => { replaceBlank.current = task.id; void insertAt(task.id, 'lesson'); }}
                    inClass={!isFile}
                    onHub={() => { replaceBlank.current = task.id; void insertAt(task.id, 'hub'); }}
                  />}><TaskEditor
                    row
                    predict={predictText}
                    onTasks={task.kind !== 'section' ? takeTasks : undefined}
                    key={editorKey}
                    onApi={setTaskApi}
                    paperKeys
                    compact
                    upgradeOld
                    content={draft.content}
                    onChange={(content) => change({ content })}
                    classmates={classmates}
                    classId={media}
                    lessonId={itemId}
                    taskContext={draft.instructions}
                    taskTitle={draft.title}
                    lessonTitle={item?.title}
                    test={examHere?.word}
                    games={gamesHere}
                    onNotebook={NOTEBOOK ? (word, sentence) => toNotebook({ type: 'vocab', word, example: sentence }) : undefined}
                    onFlashcards={viewer ? undefined : (sel) => setCardDrafts({ heading: 'Make cards from your selection', drafts: draftsFromSelection(sel.slice, sel.text, sel.block, sel.near, draft.title || task.title) })}
                    places={linkPlaces}
                  /></LessonTaskSurface>
                  {lessonCredits}
                </div>
                {lineHere && lineNow && !isBlankTask({ ...lineNow, kind: task.kind }) && <TaskLine now={lineNow} checked={checkedAs[task.id]} onDo={startLine} onVersion={(level) => inPlace.start(task.id, pageNow(), versionWork(helpAt(task.id), level, (id) => void giveVersion(id)))} />}
                {lineHere && atWork && <InPlace key={task.id} proposal={atWork} classId={media} n={taskNo} />}
              </div>
  ) : null;
  // Presenting, or sharing the screen in a call, is what learners see: live answers stay in the teacher’s own window then.
  const liveReady = !!(task && draft && teachingHere && !editWhileTeaching && !preview && previewKey);
  const livePlace = liveAnswersPlace({ present, popped: !!popout, sharing: sharingScreen });
  const callOn = !isFile && !viewer && callScreenOn && !callFailed && !!c && videoHere && callOpen?.classId === c.id;
  const callHere = callOn && liveReady;
  // Where the call is drawn: over the task on a phone, else in the right pane or its own window. With nowhere
  // to go (the pane closed, or full screen) the call window shows it.
  const callDocked = callHere && (phone || !!popout || (panels.right && !present));
  // Teaching has one top bar (board 09): the class's tools sit in it, between the video room and the
  // mode menu, only on the teaching screen (not while editing during a live lesson).
  const teachScreen = teachingHere && !preview && !editWhileTeaching;
  // On a phone, messages come up above the bar under a task (phone.css).
  useEffect(() => {
    if (!phone || teachScreen) return;
    document.documentElement.setAttribute('data-phone-foot', '');
    return () => document.documentElement.removeAttribute('data-phone-foot');
  }, [phone, teachScreen]);
  // Full screen puts the top bar away, so the class's tools sit in a strip over the task until it comes back.
  const teachOverTask = teachScreen && fullscreen && present;
  // Full screen is read from the back of the room: the whole task card is larger, whatever the teacher's own text size.
  const bigTask = present && !preview && !phone;
  // How a learner signs in, with their PIN: for who edits the class, and never on a screen the class sees.
  const helpJoin = !!c && !session && keepsClass(c, user?.uid) && !sharingScreen && (!present || !!popout);
  const offline = useOffline();
  useOfflineWords(teachingHere && !viewer && LIVE_TEACHER);
  const timerOn = !!(live?.timer && (live.timer.up || live.timer.endsAt > serverNow() - OVER_FOR));
  // One name whether it is on or off: on, it is lit and has a tick. Learners read “Following …” meanwhile.
  const followers = live?.syncRoom ? activeSet?.groups.find((g) => g.id === live.syncRoom)?.name ?? 'This group' : 'Everyone';
  // The bar keeps what is always needed: who is here, a hand going up, and Follow me. Everything else is in the
  // class's tools (components/ClassTools.tsx), at the top of the right-hand pane.
  const teachStatus = teachScreen ? (
    <>
      <LiveChip here={inLesson.length} of={c?.learnerCount ?? 0} since={live?.startedAt?.toMillis?.()} />
      {(hands.length > 0 || stuckN > 0) && (
        <span className="tb-signals">
          {hands.length > 0 && (
            <span className="hands" data-tip={hands.map((h) => h.name).join(', ')} aria-label={`${hands.length} ${hands.length === 1 ? 'hand' : 'hands'} up: ${hands.map((h) => h.name).join(', ')}`}>
              <Icon name="wave" size="15" /> {hands.length}
            </span>
          )}
          {stuckN > 0 && (
            <span className="hands stuck" data-tip={Object.values(signals).filter((x) => x.stuck).map((x) => x.name).join(', ') + ' · stuck'}>
              <UiIcon name="stuck" size={15} /> {stuckN}
            </span>
          )}
        </span>
      )}
    </>
  ) : null;
  // As a learner (src/devices): the devices show this lesson, at the task the teacher is on.
  const deskOf = (me: NonNullable<typeof user>) => ({
    lesson: { classId, itemId, ...(isFile && file ? { file: { id: file.id, owner: file.owner, data: file as unknown as Record<string, unknown> } } : {}) },
    me: { uid: me.uid, email: me.email ?? '', name: me.displayName ?? profile?.displayName ?? '' }, people: classmates, taskId: selected ?? '', ready: () => flush(true),
  });
  // An activity's “As a learner”: the same desk, at that activity, with a device for each part.
  const [deskAsk, setDeskAsk] = useState<DeskAsk>();
  useEffect(() => { if (!preview) setDeskAsk(undefined); }, [preview]);
  const askedDesk = useRef((_: DeskAsk) => {}); askedDesk.current = (ask) => { setDeskAsk(ask); void changeMode('preview'); };
  useEffect(() => (phone || viewer || !canTryAsLearner(lessonMode) ? undefined : onAskDesk((ask) => askedDesk.current(ask))), [phone, viewer, lessonMode]);
  const learnersLink = !isFile && item && !session ? learnersLinkRow(item, nbTopics, () => c && sentLink(c)) : undefined;
  // A phone starts no live lesson: Teach live is a row that says so, and seeing it as one of the learners is beside it.
  const onlyOpens = phone && !viewer && !teachingHere && item?.type === 'lesson' && canTeachLive(lessonMode);
  // In a phone's sheet each row has its icon, as in every sheet.
  const ic = (name: string) => phone && <UiIcon name={name} size={22} />;
  const openTool = (tool: 'edit' | 'answers') => void whenSaved(() => { setActionTool(tool); });
  const aiJobs: ActionTile[] = [
    { id: 'make', icon: 'plus', name: 'Make a task with AI', what: 'Describe a task and we’ll make a draft for you to check.', disabled: !aiPilot || viewer || teachingHere, why: !aiPilot ? 'AI isn’t switched on for your account yet.' : undefined, onClick: () => void insertAt(null, 'ai') },
    { id: 'edit', icon: 'edit', name: 'Edit with AI', what: 'Change the selected task’s wording, instructions or questions.', disabled: viewer || !task, why: !task ? 'Select a task first.' : undefined, onClick: () => openTool('edit') },
    { id: 'answers', icon: 'answers', name: 'Fill in the answer key', what: 'Add missing answers. Your own answers stay as they are.', disabled: viewer, onClick: () => openTool('answers') },
    { id: 'next', icon: 'next', name: 'Suggest next task', what: 'Start from an idea that follows the task you have open.', disabled: viewer, onClick: () => void whenSaved(() => { insertBefore.current = null; setTaskStart(task && task.kind !== 'section' ? task.id : true); }) },
  ];
  // The AI jobs of a computer's Tools menu. A lesson file has its own (FileLessonAi).
  const phoneAi = phone && !isFile && canEdit && !viewer && !session && !teachScreen ? aiJobs : [];
  const mineFile = !!file && file.owner === user?.uid;
  const renameLesson = async () => {
    const title = (await askText('Name the lesson', item!.title, { ok: 'Save' }))?.trim();
    if (title && title !== item!.title) await (file ? renameDoc(file.id, title) : updateItem(classId, itemId, { title })).catch(() => tell('We couldn’t rename the lesson. Check your connection and try again. Its old name is still here.'));
  };
  // The ways to begin that need no writing, in an empty lesson or an empty task on a phone. What they make takes its place.
  const inBlank = (kind: InsertKind) => () => { if (task && isBlankContent) replaceBlank.current = task.id; void insertAt(task && isBlankContent ? task.id : null, kind, kind === 'import'); };
  const phoneStart = <span className="ptl-ways">
    {phoneImport && <button type="button" className="btn primary" onClick={inBlank('import')}><UiIcon name="camera" size={20} />Take a picture of a page</button>}
    {mayWrite && <button type="button" className="btn" onClick={() => { if (!task && item?.type === 'lesson') nameTask.current = 'start'; takePen(); if (!task && item?.type !== 'lesson') void insertAt(null, 'blank'); }}><UiIcon name="edit" size={20} />Write a task</button>}
    {phoneImport && <button type="button" className="btn" onClick={inBlank('ai')}><AiMark size={18} />Make a task with AI</button>}
    <button type="button" className="btn" onClick={inBlank('lesson')}><UiIcon name="copyall" size={20} />From another lesson</button>
    {aiFirst && <AiOffLine />}
  </span>;
  const inClassHere = !isFile && !session && !viewer && !!c && !!item, own = inClassHere && canEdit;
  const copyHere = file ? () => void flush().then((ok) => { if (!ok) throw new Error('unsaved'); return copyBeside(file, { uid: user!.uid, name: user!.displayName || 'Teacher' }); }).then(() => showToast('The copy is in My Files.')).catch(() => setCopyMsg('We couldn’t make the copy. Try again. Your lesson is still here.'))
    : () => void copyLesson(classId, itemId, classId, { title: copyName(item!.title) }).then(() => setCopyMsg('The copy is in this class. Learners can’t see it until you show it.')).catch(() => setCopyMsg('We couldn’t make the copy. Try again. Your lesson is still here.'));
  // The lesson's rows in every menu of this page: File, ••• and a phone's sheet (lib/lessonMenu.ts has their names and order).
  const binHere = keeps && canEdit && !viewer && !session;
  const lessonCan: LessonCan = !item ? {} : {
    recap: recapHere && (() => setRecapOpen(true)),
    print: prints && (() => void whenSaved(() => { setWorksheet(true); })),
    offline: canPrint(lessonMode) && { run: () => void downloadOffline(), disabled: offlineBusy },
    ...(viewer || teachScreen ? {} : {
      [item.hidden ? 'show' : 'hide']: own && (() => void setSeen(c!, item, !item.hidden)),
      [item.locked ? 'unlock' : 'lock']: own && (() => void (async () => { if (item.locked || (await mayClose(classId, [item], 'Lock'))) await updateItem(classId, itemId, { locked: !item.locked }).catch(() => tell('We couldn’t change the lesson. Check your connection and try again.')); })()),
      [dateRow(item)]: own && !isMaterial(item) && (() => setDating(true)),
      share: isFile ? onShare && (() => void whenSaved(onShare)) : inClassHere && keeps && (() => void whenSaved(() => setSharingLesson(true))),
      learnersLink: asHow(learnersLink), fileLink: file && asHow(fileLinkRows(file)[0]),
      rename: canEdit && (phone ? (own || mineFile) && (() => void renameLesson()) : () => document.querySelector<HTMLInputElement>('.suite-topbar .suite-title input')?.focus()),
      // On a phone the lesson types are a list of their own. On a computer they open beside their row (LessonMenus).
      type: canEdit && !isAlone(item) && !session && (() => openMenuAt(exportRef.current?.querySelector('button') ?? document.body, kindChoices(kindOfItem(item), pickType, !isFile))),
      copy: canEdit && !session && copyHere, toClass: isFile && profile?.role === 'teacher' && withClasses && (() => void whenSaved(() => setAddingFile(true))), toOtherClass: inClassHere && (() => void whenSaved(() => setCopyingLesson(true))),
      plan: planOffered && (() => void whenSaved(() => { flushNotes(); setPlanPrint(true); })), slides: (phone || mode === 'edit') && (() => void whenSaved(() => { setSlides(true); })),
      bin: binHere && (() => setBinOpen(true)),
      remove: inClassHere && keeps && (() => void askDelete(classId, item, user?.uid).then((ok) => { if (ok) void deleteWithUndo(classId, item).then(() => navigate(`/class/${classId}`)).catch(() => tell('We couldn’t delete the lesson. Check your connection and try again.')); })),
    }),
  };
  const moreRows = (role?: 'menuitem') => (
    <>
      {phone && !teachScreen && canEdit && !viewer && <>
        {taskUndo && <button role={role} onClick={() => (setExportOpen(false), void taskUndo.back())}>{ic('undo')}Undo<span className="hint" style={{ display: 'block' }}>{taskUndo.label}</span></button>}
      </>}
      {phone && !viewer && !teachingHere && user && canTryAsLearner(lessonMode) && <button role={role} onClick={() => (setExportOpen(false), setAsOpen(true))}>{ic('eye')}As a learner</button>}
      {/* Teaching from a phone: what the task list has on a computer. */}
      {phone && teachScreen && !viewer && task && task.kind !== 'section' && rowMenu(task).length > 0 && <>
        <span className="menu-label">This task</span>
        {rowMenu(task).map((r) => r !== 'sep' && <button key={r.label} role={role} onClick={r.onClick}>{r.icon && ic(r.icon)}{r.label}</button>)}
        <span className="menu-sep" aria-hidden="true" />
      </>}
      {!viewer && (
        <button role={role} onClick={() => (setExportOpen(false), setGroupsOpen(true))}>{ic('groups')}
          Groups
        </button>
      )}
      {phoneImport && !teachScreen && <>
        <span className="menu-sep" aria-hidden="true" />
        <button role={role} onClick={phoneImport}>{ic('camera')}
          Take a picture to import a task…
          <span className="hint" style={{ display: 'block' }}>A page from a book or a worksheet</span>
        </button>
      </>}
      {phoneAi.map((t) => <button key={t.id} role={role} disabled={t.disabled} onClick={() => (setExportOpen(false), t.onClick())}>{ic('ai')}{`${t.name}…`}</button>)}
      {!phone && <button role={role} onClick={() => (setExportOpen(false), openShortcuts())}>
        Keyboard shortcuts
      </button>}
      {!viewer && mode === 'edit' && (
        <button role={role} onClick={() => (setExportOpen(false), void lessonCards())}>{ic('cards')}
          Make flashcards…
          <span className="hint" style={{ display: 'block' }}>
            From the word bank, gap answers, glossary and definitions
          </span>
        </button>
      )}
      <span className="menu-sep" aria-hidden="true" />
      {planOffered && <button role={role} onClick={() => (setExportOpen(false), showPlan(!planShown))}>{ic('board')}
        {planShown ? 'Close the lesson plan' : 'Lesson plan'}
        <span className="hint" style={{ display: 'block' }}>
          Aims, stages and procedure, made from this lesson
        </span>
      </button>}
      {phone && !teachScreen && <>
        {canNotebook && <button role={role} onClick={() => { setExportOpen(false); void whenSaved(() => { nb.toggle(); }); }}>{ic('notebook')}{nb.open ? 'Close the notebook' : 'Notebook'}</button>}
        <button role={role} onClick={() => { setExportOpen(false); void whenSaved(() => { navigate('/people'); }); }}>{ic('message')}Messages</button>
        {learnersLink && !viewer && hasReports(lessonMode) && <button role={role} onClick={() => (setExportOpen(false), setInsightsOpen(true))}>{ic('poll')}How learners are doing…</button>}
      </>}
      {c && !viewer && !isFile && item && videoHere && <RecordingsItem role={role} icon={ic('videoPlay')} classId={classId} onOpen={() => (setExportOpen(false), setRecordingsOpen(true))} />}
      <span className="menu-sep" aria-hidden="true" />
      {lessonRows(lessonCan).map((r, i) => r === 'sep' ? <span key={i} className="menu-sep" aria-hidden="true" /> : (
        <button key={r.do} role={role} className={r.danger ? 'danger' : undefined} disabled={r.disabled} onClick={() => { setExportOpen(false); r.onClick(); }}>{ic(r.icon!)}{r.label}{r.hint && <span className="hint" style={{ display: 'block' }}>{r.hint}</span>}</button>
      ))}
      {onlyOpens && <>
        <span className="menu-sep" aria-hidden="true" />
        <button role={role} aria-label="Teach live" aria-description="On a computer or tablet" onClick={() => (setExportOpen(false), void changeMode('teach'))}>{ic('present')}Teach live<span className="hint" style={{ display: 'block' }}>On a computer or tablet</span></button>
      </>}
    </>
  );
  const toolsInPane = teachScreen && panels.right && !panels.compact && !phone && !present && ((callDocked && !popout) || (liveReady && !!livePlace.page));
  const closeTools = () => (setToolsOpen(false), setTimerMenu(false), setExportOpen(false));
  const useTool = (act: () => void) => () => (closeTools(), act());
  // Start video, in the tools: the call takes their place.
  useEffect(() => { if (callHere) { closeTools(); setPhoneSheet(null); } }, [callHere]); // eslint-disable-line react-hooks/exhaustive-deps
  const pollNow = !!(live?.poll?.open || live?.liveQuiz);
  // Where the video will be: over every tab of the pane until the call starts.
  const videoStart = c && videoHere && !callDocked ? <TeacherLiveVideo c={c} live={live} teachingHere groupSets={groupSets} docked={callDocked} only="buttons" /> : null;
  // A quick note to yourself: never on the page the class sees or a shared screen. Presenting, it is in your own window.
  const mayNote = teachScreen && !viewer && !session && !isFile && !phone && !!user, canNote = mayNote && !present && !sharingScreen;
  const noteBox = user && <QuickNote classId={classId} itemId={itemId} uid={user.uid} draft={noteDraft} doc={canNote ? undefined : popout?.window.document} />;
  const classToolList: ClassTool[] = [
    { id: 'timer', icon: 'timer', label: 'Timer', on: timerOn || timerMenu, opens: timerMenu, onClick: () => { setExportOpen(false); setPollOpen(false); setNoteOpen(false); setTimerMenu((v) => !v); } },
    { id: 'pick', icon: 'pick', label: 'Pick', name: 'Pick a learner', on: !!picking, note: picking || undefined, onClick: pickLearner },
    ...(canNote ? [{ id: 'note', icon: 'edit', label: 'Note to yourself', on: noteOpen, opens: noteOpen, onClick: () => { setTimerMenu(false); setExportOpen(false); setPollOpen(false); setNoteOpen((v) => !v); } }] : []),
    { id: 'poll', icon: 'poll', label: 'Poll', name: pollNow ? 'Poll, open now' : 'Poll', on: pollNow || pollOpen, opens: pollOpen, onClick: () => { setTimerMenu(false); setExportOpen(false); setNoteOpen(false); setPollOpen((v) => !v); } },
    { id: 'race', icon: 'cards', label: 'Flashcards race', name: race ? 'Flashcards race, on now' : 'Flashcards race', on: !!race, onClick: useTool(() => setRaceOpen(true)) },
    ...(session ? [] : [{ id: 'announce', icon: 'announce', label: 'Tell your class', onClick: useTool(() => setAnnouncing(true)) }]),
    ...(c ? [{ id: 'code', icon: 'qr', label: session?.code ? `${session.code.slice(0, 3)} ${session.code.slice(3)}` : 'Code', name: session?.code ? `Lesson code ${session.code}. Show it large, with its QR code` : 'Show the class code and its QR code', onClick: useTool(() => setProjectQr(true)) }] : []),
    ...(phone ? [] : [{ id: 'full', icon: present ? 'fullscreenOff' : 'fullscreen', label: present ? 'Leave' : 'Full screen', name: present ? 'Leave full screen (Esc)' : tipOf('Full screen', 'fullScreen'), on: present, onClick: useTool(() => void changeMode(present ? 'teach' : 'present')) }]),
    ...(canNotebook ? [{ id: 'notebook', icon: 'notebook', label: 'Notebook', on: nb.open, onClick: useTool(() => void whenSaved(() => { nb.toggle(); })) }] : []),
  ];
  const timerSettings = <TimerMenu timer={live?.timer} running={timerOn} onStart={startTimer} onCountUp={startCountUp} onAdd={() => addTime(60)} onStop={stopTimer} up={!!live?.timer?.up} />;
  const moreTools = <>
    {(!phone || mayWrite) && <button onClick={useTool(() => { if (phone) takePen(); else setEditWhileTeaching(true); })}>Edit the lesson<span className="hint" style={{ display: 'block' }}>Your class stays live while you make changes</span></button>}
    {canTryAsLearner(lessonMode) && <button onClick={useTool(() => (phone ? setAsOpen(true) : void changeMode('preview')))}>{ic('revealAll')}{tr('As a learner')}<span className="hint" style={{ display: 'block' }}>{tr('Try the lesson as a learner sees it')}</span></button>}
    {/* Live answers never show on the presented page: in full screen they open in the teacher’s own window. */}
    {popout ? <button onClick={useTool(dock)}>{ic('smallWindow')}Put live answers back in the lesson</button> : !toolsInPane && !phone && <button onClick={useTool(() => void popOut())}>{ic('smallWindow')}{present ? 'Live answers in a separate window' : 'Open live answers in a separate window'}</button>}
    {moreRows()}
  </>;
  const classTools = teachScreen ? (
    <ClassTools
      rootRef={toolsInPane ? toolsRef : undefined}
      tools={classToolList}
      inPane={toolsInPane}
      video={!toolsInPane && videoStart}
      moreOpen={exportOpen}
      onMore={() => { setTimerMenu(false); setExportOpen((v) => !v); }}
      more={moreTools}
    >
      {timerMenu && timerSettings}
      {noteOpen && canNote && noteBox}
      {pollOpen && <PollPane classId={classId} poll={live?.poll} here={inLesson.length} />}
    </ClassTools>
  ) : null;
  const toolsNote = timerOn ? <TimerLeft timer={live?.timer} quiet={present} /> : undefined;
  const toolsShown = !toolsInPane && (toolsOpen || timerMenu);
  const whoFollows = activeSet && fam.length > 1 && (
    <NSelect className="sync-who" value={live?.syncRoom ?? ''} aria-label="Who follows you" onChange={(e) => syncWho(e.target.value || null)}>
      <option value="">Whole class</option>
      {activeSet.groups.map((g) => (
        <option key={g.id} value={g.id}>
          {g.name}
        </option>
      ))}
    </NSelect>
  );
  const teachTools = teachScreen ? (
    <span className="tb-teach" role="group" aria-label="Teaching tools">
      <button type="button" className={'tb-sync' + (live?.sync ? ' on' : '')} aria-pressed={!!live?.sync} aria-label="Follow me" onClick={toggleSync} data-tip={live?.sync ? `${followers} follows you to each task. Click to let them choose their own task` : 'Bring everyone to your task, and keep them with you'}>
        <UiIcon name={live?.sync ? 'check' : 'followMe'} size={16} />
        <span className="tbar-label">Follow me: {live?.sync ? 'on' : 'off'}</span>
      </button>
      {whoFollows}
      {timerOn && !live?.timer?.up && !present && <button type="button" className="tb-more" aria-label="+1 minute" data-tip="Give everyone a minute more on the timer" onClick={() => addTime(60)}><UiIcon name="timer" size={16} />+1 min</button>}
      {!toolsInPane && (
        <span className="menu-anchor" ref={toolsRef}>
          <button type="button" className={'tb-more' + (toolsShown ? ' on' : '')} aria-expanded={toolsShown} aria-label="Class tools" data-tip="Class tools" onClick={() => (toolsShown ? closeTools() : setToolsOpen(true))}>
            <UiIcon name="tools" size={16} />
            {toolsNote ?? <span className="tbar-label">Class tools</span>}
            <Chevron open={toolsShown} />
          </button>
          {toolsShown && <div className="ct-pop">{classTools}</div>}
        </span>
      )}
    </span>
  ) : null;
  // What learners didn’t catch, with names at a press: only where the class can’t see it. Full screen and a shared screen are
  // what learners see, and so is the page while the live answers have a window of their own.
  const since = live?.startedAt?.toMillis?.() ?? Infinity, ownScreen = useMemo(() => (teachScreen && !present && !sharingScreen && !popout ? { since } : null), [teachScreen, present, sharingScreen, !!popout, since]);
  const livePanel = task && draft && previewKey && liveReady && livePlace.render ? (
            <LivePanel
              classId={classId}
              taskId={task.id}
              content={previewKey.content}
              name={task.title || 'Untitled task'}
              asks={task.instructions}
              answerKey={previewKey.key}
              presence={inLesson}
              exam={examNow}
              seeLearners={seeLearners}
              revealedIds={singles}
              onRevealQuestion={toggleSingle}
              signals={signals}
              codes={c?.codes ?? DEFAULT_CODES}
              annotations={teacherAnns}
              show={seeWork} onShown={() => setSeeWork(null)}
              onSpotlight={(qid, text) => setLive(classId, { spotlight: { taskId: task.id, qid, text, at: Date.now() } })}
              top={toolsInPane && !popout && !callDocked ? classTools : undefined}
              pane={{ ...(popout && !callDocked ? { only: ['people', 'task'], tab: popTab, onTab: setPopTab } : { tab: paneTab, onTab: setPaneTab }), hand: hands.length + stuckN > 0, note: toolsNote, onClose: phone && panels.right ? panels.toggleRight : undefined, video: videoStart, chat: lessonChat, task: nb.open && canNotebook ? 'Page' : undefined }}
              instead={nb.open && canNotebook ? <div ref={setNbPane} /> : undefined}
              missed={popout ? <MissedInTask classId={classId} taskId={task.id} content={previewKey.content} since={since} /> : undefined}
              tools={draft && pickWayNow ? <>
                <PlayWithSwitch p={playWith} />
                {picksIn(draft.content).length > 0 && <PickPlay content={draft.content} way={pickWayNow} onChange={(content) => change({ content })} />}
                <MiniTools content={draft.content} way={pickWayNow} finals={finals} playing={playWith.plays} one={(c?.learnerCount ?? classmates.length) === 1} onChange={(content) => change({ content })} />
              </> : undefined}
              people={callDocked ? undefined :
                <div className="lp-people">
                  <span className="session-count">
                    {offline ? 'You’re offline, so we can’t see who is here.' : <><span className="live-dot" aria-hidden="true" />
                    {inLesson.length} of {c?.learnerCount ?? 0} in this lesson</>}
                  </span>
                  <span className="session-people">
                    {online.length === 0 && <span className="hint">{session ? `No learners here yet. They join with the lesson code ${session.code ?? ''}.` : c?.learnerCount === 0 ? 'No learners yet. Add their names in the class first.' : `No learners online yet. They sign in with the class code ${c?.classCode}, their name and their PIN.`}</span>}
                    {asking.map((p) => (
                      <span key={p.id} className={'person' + (p.itemId === itemId ? '' : ' elsewhere') + (signals[p.id]?.hand ? ' hand' : '') + (signals[p.id]?.stuck ? ' stuck' : '')} data-tip={p.itemId === itemId ? (!seeLearners ? `${p.name} · in this lesson` : `${p.name} · ${tasks.find((t) => t.id === p.taskId)?.title ?? 'in this lesson'}`) + (signals[p.id]?.hand ? ' · hand up' : '') + (signals[p.id]?.stuck ? ' · stuck' : '') : `${p.name} · online, not in this lesson`}>
                        <Avatar k={p.avatar} name={p.name} size={24} className="avatar-24" />
                        <span className="pname">{shortName(p.name, online.map((x) => x.name))}
                          {signals[p.id]?.hand && <span className="psig"><Icon name="wave" size="14" />Hand up</span>}
                          {signals[p.id]?.stuck && <span className="psig"><UiIcon name="stuck" size={14} />Stuck</span>}
                        </span>
                        {seeLearners && p.itemId === itemId && p.taskId !== selected && tasks.some((t) => t.id === p.taskId) && <span className="ptask">Task {numberInList(p.taskId)}</span>}
                        {(signals[p.id]?.hand || signals[p.id]?.stuck) && <button type="button" className="btn small-btn pseen" aria-label={`Seen, ${p.name}`} data-tip={signals[p.id]?.hand ? 'Lowers their hand' : 'Takes “Stuck” away'} onClick={() => void clearSignal(classId, p.id)}>Seen</button>}
                      </span>
                    ))}
                    {c && !session && away.map((m) => {
                      const row = (button?: ReactNode) => <span className="person away"><Avatar name={m.name} size={24} className="avatar-24" /><span className="pname">{m.name}</span>{button ?? <span className="ptask">Not here</span>}</span>;
                      return helpJoin ? <JoinHelp key={m.id} c={c} id={m.id} name={m.name} row={row} /> : <Fragment key={m.id}>{row()}</Fragment>;
                    })}
                  </span>
                  {hands.length > 1 && (
                    <span className="hint">
                      <Icon name="wave" size="14" /> {hands.length} hands up ·{' '}
                      <button type="button" className="btn link small" onClick={() => clearAllHands(classId, signalUids.filter((u) => signals[u]?.hand))}>
                        Lower all
                      </button>
                    </span>
                  )}
                </div>
              }
              rooms={activeSet?.groups}
              only={gridOnly}
              tagOf={tagOf}
              copies={copies}
              onPopOut={popout || callDocked ? undefined : popOut}
              popoutBlocked={popoutBlocked}
            />
          ) : null;
  // Its task is on the screen, or there is none to wait for.
  const drawn = !!item && !!(planShown || boardView || (task && draft && editorKey.startsWith(task.id + ':')));
  useDrawn(drawn);
  // So the first Add, Print or Share opens at once. Never before the lesson is on the screen: on a slow line it would hold that up.
  useEffect(() => (drawn ? fetchNextPage(fetchLessonWindows) : undefined), [drawn]);
  if (item?.type === 'flashcards') return <FlashItemTeacher c={c} item={item} />;
  if (!isFile && item === null && !ending) return (
    <div className="shell classes-shell" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text }}>
      <TopBar title="Lesson" path={[{ label: 'Classes', to: '/classes' }, ...(session ? [] : [{ label: c?.name ?? 'Class', to: `/class/${classId}` }])]} />
      <ClassMissing title={offline ? 'We couldn’t reach the lesson' : 'We couldn’t find this lesson'} back={session ? { label: 'Back to Lessons', to: '/lessons' } : { label: 'Back to the class', to: `/class/${classId}` }}>
        {offline ? 'You’re offline. The lesson opens when you’re back online.' : 'The lesson may have been deleted, or the link may be wrong.'}
      </ClassMissing>
    </div>
  );
  if (!isFile && item && besidePage(item)) return <BesideTeacher c={c} item={item} />;
  // The Actions panel (top bar): one tile for each AI job on this lesson. Each opens its own window.
  const editing = mode === 'edit' && !boardView && !nb.open;
  const actionTiles: ActionTile[] = [
    ...(editing ? [
      ...aiJobs,
      { id: 'insights', icon: 'poll', name: 'How learners are doing', what: 'See how your learners did and what to do next.', disabled: viewer, onClick: () => setInsightsOpen(true) },
    ] as ActionTile[] : []),
    ...(mode === 'edit' && !viewer && !teachingHere ? [{ id: 'own-ai', icon: 'copyall', name: 'Use your own AI…', what: 'Copy this task into the AI chat you use, then paste the answer here.', onClick: openOwnAi }] : []),
  ];
  // The offline lesson: from the bar's ••• menu and File › Download.
  const downloadOffline = async () => {
    if (offlineBusy) return;
    setOfflineBusy(true);
    try {
      if (await flush() === false) return void tell('We couldn’t save your last changes, so the lesson isn’t downloaded yet. Check your connection and try again. Your work is still here.');
      const { downloadOfflineLesson } = await import('../offline/export');
      const say = await downloadOfflineLesson(file ? { doc: file } : { lesson: { classId, itemId, className: c?.name || '', title: item?.title || 'Lesson', topic: '', at: 0, editors: {} } });
      if (say) void tell(say);
    } catch { void tell('We couldn’t download the lesson. Refresh the page and try again. Your lesson is still here.'); }
    finally { setOfflineBusy(false); }
  };
  // The task pane (TaskPane): what it holds follows where you are and what the task holds. With nothing
  // to hold it says how to fill it.
  const paperView = sheet && mode === 'edit' && !preview && !planShown;
  const planLesson = item && planOffered ? { classId, itemId, title: item.title, tasks, item, cls: c, isFile, teacher: profile?.displayName || user?.displayName || '', accent: th.accent, media, style: lessonStyleOf(c) } : null;
  const paneContent = draft?.content ?? null;
  // Test is for self-practice made here, not an activity on its own or a PDF given to the class.
  const canBeTest = !!item && !isFile && !viewer && task?.kind !== 'section' && (isTest(item) || (kindOfItem(item) === 'self' && !isAlone(item) && !item.givenPdf && !tasks.some((t) => t.exam)));
  // Not a hook: this is below the early returns above.
  const givenCheck = item?.givenPdf && !isFile ? { quiet: !!item.givenPdf.quiet, set: (quiet: boolean) => void updateItem(classId, itemId, { givenPdf: { ...item.givenPdf!, quiet } }).catch(() => tell('We couldn’t save that just now. Check your connection and try again.')) } : undefined;
  const pane = paneParts({ live: item?.type === 'lesson' && canTeachLive(lessonMode), checks: checksAnswers(lessonMode), paper: paperView, content: task?.kind === 'section' ? null : paneContent, versions: fam.length, exam: !!item && !isTest(item) && task?.kind !== 'section' && (item.type === 'exam' || !!task?.exam), test: canBeTest });
  // Changing the lesson's type changes only what it offers and the view it opens in.
  const typeFailed = () => void tell('We couldn’t change the lesson. Check your connection and try again. Your lesson is still as it was.');
  const changeMyType = (to: LessonMode) => { if (lessonMode) void switchLessonMode(file ? { fileId: file.id } : { classId, itemId }, lessonMode, to).then((done) => { if (done && mode === 'edit') setSheet(plansOnPaper(to)); }).catch(typeFailed); };
  const pickType = (to: LessonMode | 'self') => (to !== 'self' && (isFile || lessonMode) ? changeMyType(to) : !isFile && item && void changeKind(classId, item, to).catch(typeFailed));
  const nbShown = nb.open && canNotebook;
  const settingsHere = !!task && !!draft && !viewer && !preview && !(teachingHere && !editWhileTeaching);
  // Every task has a pane, with how it prints in both views; a heading has none.
  const settingsEmpty = settingsHere && (planShown || (nbShown ? c?.status !== 'active' : !pane.any && !pane.paper && task?.kind === 'section'));
  const settingsOpen = settingsHere && !settingsEmpty;
  // The accessibility check stands in the pane until it is closed, as in Collab; with no pane it is a window.
  const a11yInPane = settingsOpen && panels.right && !panels.compact;
  const checkLesson = () => { if (settingsOpen && !panels.right && !panels.compact) panels.toggleRight(); lessonA11y.close(); quickNotes.close(); lessonCheck.open(); };
  const openNotes = () => { if (settingsOpen && !panels.right && !panels.compact) panels.toggleRight(); lessonA11y.close(); lessonCheck.close(); quickNotes.open(); };
  hereCommands.current = item && !viewer && (!phone || mayWrite) && !teachScreen && !present && !boardView && mode !== 'teach' ? [{ title: 'Check this lesson', sub: 'Tools', icon: 'check', keys: CHECK_KEYS.join(' '), run: checkLesson }, ...(quickNotes.count ? [{ title: 'Notes to yourself', sub: 'From teaching this lesson', icon: 'edit', keys: 'private note reminder quick', run: openNotes }] : [])] : [];
  // Editing during the lesson: the class video stays, over the tabs of the settings.
  const callEditing = callOn && teachingHere && editWhileTeaching && settingsOpen && panels.right && !panels.compact && !phone;
  // The menus under the top bar (File, Edit, View…): only while building the lesson.
  const phoneRows: DocumentMenuItem[] = !writing ? [] : [
    { label: 'Tasks', icon: 'toc', run: () => setPhoneOpen('tasks') },
    ...(!planShown && !settingsEmpty ? [{ label: 'Task settings', icon: 'settings', run: () => setPhoneOpen('settings') }] : []),
    ...(!planShown ? [{ label: 'Your notes', icon: 'edit', keys: ['teacher’s notes'], run: () => setPhoneOpen('notes') }] : []),
  ];
  const menus = item && !viewer && (!phone || writing) && !teachScreen && !present && !boardView ? <LessonMenus
    oneButton={phone} first={phoneRows}
    api={planShown ? null : taskApi}
    canEdit={canEdit && !viewer}
    isFile={isFile}
    canTryAsLearner={canTryAsLearner(lessonMode)}
    isLesson={item.type === 'lesson'}
    view={{ editing: mode === 'edit' && !nb.open && !planShown, learner: mode === 'preview', paper: paperView, plan: planShown, taskList: panels.left, settings: panels.right && !settingsEmpty, noSettings: settingsEmpty, notes: notesPane.open && !planShown }}
    plan={planOffered ? { show: showPlan } : undefined}
    density={{ value: density, set: chooseDensity }}
    hasTask={!!task && task.kind !== 'section' && !nb.open}
    newTask={() => void insertAt(null, 'blank')}
    type={isFile ? (lessonMode ? { value: lessonMode, inClass: false, set: pickType } : undefined) : isAlone(item) ? undefined : { value: kindOfItem(item), inClass: true, set: pickType }}
    lesson={lessonCan}
    duplicateTask={() => { if (task) void duplicate([task]); }}
    copyAsText={copyAsText}
    copyTask={!isFile && !session ? () => { if (task) setCopyTask(task); } : undefined}
    edit={() => (setPlanOpen(false), void changeMode('edit'))}
    asLearner={() => void changeMode(mode === 'preview' ? 'edit' : 'preview')}
    paper={showPaper}
    toggleTaskList={solo ? undefined : panels.toggleLeft}
    toggleSettings={panels.toggleRight}
    toggleNotes={() => { if (planShown) { setPlanOpen(false); notesPane.show(); } else notesPane.toggle(); }}
    find={lessonTools.openFind}
    copyFormatting={lessonTools.copyFormatting}
    applyFormatting={lessonTools.applyFormatting}
    hasFormatting={lessonTools.hasFormatting}
    specialCharacters={() => setCharsOpen(true)}
    flashcards={!isFile ? () => void lessonCards() : undefined}
    teachLive={!isFile && item.type === 'lesson' && canTeachLive(lessonMode) ? () => void changeMode('teach') : undefined}
    groups={!isFile ? () => setGroupsOpen(true) : undefined}
    insights={!isFile && hasReports(lessonMode) ? () => setInsightsOpen(true) : undefined}
    versionHistory={task && draft ? () => void whenSaved(() => { setVersionsOpen(true); }) : undefined}
    taskUndo={taskUndo}
    taskRedo={taskRedo}
    deleteTask={task && task.kind !== 'section' ? () => void remove(task) : undefined}
    versions={task && task.kind !== 'section' ? halvesIn(task) ? (['A', 'B'] as const).map(l => ({ id: `${task.id}~half-${l}`, label: `Learner ${l}`, on: half === l })) : fam.map(t => ({ id: t.id, label: vLabel(t), on: t.id === task.id })) : undefined}
    openVersion={(id) => { const h = HALF_ID.exec(id); if (h) setLessonLetter(h[1]); else void select(id); }}
    whoSees={!isFile && task && task.kind !== 'section' ? () => setTaskDialog('who') : undefined}
    taskVersions={task && task.kind !== 'section' ? fam.length > 1 ? { label: 'Versions…', run: () => setTaskDialog('versions') } : { label: 'Make Version B', run: () => void newVersion('B') } : undefined}
    afterCheck={givenCheck ? { given: true, value: givenCheck.quiet ? 'none' : 'reveal', set: (v) => givenCheck.set(v === 'none') } : task && task.kind !== 'section' && checksAnswers(lessonMode) && !isTest(item) ? { value: task.afterCheck ?? 'reveal', set: (afterCheck) => void setFlags(task.id, { afterCheck }) } : undefined}
    videoRoom={!isFile && videoHere && c?.video?.url && !c.video.paused && !noVideoUntil(c) ? () => void joinClassVideo(c, true) : undefined}
    videoNote={isFile || !videoHere ? undefined : c && !c.video?.url ? 'Video room: ready in a few minutes' : noVideoUntil(c) ? `${VIDEO_USED}. ${startsAgain(noVideoUntil(c)!)}.` : c?.video?.paused ? 'Video paused until next month' : undefined}
    ai={(isFile ? fileAiTiles : actionTiles.filter(t => t.id !== 'insights')).map(t => ({ label: /…$/.test(t.name) ? t.name : t.name + '…', icon: t.id === 'own-ai' || t.id === 'resume' ? t.icon as string : 'ai', keys: [t.what, 'ai', 'actions'], disabled: t.disabled, run: isFile && t.id === 'next' ? () => void insertAt(null, 'ai') : t.onClick }))}
    teachExtra={isFile ? fileRows.teach : undefined}
    formatExtra={isFile ? fileRows.format : undefined}
    accessibility={() => { if (settingsOpen && !panels.right && !panels.compact) panels.toggleRight(); lessonCheck.close(); quickNotes.close(); lessonA11y.open(); }}
    check={checkLesson}
    lessonWords={() => tasks.reduce((n, t) => n + (t.id === task?.id && draft ? wordCount(draft.content) : t.content ? wordCount(t.content) : 0), 0)}
  /> : null;
  const menuBar = phone ? null : menus; // on a phone they are one button, in the bar while it is written
  // One row of text tools for the whole lesson, under its menus: the same place whatever is being edited.
  // With no task being edited it shows the same tools, disabled. The lesson plan has none: a stage's notes bring their own.
  const toolRow = menuBar && mode === 'edit' && !planShown ? (
    <div className="lesson-tools-row">
      <RowUndo editor={taskApi?.editor ?? null} task={taskUndo} again={taskRedo} />
      <div className="lesson-tools-row__host" ref={setRowHost} />
      <IdleToolRow />
      <FoldTop />
    </div>
  ) : null;
  /** What the open task has to set: the pane at the right, and a sheet on a phone. */
  const taskPane = () => task && draft && <TaskPane
      liveGrouping={live?.groupSetId ?? null}
      parts={pane}
      live={item?.type === 'lesson'}
      file={isFile}
      classId={classId}
      itemId={itemId}
      task={task}
      tasks={tasks}
      content={draft.content}
      title={draft.title}
      instruction={draft.instructions}
      teaching={teachingHere}
      sets={groupSets}
      roster={classmates}
      here={hereIds}
      onOpenGroups={(start) => { setGroupsStart(start); setGroupsOpen(true); }}
      onMakeVersion={(partners) => void newVersion('B', partners)}
      onOneVersion={() => void oneVersion()}
      onOpenVersion={(id) => void select(id)}
      easier={easier}
      classChecksSpelling={resolveSpelling(c?.spelling, item?.spelling).enabled}
      onContent={(content) => { change({ content }); setEditorKey(task.id + ':' + Date.now() + ':spelling'); }}
      before={panels.compact && !phone && <button className="btn small-btn compact-panel-close" onClick={panels.toggleRight}>Close task settings</button>}
      // Only in an exam. A task already in exam mode elsewhere keeps it, so it can be turned off.
      isTest={isTest(item)}
      given={givenCheck}
      exam={item && (pane.exam || pane.test) ? <ExamSettings classId={classId} item={item} task={task} roster={classmates} /> : undefined}
      time={paperView || task.kind === 'section' ? undefined : lessonTime.setting(fam[0]?.id ?? task.id)}
      paper={pane.paper && !noPaper ? <PaperSettings key={task.id} content={draft.content} look={task.print ?? {}} online={paperView ? sheetData?.byId[task.id]?.online : undefined} young={lessonStyleOf(c) === 'young'} onChange={(print) => void setFlags(task.id, { print }).catch(() => void tell('We couldn’t save your changes. Check your connection and try again.'))} onPlace={(place) => setPaperPlace(task.id, place)} /> : undefined}
    />;
  // The lesson's title, once, in the top bar: renamed where it shows.
  // A lesson file’s name is in DocPage’s bar, which renames it as every other file.
  const titleEditable = !!item && !session && canEdit && !viewer && !preview && !(teachingHere && !editWhileTeaching);
  const titleField = !item ? (item === undefined && cameTo?.title) || '…' : titleEditable ? <FileName key={itemId} label="Lesson title" next=".frame-head input.task-title" value={item.title} onSave={(title) => updateItem(classId, itemId, { title })} /> : item.title;
  // Teaching from a phone, the bar says which task is on, and pressing it lists the lesson's tasks.
  const backToVideo = phone && teachScreen && !!videoStart && !callOpen && wasInVideo(classId); // the page was opened again in the middle: the way back stands where the video was
  const phoneTeach = phone && teachScreen, taskCount = taskList.filter((x) => !isVariant(x)).length;
  // Not teaching, a phone has no list of tasks: the open task has its own •••, with the rows of its row on a computer.
  const taskMore = phone && !teachScreen && preview && canEdit && !viewer && task && task.kind !== 'section' ? <span className="task-more"><MoreButton label={`More for ${task.title || 'Untitled task'}`} items={() => [...(mayFix ? [{ label: 'Correct words', icon: 'edit', onClick: () => setFixPick(true) }] : []), ...(mayWrite ? [{ label: 'Task settings…', icon: 'settings', onClick: () => setPhoneOpen('settings') }, { label: 'Your notes…', icon: 'page', onClick: () => setPhoneOpen('notes') }, 'sep' as const] : []), ...rowMenu(task)]} />{(task.hidden || task.locked) && <small>{task.hidden ? 'Hidden' : 'Locked'}</small>}</span> : null;
  const phoneTask = phone && teachScreen && task ? (
    <button type="button" className="pt-task" aria-haspopup="menu" aria-label={`Task ${taskNo} of ${taskCount}, ${task.title || 'Untitled task'}. Choose a task`} onClick={(e) => openMenuAt(e.currentTarget, tasks.filter((t) => t.kind !== 'section' && !isVariant(t)).map((t, i) => ({ label: `${i + 1}. ${t.title || 'Untitled task'}`, checked: t.id === task.id, onClick: () => { copies.open(null); void select(t.id); } })))}>
      <span className="pt-tall">{taskNo > 0 ? `Task ${taskNo} of ${taskCount}` : task.title || 'Untitled task'}</span><span className="pt-wide">{taskNo > 0 && `${taskNo} of ${taskCount} · `}{task.title || 'Untitled task'}</span><Chevron />
    </button>
  ) : undefined;
  const taskPlace = <TaskPlace n={taskNo} of={taskCount} title={task?.title || 'Untitled task'} onOpen={() => { (document.activeElement as HTMLElement | null)?.blur(); setPhoneOpen('tasks'); }} />;
  const look = { ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) };
  const titleNow = (t: Task) => (t.id === selected && draft && editorKey.startsWith(t.id + ':') ? draft.title : (unsaved(t.id) && lastHere.current.get(t.id)?.title) || t.title) || 'Untitled task';
  const goRow = (id: string) => () => { setPhoneOpen(''); copies.open(null); void select(id); };
  const taskRows: ListRow[] = phoneOpen !== 'tasks' ? [] : tasks.flatMap((t, at): ListRow[] => t.kind === 'section' ? [{ id: t.id, kind: 'heading', title: t.title, at, open: () => mayWrite && !teachingHere && void renameHeading(t), menu: () => sectionMenu(t) }] : [
    { id: t.id, kind: isVariant(t) ? 'version' : 'task', n: numberInList(t.id), title: isVariant(t) ? vLabel(t) : titleNow(t), at, on: t.id === task?.id && !(halvesIn(t) && isVariant(t)), open: goRow(t.id), menu: () => rowMenu(t),
      marks: [t.hidden && 'Hidden', t.locked && 'Locked', !isVariant(t) && t.audience && t.audience.mode !== 'all' && 'Only some learners', t.print?.show === 'paper' && 'Only on paper', t.print?.show === 'screen' && 'Only on screen'].filter((x): x is string => !!x) },
    ...(halvesIn(t) ? (['A', 'B'] as const).map((l): ListRow => ({ id: `${t.id}~${l}`, kind: 'version', title: `Learner ${l}`, at, on: t.id === task?.id && half === l, open: () => { setLessonLetter(l); goRow(t.id)(); } })) : []),
  ]);
  const textIn = field?.editor ?? taskApi?.editor ?? null, noteLine = notesFor === task?.id ? notes.trim().split('\n')[0] : '';
  const beforeAdd = openTaskInsert && openTaskInsert !== 'end' ? tasks.slice(0, Math.max(0, tasks.findIndex((t) => t.id === openTaskInsert))).filter((t) => !isVariant(t)).at(-1) : undefined;
  const addPlace = openTaskInsert === 'end' || !openTaskInsert ? 'At the end of the lesson' : beforeAdd ? `After “${beforeAdd.title || 'Untitled task'}”` : 'At the start of the lesson';
  const wayPicker = way && !inTeams && task && draft && item?.type !== 'exam' && !task.exam && !copies.visited && <span className="cp-way"><InteractionButton content={draft.content} value={way} pairs={saysPairs(groupSets.find((s) => s.id === wayGroups), task.instructions)} each={fam.length > 1 || !communicativeIn(draft.content).length || ownVersionsLine(draft.content) ? inEachGroup(draft.content, fam[0], fam.length).has : null} started={() => startedLine(classId, fam, copies.data)} onChange={changeWay} /></span>;
  const saveProblem = status === 'error' || status === 'waiting';
  const saveState = <SaveState className={status === 'saved' ? '' : status} status={status === 'saved' ? 'saved' : saveProblem ? 'problem' : 'pending'}>{status === 'waiting' ? 'No connection' : 'Not saved'}<button type="button" className="btn small-btn" onClick={() => void flush()}>Try again</button></SaveState>;
  // Who can see it, and the switch for it. Live, learners are in it.
  const seenHere = !isFile && !session && !viewer && canEdit && !teachingHere && !!c && !!item;
  const besideName = <>{saveState}{seenHere && !phone && <LessonSeen c={c} item={item} topics={nbTopics} />}{file && !phone && mineFile && <InClasses fileId={file.id} />}<EditingNow others={editingNow.others} /></>;
  const notebookBtn = canNotebook && <IconBtn icon="notebook" label="Notebook" className="cnb-open" active={nb.open} aria-pressed={nb.open} onClick={() => void whenSaved(() => { nb.toggle(); })} />;
  return (
    <ClassAvatarsContext.Provider value={classAvatars}>
    <ToolRowContext.Provider value={toolRow ? rowHost : writing ? boxesHost : null}>
    <RefsContext.Provider value={refsValue}>
    <LessonModeContext.Provider value={lessonMode ?? undefined}>
    {/* The task's Interaction, for the activity inside it. Cast until the Task type holds `interaction` (the pane's job adds it). */}
    <TaskInteractionContext.Provider value={(task as { interaction?: 'own' | 'groups' | 'class' | null } | undefined)?.interaction}>
    <ActivityHalfContext.Provider value={halvesIn(task) ? half : undefined}>
    <MiniStyle.Provider value={miniLookOf(c)}><MiniFace.Provider value={profile?.avatar}><div className={isFile ? 'classes-shell lesson-file-shell' : 'shell wide classes-shell'} data-open-task-id={task?.id ?? ''} data-spelling={JSON.stringify([c?.spelling])} style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}>
      {isFile && menuBar && menuSlot && createPortal(menuBar, menuSlot)}
      {isFile && menuBar && besideSlot && createPortal(besideName, besideSlot)}
      {isFile && file && headerSlot && createPortal(<div className="lf-header-controls">
        {!(menuBar && besideSlot) && besideName}
        {canEdit && <FileLessonAi onTiles={phone || (menuBar && menuSlot) ? setFileAiTiles : undefined} fileId={file.id} onOwnAi={mode === 'edit' ? openOwnAi : undefined} selectedTaskId={task && task.kind !== 'section' ? task.id : undefined} selectedTask={task && task.kind !== 'section' ? task : undefined} lesson={item?.title} tasks={tasks.filter((t) => t.kind !== 'section' && !isVariant(t))} beforeOpen={async () => { await flush(); }} onDraft={setFileDraft} onApplied={(ids, kind) => void fileAiApplied(ids, kind)} />}
        <FileLessonMenu onItems={menuBar && menuSlot ? setFileRows : undefined} phone={phone && profile?.role === 'teacher'} ai={phone ? fileAiTiles : undefined} d={file} canEdit={canEdit} hasTasks={tasks.some(t => t.kind !== 'section')} beforeLive={flush} own={lessonRows(lessonCan)} onPhonePicture={phoneImport} onAsLearner={phone && canTryAsLearner(lessonMode) ? () => setAsOpen(true) : undefined} undo={phone ? taskUndo : null} />
      </div>, headerSlot)}
      {isFile && file && addSlot && profile?.role === 'teacher' && withClasses && createPortal(<AddToClassButton mine={mineFile} onAdd={() => void whenSaved(() => setAddingFile(true))} />, addSlot)}
      {file && phone && mineFile && !writing && <InClasses line fileId={file.id} />}
      {isFile && file && viewSlot && createPortal(<>
        {!phone && !viewer && canTryAsLearner(lessonMode) && <IconBtn icon="revealAll" label={tr('As a learner')} className="as-learner-btn" onPointerEnter={deskSoon} onFocus={deskSoon} active={mode === 'preview'} onClick={() => void changeMode(mode === 'preview' ? 'edit' : 'preview')} />}
        
      </>, viewSlot)}
      {!isFile && <TopBar file heading={mode === 'edit' && !boardView} short={phone} noApps={teachingHere && !viewer} app={session ? 'lessons' : undefined} end={(teachingHere || session) && !viewer ? phoneTeach ? <button type="button" className="pt-end" aria-label="End the lesson" onClick={() => void askEnd()}>End</button> : <EndLesson onEnd={() => void askEnd()} /> : undefined} title={phoneTask ?? titleField} kicker={phoneTask && <span className="pt-now">{!offline && <span className="live-dot" aria-hidden="true" />}{offline ? 'No connection' : live?.sync ? <><UiIcon name="followMe" size={15} />{`Following you${inLesson.length > 0 ? ` · ${inLesson.length} here` : ''}`}</> : `Live${inLesson.length > 0 ? ` · ${inLesson.length} here` : ''}`}</span>} onUp={planOver ? () => showPlan(false) : undefined} path={planOver ? [{ label: 'Lesson', to: '' }] : session ? [{ label: 'Lessons', to: '/lessons' }] : [{ label: 'Classes', to: '/classes' }, { label: c?.name ?? cameTo?.of ?? 'Class', to: `/class/${classId}` }]} menus={menuBar ?? undefined} beside={menuBar ? besideName : undefined}>
          {menuBar ? null : phoneTeach ? <>{onSide && wayPicker}<NeedYou n={signalUids.filter((u) => signals[u]?.hand || signals[u]?.stuck).length} onOpen={() => setPhoneSheet('need')} />{status !== 'saved' && saveState}</> : teachScreen ? <>{!teachOverTask && teachStatus}{status !== 'saved' && saveState}</> : besideName}
        <span className="icon-row tb-icons">
        {/* Building the lesson, the video room's note and button are in Teach; teaching, they stay here. */}
        {c && !viewer && (!menuBar || teachingHere) && videoHere && !!c.video?.url && <TeacherLiveVideo c={c} live={live} teachingHere={teachingHere} groupSets={groupSets} docked={callDocked || callEditing || teachScreen} />}
        {!teachOverTask && !phoneTeach && teachTools}
        {/* While teaching, AI tools move into ••• (board 09). Building the lesson, they are in Tools. */}
        {!preview && !teachScreen && !menuBar && <details className="lesson-support-tools" ref={aiMenuRef} onToggle={e => placeActionsMenu(e.currentTarget)}><summary aria-label="Actions" data-tip="Actions"><AiMark /> <span className="tbar-label">Actions</span></summary><div className="lesson-support-actions"><ActionsPanel tiles={actionTiles} onChosen={() => { if (aiMenuRef.current) aiMenuRef.current.open = false; }} footnote={mode === 'edit' && !boardView && !task ? 'Select a task to edit it, make an easier or harder version, or see how learners did.' : undefined} /></div></details>}
        {!menuBar && !teachScreen && !phone && notebookBtn}
        {/* The ••• menu's rows are all in the lesson's menus (File, Teach, Language, Tools) while building it. */}
        {!menuBar && !teachScreen && <div className="menu-anchor" ref={exportRef}>
          <IconBtn icon="more" label="More: groups, export, shortcuts" aria-expanded={exportOpen} aria-haspopup="menu" active={exportOpen} onClick={() => setExportOpen((v) => !v)} />
          {exportOpen && phone && <PhoneSheet title="More" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text }} onClose={() => setExportOpen(false)}><div className="pt-more-list" role="menu">{moreRows('menuitem')}</div></PhoneSheet>}
          {exportOpen && !phone && (
            <div ref={exportMenu} className="menu" role="menu">
              {moreRows('menuitem')}
            </div>
          )}
        </div>}
        </span>
        <span className="topbar-right">
          {!viewer && !teachingHere && !teachScreen && !phone && <SchwaSpot />}
          {/* Beside the menus it would take their room; with them it goes to the right, with “As a learner”. */}
          {menuBar && notebookBtn}
          {offlineBusy && <span role="status">Making the offline lesson…</span>}
          {!viewer && !teachingHere && !phone && canTryAsLearner(lessonMode) && (
            <IconBtn icon="revealAll" label={tr('As a learner')} className="as-learner-btn" onPointerEnter={deskSoon} onFocus={deskSoon} active={mode === 'preview'} onClick={() => void changeMode(mode === 'preview' ? 'edit' : 'preview')} />
          )}
          {!phone && (resultsLink || playedLink)}
          {!phone && gameAlone && !miniNeeds(gameAlone) && <button type="button" className="btn" onClick={() => void whenSaved(() => setClassPlays(true))}><UiIcon name="present" size={16} /> Play in class</button>}
          {viewer ? (
            teachingHere && <span className="hint">{live?.teacherName} is teaching</span>
          ) : teachScreen ? null : !canTeachLive(lessonMode) && !teachingHere && !phone ? (
            // Nothing live in a lesson with printouts: its main action is printing.
            <button type="button" className="btn primary" onClick={() => void whenSaved(() => { setWorksheet(true); })}><UiIcon name="print" size={16} /> Print</button>
          ) : onlyOpens || (cameTo && !item) ? null : (
            <ModeMenu
              primary
              mode={mode === 'present' ? 'teach' : mode}
              noEdit={phone && !mayWrite}
              noTeach={item?.type !== 'lesson' || !canTeachLive(lessonMode)}
              noPreview={!canTryAsLearner(lessonMode)}
              live={teachingHere}
              online={inLesson.length}
              onMode={changeMode}
            />
          )}
        </span>
      </TopBar>}
      {seenHere && phone && !writing && !planOver && !nb.open && (item.hidden || nbTopics.find((t) => t.id === item.topicId)?.hidden) && <LessonSeen line c={c} item={item} topics={nbTopics} />}

      {classPlays && gameAlone && <Suspense fallback={null}><PlayInClass game={miniOf({ mini: gameAlone })} title={item?.title ?? ''} look={miniLookOf(c)} space={classId} onClose={() => setClassPlays(false)} /></Suspense>}
      {toolRow}
      {lessonTools.panel}
      {charsOpen && <SpecialChars onPick={(ch) => { taskApi?.editor.chain().focus().insertContent(ch).run(); }} onClose={() => setCharsOpen(false)} />}
      {projectQr && c && item && <JoinProjector className={c.name} classCode={c.classCode} classId={classId} lesson={{ id: itemId, title: item.title }} lessonCode={session?.code ?? undefined} onClose={() => setProjectQr(false)} />}
      {popout && livePanel && createPortal(
        <div className="shell wide classes-shell live-popout-shell" style={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}>
          <div className="live-popout-head live-popout-controls"><PopoutSizeSwitch value={popoutSize} onChange={resizePopout} /><button type="button" onClick={dock} aria-label="Put it back in the lesson" title="Put it back in the lesson"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M14 4v16M11 9l-3 3 3 3M8 12h6"/></svg></button><button type="button" onClick={dock} aria-label="Close live answers window" title="Close window"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg></button></div>
          {callDocked ? <div className="rm-window" ref={setCallWindow} /> : livePanel}
          {mayNote && !canNote && noteBox}
        </div>, popout.target)}
      {(callHere || callEditing) && task && c && (
        <Safe onFail={() => { setCallFailed(true); setCallStage('task'); void tell('Part of the call screen stopped working. You’re still in the call: it’s in a separate window now.'); }}>
          <Suspense fallback={null}><LessonCall
            c={c} live={live} itemId={itemId} tasks={tasks} task={task} sets={groupSets} roster={classmates} presence={presence} signals={signals}
            avatars={classAvatars.byLearner} answers={livePanel} taskName={nb.open && canNotebook ? 'Page' : undefined} sharing={sharingScreen} helpJoin={helpJoin} own={callHere && !!popout} only={callEditing}
            pane={callEditing ? callPane : !callDocked ? null : popout ? callWindow : phone ? null : callPane} strip={callDocked && phone && !popout ? callStrip : null} center={callDocked ? callCenter : null}
            stage={callStage} setStage={setCallStage}
            classOpen={panels.right} onClass={panels.toggleRight} see={seeWork}
            onNext={(id) => { void select(id, true); void setLive(classId, { sync: true, show: 'task', compare: null }); }}
            chat={lessonChat} tools={toolsInPane && !popout ? classTools : undefined} toolsNote={toolsNote}
            record={callOpen && <>{!phone && <TeachButton t={callTeaching} teach={callTeach} light />}<RecordButton call={callOpen} className="" /></>}
            onAnnounce={() => setAnnouncing(true)} onAddTime={() => addTime(120)} onPopOut={() => void popOut()}
          /></Suspense>
        </Safe>
      )}

      {callTeach.window}
      {NOTEBOOK && user && (
        <NotebookDrawer open={nbOpen} onClose={() => (setNbOpen(false), setNbPrefill(null), setNbFocus(null))} classId={classId} c={c} me={{ uid: user.uid, name: (user.displayName || 'Teacher').split(' ')[0], teacher: true }} items={nbItems} topics={nbTopics} roster={classmates} prefill={nbPrefill} onPrefillDone={() => setNbPrefill(null)} focus={nbFocus} context={{ itemId, taskId: selected }} />
      )}
      {raceOpen && !race && <RaceSetup classId={classId} itemId={itemId} decks={raceDecks} people={racePeople} onEdit={!phone ? () => { setRaceOpen(false); setEditWhileTeaching(true); } : mayWrite ? () => { setRaceOpen(false); takePen(); } : undefined} onClose={() => setRaceOpen(false)} onStarted={() => setRaceOpen(false)} />}
      {race && mineLive && <RaceBoard classId={classId} race={race} decks={raceDecks} people={racePeople} everyone={classmates} />}
      {groupsOpen && (
        <GroupsDialog
          classId={classId}
          roster={classmates}
          here={hereIds}
          sets={groupSets}
          activeId={!teachingHere ? null : way === 'groups' && wayGroups ? wayGroups : live?.groupSetId ?? null}
          steady={way === 'groups'}
          onActivate={teachingHere ? (id) => void Promise.all([setLive(classId, { groupSetId: id, syncRoom: null, roomTask: null }), id && way === 'groups' && fam.length ? setTaskGroups(classId, itemId, fam, id, groupSets.map((s) => s.id)) : null])
            .catch(() => tell('We couldn’t save your changes. Check your connection and try again.')) : undefined}
          start={groupsStart}
          onClose={() => { setGroupsOpen(false); setGroupsStart(undefined); }}
        />
      )}
      {ending ? <Loader full label="Ending the lesson" /> : item === undefined && !cameTo && <Opening kind="lesson" sub={file ? file.mode ?? file.ltype : undefined} />}
      {item === undefined && cameTo && !ending && <div className="lesson-layout"><main className="task-frame"><div className="empty" style={{ padding: 28 }}><TaskComing /></div></main></div>}

      {phone && asOpen && user && <Suspense fallback={null}><PhoneDesk key={classId + itemId} {...deskOf(user)} onClose={() => setAsOpen(false)} /></Suspense>}
      {item && preview && !viewer && !phone && user && <Suspense fallback={<p className="placeholder">One moment…</p>}>
        <LearnerDesk key={classId + itemId} {...deskOf(user)} {...deskAsk} />
      </Suspense>}
      {item && !(preview && !viewer && !phone) && (
        <LessonEditorShell still={teachScreen || present} context={isFile ? 'lesson' : 'class'} panels={panels} teaching={teachScreen} resizeLeft={!present} resizeRight={!present && !preview && !!task && !!draft && !settingsEmpty} className={'lesson-layout' + (teachScreen ? ' teaching' : '') + (present ? ' present' : '') + (fullscreen && present ? ' fullscreen' : '') + panels.cls + (settingsEmpty && panels.right ? ' no-right' : '')} outline={<nav className="task-list" aria-label="Tasks">
            {canPick && <PickHow />}
            {panels.compact && <button className="btn small-btn compact-panel-close" onClick={panels.toggleLeft}>Close task list</button>}
            {/* The lesson's title is in the top bar only (renamed there). */}
            {/* How the lesson is taught is in File › Change type, not here. */}
            {tasks.map((t, i) => (<Fragment key={t.id}>
              {draftInList===t.id&&fileDraft&&<DraftLine draft={fileDraft}/>}
              {!phone&&!viewer&&!teachingHere&&!preview&&!isVariant(t)&&<TaskInsert label={'Insert before '+t.title} ai={canMakeHere} ownAi={canPutText()} hub classes={!isFile} here={{classId,itemId}} open={openTaskInsert===t.id} onOpenChange={open=>setOpenTaskInsert(open?t.id:null)} onChoose={(kind, placement)=>void insertAt(placement === 'end' ? null : t.id,kind)} onFound={(found, placement)=>addFound(found, placement === 'end' ? null : t.id)}/>}
              <div
                data-sel={canPick ? mainOf(tasks, t).id : undefined} data-task={t.id}
                className={'task-row' + (isVariant(t) ? ' variant-row' : '') + (t.id === selected && !nb.open ? ' on' : '') + (picks.sel.has(mainOf(tasks, t).id) ? ' chosen' : '') + (drag.includes(mainOf(tasks, t).id) ? ' dragging' : '') + (dropAt === i ? ' drop-before' : '') + (dropAt === tasks.length && i === tasks.length - 1 ? ' drop-after' : '')}
                draggable={!isVariant(t)}
                onContextMenu={(e) => {
                  const input = (e.target as Element).closest('input'), id = mainOf(tasks, t).id;
                  if (input && (t.kind !== 'section' || input === document.activeElement)) return;
                  const several = picks.sel.size > 1 && picks.sel.has(id);
                  if (canPick) picks.menu(id, (ev) => openMenu(ev, several ? chosenMenu() : rowMenu(t)))(e); else openMenu(e, rowMenu(t));
                }}
                // Ctrl, ⌘ or Shift on a heading chooses it; a click in its name writes there.
                onMouseDown={(e) => { if (canPick && t.kind === 'section' && e.button === 0 && (e.ctrlKey || e.metaKey || e.shiftKey) && !(e.target as Element).closest('button')) { e.preventDefault(); picks.select(t.id, e); e.currentTarget.querySelector<HTMLElement>('.ma-pick')?.focus(); } }}
                onDragStart={(e) => {
                  const ids = picks.sel.has(t.id) ? chosen.map((x) => x.id) : [t.id];
                  if (ids.length > 1) carry(e, inWords(chosen)); else picks.clear();
                  setDrag(ids);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', t.id);
                }}
                onDragOver={(e) => {
                  if (!drag.length) return;
                  e.preventDefault();
                  const r = e.currentTarget.getBoundingClientRect();
                  setDropAt(e.clientY < r.top + r.height / 2 ? i : i + 1);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag.length && dropAt !== null) (notice(['task-dragged']), void reorder(drag, dropAt));
                  setDrag([]);
                  setDropAt(null);
                }}
                onDragEnd={() => {
                  setDrag([]);
                  setDropAt(null);
                }}
              >
                <span className="drag-handle" aria-hidden="true" title="Drag to reorder">
                  {DOTS}
                </span>
                {t.kind === 'section' ? (
                  <span className="section-row">
                    <input
                      className="section-input"
                      defaultValue={t.title}
                      aria-label="Section name"
                      data-section={t.id}
                      // A right click is for the heading's menu, unless its name is being written.
                      onMouseDown={(e) => { if (e.button === 2 && document.activeElement !== e.currentTarget) e.preventDefault(); }}
                      readOnly={preview || teachingHere}
                      onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== t.title && void setFlags(t.id, { title: e.target.value.trim() })}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    />
                    {!preview && !teachingHere && (
                      <button type="button" className="icon-btn sec-del" aria-label="Remove this section heading. Its tasks stay in the lesson." data-tip="Remove this section heading. Its tasks stay in the lesson." onClick={() => void removeSection(t)}>
                        ×
                      </button>
                    )}
                  </span>
                ) : (
                <button type="button" className="task-pick" {...(canPick ? { ...picks.press(mainOf(tasks, t).id, t.id), 'data-main': true, 'aria-describedby': 'file-how' } : { onClick: () => { copies.open(null); void select(t.id); } })} aria-keyshortcuts={canPick ? 'Delete' : undefined}>
                  {isVariant(t) ? (
                    <span className="n variant-n" aria-hidden="true">↳</span>
                  ) : (
                    <span className="n">{numberInList(t.id)}</span>
                  )}
                  {isVariant(t) ? (
                    <span className="variant-label">{t.variant && /^[A-Z]$/.test(t.variant) ? <VersionName word="Version" v={t.variant} /> : t.variant}</span>
                  ) : (
                    <span className={t.hidden ? 'hidden-title' : ''}>{t.id === selected && draft && editorKey.startsWith(t.id + ':') ? draft.title || 'Untitled task' : (unsaved(t.id) && lastHere.current.get(t.id)?.title) || t.title || 'Untitled task'}</span>
                  )}
                  {!isVariant(t) && (t.variants?.length ?? 0) > 0 && <span className="variant-count" title={`${(t.variants?.length ?? 0) + 1} versions`}>{vLabel(t)}</span>}
                  {!isVariant(t) && t.audience && t.audience.mode !== 'all' && <span className="state-mark aud-mark" title={tr('Only some learners see this')}>{PEOPLE}</span>}
                  {t.hidden && <span className="state-mark" title={tr('Hidden from learners')}>{EYE_OFF}</span>}
                  {t.print?.show === 'paper' && <span className="show-tag" title="Only on the printed worksheet, not on learners’ screens">Paper</span>}
                  {t.print?.show === 'screen' && <span className="show-tag" title="Only on screen: not printed">Screen</span>}
                  {t.locked && <span className="state-mark" title="Locked">{LOCK}</span>}
                  {teachingHere && seeLearners && onTask(t.id) > 0 && (
                    <span className="on-task" title={`${onTask(t.id)} on this task`}>
                      {onTask(t.id)}
                    </span>
                  )}
                </button>
                )}
                {canPick && !isVariant(t) && (canHover() || picks.sel.size > 0) && <PickBox id={t.id} name={t.title || 'Untitled task'} picks={picks} />}
                {t.kind !== 'section' && !preview && !viewer && (
                  <span className="row-actions">
                    {!isFile && <><button type="button" className={'row-act' + (t.hidden ? ' on' : '')} title={t.hidden ? tr('Show to learners') : tr('Hide from learners')} aria-label={t.hidden ? tr('Show to learners') : tr('Hide from learners')} onClick={() => void closeTask(t, { hidden: !t.hidden })}>
                      {t.hidden ? EYE_OFF : EYE}
                    </button>
                    <button type="button" className={'row-act' + (t.locked ? ' on' : '')} title={t.locked ? 'Unlock' : tr('Lock · learners can see the task but can’t open it')} aria-label={t.locked ? 'Unlock' : 'Lock'} onClick={() => void closeTask(t, { locked: !t.locked })}>
                      {t.locked ? LOCK : UNLOCK}
                    </button></>}
                    {!teachingHere && !isVariant(t) && (
                      <button type="button" className="row-act" title="Duplicate or copy to another lesson" aria-label="Copy task" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, copyRows(t))}>
                        {COPY}
                      </button>
                    )}
                    {!teachingHere && (
                      <button type="button" className="row-act" title="Delete task" aria-label="Delete task" onClick={() => remove(t)}>
                        {TRASH}
                      </button>
                    )}
                  </span>
                )}
              </div>
              {halvesIn(t) && (['A', 'B'] as const).map(l => (
                <div key={l} className={'task-row variant-row half-row' + (t.id === selected && half === l && !nb.open ? ' on' : '')}>
                  <button type="button" className="task-pick" aria-pressed={t.id === selected && half === l && !nb.open} onClick={() => { setLessonLetter(l); if (t.id !== selected || nb.open) void select(t.id); }}>
                    <span className="n variant-n" aria-hidden="true">↳</span>
                    <span className="variant-label"><VersionName word="Learner" v={l} /></span>
                  </button>
                </div>
              ))}
              {/* The copies of the task being taught: one for each learner, or for each group. */}
              {teachScreen && way && way !== 'class' && copies.main && t.id === familyOf(tasks, copies.main).at(-1)?.id && <>{copies.copies!.list.length > FEW_COPIES && <CopiesFold n={copies.copies!.list.length} open={copiesOpen} onOpen={() => setCopiesOpen((v) => !v)} />}
              {copies.copies!.list.filter((x) => copiesOpen || copies.copies!.list.length <= FEW_COPIES || copies.visited?.id === x.id).map((x) => {
                const there = copies.data[x.id]?.p ?? {}, main = copies.main!.id;
                return <CopyRow key={x.id} name={isLearnerCopy(x.id) ? shortName(x.name, copies.copies!.list.map((y) => y.name)) : x.name} on={copies.visited?.id === x.id && !nb.open}
                  letters={fam.length > 1 ? x.versions.map((v) => versionLetter(tasks.find((y) => y.id === v)?.variant) || (v === main ? 'A' : '')).join(' ') : ''}
                  faces={[...x.people.map((p) => ({ id: p.id, name: p.name, avatar: avatarOf(p.id), away: !there[p.uid] })), ...facesIn(Object.fromEntries(Object.entries(there).filter(([, p]) => p.teacher)), user?.uid, {})]}
                  onOpen={() => void openCopy(x.id)} />;
              })}</>}
            </Fragment>))}
            {draftInList==='end'&&fileDraft&&<DraftLine draft={fileDraft}/>}
            {!phone&&!viewer&&!teachingHere&&!preview&&<TaskInsert label="Add at the end" text="Add a task" ai={canMakeHere} ownAi={canPutText()} hub classes={!isFile} here={{classId,itemId}} open={openTaskInsert==='end'} onOpenChange={open=>setOpenTaskInsert(open?'end':null)} onChoose={kind=>void insertAt(null,kind)} onFound={found=>addFound(found, null)}/>}
            {lessonTime.line}
            {quickNotes.count > 0 && <button type="button" className="quick-notes-open" onClick={openNotes}><UiIcon name="edit" size={16} />{quickNotes.count === 1 ? '1 note to yourself' : `${quickNotes.count} notes to yourself`}</button>}
            {/* What to do with the tasks chosen, over “Add a task”, so no row moves. In a long list it stays in view. */}
            {canPick && picks.sel.size > 0 && <div className="ma-toolwrap task-picks">
              <SelectionBar picks={picks} here>
                {!isFile && real.length > 0 && <BarButton icon="eye" label={hideWords} onClick={() => void hideChosen(!allHidden)} />}
                <BarButton icon="duplicate" label="Duplicate" onClick={copyChosen} />
                <BarButton icon="trash" label="Delete" onClick={() => void removeChosen()} />
              </SelectionBar>
            </div>}
          </nav>} settings={<>{/* The pane is closed: an element's small bar offers “Settings”, which opens it. */}<ElementPaneOpener open={settingsOpen && !panels.right && !panels.compact ? panels.toggleRight : null} floats={settingsEmpty && !panels.compact} />{callDocked && !popout && !phone ? <aside className="task-side live-panel rm-host" data-stage={callStage} aria-label="The call and live answers" ref={setCallPane} /> : liveReady && !(callDocked && phone && !popout) && (livePlace.page === 'window-note' ? <aside className="task-side live-panel live-popout-placeholder">{toolsInPane && classTools}<span className="live-popout-note"><b>{callDocked ? 'The call and live answers are in their own window.' : 'Live answers are in their own window.'}</b> Move the window to your other screen, or put it back here at any time.</span><button type="button" className="btn small-btn" onClick={() => popout?.window.focus()}>Show the window</button><button type="button" className="btn small-btn" onClick={dock}>Put it back in the lesson</button></aside> : livePlace.page === 'share-note' ? <aside className="task-side live-panel live-popout-placeholder" aria-label="Live answers">{toolsInPane && classTools}<span className="live-popout-note"><b>Live answers are hidden while you share your screen.</b> Learners can’t see them. To see them, open them in a separate window.</span><button type="button" className="btn small-btn" onClick={() => void popOut()}>Open in a separate window</button></aside> : livePlace.page === 'panel' ? livePanel : null)}
{task && draft && viewer && (
            <aside className="task-side" aria-label="Viewing">
              <span className="eyebrow">Viewing</span>
              <span className="hint">{isFile ? 'You can look at this lesson, as learners see it. Nothing you do here is saved. To change it, make a copy.' : tr('You have view-only access to this class, so you see the lesson as learners do. Nothing you do here is saved.')}</span>
            </aside>
          )}
{task && draft && settingsOpen && (
            <SettingsPane label={nbShown ? 'Page settings' : 'Task settings'} first={nbShown ? 'Page' : item?.type === 'lesson' ? 'Teach live' : 'Task'} quiet={teachingHere} off={!panels.right || panels.compact} front={a11yInPane ? lessonA11y.panel || lessonCheck.panel || quickNotes.panel || undefined : undefined} above={callEditing && <div className="cv-over" ref={setCallPane} />}>
              {nbShown ? <>{panels.compact && <button className="btn small-btn compact-panel-close" onClick={panels.toggleRight}>Close the page settings</button>}<div ref={setNbPane} /></> : taskPane()}
            </SettingsPane>
          )}</>}>
<div className="center-col">
          {teachOverTask && <div className="teach-bar teach-over-task">{teachTools}<span className="tb-status">{teachStatus}</span></div>}
          <div className="panel-toggles">
            {!solo && <PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the task list" />}
            {!preview && !settingsEmpty && <PanelToggle side="right" open={panels.right} onClick={panels.toggleRight} label={teachingHere ? nbShown ? 'the class and the page settings' : 'the live answers' : nbShown ? 'the page settings' : 'the task settings'} />}
          </div>
          {callDocked && phone && !popout && <div ref={setCallStrip} />}
          {backToVideo && <div className="rm-back">{videoStart}</div>}
          {callDocked && <div className="rm-center" ref={setCallCenter} hidden={callStage === 'task'} />}
          {nb.open && canNotebook && <LessonNotebook classId={classId} me={{ uid: user.uid, name: profile?.displayName || user.displayName || 'Teacher', teacher: true }} item={item} sees={classmates.length === 1 ? called(classmates[0].id) : tr('Your learners')} archived={c?.status !== 'active'} page={nb.page} onPage={nb.setPage} onBack={nb.back} pane={nbPane} onPane={() => { if (!panels.right) panels.toggleRight(); }} />}
          {planShown && planLesson && <main className="task-frame lplan-frame">
            <LessonPlanView key={`${classId}:${itemId}`} lesson={planLesson} canEdit={canEdit && !viewer} ai={!!aiPilot} selected={task?.id ?? ''} onBack={() => showPlan(false)} onPrint={() => setPlanPrint(true)}
              onOpenTask={(id) => void select(id).then(() => setPlanOpen(false))} />
          </main>}
          {!planShown && <main data-lesson-style={lessonStyleOf(c)} data-density={sheet && sheetData && !preview && !(teachingHere && !editWhileTeaching) ? undefined : density} data-activity-number={taskNo || undefined} className={'task-frame' + (opening ? ' is-opening' : '') + (fix ? ' is-fixing' : '') + (callDocked && callStage !== 'task' && !(sharingScreen && !popout && (callStage === 'board' || callStage === 'listen')) ? ' rm-hidden' : '')} data-big={bigTask || undefined} style={{ ['--ts' as string]: bigTask ? FULL_SCREEN_SCALE : TEXT_SCALE[profile?.textSize ?? 'M'] }} aria-busy={!!opening}>
            {opening && !(sheet && mode === 'edit') && (
              <div className="frame-veil" role="status">
                <Loader after label="Opening the task" />
              </div>
            )}
            {boardView && !(teachingHere && !editWhileTeaching) && item && user ? (
              <div className="frame-inner">
                <div className="frame-head">
                  <h1 className="task-title">Board</h1>
                  <p className="hint" style={{ margin: 0 }}>{tr(tapWords('Prepare pages before class. Double-click a page to name it. When you teach, learners see the page you’re showing.'))}</p>
                </div>
                <div className="frame-body">
                  <LessonBoard classId={classId} item={item} uid={user.uid} teacher page={boardPage} onPage={goBoardPage} />
                </div>
              </div>
            ) : !task || !draft || !editorKey.startsWith(task.id + ':') ? (
              <div className="empty" style={{ padding: 28 }}>
                {taskErr ? (
                  <div className="frame-loading">
                    <span className="load-error">
                      {taskErr}
                      <button type="button" className="btn small" onClick={() => setTaskTry((n) => n + 1)}>
                        Try again
                      </button>
                    </span>
                  </div>
                ) : tasks.length || (!viewer && opensReady(item) && mode === 'edit') ? (
                  cameTo ? <TaskComing /> : <div className="frame-loading">
                    <Loader after label="Opening the task" />
                  </div>
                ) : (
                  <h2>{phone && !viewer ? 'Nothing here yet' : 'Add the first task'}</h2>
                )}
                {!tasks.length && phone && !viewer ? null : !tasks.length && (viewer || !opensReady(item) || mode !== 'edit') && <p>A lesson is a set of tasks. Each task has a short title and a bold instruction, then the text and questions.</p>}
                {!tasks.length && !viewer && (!opensReady(item) || mode !== 'edit') && (
                  phone ? phoneStart : <span style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button className="btn primary" onClick={newTask}>
                      + New task
                    </button>
                    <button className="btn" onClick={() => setImporting(true)}>
                      From another lesson
                    </button>
                  </span>
                )}
              </div>
            ) : preview || (teachingHere && !editWhileTeaching) ? (
              <FixContext.Provider value={fixing}><div className={'frame-inner' + (!preview && boardView ? ' on-board' : '') + (mayFix ? ' can-fix' : '') + (fixPick ? ' is-picking' : '')} data-hold={mayFix ? '' : undefined}
                onContextMenuCapture={mayFix ? (e) => wordsAt(e, (at) => openFix(at, true), false, takePen) : undefined} onClickCapture={fixPick ? (e) => wordsAt(e, (at) => openFix(at, true), true, takePen) : undefined}>
                <div className={'frame-head' + (!preview ? ' has-tools' : '')} hidden={!preview && boardView}>
                  {taskMore}
                  {!preview && (
                    <span className="task-tools">
                      {!(phoneTeach && onSide) && wayPicker}
                      {copies.active && !isLearnerCopy(copies.active.id) && fam.length > 1 && (way === 'class' || copies.active.versions.length > 1) && (
                        <span className="tp-vs" role="group" aria-label="Version">
                          {fam.filter((f) => way === 'class' || copies.active!.versions.includes(f.id)).map((f) => <button key={f.id} type="button" className={'tp-v v' + (f.id === task.id ? '1' : '0')} aria-pressed={f.id === task.id} aria-label={vLabel(f)}
                            onClick={() => { if (way === 'class') void setFlags(famMain.id, { dist: { mode: 'same', sameId: f.id } }); void select(f.id); }}>{versionLetter(f.variant) || (f.id === famMain.id ? 'A' : '•')}</button>)}
                        </span>
                      )}
                      {!phone && <button type="button" className="btn small-btn done-edit" onClick={() => setEditWhileTeaching(true)} aria-label="Edit the lesson" data-tip="Edit the lesson. Your class stays live while you make changes">
                        <UiIcon name="edit" size={14} /> Edit the lesson
                      </button>}
                      {copies.active && <Faces size={30} label="In this copy" people={facesIn(copies.here, user?.uid, classAvatars.byLearner)} />}
                    </span>
                  )}
                  {task.identity && <div className="aid-row"><IdentityMark identity={task.identity} /></div>}
                  {fam.length > 1 && vBadge(task)}
                  {lessonStyleOf(c) === 'exam' && <ExamPartLine n={taskNo} count={questionCount(draft.content)} />}
                  <h1 className="task-title">{lessonStyleOf(c) === 'young' && <span className="yl-activity-number" aria-hidden="true">{taskNo}</span>}{draft.title}<FixSpot node="t" /></h1>
                  {lessonStyleOf(c) === 'young' && (draft.instrDoc || draft.instructions) ? (
                    <YoungInstr content={draft.content} icon={task.ylIcon} instructions={draft.instructions}>
                      <InstrView classId={media} doc={mayFix && draft.instrDoc ? withPlaces(draft.instrDoc, 'n') : draft.instrDoc} text={draft.instructions} onOpenTask={(id) => select(id)} />
                    </YoungInstr>
                  ) : (
                    <InstrView classId={media} doc={mayFix && draft.instrDoc ? withPlaces(draft.instrDoc, 'n') : draft.instrDoc} text={draft.instructions} onOpenTask={(id) => select(id)} />
                  )}
                </div>
                {!preview && boardView && user && item && <div className="board-pane"><LessonBoard classId={classId} item={item} uid={user.uid} teacher page={boardPage} onPage={goBoardPage} people={inLesson.map((p) => ({ uid: p.id, name: p.name }))} /></div>}
                {!preview && <SpotlightCard spotlight={live?.spotlight} taskId={task.id} onClose={() => setLive(classId, { spotlight: null })} />}
                {/* The large timer is on the class’s screen. While you teach from your own, the time is on the Tools tab. */}
                {!preview && present && <TimerChip timer={live?.timer} onStop={stopTimer} onAdd={live?.timer?.up ? undefined : () => addTime(60)} />}
                {!preview && <PickedBanner picked={live?.picked} onClose={() => setLive(classId, { picked: null })} />}
                {!preview && <ReactionBurst signals={signals} />}
                <div
                  ref={teachBodyRef}
                  tabIndex={0}
                  hidden={!preview && boardView}
                  className={'frame-body' + (preview || copies.canType ? '' : ' teach-view')}
                  onClick={(e) => {
                    if (preview || !task || inkMode !== 'off' || copies.active) return;
                    const q = (e.target as HTMLElement).closest('[data-qid]') as HTMLElement | null;
                    if (q?.dataset.qid) toggleSingle(q.dataset.qid);
                  }}
                >
                  {phone && <PageSwipe within=".frame-inner" moves=".frame-head, .frame-body" id={task.id} n={ti} on={inkMode === 'off'} can={(to) => !!(to > 0 ? nextTask : prevTask)} go={(to) => { const other = to > 0 ? nextTask : prevTask; if (other) void select(other.id, true); }} />}
                  {phone && preview && !isBlankContent && Object.values(previewResponses).some(isAnswered) && <p className="hint lop-said">Only you see these answers. They aren’t saved.</p>}
                  {phone && !viewer && preview && isBlankContent && <div className="ptl-start"><b>Nothing here yet</b>{phoneStart}</div>}
                  {NOTEBOOK && !preview && user && inkMode === 'off' && <SelectionNote container={teachBodyRef} c={c} me={{ uid: user.uid, name: (user.displayName || 'Teacher').split(' ')[0], teacher: true }} onAdd={toNotebook} />}
                  {!preview && <AnnotationLayer itemId={itemId} container={teachBodyRef} annotations={teacherAnns} classId={classId} taskId={task.id} canAnnotate={teachingHere && inkMode === 'off'} me={{ uid: user?.uid ?? '', name: (user?.displayName || 'Teacher').split(' ')[0], teacher: true }} />}
                  {!preview && copies.active && <CopyCursors body={teachBodyRef} people={copies.here} self={user?.uid ?? ''} version={task.id} onMove={copies.move} sig={copies.responses} point={copies.point} pointers={copies.pointers} />}
                  {!preview && fam.length > 1 && famMain && <TeacherVersionComparison classId={classId} itemId={itemId} taskId={famMain.id} />}
                  <VisitedSpace.Provider value={!preview && copies.active ? (copies.active.id.startsWith('g-') ? copies.active.id.slice(2) : isLearnerCopy(copies.active.id) ? copies.active.people[0]?.id ?? null : null) : null}><LocalActivityMode.Provider value={preview}><VisitedRoom.Provider value={preview ? null : copies.room}><PlayWith.Provider value={preview ? null : playWith.now}><MiniTogether.Provider value={preview ? null : miniTogether}><MiniFinals.Provider value={preview ? null : finals}><OwnScreen.Provider value={ownScreen}><TaskRenderer
                    content={previewKey?.content ?? null}
                    responses={!preview && copies.active ? copies.responses : previewResponses}
                    onChange={(id, v) => (!preview && copies.active ? copies.write(id, v) : setPreviewResponses((r) => ({ ...r, [id]: v })))}
                    results={(preview ? previewChecked : copies.done) ? previewKey?.key : null}
                    hideAnswers={task.afterCheck === 'retry'}
                    disabled={!preview && !copies.canType}
                    layout={task.layout ?? 'single'}
                    colScroll={task.colScroll ?? 'separate'}
                    gaps={task.print?.gap}
                    teacher
                    revealed={!preview && previewKey ? revealedSubset(previewKey.key, questionIds(previewKey.content), revealN, singles) : null}
                    revealedBeside={!!copies.visited}
                    classmates={classmates}
                    classId={media}
                    itemId={itemId}
                    taskId={task.id}
                    boardMe={!preview && user ? { classId, taskId: task.id, itemId, uid: user.uid, name: firstSaid(user.displayName), teacher: true, people: classmates, penPeople: inLesson.map((p) => ({ uid: p.id, name: p.name })) } : undefined}
                    onOpenTask={(id) => select(id)}
                    onOpenNotebook={(id) => (setNbFocus(id), setNbOpen(true))}
                    shared={preview ? undefined : sharedPicks}
                    pickTogether={pickWayNow === 'class'}
                    onSharedDraw={(pickId, next, seq) => drawShared(classId, itemId, task.id, pickId, next.h, next.b, seq, live?.teacherName || 'Teacher').catch((e) => console.error(e))}
                    onSharedReset={(pickId) => drawShared(classId, itemId, task.id, pickId, [], [], (sharedPicks[pickId]?.seq ?? 0) + 1, '').catch((e) => console.error(e))}
                  /></OwnScreen.Provider></MiniFinals.Provider></MiniTogether.Provider></PlayWith.Provider></VisitedRoom.Provider></LocalActivityMode.Provider></VisitedSpace.Provider>
                  {lessonCredits}
                </div>
                {/* Between the task and its foot, so the task’s words never move. */}
                {!preview && !boardView && <AloneLine names={company.alone.map(called).filter(Boolean)} busy={company.busy} onFix={() => void company.fix().catch(() => tell('We couldn’t save your changes. Check your connection and try again.'))} />}
                {!preview && !boardView && company.versions && <VersionLine names={company.versions.people.map(called)} only={company.versions.only} missing={company.versions.missing} taker={company.versions.taker && called(company.versions.taker)} all={company.versions.all} busy={company.busy} onFix={() => void company.versions?.fix().catch(() => tell('We couldn’t save your changes. Check your connection and try again.'))} />}
                {(!phoneTeach || copies.active) && <div className="frame-foot">
                  <SoundFoot itemId={itemId} onOpen={(id) => id !== selected && select(id, true)} />
                  {phone && preview && taskPlace}
                  <span className="hint">{preview ? phone ? null : 'Preview · answers here aren’t saved' : copies.active ? <>{copies.says}{copies.canType && !copies.own && Object.values(copies.responses).some(isAnswered) && <> · <button type="button" className="btn link small" onClick={() => void clearCopyNow()}>Clear the answers</button></>}</> : runsActivity || !qCount ? '' : `${byTouch() ? 'Tap' : 'Click'} a question to show its answer to the class`}</span>
                  {!phoneTeach && <span className="foot-acts">
                    {!preview && qCount > 0 && (
                      <ShowAnswers key={task.id} shown={revealN} total={qCount} some={revealN !== 0 || singles.length > 0} onShow={setReveal} onHide={hideAnswers} />
                    )}
                    {solo ? phone && (resultsLink || playedLink) : <><IconBtn icon="prev" label="Previous task (←)" className="nav-arrow" disabled={!prevTask} onClick={() => prevTask && select(prevTask.id, true)} />
                    <IconBtn icon="next" label="Next task (→)" className="nav-arrow" disabled={!nextTask} onClick={() => nextTask && select(nextTask.id, true)} /></>}
                    {!preview ? null : questionIds(previewKey?.content ?? null).every((q) => q.type === 'reflect' || q.type === 'tt' || isGame(q)) ? null : previewChecked ? (
                      <button className="btn" onClick={() => setPreviewChecked(false)}>
                        Try again
                      </button>
                    ) : (
                      <button className={'btn' + (solo ? '' : ' primary')} onClick={() => setPreviewChecked(true)}>
                        {phone ? 'Check' : 'Check answers'}
                      </button>
                    )}
                  </span>}
                </div>}
              </div></FixContext.Provider>
            ) : sheet && !sheetData ? <Loader label="Getting the page ready" /> : sheet && sheetData ? (
              <div className={'sh-split' + (sheetEdit && !phone ? '' : ' solo')} style={paperSplit.style}>
                  <PaperPane
                    parts={sheetData.parts}
                    zoom={phone ? paperLarge ? 'large' : 'width' : sheetZoom}
                    onZoom={phone ? (z) => setPaperLarge(z === 'large') : setSheetZoom}
                    end={phone ? <></> : sheetEdit ? <button type="button" className="btn small-btn" onClick={() => setSheetEdit(false)}>Expand page</button> : undefined}
                    focus={task.id}
                    onBlank={phone ? undefined : () => setSheetEdit(false)}
                    onMove={(id, before) => void reorder([id], before ? tasks.findIndex((x) => x.id === before) : tasks.length)}
                    density={density}
                    onDensity={viewer ? undefined : chooseDensity}
                    onBreak={viewer ? undefined : setPaperBreak}
                    onPlace={viewer ? undefined : setPaperPlace}
                    onPrint={printLesson ?? undefined}
                    blocks={sheetTasks.map((t) => {
                      const p = sheetData.byId[t.id];
                      const on = t.id === task.id && sheetEdit && !phone;
                      const pick = () => (phone ? setSheet(false) : setSheetEdit(true), void select(t.id));
                      const del = t.kind === 'section' ? { onDelete: () => void removeSection(t), deleteLabel: 'Remove this section heading. Its tasks stay in the lesson.' } : { onDelete: () => void remove(t), deleteLabel: `Delete the task “${t.title || 'Untitled task'}”` };
                      if (!p) return { id: t.id, title: t.title, ...del, on, onClick: pick, label: `Edit ${t.title}`, node: <div className="sh-hidden">{t.hidden ? `${t.title || 'Task'} · hidden from learners, so it doesn’t print` : t.print?.show === 'screen' ? `${t.title || 'Task'} · only on screen, so not printed` : 'One moment…'}</div> };
                      return { id: t.id, title: t.title, ...del, breakBefore: t.kind === 'section' ? null : t.print?.breakBefore ?? null, place: t.kind === 'section' ? null : placeChoice(t.content, t.print?.place), on: on && t.kind !== 'section', html: p.html, heading: t.kind === 'section', onClick: t.kind === 'section' ? undefined : pick, label: `Edit ${t.title}`, note: p.online.length ? `Online only, not printed: ${p.online.join(', ')}` : undefined };
                    })}
                    after={
                      <button type="button" className="sh-add" onClick={() => (phone && setSheet(false), void newTask())}>
                        + Add a task
                      </button>
                    }
                  />
                {!phone && <><LessonPaperDivider split={paperSplit} />
                <section className="sh-right" aria-label="Edit the task">
                  {editFrame}
                </section></>}
              </div>
            ) : (
              editFrame
            )}
          </main>}
          {task && draft && !phone && !planShown && !viewer && !preview && !present && !boardView && (!nb.open || teachingHere) && (
            <PresenterNotes inClass={!isFile} pane={notesPane} hasNotes={!!notes.trim()} done={teachingHere && !editWhileTeaching && notesEditing ? () => setNotesEditing(false) : undefined}>
              {teachingHere && !editWhileTeaching && !notesEditing ? (
                <div className="pn-read" onClick={() => setNotesEditing(true)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setNotesEditing(true)} data-tip="Edit your notes">
                  {notes.trim() ? task && notesFor === task.id && <NotesView doc={notesDoc} text={notes} /> : <span className="pn-empty">Add notes</span>}
                </div>
              ) : teachingHere && !editWhileTeaching ? (
                notesEditor('pn-editor', 'Add notes', true)
              ) : (
                notesEditor('pn-editor', 'Add notes')
              )}
            </PresenterNotes>
          )}
          {phone && !phoneTeach && preview && !viewer && noteLine && !planShown && !nb.open && !boardView && <NotesStrip first={noteLine} onOpen={() => setPhoneOpen('notes')} />}
          </div>
</LessonEditorShell>
      )}
      {phoneTeach && task && draft && (
        <PhoneTeach
          sheet={phoneSheet} setSheet={setPhoneSheet} look={{ ['--accent' as string]: th.accent, ['--accent-text' as string]: th.text, ['--accent-strong' as string]: strongAccent(th.accent) }}
          onPrev={prevTask && (() => void select(prevTask.id, true))} onNext={nextTask && (() => void select(nextTask.id, true))}
          onClass={() => panels.toggleRight()} classOpen={panels.right}
          answers={qCount > 0 && !boardView && !nb.open ? { shown: revealN, total: qCount, some: revealN !== 0 || singles.length > 0, onShow: setReveal, onHide: hideAnswers } : null}
          tools={classToolList} toolsNote={toolsNote} follow={!!live?.sync} onFollow={toggleSync} who={whoFollows} video={!backToVideo && videoStart}
          more={moreTools} timer={timerSettings} poll={<PollPane classId={classId} poll={live?.poll} here={inLesson.length} />}
          taskName={task.title || 'Untitled task'}
          notes={boardView || nb.open ? null : { first: noteLine, view: <NotesView doc={notesDoc} text={notes} />, edit: notesEditor('pn-editor', 'Add notes') }}
          waiting={signalUids.filter((u) => signals[u]?.hand || signals[u]?.stuck).map((id) => ({ ...signals[id], id })).sort((a, b) => Number(!!b.hand) - Number(!!a.hand) || (a.handAt ?? 0) - (b.handAt ?? 0))}
          onLower={(id) => void clearSignal(classId, id)}
          onSee={seeLearners ? (id) => { if (!panels.right) panels.toggleRight(); setPaneTab('task'); setSeeWork({ id: signals[id]?.learnerId ?? '' }); } : undefined}
          where={(id) => { const at = inLesson.find((p) => p.id === id)?.taskId; return seeLearners && at && at !== selected && numberInList(at) ? `Task ${numberInList(at)}` : ''; }}
        />
      )}
      {writing && item && <PenBar look={look} onDone={onPaper ? leavePaper : putPen} place={taskPlace} who={<EditingNow others={editingNow.others} />} problem={status !== 'saved' && saveProblem ? saveState : undefined} menu={menus} />}
      {writing && mode === 'edit' && <div className="lop-tools" aria-hidden="true" ref={setBoxesHost} />}
      {writing && task && !paperView && !planShown && !nb.open && createPortal(<WritingBar editor={field?.editor ?? taskApi?.editor ?? null} onText={() => setPhoneOpen('text')} textOpen={phoneOpen === 'text'} onPicture={() => taskApi?.add('image')} onAdd={() => taskApi?.gallery()} />, document.body)}
      {writing && phoneOpen === 'text' && textIn && <PhoneSheet title="Text" clear style={look} onClose={() => { setPhoneOpen(''); textIn.commands.focus(); }}>
        <TextChoices editor={textIn} styles={textIn.schema.nodes.heading ? [{ k: 'heading', label: 'Heading', heading: true }, { k: 'text', label: 'Text' }] : []} style={textIn.isActive('heading') ? 'heading' : 'text'} onStyle={(k) => { if (k === 'heading') textIn.chain().focus().setNode('heading', { level: 3 }).run(); else textIn.chain().focus().setParagraph().run(); }} />
      </PhoneSheet>}
      {mayWrite && !teachingHere && preview && !!task && !!draft && !fixPick && !fix && !planShown && !nb.open && !boardView && <PhoneMain icon="edit" label="Edit" style={look} onClick={() => takePen()} />}
      {phone && phoneOpen === 'tasks' && item && <TasksSheet look={look} rows={taskRows} count={taskCount} mayWrite={mayWrite && !teachingHere} onClose={() => { setPhoneOpen(''); picks.clear(); }}
        onMove={(ids, before) => void reorder(ids, before ? before.at : tasks.length)} onAdd={() => { setPhoneOpen(''); setOpenTaskInsert('end'); }}
        several={{ sel: picks.sel, set: picks.setSel, menu: chosenMenu }}
        extra={<>{quickNotes.count > 0 && <SheetRow icon="edit" label={quickNotes.count === 1 ? '1 note to yourself' : `${quickNotes.count} notes to yourself`} onClick={() => { setPhoneOpen(''); openNotes(); }} />}{lessonTime.line}</>} />}
      {mayWrite && openTaskInsert !== null && !finding && <AddTaskSheet look={look} ai={canMakeHere} lessons={!isFile} where={addPlace} onClose={() => setOpenTaskInsert(null)} onPick={(way) => {
        if (way === 'search') return setFinding(true);
        const before = openTaskInsert === 'end' ? null : openTaskInsert;
        setOpenTaskInsert(null); if (way === 'blank' || way === 'own-ai') takePen(-1); void insertAt(before, way);
      }} />}
      {mayWrite && openTaskInsert !== null && finding && <div hidden><TaskInsert label={addPlace} first="search" ai={false} hub classes={!isFile} here={{ classId, itemId }} open onOpenChange={() => { setFinding(false); setOpenTaskInsert(null); }} onChoose={() => {}} onFound={(found, placement) => addFound(found, placement === 'end' || openTaskInsert === 'end' ? null : openTaskInsert)} /></div>}
      {phone && phoneOpen === 'settings' && task && draft && <PhoneSheet title="Task settings" sub={task.title || 'Untitled task'} style={look} className="lop-task-settings" onClose={() => setPhoneOpen('')}>{taskPane()}</PhoneSheet>}
      {phone && phoneOpen === 'notes' && task && <NotesSheet inClass={!isFile} look={look} taskName={task.title || 'Untitled task'} notes={{ first: noteLine, view: <NotesView doc={notesDoc} text={notes} />, edit: notesEditor('pn-editor', 'Add notes') }} onClose={() => { flushNotes(); setPhoneOpen(''); }} />}
      {taskDialog === 'who' && task && !isFile && <WhoSeesDialog title={task.title} onClose={() => setTaskDialog(null)} classId={classId} itemId={itemId} task={task} tasks={tasks} sets={groupSets} roster={classmates} onOpenGroups={(start) => { setGroupsStart(start); setGroupsOpen(true); }} />}
      {taskDialog === 'versions' && task && <TaskVersionsDialog title={task.title} onClose={() => setTaskDialog(null)} classId={classId} itemId={itemId} task={task} tasks={tasks} sets={groupSets} roster={classmates} choices={choices} onMakeVersion={(label) => void newVersion(label)} onOpen={(id) => void select(id)} onOpenGroups={(start) => { setGroupsStart(start); setGroupsOpen(true); }} file={isFile} />}
      {binOpen && <DeletedLessons classId={classId} only={itemId} onClose={() => setBinOpen(false)} />}
      {versionsOpen && task && draft && (
        <VersionsDialog
          classId={classId}
          itemId={itemId}
          taskId={task.id}
          title={draft.title}
          now={draft}
          onClose={() => setVersionsOpen(false)}
          onRestore={async (v) => {
            await addVersion(classId, itemId, task.id, { title: draft.title, instructions: draft.instructions, instrDoc: draft.instrDoc ?? null, content: draft.content, by: (user?.displayName || '') + ' (before restoring)' }).catch(() => {});
            setDraft({ title: v.title, instructions: v.instructions, instrDoc: v.instrDoc ?? null, content: v.content });
            setEditorKey(task.id + ':' + Date.now());
            pending.current.set(task.id, { title: v.title, instructions: v.instructions, instrDoc: v.instrDoc ?? null, content: v.content });
            lastHere.current.set(task.id, { title: v.title, instructions: v.instructions, instrDoc: v.instrDoc ?? null, content: v.content });
            if (await flush()) setVersionsOpen(false);
          }}
        />
      )}
      {actionTool && <LessonToolDialog classId={classId} itemId={itemId} taskId={task?.id} mode={actionTool} onClose={() => setActionTool(null)} onApplied={async id => { if (id && id !== selected && tasks.some(t => t.id === id)) { setSelected(id); return false; } return !!task && takeAiChange(task.id, actionTool === 'edit'); }} />}
      {(phone ? !viewer : !preview && mode === 'edit') && !teachScreen && !boardView && <LearnerInsights classId={classId} itemId={itemId} taskId={task?.id} isOpen={insightsOpen} onOpenChange={setInsightsOpen} beforeOpen={async () => { if (await flush() === false) throw Error('Save your activity before reviewing learner readiness.'); }} />}
      {ownAi && <OwnAiWindow
        answerFirst={ownAi === 'answer'}
        options={[
          { send: 'task', label: 'This task', detail: task && task.kind !== 'section' ? task.title || 'Untitled task' : 'Select a task first', disabled: !task || task.kind === 'section' },
          { send: 'lesson', label: 'The whole lesson', detail: `${tasks.filter(t => t.kind !== 'section').length} ${tasks.filter(t => t.kind !== 'section').length === 1 ? 'task' : 'tasks'}`, disabled: !tasks.length },
          { send: 'nothing', label: 'Nothing', detail: 'For a new task' },
        ]}
        title={task?.title ?? ''}
        load={ownAiMaterial}
        about={ownAiAbout}
        onUse={(answer, send) => putText(answer.text, send)}
        onClose={() => { setOwnAi(false); insertBefore.current = null; }}
      />}
      {!a11yInPane && lessonA11y.panel}
      {!a11yInPane && (lessonCheck.panel || quickNotes.panel)}
      {fixPick && <FixPick onClose={() => setFixPick(false)} />}
      {fix && <FixSheet at={fixAt ?? fix.at} was={fix.was} text={fix.text} gone={!fixAt} onText={(text) => setFix((f) => f && { ...f, text })} onSave={saveFix} onClose={closeFix} />}
      {dating && c && item && <LessonDateWindow c={c} item={item} items={nbItems} onClose={() => setDating(false)} />}
      {addingFile && file && <CopyToClass docId={file.id} title={file.title} type={file.ltype} mode={storedModeOf(file)} onClose={() => setAddingFile(false)} />}
      {copyingLesson && item && <CopyDialog kind="lesson" fromClass={classId} itemId={itemId} title={item.title} onClose={() => setCopyingLesson(false)} onDone={showToast} />}
      {sharingLesson && item && <ShareDialog what={{ kind: 'lesson', title: item.title, src: { classId, itemId }, item: Object.fromEntries(Object.entries(item).filter(([k, v]) => v !== undefined && !['id', 'createdAt', 'updatedAt', 'teachingAt'].includes(k))) }} toClass={{ label: 'Copy to another class…', run: () => { setSharingLesson(false); setCopyingLesson(true); } }} onClose={() => setSharingLesson(false)} />}
      {copyTask && <CopyDialog kind="task" fromClass={classId} itemId={itemId} taskId={copyTask.id} title={copyTask.title || 'Untitled task'} tasks={tasks.filter((t) => t.kind !== 'section' && !isVariant(t)).length} onClose={() => setCopyTask(null)} onDone={showToast} />}
      {taskStart&&<MakeTaskDialog classId={classId} itemId={itemId} lesson={item?.title} after={taskStart===true?undefined:taskStart} placed={!!insertBefore.current||!!replaceBlank.current} onClose={()=>{setTaskStart(false);insertBefore.current=null;}} onApplied={ids=>{void addedByAi(ids);setTaskTry(n=>n+1);}}/>}
      {materialImport&&<MaterialImport phone={phone&&(materialImport==='page'?'page':true)} lesson={item?.title??''} classId={media} fileId={file?.id} itemId={itemId} creationType={item?.type||'lesson'} onClose={()=>{setMaterialImport(false);insertBefore.current=null;}} onDone={(_,ids)=>{setMaterialImport(false);void addedByAi(ids,!isFile);}}/>}
      {hubOpen && <HubPicker classLevel={c?.level ?? ''} onClose={() => { setHubOpen(false); insertBefore.current = null; replaceBlank.current = null; }} onAdd={addFromHub} />}
      {importing && <ImportTasksDialog classId={classId} itemId={itemId} title={item?.title ?? 'this lesson'} onClose={() => {setImporting(false);insertBefore.current=null;}} onStart={copyingIn} />}
      {copyMsg && (
        <div className="toasts">
          <div className="toast">
            <span className="toast-body">
              {copyMsg}
              <span className="toast-actions">
                <button type="button" className="btn small-btn" onClick={() => setCopyMsg('')}>
                  Got it
                </button>
              </span>
            </span>
          </div>
        </div>
      )}
      {announcing && <AnnounceDialog classId={classId} roster={classmates} live={mode === 'teach'} onClose={() => setAnnouncing(false)} />}
      {planPrint && planLesson && <LessonPlanDialog lesson={planLesson} onEdit={planShown ? undefined : () => { setPlanPrint(false); showPlan(true); }} onClose={() => setPlanPrint(false)} />}
      {worksheet && <WorksheetDialog classId={classId} itemId={itemId} onClose={() => setWorksheet(false)} />}
      {slides && <Suspense fallback={null}><SlidesDialog classId={classId} itemId={itemId} onClose={() => setSlides(false)} /></Suspense>}
      {recordingsOpen && <LessonRecordingsDialog classId={classId} itemId={itemId} onClose={() => setRecordingsOpen(false)} />}
      {recapOpen && c && item && <RecapDialog c={c} item={item} items={nbItems} onClose={() => setRecapOpen(false)} />}
      {cardDrafts && (
        <Suspense fallback={null}>
          <DraftReview heading={cardDrafts.heading} drafts={cardDrafts.drafts} from="lesson" defaultName={item?.title ? `${item.title}: words` : 'Words from the lesson'} onClose={() => setCardDrafts(null)} onOpenSet={(id) => navigate(`/doc/${id}`)} />
        </Suspense>
      )}
      {idOpen && task && <IdentityDialog value={task.identity} title={draft?.title ?? task.title} count={task.identity ? 1 + tasks.filter((t) => t.kind !== 'section' && t.identity?.id === task.identity?.id && !familyOf(tasks, task).includes(t)).length : 1} used={lessonIdentities(tasks)} onSave={(v, scope) => void saveIdentity(v, scope)} onClose={() => setIdOpen(false)} />}
    </div></MiniFace.Provider></MiniStyle.Provider>
    </ActivityHalfContext.Provider>
    </TaskInteractionContext.Provider>
    </LessonModeContext.Provider>
    </RefsContext.Provider>
    </ToolRowContext.Provider>
    </ClassAvatarsContext.Provider>
  );
}
