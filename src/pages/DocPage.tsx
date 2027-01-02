import { gameInFile } from '../minigames/fromFile';
import { miniNeeds } from '../minigames/needs';
import { sureOfSamples } from '../minigames/samples';
import { CantOpen } from '../components/CantOpen';
import { Opening } from '../components/Opening';
import { makeThing, makingCopy } from '../lib/useMaking';
import { Window } from '../components/Window';
import { FileName } from '../components/FileName';
import { GeneralAccess } from '../components/ShareShell';
import { SharePeople } from '../components/SharePeople';
import { GiveToClass } from '../pdf/given/GiveToClass';
import { canGive, useGiven } from '../pdf/given/given';
import { shortDay } from '../pdf/given/words';
import { useTeacherClasses } from '../lib/coteach';
import { copiesOfDoc } from '../lib/emailCopies';
import { MessagesButton } from '../components/MessagesButton';
import { SchwaSpot } from '../schwa/SchwaSpot';
import { AccountMenu, AppMark, TopBar, AppsGridButton } from '../components/TopBar';
import { usePhone } from '../lib/useMedia';
import { tell } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { OrgLogo } from '../components/OrgLook';
import { lazy, Suspense, useEffect, useMemo, useState, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { auth } from '../lib/firebase';
import { CollabDoc, type CollabProps } from '../collab/CollabDoc';
import { KeptWords } from '../collab/KeptWords';
import { keyOfFile, rememberFile } from '../collab/refused';
import type { CollabMode } from '../collab/suggest';
import { PdReading } from '../pd/PdReading';
import { LessonFile } from '../lessons/LessonFile';
import { LearnerLessonFile } from '../lessons/LearnerLessonFile';
import { CiteStyleContext } from '../editor/Cite';
import type { CiteStyle } from '../lib/cite';
import { NSelect } from '../components/Select';
import { doc as fsDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { addName, isTool, noName, ownName, TOOL } from '../tools/model';
import { ROLES, rolesFor, docLink, documentAccessLink, openDocumentLink, setDocumentLink, measureDoc, KIND_LABEL, type DocKind, modesFor, renameDoc, roleOf, looksOf, sendDocInChat, setMemberRole, shareWith, shareToRead, touchDoc, restoreSharedDoc, unshare, shareAgain, useSharedDoc, type DocRole, type SharedDoc } from '../lib/sharedDocs';
import { useMyOrg } from '../lib/admin';
import type { Person } from '../lib/chat';
import { UiIcon } from '../components/UiIcon';
import { FileComments } from '../components/FileComments';
import { peopleOf } from '../comments/model';
import { tellClass, tellInChat, useClassPeople } from '../comments/named';
import { FileIcon, setFileFavicon } from '../components/FileIcon';
import { AnyFile } from '../components/AnyFile';
import { openMenuAt, usePagePrint } from '../components/ContextMenu';
import { FILE_LOOK } from '../components/suiteIcons';
import '../lessons/lessonFileHeader.css';

import { loadStart } from '../lib/fileStore';
import { cameBack, fileOpen } from '../lib/blankFiles';
import { copyFile } from '../lib/copyFile';
import { nameFailed } from '../lib/fileNames';
import { useFileRows } from './fileRows';
import { useAppOn } from '../lib/admin';
import { saidOr } from '../lib/saidOr';
const PdfFile = lazy(() => import('../pdf/PdfFile').then((m) => ({ default: m.PdfFile })));
const AddDoc = lazy(() => import('../beside/Adds').then((m) => ({ default: m.AddDoc })));
const FlashSet = lazy(() => import('../flash/FlashSet').then((m) => ({ default: m.FlashSet })));
const ToolFile = lazy(() => import('../tools/ToolFile').then((m) => ({ default: m.ToolFile })));
const SurveyFile = lazy(() => import('../surveys/SurveyFile').then((m) => ({ default: m.SurveyFile })));
const SurveyShare = lazy(() => import('../surveys/SendSurvey').then((m) => ({ default: m.SurveyShare })));
const MiniFile = lazy(() => import('../minigames/MiniFile').then((m) => ({ default: m.MiniFile })));

// A collaborative document or slides on a page of its own, in its own tab: the title at the top,
// sharing, and the whole window for writing.

// The same page icon the file has in My Files, so the tab and the file look alike.
// A lesson file shows whether it is taught online (a screen) or face-to-face (a board).
export function DocIcon({ kind, sub }: { kind: DocKind; sub?: string }) {
  return (
    <span className="dp-icon" aria-hidden="true">
      <FileIcon kind={kind} size={24} sub={sub} />
    </span>
  );
}

// The name offered for a document that has none yet: its first heading, as written on the page.
const firstHeading = () => [...document.querySelectorAll<HTMLElement>('.dp-main .ProseMirror :is(.doc-title, h1, h2, h3)')].map((h) => (h.textContent ?? '').replace(/\s+/g, ' ').trim()).find(Boolean)?.slice(0, 120) ?? '';

export function DocPage() {
  // A document, a PDF and a lesson each give the right-click menu their own Print; no other file prints its page.
  usePagePrint(null);
  const { id = '', key = '' } = useParams();
  const [qs, setQs] = useSearchParams();
  const [slot, setSlot] = useState<HTMLSpanElement | null>(null);
  const withClasses = useAppOn()('classes'), [adding, setAdding] = useState(() => qs.has('add')); // from a class: its Add to a class is open (tools/model.ts)
  useEffect(() => { if (qs.has('add')) { const next = new URLSearchParams(qs); next.delete('add'); setQs(next, { replace: true }); } }, [qs, setQs]);
  const [lessonSlot, setLessonSlot] = useState<HTMLSpanElement | null>(null);
  // Inside a lesson or a document, its menus sit under its title in the bar, and Saved beside it.
  const [menuSlot, setMenuSlot] = useState<HTMLSpanElement | null>(null);
  const [besideSlot, setBesideSlot] = useState<HTMLSpanElement | null>(null);
  const [lessonViewSlot, setLessonViewSlot] = useState<HTMLSpanElement | null>(null), [addSlot, setAddSlot] = useState<HTMLSpanElement | null>(null);
  const phone = usePhone();
  // Sharing a flashcard set with a class: the window is the set's own (FlashSet).
  const { user, profile } = useAuth();
  const shareToken = qs.get('share') ?? '';
  const [linkRetry, setLinkRetry] = useState(0);
  const [linkState, setLinkState] = useState<'idle' | 'opening' | 'ready' | 'error'>('idle');
  const [linkError, setLinkError] = useState('');
  // By a link, the file isn't asked for until the link has let them in: a file that is refused and asked for again at the
  // same moment can stop everything else on the page from opening.
  const found = useSharedDoc(id && (!shareToken || linkState === 'ready' || linkState === 'error') ? id : undefined, linkRetry);
  const uid = user?.uid ?? auth.currentUser?.uid ?? '';
  // One that went by itself because nothing was in it (lib/tidyFile.ts) opens as it was, after Back and Forward say, and is a file again.
  const d = useMemo(() => (found?.tidied && found.owner === uid ? { ...found, deletedAt: undefined } : found), [found, uid]), tidied = !!found?.tidied && found.owner === uid;
  useEffect(() => { if (tidied) void restoreSharedDoc(found!).then((t) => cameBack(found!.id, t)).catch(() => {}); }, [tidied]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (id ? fileOpen(id) : undefined), [id]);
  useEffect(() => {
    if (!id || !shareToken || !uid) return;
    let current = true;
    setLinkState('opening');
    void openDocumentLink(id, shareToken).then(() => {
      if (current) { setLinkRetry((v) => v + 1); setLinkState('ready'); }
    }).catch((e) => {
      if (current) { setLinkError(saidOr(e, 'We couldn’t open this link. Check your connection and try again.')); setLinkState('error'); }
    });
    return () => { current = false; };
  }, [id, shareToken, uid]);
  const name = (profile?.role === 'learner' ? profile.displayName : user?.displayName || 'Teacher').split(' ')[0];
  const [withMate, setWithMate] = useState(false);
  const [sharing, showSharing] = useState(false);
  // A survey has one button, Send. From a class, its window is open already.
  const sends = d?.kind === 'survey' && d.owner === uid;
  useEffect(() => { if (sends && adding) { setAdding(false); showSharing(true); } }, [sends, adding]);
  const setSharing = (on: boolean) => { const g = on && d?.kind === 'minigame' ? d.mini : undefined; if (g?.sample) void sureOfSamples(g, 'Share the game').then((ok) => ok && showSharing(true)); else showSharing(on); };
  const [taking, setTaking] = useState(false);
  // A minigame's link to play is in its settings: how often it was asked for from the bar.
  const [linkAsked, setLinkAsked] = useState(0), [offlineAsked, setOfflineAsked] = useState(0);
  const [title, setTitle] = useState('');
  useEffect(() => setTitle(d?.title ?? qs.get('t') ?? ''), [d?.title, qs]);
  // Leaving with the title half typed (the browser’s Back): it is saved, as leaving its box would.
  const typed = useRef({ id: '', was: '', title: '' });
  typed.current = { id: d?.id ?? '', was: d?.title ?? '', title: title.trim() };
  const sent = useRef('');
  const rename = (name: string) => { sent.current = name; return renameDoc(d!.id, name).finally(() => { sent.current = ''; }); };
  useEffect(() => () => { const t = typed.current; if (t.id && t.title && t.title !== t.was && t.title !== sent.current) void renameDoc(t.id, t.title).catch((e) => void tell(nameFailed(e))); }, []);
  // A lesson's shared document, opened in its own tab.
  const lesson = !!key;
  const kind = (lesson ? (qs.get('kind') === 'slides' ? 'slides' : 'doc') : d?.kind ?? 'doc') as DocKind;
  // Documents, PDFs and flashcard sets have menus under their title and buttons of their own in the bar.
  const ownMenus = kind === 'doc' || kind === 'pdf' || kind === 'flash';
  const role: DocRole | null = lesson ? null : d && uid ? roleOf(d, uid) : null;
  const teacher = lesson ? profile?.role === 'teacher' : d?.owner === uid;
  const modes: CollabMode[] = lesson ? ((qs.get('m') ?? 'edit').split(',').filter(Boolean) as CollabMode[]) : role ? modesFor(role) : ['view'];
  useEffect(() => {
    document.title = `${title || 'Document'} · ELT Suite`;
  }, [title]);
  useEffect(() => setFileFavicon(kind), [kind]);
  // A document made from a Word file starts with its text.
  const [start, setStart] = useState<string | null | undefined>(undefined);
  const startN = !lesson && d?.kind === 'doc' ? d.start ?? 0 : 0;
  useEffect(() => {
    // Until the file is here, whether it has a starting text isn't known: saying “none” would open it empty.
    if (!lesson && d === undefined) return setStart(undefined);
    if (!startN || !d) return setStart(null);
    let on = true;
    loadStart(d.id, startN).then((h) => on && setStart(h || null), () => on && setStart(null));
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.id, d === undefined, startN]);
  useEffect(() => {
    if (d && d.owner === uid && d.kind !== 'file') {
      // A PDF's pages, and the ones kept for Undo, take most of its space.
      const m = () => void (d.kind === 'pdf' ? import('../pdf/versions').then((v) => v.pdfSpace(d.id)) : Promise.resolve(0)).then((extra) => measureDoc(d, extra));
      const first = window.setTimeout(m, 4000);
      const t = window.setInterval(m, 3 * 60 * 1000);
      window.addEventListener('pagehide', m);
      return () => (window.clearTimeout(first), window.clearInterval(t), window.removeEventListener('pagehide', m));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d?.id, uid]);
  useEffect(() => {
    if (d && d.kind !== 'doc' && d.kind !== 'lesson' && role && role !== 'view' && role !== 'comment') { // a Collab document says so itself (collab/changedAt.ts), and so does a lesson (lib/workedAt.ts)
      const t = window.setInterval(() => touchDoc(d.id), 5 * 60 * 1000);
      return () => window.clearInterval(t);
    }
  }, [d, role]);

  // File, in a document or a PDF: what its menu in My Files does, for the file that is open.
  const file = useFileRows({
    d: lesson ? null : d, me: { uid, name: user?.displayName || 'Teacher' }, teacher: profile?.role === 'teacher', owner: teacher, canRename: !lesson && role === 'edit' && (teacher || !!d?.folder),
    share: () => setSharing(true), take: profile?.role === 'teacher' && !teacher ? () => setTaking(true) : undefined, leaveTo: kind === 'pdf' ? '/pdf' : '/collab',
  });

  // The words of theirs a document didn't take are offered on the page that says it can't be opened.
  const docKeyNow = !lesson && d && kind === 'doc' && role ? d.docKey : '', mayWrite = role === 'edit' || role === 'suggest';
  const lastKey = useRef({ id: '', key: '' }), closedOnce = useRef(false);
  if (docKeyNow) lastKey.current = { id, key: docKeyNow };
  useEffect(() => (id && uid && docKeyNow && mayWrite ? rememberFile(id, uid, docKeyNow) : undefined), [id, uid, docKeyNow, mayWrite]);
  const shut = !lesson && (d === null || !!d?.deletedAt || (!!d && !role)), wasOpen = lastKey.current.id === id;
  if (shut && wasOpen) closedOnce.current = true;
  const keptKey = shut && uid ? (wasOpen ? lastKey.current.key : '') || keyOfFile(id, uid) : '';
  const after = keptKey ? <KeptWords key={keptKey} docKey={keptKey} uid={uid} /> : null;

  // Comments: who can be named with @ in them, and how they hear of it.
  const mates = useClassPeople(lesson ? qs.get('c') ?? '' : '', key, profile?.role === 'teacher', profile?.role === 'learner' ? profile.learnerId : undefined);
  const known = lesson ? mates : d ? peopleOf(d) : [];
  const onNamed: CollabProps['onNamed'] = (who, text, comment, tab) => {
    if (d && profile) return void tellInChat(d, profile.role === 'learner' ? { key: profile.learnerId, name: profile.displayName, role: 'learner', classId: profile.classId } : { key: uid, name: user?.displayName || 'Teacher', role: 'teacher' }, who, text, comment, tab);
    const c = qs.get('c'), itemId = qs.get('i'), taskId = qs.get('tk');
    if (c && itemId && taskId) tellClass(c, { uid, name }, who, { what: `in a comment on “${title || 'the shared document'}”`, text, itemId, taskId });
  };

  if (!uid) return <div className="dp-msg">Sign in to open this document.</div>;
  if (shareToken && (linkState === 'idle' || linkState === 'opening')) return <Opening />;
  if (shareToken && linkState === 'error' && !role) return <div className="dp-msg">{linkError}<Link to="/">Back to ELT Suite</Link></div>;
  if (!lesson && d === undefined) return <Opening {...looksOf.get(id ?? '')} />;
  if (!lesson && d && startN && start === undefined) return <Opening kind={d.kind} />;
  if (!lesson && d?.deletedAt && !teacher) return <CantOpen after={after} title="This file has been deleted" actions={<Link className="btn primary" to={profile?.role === 'teacher' ? '/my-files' : '/'}>{profile?.role === 'teacher' ? 'Go to My Files' : 'Go to Home'}</Link>}>{d.ownerName || 'The owner'} deleted this file. If you still need it, ask them to restore it.</CantOpen>;
  if (!lesson && d?.deletedAt) return <CantOpen after={after} title="This file was deleted" actions={<Link className="btn primary" to="/my-files?show=bin">Open Recently deleted</Link>}>Restore the file from Recently deleted to open it again.</CantOpen>;
  if (!lesson && (d === null || !role)) return <CantOpen after={after} account title="You can’t open this file" actions={<Link className="btn primary" to={profile?.role === 'teacher' ? '/my-files' : '/'}>{profile?.role === 'teacher' ? 'Go to My Files' : 'Go to Home'}</Link>}>It isn’t shared with you, or it has been deleted. Ask the person who sent the link to share it with you.</CantOpen>;
  const docKey = lesson ? key : d!.docKey;
  const cite = ((d as { citeStyle?: CiteStyle } | null | undefined)?.citeStyle ?? 'apa') as CiteStyle;
  const classId = lesson ? qs.get('c') ?? '' : '';
  const canRename = !lesson && role === 'edit' && (teacher || !!d?.folder);
  const others = d ? Object.keys(d.members ?? {}).length : 0;
  // The top-left is the app this file belongs to, as on every screen.
  const tool = !lesson && isTool(kind);
  const home = isTool(kind) ? { k: TOOL[kind].app, to: TOOL[kind].to, name: TOOL[kind].name } : kind === 'doc' ? { k: 'collab', to: '/collab', name: 'Collab' } : kind === 'pdf' ? { k: 'pdf', to: '/pdf', name: 'PDF' } : kind === 'pd' ? { k: 'files', to: '/reading', name: 'Reading Journal' } : kind === 'lesson' ? { k: 'lessons', to: '/lessons', name: 'Lessons' } : kind === 'survey' ? { k: 'surveys', to: '/surveys', name: 'Surveys' } : kind === 'minigame' ? { k: 'minigames', to: '/minigames', name: 'Minigames' } : kind === 'flash' ? { k: 'flashcards', to: '/flashcards', name: 'Flashcards' } : { k: 'files', to: '/my-files', name: 'My Files' };
  // A colleague's file: a copy of your own is one press away, and a link sent with “Send a copy” asks at once.
  const canTake = !lesson && !!d && !teacher && profile?.role === 'teacher' && kind !== 'pd' && kind !== 'file';
  const takeButton = canTake ? <button type="button" className="btn dp-take" onClick={() => setTaking(true)}><UiIcon name="copyall" size={15} /> Make a copy</button> : null;
  // One bar for every app that makes something: its own buttons (Print, Practise…), Comments, Share and, last and filled, Add to a lesson.
  const adds = !lesson && !!d && withClasses && (kind === 'pdf' || kind === 'flash' ? profile?.role === 'teacher' && role === 'edit' : teacher && (!!tool || kind === 'minigame' || kind === 'doc'));
  // Made from a class's Add menu: Add to a class has that class already (tools/FeedbackToClass.tsx).
  const into = qs.get('for') ? { classId: qs.get('for')!, topicId: qs.get('topic') ?? '', at: qs.get('due') ?? '', ...(qs.has('fresh') ? { fresh: { done: () => setQs((was) => { const next = new URLSearchParams(was); next.delete('fresh'); return next; }, { replace: true }) } } : {}) } : undefined, addsTo = addName(kind);
  const props = { docKey, title, modes, teacher, me: { uid, name }, classId, author: d?.ownerName, mediaSpace: lesson ? classId : 'doc:' + d!.id, display: 'inline' as const, canDownload: true, known, onNamed };
  // After the path, for anyone but the owner: whose file it is and what they can do with it.
  const note = lesson ? `${qs.get('cn') ? qs.get('cn') + ' · ' : ''}Shared with the class` : !teacher && d ? <span className="dp-sub">{`${d.ownerName}’s ${(KIND_LABEL[kind] ?? 'File').replace(/^(File|Flash|Less|Mini|Surv|Map|Chart|Writ|Pron|Game)/, (w) => w.toLowerCase())} · ${ROLES.find((r) => r.k === role)?.label.toLowerCase()}`}</span> : undefined;
  return (
    <div className={'dp k-' + kind + (tool ? ' k-tool' : '')}>
      {kind === 'lesson' ? (
        <TopBar file short={phone && profile?.role === 'teacher'} app={home.k} path={lesson ? [] : [{ label: home.name, to: home.to }]} note={note} menus={role === 'edit' && !phone ? <span ref={setMenuSlot} className="suite-slot" /> : undefined} beside={role === 'edit' ? <span ref={setBesideSlot} className="suite-slot" /> : undefined} title={canRename ? (
            <FileName label="Title" next=".frame-head input.task-title" value={title} onType={setTitle} onSave={rename} />
          ) : (
            <span className="dp-title ro">{title || (KIND_LABEL[kind] ?? 'File')}</span>
          )}>
          <span ref={setLessonSlot} className="dp-lesson-slot" />
          <span className="lf-topbar-actions">
            <SchwaSpot />
            <span ref={setLessonViewSlot} className="lf-view-slot" />
            {d && role && !(profile?.role === 'learner' && role === 'view') && <FileComments d={d} role={role} me={{ uid, name }} known={known} onNamed={onNamed} />}
            {takeButton}
            {/* A phone has room for one button: Share is under ••• then. */}{d && teacher && !(phone && withClasses) && <button type="button" className={'btn dp-share' + (withClasses ? '' : ' primary')} data-shared={others > 0 || !!d.link} disabled={d.uploadStatus === 'uploading'} data-tip={d.uploadStatus === 'uploading' ? 'You can share the file once the upload has finished' : undefined} onClick={() => setSharing(true)}><UiIcon name={others || d.link ? 'groups' : 'lock'} size={15} /> Share</button>}
            <span ref={setAddSlot} className="suite-slot" />
          </span>
        </TopBar>
      ) : (
      <header className="dp-bar">
        {/* The top left, built as in every bar: the app's icon goes up one step, the path is above the title. */}
        <AppMark file app={home.k} path={[{ label: home.name, to: home.to }]} note={note} look={kind === 'flash' ? FILE_LOOK.flash : undefined} menus={ownMenus || (phone && (tool || kind === 'survey')) ? <span ref={setMenuSlot} className="suite-slot" /> : phone && kind === 'minigame' && adds ? (
            <button type="button" className="btn document-menu-one" aria-label="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [
              { label: `${addsTo}…`, icon: 'classes', onClick: () => setAdding(true) }, { label: 'Download offline game', icon: 'import', onClick: () => setOfflineAsked((n) => n + 1) },
            ])}><UiIcon name="more" size={24} /></button>
          ) : undefined} beside={ownMenus ? <span ref={setBesideSlot} className="suite-slot" /> : undefined} title={canRename ? (
            <FileName label="Title" next={'.editor-host .ProseMirror[contenteditable="true"]'} value={title} suggest={kind === 'doc' && /^Untitled (collab )?document\b/.test(title) ? firstHeading : isTool(kind) && noName(title) ? () => ownName(kind, d?.tool) : undefined} onType={setTitle} onSave={rename} />
          ) : (
            <span className="dp-title ro">{title || (KIND_LABEL[kind] ?? 'File')}</span>
          )} />
        <OrgLogo />
        <span className="dp-acts">
          <SchwaSpot />
          {(ownMenus || tool || kind === 'survey') && <span ref={setSlot} className={'dp-slot' + (tool || kind === 'survey' ? ' xt-slot' : '')} />}
          {d && role && (tool || ['flash', 'lesson', 'minigame', 'survey'].includes(kind)) && <FileComments d={d} role={role} me={{ uid, name }} known={known} onNamed={onNamed} />}
          {takeButton}
          {d && teacher && (
            <button type="button" className={'btn dp-share' + (adds ? '' : ' primary')} disabled={d.uploadStatus === 'uploading'} data-tip={d.uploadStatus === 'uploading' ? 'You can share the file once the upload has finished' : undefined} data-shared={others > 0 || !!d.link} aria-haspopup={kind === 'minigame' && role === 'edit' ? 'menu' : undefined} onClick={(e) => (kind === 'minigame' && role === 'edit' ? openMenuAt(e.currentTarget, [
              { label: 'Share a link to play…', icon: 'link', onClick: () => setLinkAsked((n) => n + 1) },
              { label: 'Share with colleagues or learners…', icon: 'groups', onClick: () => setSharing(true) },
              ...(!phone ? ['sep' as const, { label: 'Download offline game', icon: 'import', onClick: () => setOfflineAsked((n) => n + 1) }] : []),
            ]) : setSharing(true))}>
              <UiIcon name={sends ? 'send' : others || d.link ? 'groups' : 'lock'} size={15} /> {sends ? 'Send' : 'Share'}
            </button>
          )}
          {adds && <button type="button" className="btn primary dp-add" aria-label={addsTo} disabled={d.uploadStatus === 'uploading'} data-tip={d.uploadStatus === 'uploading' ? 'You can add the file to a lesson once the upload has finished' : undefined} onClick={() => setAdding(true)}><UiIcon name="plus" size={16} /><span>{addsTo}</span></button>}
          <MessagesButton />
          {profile?.role === 'teacher' && <AppsGridButton current={home.k} />}
          <AccountMenu />
        </span>
      </header>
      )}
      <CiteStyleContext.Provider value={cite}>
        <main className="dp-main">{/* The name shows in the bar, never on the page: this is for screen readers. */}{kind === 'doc' && <h1 className="sr-only">{title || 'Untitled'}</h1>}{kind === 'game' && d ? <div className="dp-msg"><h1>This game was made in an older version of ELT Suite</h1><p>The game can’t be opened any more. You can delete it in My Files, or make a minigame.</p><Link className="btn primary" to="/minigames">Make a minigame</Link></div> : kind === 'flash' && d ? <Suspense fallback={<Opening kind={d.kind} />}><FlashSet d={d} canEdit={role === 'edit'} menuSlot={menuSlot} toolSlot={slot} into={into} onSharePeople={teacher ? () => setSharing(true) : undefined} adding={adding} setAdding={setAdding} canAdd={adds} /></Suspense> : tool && d ? <Suspense fallback={<Opening kind={d.kind} />}><ToolFile key={d.id} into={into} d={d} title={title} canEdit={role === 'edit'} slot={slot} menuSlot={menuSlot} onAdd={adds ? () => setAdding(true) : undefined} mine={teacher} adding={adding} onAdded={() => setAdding(false)} onTitle={setTitle} onRename={canRename ? rename : undefined} /></Suspense> : kind === 'survey' && d ? <Suspense fallback={<Opening kind="survey" />}><SurveyFile key={d.id} d={d} title={title} canEdit={role === 'edit'} mine={teacher} slot={slot} menuSlot={menuSlot} sharing={sharing} onShared={() => setSharing(false)} onShare={() => setSharing(true)} onColleague={() => { setSharing(false); setWithMate(true); }} into={into} onTitle={setTitle} onRename={canRename ? rename : undefined} /></Suspense> : kind === 'minigame' && d ? <Suspense fallback={<Opening kind="minigame" />}><MiniFile key={d.id} d={d} title={title} canEdit={role === 'edit'} uid={uid} linkAsked={linkAsked} offlineAsked={offlineAsked} adding={adding} into={into} onAdded={() => setAdding(false)} onTitle={setTitle} onRename={canRename ? rename : undefined} /></Suspense> : kind === 'pd' && d ? <PdReading d={d} canEdit={role === 'edit'} /> : kind === 'lesson' && d && profile?.role === 'learner' ? <LearnerLessonFile key={d.id} d={d} /> : kind === 'lesson' && d ? <LessonFile d={d} canEdit={role === 'edit'} headerSlot={lessonSlot} viewSlot={lessonViewSlot} menuSlot={menuSlot} besideSlot={besideSlot} addSlot={addSlot} onShare={teacher ? () => setSharing(true) : undefined} /> : kind === 'pdf' && d ? <Suspense fallback={<Opening kind={d.kind} />}><PdfFile key={d.id} d={d} into={into} adding={adding} setAdding={adds ? setAdding : undefined} fileRows={file.rows} canEdit={role === 'edit'} canComment={role === 'edit' || role === 'comment' || role === 'suggest'} me={{ uid, name }} known={known} onNamed={onNamed} menuSlot={menuSlot} besideSlot={besideSlot} toolSlot={slot} /></Suspense> : kind === 'file' && d ? <AnyFile d={d} /> : !lesson && !KIND_LABEL[kind] ? <div className="dp-msg">This kind of file is no longer part of ELT Suite.</div> : <CollabDoc key={docKey} quiet={closedOnce.current} {...props} fileRows={adds && file.rows ? { ...file.rows, first: [...file.rows.first, { label: `${addsTo}…`, icon: 'classes', keys: ['give', 'learners'], run: () => setAdding(true) }] } : file.rows} template={start ?? null} textSize={lesson ? Number(qs.get('s')) || undefined : d?.textSize} page citation={d ? { style: cite, set: role === 'edit' ? (v) => void updateDoc(fsDoc(db, 'sharedDocs', d.id), { citeStyle: v }).catch((e) => void tell(e.message)) : undefined } : undefined} besideSlot={besideSlot} toolSlot={slot} menuSlot={menuSlot} />}</main>
      </CiteStyleContext.Provider>

      {canTake && d && (taking || qs.has('copy')) && <TakeCopy d={d} me={{ uid, name: user?.displayName || 'Teacher' }} onClose={() => { setTaking(false); if (qs.has('copy')) { const next = new URLSearchParams(qs); next.delete('copy'); setQs(next, { replace: true }); } }} />}
      {file.windows}
      {adding && adds && kind === 'doc' && <Suspense fallback={null}><AddDoc d={{ ...d!, title }} into={into} onClose={() => setAdding(false)} /></Suspense>}
      {sharing && d && kind !== 'survey' && <ShareDialog d={d} onClose={() => setSharing(false)} />}
      {withMate && d && <ShareDialog d={d} toWrite onClose={() => setWithMate(false)} />}
    </div>
  );
}

// A copy of a colleague's file, in your own files: yours to change, and theirs stays as it is.
function TakeCopy({ d, me, onClose }: { d: SharedDoc; me: { uid: string; name: string }; onClose: () => void }) {
  const go = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // The whole name: an organisation's file has the organisation's, which isn't a first name and a surname.
  const owner = d.ownerName || 'Your colleague';
  const take = async () => {
    setBusy(true); setErr('');
    await makeThing({ ...makingCopy(d), failed: (e) => { console.error(e); setErr('We couldn’t make the copy. Check your connection and try again.'); } }, async () => `/doc/${await copyFile(d, me, null)}`, (to) => go(to, { replace: true }));
    setBusy(false);
  };
  return (
    <Window title={`Make a copy of “${d.title}”`} label="Make a copy" size="sm" onClose={onClose} actions={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void take()}>{busy ? 'Making your copy…' : 'Make my copy'}</button>
    </>}>
      <p>Your copy goes into My Files, and it’s yours to change. {owner}’s original stays as it is.</p>
      {err && <p className="s2-msg err" role="alert">{err}</p>}
    </Window>
  );
}

// Sharing: people and what each can do, with a chat message that carries the link.
export function ShareDialog({ d, toWrite = false, onClose }: { d: SharedDoc; /** A survey: with colleagues who write it, not with people who answer. */ toWrite?: boolean; onClose: () => void }) {
  const [mate, setMate] = useState(toWrite);
  if (d.kind === 'survey' && !mate && d.owner === auth.currentUser?.uid) return <Suspense fallback={null}><SurveyShare d={d} onColleague={() => setMate(true)} onClose={onClose} /></Suspense>;
  return <FileShare d={d} onClose={onClose} />;
}
function FileShare({ d, onClose }: { d: SharedDoc; onClose: () => void }) {
  const org = useMyOrg();
  const live = useSharedDoc(d.id) ?? d;
  const orgOnly = live.kind === 'doc' && !!org && (org.outside === 'org' || org.policy?.docLinks === 'org');
  const allowedTeacherIds = orgOnly ? new Set(Object.keys(org.teachers ?? {})) : undefined;
  // A PDF open on the screen can be given to a class: each learner answers a copy of their own.
  const me = auth.currentUser?.uid, gives = live.kind === 'pdf' && canGive(live.id) && (live.owner === me || live.members?.[me ?? '']?.role === 'edit');
  const { classes: mine } = useTeacherClasses(gives ? me : null), was = useGiven(live.id, gives), [cls, setCls] = useState<{ id: string; name: string } | null>(null), [said, setSaid] = useState('');
  const check = (people: Person[]) => { if (allowedTeacherIds && people.some((p) => p.role === 'teacher' && !allowedTeacherIds.has(p.authUid || p.key))) throw new Error('Your organisation only allows sharing this document with its teachers.'); };
  const names = new Map((mine ?? []).map((c) => [c.id, c.name]));
  if (cls) return <GiveToClass fileId={live.id} title={live.title} cls={cls} onBack={() => setCls(null)} onGiven={(t) => { setCls(null); setSaid(t); }} />;
  return (
    <SharePeople
      classes={gives ? { list: (mine ?? []).filter((c) => c.status === 'active').map((c) => ({ id: c.id, name: c.name })), onPick: setCls } : undefined}
      more={said && <p className="s2-msg" role="status">{said} Open Learners, beside the PDF, to see who has handed in.</p>}
      roles={rolesFor(live.kind)}
      teachersOnly={!['doc', 'pdf', 'file', 'minigame', 'lesson'].includes(live.kind)}
      learnersView={live.kind === 'lesson' ? 'Learners can only view a lesson. They can try its tasks and check their answers, but they can’t change it or see your notes.' : undefined}
      plays={live.kind === 'minigame'}
      before={live.kind === 'minigame' ? async (people) => (people.some((p) => p.role === 'learner') && miniNeeds(gameInFile(live))) || true : undefined}
      itemName={live.title}
      ownerId={live.owner}
      ownerName={live.ownerName}
      members={live.members ?? {}}
      allowedTeacherIds={allowedTeacherIds}
      extra={[...(was ?? []).map((g) => ({ k: g.id, name: names.get(g.classId) ?? 'Your class', about: `Each learner answers a copy${g.due ? ` · Hand in by ${shortDay(g.due)}` : ''}` })), ...Object.entries(live.classes ?? {}).map(([k, c]) => ({ k, name: c.name, about: `Whole class · ${ROLES.find((r) => r.k === c.role)?.label.toLowerCase()}` }))]}
      accessPanel={live.kind === 'doc' ? <DocumentLinkAccess d={live} org={org} /> : undefined}
      onShare={async (people, role) => { check(people); await shareWith(live, people, role); }}
      onTell={(people, note, me, copy) => sendDocInChat(live, me, people, note, copy)}
      onSendCopy={live.kind === 'pd' || live.kind === 'file' ? undefined : async (people) => { check(people); await shareToRead(live, people); }}
      email={{
        icon: live.kind, sub: live.kind === 'file' ? live.file?.name.split('.').pop() : undefined,
        open: live.kind === 'doc' && live.link?.token ? live.link.mode : null,
        link: async (people) => { check(people); await shareToRead(live, people); return { type: 'doc', id: live.id }; },
        copies: copiesOfDoc(live), copyOf: { type: 'doc', id: live.id },
        // An email leads to the file, which is for colleagues.
        teachersOnly: live.kind === 'minigame' || live.kind === 'lesson',
      }}
      onRole={(k, r) => void setMemberRole(live, k, r).catch(() => tell(`We couldn’t change what ${live.members?.[k]?.name ?? 'they'} can do. Check your connection and try again.`))}
      onRemove={(k) => {
        const was = live.members?.[k], name = was?.name ?? 'them';
        void unshare(live, k).then(() => { if (was) showUndo(`You’ve stopped sharing “${live.title}” with ${name}.`, () => shareAgain(live, k, was)); }, () => tell(`We couldn’t stop sharing the file with ${name}. They can still open it. Check your connection and try again.`));
      }}
      onClose={onClose}
      link={live.link?.token ? documentAccessLink(live) : docLink(live.id)}
    />
  );
}

function DocumentLinkAccess({ d, org }: { d: SharedDoc; org: ReturnType<typeof useMyOrg> }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const inOrg = !!org?.teachers?.[auth.currentUser?.uid || ''];
  const restricted = !!org && (org.policy?.docLinks === 'org' || (!org.policy?.docLinks && org.outside === 'org'));
  const current = d.link?.mode ?? 'off';
  const currentRole = d.link?.role ?? 'view';
  const options: { mode: 'off' | 'org' | 'anyone'; label: string }[] = [
    { mode: 'off', label: 'Only people you add' },
    ...(org && inOrg ? [{ mode: 'org' as const, label: org.name }] : []),
    ...(!restricted ? [{ mode: 'anyone' as const, label: 'Anyone with the link' }] : []),
  ];
  const change = async (mode: 'off' | 'org' | 'anyone', role: DocRole = currentRole) => {
    if (busy || (mode === current && (mode === 'off' || role === currentRole))) return;
    setBusy(true); setMessage('');
    try { await setDocumentLink(d.id, mode, role); setMessage(mode === 'off' ? 'Only people with access can open it now.' : 'Link access changed. Copy the link to share it.'); }
    catch (e) { setMessage(saidOr(e, 'We couldn’t change link access. Try again.')); }
    finally { setBusy(false); }
  };
  return <GeneralAccess open={current !== 'off'} about={current === 'off' ? 'Only people with access can open it with the link' : current === 'org' ? `Teachers in ${org?.name || 'this organisation'} with the link can open it` : 'Anyone signed in to ELT Suite with the link can open it'}>
    <NSelect value={current} disabled={busy} onChange={e => void change(e.target.value as 'off' | 'org' | 'anyone')} aria-label="Who can open it with the link">
      {options.map(({ mode, label }) => <option key={mode} value={mode}>{label}</option>)}
    </NSelect>
    {current !== 'off' && <NSelect value={currentRole} disabled={busy} onChange={e => void change(current, e.target.value as DocRole)} aria-label="What people with the link can do">
      {ROLES.map(r => <option key={r.k} value={r.k}>{r.label}</option>)}
    </NSelect>}
    {message && <span className="s2-msg" role="status" style={{ flexBasis: '100%', paddingLeft: 10 }}>{message}</span>}
  </GeneralAccess>;
}

