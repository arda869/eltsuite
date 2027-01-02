import { inCallLesson } from './lib/callSeat';
import './communicative/activities.css';
import './communicative/pieces.css';
import { SpellingAssistant } from './spelling/SpellingAssistant';
import { AppError, OverPage, watchChunkErrors } from './components/AppError';
import { watchFaults } from './lib/faults';
import { FirestoreRecovery } from './components/FirestoreRecovery';
import { watchFirestoreCacheFailures } from './lib/firestoreRecovery';
import { AskHost } from './lib/ask';
import { ProblemHost } from './components/ProblemWindow';
import { ReportHost } from './components/ReportWindow';
import { AiYesHost } from './components/AiYes';
import { SearchHost } from './search/SearchLauncher';
import { UndoHost } from './components/UndoToast';
import { FileJobs } from './components/FileJobs';
import { fetchPageAt, fetchPlaces } from './lib/fetchAhead';
import { onPhone } from './lib/useMedia';
import { readAhead } from './lib/dataAhead';
import { watchLinks } from './lib/pageAhead';
import { PasteNotesHost } from './components/PasteNotes';
import { showToast, ToastHost } from './components/Window';
import { MenuHost } from './components/ContextMenu';
import { inApp, whichApp } from './lib/native';
import { nativeHost, nativeWrongApp } from './lib/nativeScreens';
import { startServiceWorker } from './lib/push';
import { startTheme } from './lib/theme';
import { measureScrollBar, startViewport, stopPinchZoom } from './lib/viewport';
import { startAutogrow } from './lib/autogrow';
import { startEmoji } from './emoji/fields';
import { startOutsideClose } from './lib/outsideClose';
import { AFTER_SIGN_IN, canGoBackTo, forLearnersOnly, keepAddress, keptAddress } from './lib/afterSignIn';
import { StrictMode, Suspense, createContext, lazy, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import './lib/leaveGuard'; // before the router, so an editor hears of Back first
import { HomePage, TeacherHome, ClassPage, LessonEditor, MediaArchive, AppFiles, DocPage, TimetablePage, PeoplePage, ResourceHubPage, LearnerHome, LearnerLesson, LearnerNotebookPage } from './lib/pages';
import { useSlidingPage } from './lib/pageSlide';
import './lib/backStep'; // and before the router too: Back closes a window first
import { createRoot } from 'react-dom/client';
import { KeptScroll } from './lib/phoneWay';
import { UNSAFE_LocationContext as LocationContext, BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { UpdateBanner } from './components/UpdateBanner';
import { AppGate } from './components/AppGate';
import { ConnectionBanner } from './components/ConnectionBanner';
import { AuthProvider, learnerLeft, leftDone, leftHere, useAuth } from './lib/auth';
import { SignIn } from './pages/SignIn';
import { ProxyGate } from './components/ProxyGate';
import { isProxyTab } from './lib/proxy';
import { isLearningTab } from './lib/learningTab';
import { backToMyClasses } from './lib/learning';
import { codeKind, codeWords, readCode } from './pages/JoinParts';
import { TooltipLayer } from './components/Tooltip';
import { EscapeToClose } from './components/EscapeToClose';
import { PopupGuard } from './components/PopupGuard';
import { keptCode } from './lib/codes';
import { PausedGate } from './components/PausedGate';
import { StatusBeat } from './lib/status';
import { Loader } from './components/Loader';
import { LettersFirst } from './components/LettersFirst';
import { WaitingHost } from './components/Waiting';
import { Opening } from './components/Opening';
import { looksOf } from './lib/looks';
import { opensCantonese } from './lib/admin';
import { isLearnerEmail } from './lib/learners';
import { onDevice } from './devices/base/where';
import { goTo, isLearnerPath, isSharedPath, learnOrigin, learnReady, live, mainOrigin, onLearnSite, probeLearn } from './lib/site';
import './styles.css';
import './friday-ui.css';
import './cohesion.css';
import './visual-system.css';
import './ui-polish.css';
import './controls.css';
import './windows.css';
import './frame.css';
import './components/page-frame.css';
import './identity.css';
import './motion.css';
import './dark.css';
import './phone-type.css';
import './slim-tabs.css';
import './direction.css';
import { AiActivityDock } from './components/AiActivity';
import { MakeHost } from './media/make/MakeHost';
import { StartMaker } from './media/make/StartMaker';
import { FilePictureViewer } from './components/FilePictureViewer';
import { RouteTitle } from './components/routeApp';

const PublicHome=lazy(()=>import('./public/HomePage').then(m=>({default:m.HomePage})));
const ForTeachers=lazy(()=>import('./pages/ForTeachers').then(m=>({default:m.ForTeachers})));
const PublicError=lazy(()=>import('./public/PublicSite').then(m=>({default:m.PublicError})));
const LostInside = lazy(() => import('./pages/NotFound').then((m) => ({ default: m.NotFound })));
const ResourcesPage=lazy(()=>import('./public/PublicHub').then(m=>({default:m.PublicResourcesPage})));
const PublicActivityPage=lazy(()=>import('./public/PublicHub').then(m=>({default:m.PublicActivityPage})));
const ContactPage=lazy(()=>import('./public/ContactPage').then(m=>({default:m.ContactPage})));
const PricingPage=lazy(()=>import('./public/PricingPage').then(m=>({default:m.PricingPage})));
const AboutPage=lazy(()=>import('./public/DesignPage').then(m=>({default:m.DesignAbout})));
const TourPage=lazy(()=>import('./public/TourPage').then(m=>({default:m.TourPage})));
const SchoolsPage=lazy(()=>import('./public/DesignPage').then(m=>({default:m.DesignSchools})));
const AiPublicPage=lazy(()=>import('./public/DesignPage').then(m=>({default:m.DesignAi})));

// The app opens on signing in. The pages that say what ELT Suite is and costs are the website's.
const AppHost = lazy(nativeHost);
const WrongApp = lazy(nativeWrongApp);
const webOnly = (page: JSX.Element) => (inApp() ? <Navigate to="/" replace /> : page);

// Pages load when they are first opened, so the first screen comes up quickly.
const QuizPlayPage = lazy(() => import('./quiz/PlayPage').then((m) => ({ default: m.QuizPlayPage })));
const QuizHostPage = lazy(() => import('./quiz/HostPage').then((m) => ({ default: m.HostPage })));
const QuizResultsPage = lazy(() => import('./quiz/ResultsPage').then((m) => ({ default: m.ResultsPage })));
const LearningPage = lazy(() => import('./pages/LearningPage').then((m) => ({ default: m.LearningPage })));
const SchwaHost = lazy(() => import('./schwa/SchwaHost').then((m) => ({ default: m.SchwaHost })));
const LiveStartWatch = lazy(() => import('./components/LiveVideo').then((m) => ({ default: m.LiveStartWatch })));
const CallPage = lazy(() => import('./pages/CallPage').then((m) => ({ default: m.CallPage })));
const CallHost = lazy(() => import('./components/Rooms').then((m) => ({ default: m.CallHost })));
const TellHost = lazy(() => import('./pages/timetable/tellHost').then((m) => ({ default: m.TellHost })));
const ChatDock = lazy(() => import('./components/ChatDock').then((m) => ({ default: m.ChatDock })));
const TeacherTags = lazy(() => import('./components/NoticeToasts').then((m) => ({ default: m.TeacherTags })));
const UsageWatch = lazy(() => import('./lib/usage').then((m) => ({ default: m.UsageWatch })));
const ColleagueJoin = lazy(() => import('./pages/SharedPage').then((m) => ({ default: m.ColleagueJoin })));
const SharedPage = lazy(() => import('./pages/SharedPage').then((m) => ({ default: m.SharedPage })));
const OldPeopleAddress = lazy(() => import('./pages/people/PeoplePage').then((m) => ({ default: m.OldPeopleAddress })));
const CantonesePage = lazy(() => import('./cantonese/CantonesePage').then((m) => ({ default: m.CantonesePage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const VideoEditor = lazy(() => import('./video/VideoEditor').then(m => ({ default: m.VideoEditor })));
const RecordingPlace = lazy(() => import('./media/phone/RecordingPlace'));
const StudioSession = lazy(() => import('./pages/StudioSession').then((m) => ({ default: m.StudioSession })));
const TrustPage = lazy(() => import('./public/Trust').then((m) => ({ default: m.TrustPage })));
const TrustHub = lazy(() => import('./public/Trust').then((m) => ({ default: m.TrustHub })));
const EmailLinkFinish = lazy(() => import('./pages/EmailLinkFinish').then((m) => ({ default: m.EmailLinkFinish })));
const OtherClass = lazy(() => import('./pages/OtherClass').then((m) => ({ default: m.OtherClass })));
const LearnerJoin = lazy(() => import('./pages/LearnerJoin').then((m) => ({ default: m.LearnerJoin })));
const LearnerRecap = lazy(() => import('./pages/RecapPages').then((m) => ({ default: m.LearnerRecap })));
const SharedRecap = lazy(() => import('./pages/RecapPages').then((m) => ({ default: m.SharedRecap })));
const LearnerDiscussion = lazy(() => import('./pages/LearnerDiscussion').then((m) => ({ default: m.LearnerDiscussion })));
const SayCheck = lazy(() => import('./pronunciation/SayCheck').then((m) => ({ default: m.SayCheck })));
const LinkSurvey = lazy(() => import('./surveys/AnswerPage').then((m) => ({ default: m.LinkSurvey })));
const LinkDashboard = lazy(() => import('./surveys/DashView').then((m) => ({ default: m.LinkDashboard })));
const SharedDashboard = lazy(() => import('./surveys/DashView').then((m) => ({ default: m.SharedDashboard })));
const AskedSurvey = lazy(() => import('./surveys/AnswerPage').then((m) => ({ default: m.AskedSurvey })));
const MinigamePage = lazy(() => import('./pages/MinigamePage').then((m) => ({ default: m.MinigamePage })));
const ListenPage = lazy(() => import('./pages/ListenPage').then((m) => ({ default: m.ListenPage })));
const CameraPage = lazy(() => import('./pages/CameraPage').then((m) => ({ default: m.CameraPage })));
const PlayPage = lazy(() => import('./pages/PlayPage').then((m) => ({ default: m.PlayPage })));
const EmailEditor = lazy(() => import('./emails/EmailEditor'));
const OwnEmailPage = lazy(() => import('./emails/OwnEmail'));
const NewsStop = lazy(() => import('./emails/NewsStop'));
const ResourceHubAdminPage = lazy(() => import('./resourceHub/ResourceHubAdminPage'));
const ResourceLessonHistory = lazy(() => import('./resourceHub/ResourceLessonHistory').then(m => ({ default: m.ResourceLessonHistory })));
const ResourceLessonLiveLearner = lazy(() => import('./resourceHub/ResourceLessonLiveLearner').then(m => ({ default: m.ResourceLessonLiveLearner })));
const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const LibraryPage = lazy(() => import('./pages/LibraryPage').then((m) => ({ default: m.LibraryPage })));
const InvitePage = lazy(() => import('./pages/InvitePage').then((m) => ({ default: m.InvitePage })));
const CodeAnswer = lazy(() => import('./pages/InvitePage').then((m) => ({ default: m.CodeAnswer })));

const AppliedLinguistics = lazy(() => import('./linguistics/AppliedLinguistics').then(m => ({default:m.AppliedLinguistics})));
const ShortcutRunner = lazy(() => import('./components/ShortcutRunner').then(m => ({ default: m.ShortcutRunner })));
const ReadWriting = lazy(() => import('./pages/ReadWriting'));
const CheckTalk = lazy(() => import('./pages/CheckTalk'));

// My Files used to live at /archive. Old links, bookmarks and emails still open it, with their options.
function OldFilesAddress() {
  const { search, hash } = useLocation();
  return <Navigate to={'/my-files' + search + hash} replace />;
}

// The address of an app we no longer have: on to where its work is now, saying once why (GoneNotice).
const Gone = ({ says, to = '/' }: { says: string; to?: string }) => <Navigate to={to} replace state={{ gone: says }} />;
function GoneNotice() {
  const { ready } = useAuth();
  const { state, pathname, search } = useLocation();
  const go = useNavigate();
  const says = (state as { gone?: string } | null)?.gone;
  useEffect(() => {
    if (!ready || !says) return;
    showToast(says);
    go(pathname + search, { replace: true });
  }, [ready, says]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

// The page about professional learning is retired: Reading Journals for teachers, the page for schools for everyone else.
function OldLearningPage() {
  const { user, profile, ready } = useAuth();
  if (!ready) return <Boot />;
  return <Navigate to={user && profile?.role === 'teacher' ? '/reading' : '/schools'} replace />;
}

// Rooms is part of the Timetable: old links keep what they pointed at (?history, ?call=…).
function RoomsRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/timetable', search, hash }} replace />;
}

// Recordings, the Video editor and Record together became Media Editor. Their addresses, kept in messages,
// bookmarks and emails, open the same thing with its id, its options and its place.
const MEDIA_MOVED: [string, string][] = [
  ['/recordings', '/media'],
  ['/studio/sound/:id', '/media/recording/'],
  ['/studio/video', '/media/video/new'],
  ['/studio/video/:id', '/media/video/'],
  ['/studio/session/:id', '/media/together/'],
];
function MediaMoved({ to }: { to: string }) {
  const { pathname, search, hash, state } = useLocation();
  // The id as it stands in the address, so nothing in it is decoded and encoded again.
  const id = to.endsWith('/') ? pathname.replace(/\/+$/, '').split('/').pop() : '';
  return <Navigate to={to + id + search + hash} state={state} replace />;
}

// Writing feedback, AI conversation and Pronunciation became AI Language Feedback. Notifications and emails still have the old
// addresses, and our functions still write them: each opens the same page, with everything it was given.
const FEEDBACK_MOVED: [string, string][] = [
  ['/writing-feedback', '/language-feedback?show=writing'],
  ['/ai-conversation', '/language-feedback?show=speaking'],
  ['/pronunciation', '/language-feedback?show=speaking'],
  ['/writing-feedback/read/*', '/language-feedback/texts/'],
  ['/ai-conversation/check/*', '/language-feedback/conversations/'],
  ['/pronunciation/check/*', '/language-feedback/recordings/'],
];
function FeedbackMoved({ from, to }: { from: string; to: string }) {
  const { pathname, search, hash, state } = useLocation();
  // The ids as they stand in the address, so nothing in them is decoded and encoded again.
  const rest = from.endsWith('*') ? pathname.slice(from.length - 1) : '';
  return <Navigate to={to + rest + (to.includes('?') ? search.replace('?', '&') : search) + hash} state={state} replace />;
}

function ClassAssistantRedirect() {
  const { classId } = useParams();
  return <Navigate to={`/class/${classId}`} replace />;
}

// On a phone, opening something and going back slide: the page before stays a moment (lib/pageSlide.ts).
const Held = createContext<ReturnType<typeof useSlidingPage>>(undefined);
// It is told nothing of the new address meanwhile, so it isn't drawn again on its way out.
function Pages({ children }: { children: React.ReactNode }) {
  const now = useContext(LocationContext), held = useContext(Held), kept = useRef(now);
  if (!held || held === now.location) kept.current = now;
  return <LocationContext.Provider value={kept.current}><Routes>{children}</Routes></LocationContext.Provider>;
}

function RouteErrorBoundary({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const here = useLocation(), held = useSlidingPage(), { pathname } = held ?? here;
  // A video takes an address of its own at its first Save, and nothing in it may start again: VideoEditor sees to that.
  const place = pathname.replace(/^\/media\/video\/.*/, '/media/video');
  return <Held.Provider value={held}><KeptScroll at={held ?? here} /><AppError key={`${user?.uid ?? 'guest'}:${place}`}>{children}</AppError></Held.Provider>;
}

function NoAccess() {
  const { signOutNow } = useAuth();
  return (
    <main className="signin">
      <div className="card">
        <h1>You’re signed out of this class</h1>
        <span className="hint">Your teacher may have removed you from the class or reset your PIN.</span>
        {isLearningTab() ? <button className="btn primary tall block" onClick={() => void backToMyClasses()}>Back to my classes</button>
          : <button className="btn primary tall block" onClick={signOutNow}>
          Back to sign in
        </button>}
      </div>
    </main>
  );
}

const Boot = () => <Loader full label="" />;

function Home() {
  const { user, profile, ready } = useAuth();
  const [after] = useState(keptAddress);
  const inLink = new URLSearchParams(useLocation().search).get('code')?.trim();
  const code = inLink || (ready && user ? keptCode() : '');
  useEffect(() => { if (ready && user && after) { try { sessionStorage.removeItem(AFTER_SIGN_IN); } catch { /* This browser may block session storage. */ } } }, [ready, user, after]);
  if (!ready) return <Boot />;
  if (!user && !onLearnSite() && learnerLeft()) return <ToStart />;
  // learn.eltsuite.com: the learners' home page, to join a class.
  if (!user) return onLearnSite() ? <LearnerJoin home /> : new URLSearchParams(window.location.search).has('code') || inApp() ? <SignIn /> : <PublicHome />;
  // The page asked for while signed out: a document, a class, a shared link, a learner's lesson. It is
  // kept in this tab only, and is always an address of our own.
  if (canGoBackTo(after, isLearnerEmail(user.email))) return <Navigate to={after} replace />;
  // Teachers preview learners in a separate tab on eltsuite.com. Keep that tab in
  // the learner home after the preview signs in; ordinary learner sessions still
  // use learn.eltsuite.com.
  if (!onLearnSite() && isLearnerEmail(user.email) && live() && !isProxyTab() && !isLearningTab()) return <SignIn />;
  if (isLearnerEmail(user.email)) {
    return profile?.role === 'learner' ? <LearnerHome classId={profile.classId} name={profile.displayName} /> : <NoAccess />;
  }
  // An invitation code, opened or typed by a teacher who has an account already.
  if (code && profile?.role === 'teacher') return <CodeAnswer code={code} me={{ uid: user.uid, email: user.email ?? '', name: profile.displayName || user.displayName || '' }} />;
  return <HomePage />;
}

// Learners on learn.eltsuite.com, teachers on eltsuite.com. Each address keeps its own sign-in,
// so someone sent across signs in there (a learner with their class code and PIN).
function SiteGate() {
  const { user, ready } = useAuth();
  const { pathname } = useLocation();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!live()) return;
    // A "view as a learner" tab stays where it is: its sign-in is only in this tab.
    try {
      if (inCallLesson || sessionStorage.getItem('ll.proxy')) return;
    } catch {
      /* private window */
    }
    const learnSite = onLearnSite();
    // Visiting the teacher homepage never redirects because of a saved learner session.
    // Cross-domain navigation follows an explicit learner URL only.
    if (!learnSite && isLearnerPath(pathname)) {
      // A teacher with a class's link joins it from their own Classes page (Join, below).
      if (pathname === '/join' && classLink() && (!ready || (user && !isLearnerEmail(user.email)))) return;
      if (!learnReady()) return void probeLearn(() => setTick((n) => n + 1));
      // A learner's page opened while signed out is waiting behind /join: that is the address to open there.
      const asked = keptAddress();
      goTo(learnOrigin(), pathname === '/join' && !window.location.search && forLearnersOnly(asked) ? asked : undefined);
    }
    else if (learnSite && ready && user && !isLearnerEmail(user.email) && !isSharedPath(pathname)) goTo(mainOrigin());
  }, [user, ready, pathname, tick]);
  return null;
}

/** The class code of a join link, “KTR-482”. */
function classLink() {
  const raw = readCode(new URLSearchParams(window.location.search).get('code') ?? '');
  return codeKind(raw) === 'class' ? codeWords(raw) : '';
}

function Join() {
  const { user, profile, ready } = useAuth();
  if (!ready || (user && !profile)) return <Boot />;
  const params = new URLSearchParams(window.location.search);
  const lesson = params.get('lesson');
  const classId = params.get('class');
  // A projected lesson link keeps its destination through the learner sign-in.
  // A learner in a different class must enter the invited class code first.
  if (user && profile?.role === 'learner' && lesson && classId && profile.classId === classId && /^[A-Za-z0-9_-]{1,120}$/.test(lesson))
    return <Navigate to={`/learn/${encodeURIComponent(lesson)}`} replace />;
  // Another class's link never opens the old class without a word: it says where they are, and how to join.
  const code = params.get('code');
  if (user && profile?.role === 'learner' && code) return <OtherClass classId={profile.classId} code={code} />;
  if (user && profile?.role === 'learner' && classId && profile.classId !== classId) return <LearnerJoin />;
  if (user && profile?.role === 'teacher' && classLink()) return <Navigate to={`/classes?join=${classLink()}`} replace />;
  return user ? <Navigate to="/" replace /> : <LearnerJoin />;
}

function NotFound() {
  const { user, profile, ready } = useAuth();
  if (!ready || (user && !profile)) return <Boot />;
  return user ? <LostInside /> : <PublicError />;
}

// A new address (“Sign in” from the form for a new account) starts the form again.
function PublicSignIn(){const {user,ready}=useAuth(),{search}=useLocation();if(!ready)return <Boot/>;return user?<Navigate to="/" replace/>:<SignIn key={search}/>;}

// A page opened while signed out is remembered, so signing in opens it. Not after signing out here:
// whoever signs in next on this computer starts at Home.
let signedInHere = false;
function useKeepAddress(signedIn: boolean, ready: boolean) {
  const { pathname, search, hash } = useLocation();
  if (signedIn) signedInHere = true;
  useLayoutEffect(() => {
    if (ready && !signedIn && !signedInHere) keepAddress(pathname + search + hash);
  }, [ready, signedIn, pathname, search, hash]);
}

// After signing out: the start page (for a learner, where learners sign in), instead of a page that now asks for a sign-in.
function ToStart() {
  const navigate = useNavigate();
  const [to] = useState(() => (learnerLeft() ? '/join' : '/'));
  useEffect(() => { leftDone(); navigate(to, { replace: true }); }, [navigate, to]);
  return <Boot />;
}

function TeacherOnly({ children }: { children: JSX.Element }) {
  const { user, profile, ready } = useAuth();
  const { pathname } = useLocation();
  useKeepAddress(!!user, ready);
  if (!ready) return <Boot />;
  return user && profile?.role === 'teacher' && !isLearnerEmail(user.email) ? children : user && profile?.role === 'learner' ? <ForTeachers /> : !user && leftHere(pathname) ? <ToStart /> : <PublicError restricted />;
}

/** An app for the one owner's account: for anybody else, its address is a place that isn't there. */
function OwnerOnly({ children }: { children: JSX.Element }) {
  const { user, profile, ready } = useAuth();
  if (!ready) return <Boot />;
  return user && profile?.role === 'teacher' && opensCantonese(user.email) ? children : <NotFound />;
}

/** In the apps: a learner in the teachers' app, or a teacher in the learners', is told which app they need. */
function RightApp({ children }: { children: JSX.Element }) {
  const { user, profile } = useAuth(), { pathname } = useLocation(), app = whichApp();
  const wrong = app === 'learner' ? profile?.role === 'teacher' || (!user && /^\/(signin|invite)\b/.test(pathname)) : app === 'teacher' && (profile?.role === 'learner' || (!user && isLearnerPath(pathname)));
  return wrong ? <WrongApp /> : children;
}

function SignedIn({ children }: { children: JSX.Element }) {
  const { user, profile, ready } = useAuth();
  const location = useLocation();
  useKeepAddress(!!user, ready);
  if (!ready || (user && !profile)) return <Boot />;
  if (!user && onLearnSite() && !location.pathname.startsWith('/doc/')) return <Navigate to="/join" replace />;
  if (!user && leftHere(location.pathname)) return <ToStart />;
  if (!user && /^\/doc\/[A-Za-z0-9_-]{1,120}$/.test(location.pathname) && new URLSearchParams(location.search).has('share')) return <main className="dp-msg"><h1>Sign in to open this document</h1><p>People with this link can view the document after signing in to ELT Suite.</p><Link to="/signin" className="btn primary" onClick={() => { try { sessionStorage.setItem(AFTER_SIGN_IN, location.pathname + location.search); } catch { /* Sign-in still works without storage. */ } }}>Sign in</Link></main>;
  return user ? children : <PublicError restricted />;
}


function LearnerOnly({ children }: { children: JSX.Element }) {
  const { user, profile, ready } = useAuth();
  useKeepAddress(!!user, ready);
  if (!ready) return <Boot />;
  // Signed out: the learners' page, to sign in with a class code. The lesson opens after that.
  if (!user) return <Navigate to="/join" replace />;
  return profile?.role === 'learner' ? children : <Navigate to="/" replace />;
}

// The page that was opened, or signed in to, gets its code, and what it reads first, while the profile is read. A
// learner's class is in their profile, so theirs is asked for as soon as that is here.
function PageAhead() {
  const { user, profile, ready } = useAuth(), { pathname, search } = useLocation(), uid = user?.uid ?? '', teacher = !isLearnerEmail(user?.email), classId = profile?.role === 'learner' ? profile.classId : undefined;
  useEffect(() => { if (uid && !ready) fetchPageAt(pathname, teacher); }, [uid, teacher, ready, pathname]);
  useEffect(() => { if (uid) readAhead(pathname, search, { uid, teacher, classId }); }, [uid, teacher, classId, pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  // On a phone, the places along the bottom: once the page has been still a moment, their code comes one after another.
  useEffect(() => (uid && profile && onPhone() ? fetchPlaces(teacher) : undefined), [uid, teacher, !!profile]);
  useEffect(() => (uid && profile ? watchLinks({ uid, teacher, classId }) : undefined), [uid, teacher, classId, !!profile]);
  return null;
}

// A page's code is on its way. A file's page says so as the file itself will: one screen until it is there.
function PageComing() {
  const [, place, id, part] = useLocation().pathname.split('/');
  if (place === 'doc') return <Opening {...looksOf.get(id)} />;
  return place === 'class' && part === 'lesson' ? <Opening kind="lesson" /> : <Loader full label="" />;
}

startTheme();
startViewport();
stopPinchZoom();
startAutogrow();
startEmoji();
startOutsideClose();
watchFaults();
watchChunkErrors();
watchFirestoreCacheFailures();

measureScrollBar();
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <FirestoreRecovery />
    <AuthProvider>
      <BrowserRouter>
        <SpellingAssistant />
        <SiteGate />
        <PageAhead />
        {!onDevice && <><UpdateBanner /><StatusBeat /></>}
        <TooltipLayer />
        <EscapeToClose />
        <PopupGuard />
        <ConnectionBanner />
        <AiActivityDock />
        <MakeHost />
        <FilePictureViewer />
        <ProxyGate>
        <PausedGate>
        <RouteErrorBoundary>
        <RouteTitle />
        <Suspense fallback={<PageComing />}>
        <RightApp>
        <Pages>
          <Route path="/" element={<Home />} />
          <Route path="/linguistics" element={<SignedIn><AppliedLinguistics /></SignedIn>} />
          <Route path="/observations" element={<Gone says="Observations aren’t part of ELT Suite any more." />} />
          <Route path="/development" element={<Gone says="Development isn’t part of ELT Suite any more." />} />
          <Route path="/coach" element={<Gone says="Coach isn’t part of ELT Suite any more." />} />
          <Route path="/classes" element={<TeacherOnly><AppGate app="classes"><TeacherHome /></AppGate></TeacherOnly>} />
          <Route path="/learning/:classId" element={<TeacherOnly><LearningPage /></TeacherOnly>} />
          <Route path="/timetable" element={<TeacherOnly><AppGate app="timetable"><TimetablePage /></AppGate></TeacherOnly>} />
          <Route path="/rooms/*" element={<RoomsRedirect />} />
          <Route path="/tour" element={webOnly(<TourPage />)} />
          <Route path="/explore" element={<Navigate to="/tour" replace />} />
          <Route path="/resources" element={<ResourcesPage />} />
          <Route path="/resources/:id" element={<PublicActivityPage />} />
          <Route path="/professional-learning" element={<OldLearningPage />} />
          <Route path="/schools" element={webOnly(<SchoolsPage />)} />
          <Route path="/pricing" element={webOnly(<PricingPage />)} />
          <Route path="/about" element={webOnly(<AboutPage />)} />
          <Route path="/help" element={<Navigate to="/contact" replace />} />
          <Route path="/ai-and-your-teaching" element={<AiPublicPage />} />
          <Route path="/signin" element={<PublicSignIn />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/welcome" element={<Navigate to="/" replace />} />
          <Route path="/guide" element={<Gone says="The Guide isn’t part of ELT Suite any more." />} />
          <Route path="/auth/link" element={<EmailLinkFinish />} />
          <Route path="/join" element={<Join />} />
          <Route path="/invite/:id" element={<InvitePage />} />
          <Route path="/admin" element={<TeacherOnly><AdminPage mode="super" /></TeacherOnly>} />
          <Route path="/org-admin" element={<TeacherOnly><AdminPage mode="org" /></TeacherOnly>} />
          <Route path="/class/:classId/assistant" element={<TeacherOnly><ClassAssistantRedirect /></TeacherOnly>} />
          <Route path="/class/:classId" element={<TeacherOnly><AppGate app="classes"><ClassPage /></AppGate></TeacherOnly>} />
          <Route path="/class/:classId/lesson/:itemId" element={<TeacherOnly><AppGate app="classes"><LessonEditor /></AppGate></TeacherOnly>} />
          <Route path="/learn/:itemId" element={<LearnerOnly><LearnerLesson /></LearnerOnly>} />
          <Route path="/notebook" element={<LearnerOnly><LearnerNotebookPage /></LearnerOnly>} />
          <Route path="/recap/:itemId" element={<LearnerOnly><LearnerRecap /></LearnerOnly>} />
          <Route path="/discuss" element={<LearnerOnly><LearnerDiscussion /></LearnerOnly>} />
          <Route path="/discuss/:tid" element={<LearnerOnly><LearnerDiscussion /></LearnerOnly>} />
          <Route path="/r/:token" element={<SharedRecap />} />
          <Route path="/p/:code" element={<ListenPage />} />
          <Route path="/language-feedback/recordings/:classId/:itemId/:taskId/:nodeId" element={<TeacherOnly><AppGate app="classes"><SayCheck /></AppGate></TeacherOnly>} />
          <Route path="/camera" element={<CameraPage />} />
          <Route path="/g/:code" element={<MinigamePage />} />
          <Route path="/play/:classId/:mediaId" element={<PlayPage />} />
          <Route path="/library" element={<TeacherOnly><LibraryPage /></TeacherOnly>} />
          <Route path="/my-files" element={<TeacherOnly><AppGate app="files"><MediaArchive /></AppGate></TeacherOnly>} />
          <Route path="/archive" element={<OldFilesAddress />} />
          <Route path="/resource-hub" element={<TeacherOnly><AppGate app="resourcehub"><ResourceHubPage /></AppGate></TeacherOnly>} />
          <Route path="/admin/email/:key" element={<TeacherOnly><EmailEditor /></TeacherOnly>} />
          <Route path="/admin/own-email/:id" element={<TeacherOnly><OwnEmailPage /></TeacherOnly>} />
          <Route path="/news/stop" element={<NewsStop />} />
          <Route path="/resource-hub/admin" element={<TeacherOnly><ResourceHubAdminPage /></TeacherOnly>} />
          <Route path="/resource-hub/admin/:id" element={<TeacherOnly><ResourceHubAdminPage /></TeacherOnly>} />
          <Route path="/resource-hub/lesson/live/:runId" element={<Navigate to="/resource-hub" replace />} />
          <Route path="/resource-hub/lesson/:resourceId/history" element={<TeacherOnly><ResourceLessonHistory /></TeacherOnly>} />
          <Route path="/lesson-file/:fileId/history" element={<TeacherOnly><ResourceLessonHistory /></TeacherOnly>} />
          <Route path="/lesson-join" element={<ResourceLessonLiveLearner />} />
          <Route path="/lesson-join/:code" element={<ResourceLessonLiveLearner />} />
          <Route path="/lessons" element={<TeacherOnly><AppGate app="lessons"><AppFiles app="lessons" /></AppGate></TeacherOnly>} />
          <Route path="/language-feedback/texts/:classId/:itemId/:taskId/:qid" element={<TeacherOnly><ReadWriting /></TeacherOnly>} />
          <Route path="/flashcards" element={<TeacherOnly><AppGate app="files"><AppFiles key="flashcards" app="flashcards" /></AppGate></TeacherOnly>} />
          <Route path="/language-feedback" element={<TeacherOnly><AppGate app="files"><LettersFirst><AppFiles key="feedback" app="feedback" /></LettersFirst></AppGate></TeacherOnly>} />
          {FEEDBACK_MOVED.map(([from, to]) => <Route key={from} path={from} element={<FeedbackMoved from={from} to={to} />} />)}
          <Route path="/map-maker" element={<Gone to="/my-files" says="You make maps in a lesson now. Choose Add to task, then Map. Maps you’ve already made are here." />} />
          <Route path="/chart-maker" element={<Gone to="/my-files" says="You make charts in a lesson now. Choose Add to task, then Chart. Charts you’ve already made are here." />} />
          <Route path="/language-feedback/conversations/:classId/:activityId" element={<TeacherOnly><CheckTalk /></TeacherOnly>} />
          <Route path="/minigames" element={<TeacherOnly><AppGate app="minigames"><AppFiles app="minigames" /></AppGate></TeacherOnly>} />
          <Route path="/cantonese" element={<OwnerOnly><CantonesePage /></OwnerOnly>} />
          <Route path="/surveys" element={<TeacherOnly><AppGate app="surveys"><AppFiles app="surveys" /></AppGate></TeacherOnly>} />
          <Route path="/surveys/:id/dashboard" element={<TeacherOnly><SharedDashboard /></TeacherOnly>} />
          <Route path="/surveys/:id/answer" element={<SignedIn><AskedSurvey /></SignedIn>} />
          <Route path="/survey/:token" element={<LinkSurvey />} />
          <Route path="/dashboard/:token" element={<LinkDashboard />} />
          <Route path="/collab" element={<TeacherOnly><AppGate app="collab"><AppFiles app="collab" /></AppGate></TeacherOnly>} />
          <Route path="/reading" element={<TeacherOnly><AppGate app="files"><AppFiles app="reading" /></AppGate></TeacherOnly>} />
          <Route path="/pdf" element={<TeacherOnly><AppGate app="pdf"><AppFiles app="pdf" /></AppGate></TeacherOnly>} />
          <Route path="/game" element={<QuizPlayPage />} />
          <Route path="/game/:code" element={<QuizPlayPage />} />
          <Route path="/quiz" element={<QuizPlayPage />} />
          <Route path="/quiz/:code" element={<QuizPlayPage />} />
          <Route path="/game-host/:runId" element={<TeacherOnly><QuizHostPage /></TeacherOnly>} />
          <Route path="/quiz-host/:runId" element={<TeacherOnly><QuizHostPage /></TeacherOnly>} />
          <Route path="/game-results/:runId" element={<TeacherOnly><QuizResultsPage /></TeacherOnly>} />
          <Route path="/quiz-results/:runId" element={<TeacherOnly><QuizResultsPage /></TeacherOnly>} />
          <Route path="/games" element={<Gone to="/minigames" says="Games aren’t part of ELT Suite any more. You can make a minigame here." />} />
          <Route path="/design" element={<Gone to="/my-files" says="Design isn’t part of ELT Suite any more. Your files are here." />} />
          <Route path="/media" element={<TeacherOnly><AppGate app="media"><AppFiles app="media" /></AppGate></TeacherOnly>} />
          <Route path="/media/recording/new" element={<TeacherOnly><StartMaker><RecordingPlace fresh /></StartMaker></TeacherOnly>} />
          <Route path="/media/recording/:id" element={<TeacherOnly><RecordingPlace /></TeacherOnly>} />
          <Route path="/media/video" element={<Navigate to="/media/video/new" replace />} />
          <Route path="/media/video/:id" element={<TeacherOnly><VideoEditor /></TeacherOnly>} />
          <Route path="/media/together/:id" element={<TeacherOnly><StudioSession /></TeacherOnly>} />
          {/* Media Editor's addresses before it was one app. Links kept anywhere open the same thing. */}
          {MEDIA_MOVED.map(([path, to]) => <Route key={path} path={path} element={<MediaMoved to={to} />} />)}
          <Route path="/s/:id" element={<SharedPage />} />
          <Route path="/call/:code" element={<CallPage />} />
          <Route path="/studio/task/:id" element={<Gone to="/my-files" says="Tasks are in lessons now. Make a lesson and add your tasks there." />} />
          <Route path="/doc/:id" element={<SignedIn><DocPage /></SignedIn>} />
          <Route path="/doc/k/:key" element={<SignedIn><DocPage /></SignedIn>} />
          <Route path="/settings" element={<SignedIn><SettingsPage /></SignedIn>} />
          <Route path="/people" element={<SignedIn><AppGate app="messages" also="colleagues"><PeoplePage /></AppGate></SignedIn>} />
          <Route path="/messages" element={<OldPeopleAddress />} />
          <Route path="/colleagues" element={<TeacherOnly><OldPeopleAddress show="colleagues" /></TeacherOnly>} />
          <Route path="/colleague/:token" element={<ColleagueJoin />} />
          <Route path="/trust" element={<TrustHub />} />
          {['/privacy', '/privacy/learners', '/terms', '/acceptable-use', '/safeguarding', '/cookies', '/accessibility', '/security', '/services-we-use', '/data-processing'].map((path) => <Route key={path} path={path} element={<TrustPage path={path} />} />)}
          <Route path="*" element={<NotFound />} />
        </Pages>
        </RightApp>
        </Suspense>
        </RouteErrorBoundary>
        {/* Each on its own: one that can't be loaded (offline) takes neither the page nor the others with it. */}
        {(onDevice ? [LiveStartWatch] : [ChatDock, TeacherTags, UsageWatch, ShortcutRunner, CallHost, LiveStartWatch, SchwaHost, TellHost]).map((Part, i) => (
          <OverPage key={i}><Suspense fallback={null}><Part /></Suspense></OverPage>
        ))}
        <SearchHost />
        {inApp() && <Suspense fallback={null}><AppHost /></Suspense>}
        <UndoHost />
        <FileJobs />
        <PasteNotesHost />
        <GoneNotice />
        <MenuHost />
        </PausedGate>
        <AskHost />
        <AiYesHost />
        <ReportHost />
        <ProblemHost />
        <ToastHost />
        <WaitingHost />
        </ProxyGate>
      </BrowserRouter>
    </AuthProvider>
  </StrictMode>,
);
if (!inApp() && !onDevice) startServiceWorker();
// Unsaved recordings kept in this browser go after 30 days, even if no recording is opened. One that was closed on its way to
// My Files goes on.
try { if (localStorage.getItem('ll.recordingDrafts')) window.setTimeout(() => void import('./media/draftStore').then((m) => m.sweepDrafts()).then(async () => { const uid = (await import('./lib/firebase')).auth.currentUser?.uid; if (uid) await (await import('./media/goOn')).goOnKeeping(uid); }).catch(() => {}), 8000); } catch { /* no storage here */ }
