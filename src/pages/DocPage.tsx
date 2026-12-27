import { sureOfSamples } from '../minigames/samples';
import { CantOpen } from '../components/CantOpen';
import { Opening } from '../components/Opening';
import { makeThing, makingCopy } from '../lib/useMaking';
import { Window } from '../components/Window';
import { FileName } from '../components/FileName';
import { AccessRow, AddPeople, GeneralAccess, RoleMenu, ShareShell } from '../components/ShareShell';
import { MessagesButton } from '../components/MessagesButton';
import { SchwaSpot } from '../schwa/SchwaSpot';
import { AccountMenu, AppMark, TopBar, AppsGridButton } from '../components/TopBar';
import { usePhone } from '../lib/useMedia';
import { tell } from '../lib/ask';
import { showUndo } from '../components/UndoToast';
import { OrgLogo } from '../components/OrgLook';
import { PdfFile } from '../pdf/PdfFile';
import { lazy, Suspense, useEffect, useMemo, useState, useRef } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { auth } from '../lib/firebase';
import { CollabDoc, type CollabProps } from '../collab/CollabDoc';
import { KeptWords } from '../collab/KeptWords';
import { keyOfFile, rememberFile } from '../collab/refused';
import type { CollabMode } from '../collab/suggest';
import { FlashSet } from '../flash/FlashSet';
import { PdReading } from '../pd/PdReading';
import { LessonFile } from '../lessons/LessonFile';
import { CiteStyleContext } from '../editor/Cite';
import type { CiteStyle } from '../lib/cite';
import { NSelect } from '../components/Select';
import { doc as fsDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isTool, noName, ownName, TOOL } from '../tools/model';
import { ROLES, rolesFor, docLink, documentAccessLink, openDocumentLink, setDocumentLink, measureDoc, KIND_LABEL, type DocKind, modesFor, renameDoc, roleOf, looksOf, sendDocInChat, setMemberRole, shareWith, shareToRead, touchDoc, unshare, shareAgain, useSharedDoc, type DocRole, type SharedDoc } from '../lib/sharedDocs';
import { useMyOrg } from '../lib/admin';
import { useDirectory } from '../lib/directory';
import type { Person } from '../lib/chat';
import { UiIcon } from '../components/UiIcon';
import { FileComments } from '../components/FileComments';
import { peopleOf, tellClass, tellInChat, useClassPeople } from '../comments/named';
import { FileIcon, setFileFavicon } from '../components/FileIcon';
import { PersonFace } from '../components/avatars';
import { AnyFile } from '../components/AnyFile';
import { openMenuAt, usePagePrint } from '../components/ContextMenu';
import { FILE_LOOK } from '../components/suiteIcons';
import '../lessons/lessonFileHeader.css';

import { loadStart } from '../lib/fileStore';
import { copyFile } from '../lib/copyFile';
import { nameFailed } from '../lib/fileNames';
import { useFileRows } from './fileRows';
const ToolFile = lazy(() => import('../tools/ToolFile').then((m) => ({ default: m.ToolFile })));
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
  const [lessonSlot, setLessonSlot] = useState<HTMLSpanElement | null>(null);
  // Inside a lesson or a document, its menus sit under its title in the bar, and Saved beside it.
  const [menuSlot, setMenuSlot] = useState<HTMLSpanElement | null>(null);
  const [besideSlot, setBesideSlot] = useState<HTMLSpanElement | null>(null);
  const [lessonViewSlot, setLessonViewSlot] = useState<HTMLSpanElement | null>(null);
  const phone = usePhone();
  // Sharing a flashcard set with a class: the window is the set's own (FlashSet).
  const [classShare, setClassShare] = useState(false);
  const { user, profile } = useAuth();
  const shareToken = qs.get('share') ?? '';
  const [linkRetry, setLinkRetry] = useState(0);
  const [linkState, setLinkState] = useState<'idle' | 'opening' | 'ready' | 'error'>('idle');
  const [linkError, setLinkError] = useState('');
  // By a link, the file isn't asked for until the link has let them in: a file that is refused and asked for again at the
  // same moment can stop everything else on the page from opening.
  const d = useSharedDoc(id && (!shareToken || linkState === 'ready' || linkState === 'error') ? id : undefined, linkRetry);
  const uid = user?.uid ?? auth.currentUser?.uid ?? '';
  useEffect(() => {
    if (!id || !shareToken || !uid) return;
    let current = true;
    setLinkState('opening');
    void openDocumentLink(id, shareToken).then(() => {
      if (current) { setLinkRetry((v) => v + 1); setLinkState('ready'); }
    }).catch((e) => {
      if (current) { setLinkError(String(e?.message || 'This link could not be opened.')); setLinkState('error'); }
    });
    return () => { current = false; };
  }, [id, shareToken, uid]);
  const name = (profile?.role === 'learner' ? profile.displayName : user?.displayName || 'Teacher').split(' ')[0];
  const [sharing, showSharing] = useState(false);
  const setSharing = (on: boolean) => { const g = on && d?.kind === 'minigame' ? d.mini : undefined; if (g?.sample) void sureOfSamples(g, 'Share it').then((ok) => ok && showSharing(true)); else showSharing(on); };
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
    if (d && role && role !== 'view' && role !== 'comment') {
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
  if (!lesson && d?.deletedAt && !teacher) return <CantOpen after={after} title="This file has been deleted" actions={<Link className="btn primary" to={profile?.role === 'teacher' ? '/my-files' : '/'}>{profile?.role === 'teacher' ? 'Go to My Files' : 'Go to Home'}</Link>}>{d.ownerName || 'Its owner'} deleted it. If you still need it, ask them to put it back.</CantOpen>;
  if (!lesson && d?.deletedAt) return <CantOpen after={after} title="This file is in the bin" actions={<Link className="btn primary" to="/my-files?show=bin">Open the bin</Link>}>Put it back from the bin to open it again.</CantOpen>;
  if (!lesson && (d === null || !role)) return <CantOpen after={after} account title="You can’t open this file" actions={<Link className="btn primary" to={profile?.role === 'teacher' ? '/my-files' : '/'}>{profile?.role === 'teacher' ? 'Go to My Files' : 'Go to Home'}</Link>}>It isn’t shared with you, or it has been deleted. Ask the person who sent the link to share it with you.</CantOpen>;
  const docKey = lesson ? key : d!.docKey;
  const cite = ((d as { citeStyle?: CiteStyle } | null | undefined)?.citeStyle ?? 'apa') as CiteStyle;
  const classId = lesson ? qs.get('c') ?? '' : '';
  const canRename = !lesson && role === 'edit' && (teacher || !!d?.folder);
  const others = d ? Object.keys(d.members ?? {}).length : 0;
  // The top-left is the app this file belongs to, as on every screen.
  const tool = !lesson && isTool(kind);
  const home = isTool(kind) ? { k: TOOL[kind].app, to: TOOL[kind].to, name: TOOL[kind].name } : kind === 'doc' ? { k: 'collab', to: '/collab', name: 'Collab' } : kind === 'pdf' ? { k: 'pdf', to: '/pdf', name: 'PDF' } : kind === 'pd' ? { k: 'files', to: '/reading', name: 'Reading Journal' } : kind === 'lesson' ? { k: 'lessons', to: '/lessons', name: 'Lessons' } : kind === 'minigame' ? { k: 'minigames', to: '/minigames', name: 'Minigames' } : kind === 'flash' ? { k: 'flashcards', to: '/flashcards', name: 'Flashcards' } : { k: 'files', to: '/my-files', name: 'My Files' };
  // A colleague's file: a copy of your own is one press away, and a link sent with “Send a copy” asks at once.
  const canTake = !lesson && !!d && !teacher && profile?.role === 'teacher' && kind !== 'pd' && kind !== 'file';
  const takeButton = canTake ? <button type="button" className="btn dp-take" onClick={() => setTaking(true)}><UiIcon name="copyall" size={15} /> Make a copy</button> : null;
  const props = { docKey, title, modes, teacher, me: { uid, name }, classId, author: d?.ownerName, mediaSpace: lesson ? classId : 'doc:' + d!.id, display: 'inline' as const, canDownload: true, known, onNamed };
  // After the path, for anyone but the owner: whose file it is and what they can do with it.
  const note = lesson ? `${qs.get('cn') ? qs.get('cn') + ' · ' : ''}Shared with the class` : !teacher && d ? <span className="dp-sub">{`${d.ownerName}’s ${(KIND_LABEL[kind] ?? 'File').toLowerCase()} · ${ROLES.find((r) => r.k === role)?.label.toLowerCase()}`}</span> : undefined;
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
            {d && role && <FileComments d={d} role={role} me={{ uid, name }} known={known} onNamed={onNamed} />}
            {takeButton}
            {d && teacher && <button type="button" className="btn primary dp-share" data-shared={others > 0 || !!d.link} disabled={d.uploadStatus === 'uploading'} data-tip={d.uploadStatus === 'uploading' ? 'You can share it once its upload has finished' : undefined} onClick={() => setSharing(true)}><UiIcon name={others || d.link ? 'groups' : 'lock'} size={15} /> Share</button>}
          </span>
        </TopBar>
      ) : (
      <header className="dp-bar">
        {/* The top left, built as in every bar: the app's icon goes up one step, the path is above the title. */}
        <AppMark file app={home.k} path={[{ label: home.name, to: home.to }]} note={note} look={kind === 'flash' ? FILE_LOOK.flash : undefined} menus={ownMenus ? <span ref={setMenuSlot} className="suite-slot" /> : undefined} beside={ownMenus ? <span ref={setBesideSlot} className="suite-slot" /> : undefined} title={canRename ? (
            <FileName label="Title" next={'.editor-host .ProseMirror[contenteditable="true"]'} value={title} suggest={kind === 'doc' && /^Untitled (collab )?document\b/.test(title) ? firstHeading : isTool(kind) && noName(title) ? () => ownName(kind, d?.tool) : undefined} onType={setTitle} onSave={rename} />
          ) : (
            <span className="dp-title ro">{title || (KIND_LABEL[kind] ?? 'File')}</span>
          )} />
        <OrgLogo />
        <span className="dp-acts">
          <SchwaSpot />
          {ownMenus && <span ref={setSlot} className="dp-slot" />}
          {d && role && (tool || ['flash', 'lesson', 'minigame'].includes(kind)) && <FileComments d={d} role={role} me={{ uid, name }} known={known} onNamed={onNamed} />}
          {takeButton}
          {d && teacher && (
            <button type="button" className={'btn dp-share' + (tool ? '' : ' primary')} disabled={d.uploadStatus === 'uploading'} data-tip={d.uploadStatus === 'uploading' ? 'You can share it once its upload has finished' : undefined} data-shared={others > 0 || !!d.link} aria-haspopup={['flash', 'minigame'].includes(kind) && role === 'edit' ? 'menu' : undefined} onClick={(e) => (['flash', 'minigame'].includes(kind) && role === 'edit' ? openMenuAt(e.currentTarget, [
              kind === 'flash' ? { label: 'Share with a class…', icon: 'classes', onClick: () => setClassShare(true) } : { label: 'Share a link to play…', icon: 'link', onClick: () => setLinkAsked((n) => n + 1) },
              { label: 'Share with colleagues…', icon: 'groups', onClick: () => setSharing(true) },
              ...(kind === 'minigame' ? ['sep' as const, { label: 'Download offline game', icon: 'import', onClick: () => setOfflineAsked((n) => n + 1) }] : []),
            ]) : setSharing(true))}>
              <UiIcon name={others || d.link ? 'groups' : 'lock'} size={15} /> Share
            </button>
          )}
          {tool && <span ref={setSlot} className="dp-slot xt-slot" />}
          <MessagesButton />
          {profile?.role === 'teacher' && <AppsGridButton current={home.k} />}
          <AccountMenu />
        </span>
      </header>
      )}
      <CiteStyleContext.Provider value={cite}>
        <main className="dp-main">{/* The name shows in the bar, never on the page: this is for screen readers. */}{kind === 'doc' && <h1 className="sr-only">{title || 'Untitled'}</h1>}{kind === 'game' && d ? <div className="dp-msg"><h1>This is a game from before</h1><p>It can’t be opened any more. You can delete it in My Files, or make a minigame.</p><Link className="btn primary" to="/minigames">Make a minigame</Link></div> : kind === 'flash' && d ? <FlashSet d={d} canEdit={role === 'edit'} menuSlot={menuSlot} toolSlot={slot} sharing={classShare} setSharing={setClassShare} onSharePeople={teacher ? () => setSharing(true) : undefined} /> : tool && d ? <Suspense fallback={<Opening kind={d.kind} />}><ToolFile key={d.id} d={d} title={title} canEdit={role === 'edit'} mine={teacher} slot={slot} onTitle={setTitle} onRename={canRename ? rename : undefined} /></Suspense> : kind === 'minigame' && d ? <Suspense fallback={<Opening kind="minigame" />}><MiniFile key={d.id} d={d} title={title} canEdit={role === 'edit'} uid={uid} linkAsked={linkAsked} offlineAsked={offlineAsked} onTitle={setTitle} onRename={canRename ? rename : undefined} /></Suspense> : kind === 'pd' && d ? <PdReading d={d} canEdit={role === 'edit'} /> : kind === 'lesson' && d ? <LessonFile d={d} canEdit={role === 'edit'} headerSlot={lessonSlot} viewSlot={lessonViewSlot} menuSlot={menuSlot} besideSlot={besideSlot} /> : kind === 'pdf' && d ? <PdfFile key={d.id} d={d} fileRows={file.rows} canEdit={role === 'edit'} canComment={role === 'edit' || role === 'comment' || role === 'suggest'} me={{ uid, name }} known={known} onNamed={onNamed} menuSlot={menuSlot} besideSlot={besideSlot} toolSlot={slot} /> : kind === 'file' && d ? <AnyFile d={d} /> : !lesson && !KIND_LABEL[kind] ? <div className="dp-msg">This kind of file is no longer part of ELT Suite.</div> : <CollabDoc key={docKey} quiet={closedOnce.current} {...props} fileRows={file.rows} template={start ?? null} textSize={lesson ? Number(qs.get('s')) || undefined : d?.textSize} page citation={d ? { style: cite, set: role === 'edit' ? (v) => void updateDoc(fsDoc(db, 'sharedDocs', d.id), { citeStyle: v }).catch((e) => void tell(e.message)) : undefined } : undefined} besideSlot={besideSlot} toolSlot={slot} menuSlot={menuSlot} />}</main>
      </CiteStyleContext.Provider>

      {canTake && d && (taking || qs.has('copy')) && <TakeCopy d={d} me={{ uid, name: user?.displayName || 'Teacher' }} onClose={() => { setTaking(false); if (qs.has('copy')) { const next = new URLSearchParams(qs); next.delete('copy'); setQs(next, { replace: true }); } }} />}
      {file.windows}
      {sharing && d && <ShareDialog d={d} onClose={() => setSharing(false)} />}
    </div>
  );
}

// A copy of a colleague's file, in your own files: yours to change, and theirs stays as it is.
function TakeCopy({ d, me, onClose }: { d: SharedDoc; me: { uid: string; name: string }; onClose: () => void }) {
  const go = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const owner = (d.ownerName ?? '').split(' ')[0] || 'Your colleague';
  const take = async () => {
    setBusy(true); setErr('');
    await makeThing({ ...makingCopy(d), failed: (e) => { console.error(e); setErr('We couldn’t make the copy just now. Check your connection and try again.'); } }, async () => `/doc/${await copyFile(d, me, null)}`, (to) => go(to, { replace: true }));
    setBusy(false);
  };
  return (
    <Window title={`Make a copy of “${d.title}”`} label="Make a copy" size="sm" onClose={onClose} actions={<>
      <button type="button" className="btn" onClick={onClose}>Just look at it</button>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void take()}>{busy ? 'Making your copy…' : 'Make my copy'}</button>
    </>}>
      <p>The copy goes into your My Files and is yours to change. {owner}’s stays as it is.</p>
      {err && <p className="s2-msg err" role="alert">{err}</p>}
    </Window>
  );
}

// Sharing: people and what each can do, with a chat message that carries the link.
export function ShareDialog({ d, onClose }: { d: SharedDoc; onClose: () => void }) {
  const dir = useDirectory();
  const org = useMyOrg();
  const live = useSharedDoc(d.id) ?? d;
  const orgOnly = live.kind === 'doc' && !!org && (org.outside === 'org' || org.policy?.docLinks === 'org');
  const allowedTeacherIds = orgOnly ? new Set(Object.keys(org.teachers ?? {})) : undefined;
  return (
    <SharePeople
      roles={rolesFor(live.kind)}
      teachersOnly={!['doc', 'pdf', 'file'].includes(live.kind)}
      title="Share document"
      itemName={live.title}
      ownerId={live.owner}
      ownerName={live.ownerName}
      members={live.members ?? {}}
      allowedTeacherIds={allowedTeacherIds}
      extra={Object.entries(live.classes ?? {}).map(([k, c]) => ({ k, name: c.name, about: `Whole class, in a lesson · ${ROLES.find((r) => r.k === c.role)?.label.toLowerCase()}` }))}
      accessPanel={live.kind === 'doc' ? <DocumentLinkAccess d={live} org={org} /> : undefined}
      onShare={async (people, role, tell, note) => {
        if (allowedTeacherIds && people.some((p) => p.role === 'teacher' && !allowedTeacherIds.has(p.authUid || p.key))) throw new Error('Your organisation only allows sharing this document with its teachers.');
        await shareWith(live, people, role);
        if (tell && dir) {
          try { await sendDocInChat(live, dir.me, people, note); }
          catch (e) { console.error('Document access was granted, but the chat notification failed', e); return 'The document is shared, but we couldn’t send the message with its link. You can copy the link and send it yourself.'; }
        }
      }}
      onSendCopy={live.kind === 'pd' || live.kind === 'file' ? undefined : async (people, note) => {
        if (allowedTeacherIds && people.some((p) => !allowedTeacherIds.has(p.authUid || p.key))) throw new Error('Your organisation only allows sharing this document with its teachers.');
        if (!dir) throw new Error('No directory yet');
        await shareToRead(live, people);
        await sendDocInChat(live, dir.me, people, note, true);
      }}
      onRole={(k, r) => void setMemberRole(live, k, r).catch(() => tell(`We couldn’t change what ${live.members?.[k]?.name ?? 'they'} can do just now. It’s as it was. Check your connection and try again.`))}
      onRemove={(k) => {
        const was = live.members?.[k], name = was?.name ?? 'them';
        void unshare(live, k).then(() => { if (was) showUndo(`You’ve stopped sharing “${live.title}” with ${name}.`, () => shareAgain(live, k, was)); }, () => tell(`We couldn’t stop sharing it with ${name} just now. They can still open it. Check your connection and try again.`));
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
    { mode: 'off', label: 'Restricted' },
    ...(org && inOrg ? [{ mode: 'org' as const, label: org.name }] : []),
    ...(!restricted ? [{ mode: 'anyone' as const, label: 'Anyone with the link' }] : []),
  ];
  const change = async (mode: 'off' | 'org' | 'anyone', role: DocRole = currentRole) => {
    if (busy || (mode === current && (mode === 'off' || role === currentRole))) return;
    setBusy(true); setMessage('');
    try { await setDocumentLink(d.id, mode, role); setMessage(mode === 'off' ? 'Only people with access can open it now.' : 'Link access changed. Copy the link to share it.'); }
    catch (e) { setMessage(String((e as Error)?.message || 'We couldn’t change link access. Try again.')); }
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

export function SharePeople({ title: _title, itemName, ownerId, ownerName, members, extra = [], accessPanel, allowedTeacherIds, onShare, onSendCopy, onRole, onRemove, onClose, chatLabel = 'Notify people', teachersOnly, noRoles, roles = ROLES, link }: { roles?: typeof ROLES; teachersOnly?: boolean; noRoles?: boolean; title: string; itemName?: string; ownerId?: string; ownerName: string; members: SharedDoc['members']; extra?: { k: string; name: string; about: string }[]; accessPanel?: React.ReactNode; allowedTeacherIds?: Set<string>; onShare: (p: Person[], role: DocRole, tell: boolean, note: string) => Promise<void | string>; /** Sends each colleague a copy of their own, in a chat. */ onSendCopy?: (p: Person[], note: string) => Promise<void>; onRole?: (uid: string, r: DocRole) => void; onRemove: (uid: string) => void; onClose: () => void; chatLabel?: string; link?: string | (() => Promise<string>) }) {
  void _title;
  const dir = useDirectory();
  const [picked, setPicked] = useState<Person[]>([]);
  const [role, setRole] = useState<DocRole | 'copy'>('edit');
  // A copy of their own is for colleagues: learners have no files to keep it in.
  const canCopy = !!onSendCopy && picked.every((p) => p.role === 'teacher');
  const copying = role === 'copy' && canCopy;
  const [tell, setTell] = useState(true);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [failed, setFailed] = useState('');
  const people = useMemo(() => {
    const all = new Map<string, Person & { where: string }>();
    for (const g of dir?.groups ?? []) for (const p of g.people) if (p.key !== dir?.me.key && !all.has(p.key) && (!teachersOnly || p.role === 'teacher') && (p.role !== 'teacher' || !allowedTeacherIds || allowedTeacherIds.has(p.authUid || p.key))) all.set(p.key, { ...p, where: g.label });
    return [...all.values()];
  }, [dir, teachersOnly, allowedTeacherIds]);
  const faceId = (memberId: string) => people.find((p) => p.authUid === memberId || p.key === memberId)?.key ?? memberId;
  const go = async () => {
    if (!picked.length) return;
    setBusy(true); setFailed('');
    try {
      const names = picked.map((p) => p.name.split(' ')[0]).join(', ');
      if (copying) {
        await onSendCopy!(picked, note);
        setDone(`Sent to ${names}. They get a copy of their own, and yours stays the same.`);
      } else {
        const result = await onShare(picked, role === 'copy' ? 'view' : role, tell, note);
        setDone(result || `Shared with ${names}.`);
      }
      setPicked([]);
      setNote('');
    } catch (e) {
      console.error(e);
      setFailed(e instanceof Error && e.message.startsWith('Your organisation') ? e.message : 'We couldn’t share it just now. Check your connection and try again.');
    }
    setBusy(false);
  };
  const list = Object.entries(members ?? {});
  const me = auth.currentUser?.uid;
  const options = people.filter((p) => !members?.[p.authUid || p.key]).map((p) => ({ key: p.key, name: p.name, sub: `${p.role === 'teacher' ? 'Teacher' : 'Learner'} · ${p.where}`, face: <PersonFace id={p.key} name={p.name} size={36} /> }));
  return (
    <ShareShell name={itemName || 'this file'} onClose={onClose} link={link} actions={picked.length > 0 ? <>
      <button type="button" className="btn" disabled={busy} onClick={() => (setPicked([]), setNote(''), setFailed(''))}>Cancel</button>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void go()}>{busy ? (copying ? 'Sending…' : 'Sharing…') : copying ? 'Send a copy' : tell ? 'Send' : 'Share'}</button>
    </> : undefined}>
      <AddPeople
        placeholder={teachersOnly ? 'Add colleagues' : 'Add colleagues and learners'}
        options={options}
        loading={!!dir?.loading}
        picked={picked.map((p) => ({ key: p.key, name: p.name, face: <PersonFace id={p.key} name={p.name} size={22} /> }))}
        onPick={(o) => { const p = people.find((x) => x.key === o.key); if (p) setPicked((x) => [...x, p]); }}
        onUnpick={(k) => setPicked((x) => x.filter((y) => y.key !== k))}
        roleSelect={noRoles ? undefined : <RoleMenu value={role === 'copy' && !canCopy ? 'view' : role} roles={[...roles.map((r) => ({ k: r.k as DocRole | 'copy', label: r.label })), ...(canCopy ? [{ k: 'copy' as const, label: 'Get a copy' }] : [])]} onChange={setRole} label="What they can do" />}
      />
      {dir?.error && <p className="s2-msg err" role="alert">{dir.error} <button type="button" className="s2-link" onClick={dir.retry}>Try again</button></p>}
      {picked.length > 0 ? (
        <div className="s2-send">
          {!noRoles && <p className="s2-what" role="status">{copying ? 'They get a copy of their own to change. Yours stays the same.' : role === 'edit' ? `They change this same file, so you see their changes in yours.${canCopy ? ' To keep yours as it is, choose “Get a copy”.' : ''}` : role === 'suggest' ? 'They read it, comment and suggest changes for you to accept.' : role === 'comment' ? 'They read it and add comments. They can’t change it.' : 'They read it. They can’t change it.'}</p>}
          {!copying && <label className="s2-check"><input type="checkbox" checked={tell} onChange={() => setTell((v) => !v)} />{chatLabel} <span className="s2-msg">in a chat with each of them</span></label>}
          {(tell || copying) && <textarea className="s2-note" aria-label="Message" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Message" />}
          {failed && <p className="s2-msg err" role="alert">{failed}</p>}
        </div>
      ) : (
        <>
          {done && <p className="s2-msg" role="status">{done}</p>}
          <section>
            <h3>People with access</h3>
            <div className="s2-list">
              <AccessRow face={<PersonFace id={ownerId} name={ownerName || 'You'} size={36} />} name={`${ownerName || 'You'}${ownerId && ownerId === me ? ' (you)' : ''}`} right={<span className="s2-fixed">Owner</span>} />
              {list.map(([k, m]) => (
                <AccessRow key={k} face={<PersonFace id={faceId(k)} name={m.name} size={36} />} name={`${m.name}${k === me ? ' (you)' : ''}`} sub={m.kind === 'learner' ? 'Learner' : 'Teacher'} right={noRoles ? <span className="s2-fixed">Editor</span> : <RoleMenu value={m.role} roles={roles.map((r) => ({ k: r.k, label: r.label }))} onChange={onRole ? (r) => onRole(k, r) : undefined} onRemove={() => onRemove(k)} label={`What ${m.name} can do`} />} />
              ))}
              {extra.map((x) => <AccessRow key={x.k} face={<span className="s2-class"><UiIcon name="groups" size={18} /></span>} name={x.name} sub={x.about} />)}
            </div>
          </section>
          {accessPanel ?? <GeneralAccess open={false} about="Only people with access can open it with the link"><span className="s2-fixed" style={{ fontWeight: 600, color: 'var(--ink)', paddingLeft: 10 }}>Restricted</span></GeneralAccess>}
        </>
      )}
    </ShareShell>
  );
}
