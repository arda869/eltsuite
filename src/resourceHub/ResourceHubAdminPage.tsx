import { packArtOf, sheetAccent } from '../lib/collectionHeader';
import { PageFrame } from '../components/PageFrame';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { TopBar } from '../components/TopBar';
import { Loader } from '../components/Loader';
import { INTERACTION_PATTERNS, MultiSelect, interactionList, interactionText } from '../components/MultiSelect';
import { HubSuitsField } from './HubSuitsField';
import { HUB_LEVELS, hubLevel } from './hubSearch';
import { Select } from '../components/Select';
import { DestinationPicker } from '../components/WorkWindows';
import { Window } from '../components/Window';
import { useAuth } from '../lib/auth';
import { useSuper } from '../lib/admin';
import { db } from '../lib/firebase';
import { useMyDocs } from '../lib/sharedDocs';
import { HUB_COLLECTIONS, collectionFor, type HubCollectionId } from './catalog';
import { openMenuAt } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { Chevron } from '../components/Chevron';
import { ask } from '../lib/ask';
import { collectionDraftFrom, createResourceDraft, deleteResource, getCollectionDraft, getResourceDraft, publishCollection, saveCollectionDraft, saveResourceDraft, subscribeNumberClaims, subscribePublishedResources, subscribeResourceDrafts, validateResource, type HubCollectionDraft, type HubEditorSection, type HubNumberClaim, type HubResourceDraft, type HubResourceEdition } from './hubEditorData';
import { friendlyError, useKeptDraft } from './useKeptDraft';
import { isOldDraft, publishFromLesson, purgeOldDrafts, sectionsFromLesson, sectionsHash } from './hubLessonLink';
import { ResourceActivityDirectory } from './ResourceActivityDirectory';
import { ResourceActivityMetrics } from './ResourceActivityMetrics';
import { prepareHubImage } from './hubImageUpload';
import { makeResourceLessonPdf } from './ResourceLessonPdf';
import { LessonStylePicker } from '../components/LessonStylePicker';
import { lessonStyleOf } from '../lib/lessonStyle';
import { publishedResourceToActivity } from './usePublishedHubResources';
import { savePagePictures } from './hubPages';
import { usePublishedHubCollections } from './usePublishedHubCollections';
import { clearHiddenShelf, syncVisitorFlags, visitorFlagsOf, type VisitorFlags } from './hubPublicShelf';
import { PickOfTheWeekEditor } from './PickOfTheWeekEditor';
import { loadPreparedLesson, parsePreparedLesson } from './preparedLesson';
import { NotYours } from '../pages/admin/ui';
import { PhoneFoot, PhoneMain, usePhone } from '../components/phone';
import { MoreButton } from '../components/MoreButton';
import '../pages/admin.css';
import './hub-editor.css';

// The Resource Hub has no editor of its own. A super admin makes the lesson in My Files, in the same
// lesson editor as Classes, links it here, sets its Hub details and publishes a copy.
export function ResourceHubAdminPage() {
  const { user, profile } = useAuth();
  const isSuper = useSuper();
  const { id } = useParams<{ id?: string }>();
  const [params] = useSearchParams(), phone = usePhone(), [name, setName] = useState('');
  if (isSuper === null) return <Loader full label="Checking Resource Hub access" />;
  if (!user || !isSuper) return <div className="shell rhe-shell"><TopBar title="Publishing" path={[{ label: 'Resource Hub', to: '/resource-hub' }]} /><PageFrame kind="plain"><NotYours title="Only ELT Suite’s super admins can publish" text="You can open and print everything in the Resource Hub, and copy activities into your classes." to="/resource-hub" go="Go to the Resource Hub" /></PageFrame></div>;
  // On a phone the bar names the lesson or collection that is open, and Back goes to Publishing.
  const hub = { label: 'Resource Hub', to: '/resource-hub' }, set = HUB_COLLECTIONS.find(item => item.id === params.get('collection'))?.title, inside = phone && (id || set);
  return <div className="shell rhe-shell"><TopBar title={inside ? (id ? name || 'Details' : set!) : 'Publishing'} path={inside ? [hub, { label: 'Publishing', to: '/resource-hub/admin' }] : [hub]} /><PageFrame kind="plain" className="rhe-main">{id ? <LinkedResource key={id} id={id} uid={user.uid} onName={setName} /> : params.get('collection') ? <CollectionEditor id={params.get('collection') as HubCollectionId} uid={user.uid} /> : <EditorIndex uid={user.uid} name={profile?.displayName || user.displayName || 'Teacher'} />}</PageFrame></div>;
}

/** Your standalone lessons in My Files, to publish one to the Resource Hub. */
function LessonPicker({ uid, current, title, action, onPick, onClose }: { uid: string; current?: string; title: string; action: string; onPick: (file: { id: string; title: string }) => Promise<void> | void; onClose: () => void }) {
  const { mine } = useMyDocs(uid);
  const lessons = (mine ?? []).filter(file => file.kind === 'lesson' && !file.deletedAt);
  const [chosen, setChosen] = useState(current ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pick = async () => {
    const file = lessons.find(item => item.id === chosen);
    if (!file || busy) return;
    setBusy(true); setError('');
    try { await onPick({ id: file.id, title: file.title }); }
    catch (cause) { setError(`We couldn’t link that lesson. ${friendlyError(cause)}`); setBusy(false); }
  };
  return <Window title={title} label={title} onClose={onClose} closeDisabled={busy} size="md" steady className="wn-dest rhe-link-win"
    note={<Link to="/my-files">Open My Files</Link>}
    actions={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!chosen || busy || chosen === current} onClick={() => void pick()}>{busy ? 'Linking…' : action}</button></>}>
      <p className="rhe-card-intro">Choose one of your lessons in My Files. You edit the lesson there, and the Resource Hub keeps the copy you publish.</p>
      <DestinationPicker label="Your lessons" loading={mine === null} items={lessons.map(file => ({ id: file.id, label: file.title || 'Untitled lesson', detail: file.id === current ? 'Linked now' : 'Lesson in My Files', icon: 'lessonDevices' }))} selected={chosen} onSelect={setChosen} empty="No lessons in My Files yet. Make a lesson in My Files, then link it here." />
      {error && <p className="rhe-error" role="alert">{error}</p>}
  </Window>;
}

function EditorIndex({ uid, name }: { uid: string; name: string }) {
  const navigate = useNavigate();
  const publishedCollections = usePublishedHubCollections();
  const [drafts, setDrafts] = useState<HubResourceDraft[] | null>(null);
  const [published, setPublished] = useState<HubResourceEdition[] | null>(null);
  const [error, setError] = useState('');
  const [linking, setLinking] = useState(false);
  const [purging, setPurging] = useState(false), phone = usePhone();
  useEffect(() => void clearHiddenShelf().catch(console.error), []);
  useEffect(() => subscribeResourceDrafts(setDrafts, cause => setError(friendlyError(cause))), []);
  useEffect(() => subscribePublishedResources(setPublished, cause => setError(friendlyError(cause))), []);
  const old = (drafts ?? []).filter(isOldDraft);
  const link = async (file: { id: string; title: string }) => {
    const draft = await createResourceDraft(uid, 'upr', { resourceType: 'lesson', sourceFile: file.id, title: file.title, sections: [] });
    navigate(`/resource-hub/admin/${draft.id}`);
  };
  // A prepared lesson: a .json file with a whole lesson and its Hub details (preparedLesson.ts).
  const preparedFile = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const loadPrepared = async (file: File | undefined) => {
    if (!file || loading) return;
    setLoading(true); setError('');
    let prepared;
    try { prepared = parsePreparedLesson(await file.text()); }
    catch (cause) { setError(`We couldn’t load “${file.name}”. ${friendlyError(cause)} Check the file and try again.`); setLoading(false); return; }
    // Its number, or a lesson's title, is here already: a second copy is nearly always a mistake.
    const { hub } = prepared, same = [...(drafts ?? []), ...(published ?? [])].find(item => (item.resourceType ?? 'activity') === (hub.resourceType ?? 'activity') && (hub.resourceType === 'lesson' ? item.title.trim() === hub.title.trim() : item.collectionId === hub.collectionId && Number(item.number) === Number(hub.number)));
    if (same && !(await ask(`Load “${hub.title.trim()}” again? ${same.title.trim() === hub.title.trim() ? 'It’s already here.' : `Its number is already used for “${same.title.trim() || 'another draft'}”.`} You’ll have a second lesson in My Files and a second draft here.`, { ok: 'Load it again' }))) { setLoading(false); return; }
    try { const draft = await loadPreparedLesson(prepared, { uid, name }); navigate(`/resource-hub/admin/${draft.id}`); }
    catch { setError(`We couldn’t finish loading “${file.name}”. Check your connection, then look in My Files for a lesson called “${prepared.lesson.title}” and delete it before you try again.`); setLoading(false); }
  };
  const purge = async () => {
    if (!old.length || purging) return;
    if (!(await ask(`Delete ${old.length === 1 ? 'the draft' : `all ${old.length} drafts`} from the old Hub editor? Published lessons and activities stay in the Resource Hub. You can’t undo this.`, { ok: old.length === 1 ? 'Delete draft' : 'Delete drafts', danger: true }))) return;
    setPurging(true); setError('');
    try { await purgeOldDrafts(old); }
    catch { setError('We couldn’t delete every old draft. Check your connection and try again.'); }
    finally { setPurging(false); }
  };
  return <div className="rhe-index"><header className="rhe-page-head"><div><h1>Publish to the Resource Hub</h1><p>Make the lesson in My Files, in the same editor as Classes. Then link it here, add its details and publish it. Teachers see that copy until you publish again. You can also load a prepared lesson, which is a file with a lesson and its details. Loading makes a lesson in My Files and a draft here for you to check.</p></div><div className="rhe-head-actions">{phone ? <MoreButton label="More for Publishing" items={() => [{ label: loading ? 'Loading…' : 'Load a prepared lesson', icon: 'import', disabled: loading, onClick: () => preparedFile.current?.click() }]} /> : <button type="button" className="btn" disabled={loading} onClick={() => preparedFile.current?.click()}>{loading ? 'Loading…' : 'Load a prepared lesson'}</button>}<input ref={preparedFile} type="file" className="sr-only" tabIndex={-1} aria-label="Prepared lesson file" accept=".json,application/json" onChange={event => { void loadPrepared(event.target.files?.[0]); event.target.value = ''; }} />{phone ? <PhoneMain label="Link a lesson" onClick={() => setLinking(true)} /> : <button type="button" className="rh-primary" onClick={() => setLinking(true)}>Link a lesson</button>}</div></header>
    {error && <p className="rhe-error" role="alert">{error}</p>}
    {old.length > 0 && <div className="rhe-old-drafts" role="status"><span><b>{old.length === 1 ? '1 draft' : `${old.length} drafts`} from the old Hub editor.</b> They aren’t linked to a lesson, so they can’t be published.</span><button type="button" className="btn small-btn" disabled={purging} onClick={() => void purge()}>{purging ? 'Deleting…' : 'Delete old drafts'}</button></div>}
    <PickOfTheWeekEditor uid={uid} published={published} />
    <ResourceActivityDirectory drafts={drafts} published={published} />
    <ResourceActivityMetrics published={published} />
    <section className="rhe-index-section"><div className="rhe-section-head"><h2>Collections</h2></div><div className="rhe-collection-grid">{HUB_COLLECTIONS.map(collection => <Link key={collection.id} to={`/resource-hub/admin?collection=${collection.id}`} className="rhe-collection-card"><img src={collection.cover} alt="" /><span><strong>{collection.title}</strong><small>{publishedCollections.items?.find(item => item.id === collection.id)?.visible === false ? 'Hidden from teachers' : 'Teachers see it'} · Change its name, cover or colours</small></span><Chevron side size={14} /></Link>)}</div></section>
    {linking && <LessonPicker uid={uid} title="Link a lesson" action="Link lesson" onPick={link} onClose={() => setLinking(false)} />}
  </div>;
}

/** One Resource Hub lesson or activity: the lesson it comes from, its details, and publishing. */
function LinkedResource({ id, uid, onName }: { id: string; uid: string; /** Its title, for the bar. */ onName: (name: string) => void }) {
  const navigate = useNavigate(), phone = usePhone();
  const publishedCollections = usePublishedHubCollections();
  const [lesson, setLesson] = useState<{ title: string; sections: HubEditorSection[] } | null>(null);
  const [lessonError, setLessonError] = useState('');
  const [editions, setEditions] = useState<{ edition: number; publishedAt: number }[]>([]);
  const [busy, setBusy] = useState<'' | 'publishing'>('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [visitorError, setVisitorError] = useState('');
  // The details keep themselves; Publish is the only button that changes what teachers see.
  const { draft, patch, open, take, keep, kept, gone } = useKeptDraft<HubResourceDraft>(saveResourceDraft, { busy: !!busy, onError: setError, thing: 'this lesson’s details' });
  const [claims, setClaims] = useState<HubNumberClaim[]>([]);
  useEffect(() => subscribeNumberClaims(setClaims), []);
  useEffect(() => {
    let live = true;
    getResourceDraft(id).then(value => { if (live) { open(value); if (!value) setError('We couldn’t find this one. It may have been deleted.'); } }, cause => live && setError(friendlyError(cause)));
    getDocs(collection(db, 'resourceHubPublished', id, 'editions')).then(snapshot => { if (live) setEditions(snapshot.docs.map(item => item.data() as { edition: number; publishedAt: number }).sort((a, b) => b.edition - a.edition)); }, () => {});
    return () => { live = false; };
  }, [id]);
  const sourceFile = draft?.sourceFile, title = draft?.title;
  useEffect(() => { if (title !== undefined) onName(title || 'No title yet'); }, [title, onName]);
  const readLesson = () => {
    if (!sourceFile) { setLesson(null); return; }
    setLessonError('');
    sectionsFromLesson(sourceFile).then(setLesson, cause => { setLesson(null); setLessonError(friendlyError(cause)); });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(readLesson, [sourceFile]);
  const candidate = useMemo(() => draft && lesson ? { ...draft, sections: lesson.sections } : null, [draft, lesson]);
  const validation = useMemo(() => !draft ? [] : !draft.sourceFile ? ['Link a lesson first.'] : candidate ? validateResource(candidate) : [], [draft, candidate]);
  if (!draft) return <div className="rhe-loading"><BackToPublishing />{error ? <p className="rhe-error" role="alert">{error}</p> : <Loader label="Opening" />}</div>;
  const isLesson = draft.resourceType === 'lesson';
  const kind = isLesson ? 'lesson' : 'activity';
  // A number belongs to one published activity in its collection. One that's taken is said here, with the next free one.
  const taken = !isLesson && draft.publishedRevision == null && claims.some(claim => claim.collectionId === draft.collectionId && claim.resourceId !== draft.id && Number(claim.number) === Number(draft.number));
  const freeNumber = String(Math.max(0, ...claims.filter(claim => claim.collectionId === draft.collectionId).map(claim => Number(claim.number) || 0)) + 1).padStart(3, '0');
  const problems = [...validation, ...(taken ? [`Number ${draft.number.padStart(3, '0')} already belongs to another activity in ${collectionFor(draft.collectionId)?.title ?? 'this collection'}.`] : [])];
  const setVisitor = (value: VisitorFlags) => {
    patch(value); setVisitorError('');
    if (draft.publishedRevision != null) void syncVisitorFlags(draft.id, { ...visitorFlagsOf(draft), ...value }).catch(() => setVisitorError('We couldn’t update the public site. Your choice is still here. Try the tick box again.'));
  };
  const publish = async () => {
    if (busy || !draft.sourceFile) return;
    setBusy('publishing'); setError(''); setNote('');
    try {
      const sent = await keep();
      // What the lesson holds now, read again at the moment of publishing.
      const look = { ...HUB_COLLECTIONS.find(item => item.id === draft.collectionId)!, ...publishedCollections.items?.find(item => item.id === draft.collectionId) };
      const { edition, draft: after } = await publishFromLesson(sent, sent.revision, uid, async ready => {
        setLesson(current => ({ title: current?.title ?? '', sections: ready.sections }));
        const activity = publishedResourceToActivity({ ...ready, edition: ready.revision, publishedAt: Date.now(), publishedBy: uid } as HubResourceEdition);
        const pdf = await makeResourceLessonPdf({ activity, collection: look, learnerIds: ready.sections.filter(section => section.audience === 'learner').map(section => section.id), teacherIds: ready.sections.filter(section => section.audience === 'teacher').map(section => section.id), copies: 1, paper: 'a4', colour: 'colour' });
        if (pdf.length < 100 || new TextDecoder().decode(pdf.slice(0, 5)) !== '%PDF-') throw new Error('We couldn’t make the printable pages.');
      });
      if (after) take(after, sent);
      setEditions(current => [{ edition: edition.edition, publishedAt: edition.publishedAt }, ...current]);
      // A picture of the first pages, so the Hub shows the real worksheet straight away.
      const pictured = await savePagePictures(publishedResourceToActivity(edition), look, edition.id, edition.edition).then(() => true, cause => { console.error('Resource Hub page picture failed', cause); return false; });
      setNote(pictured ? 'Published. Teachers now see this copy in the Resource Hub.' : 'Published. Teachers now see this copy in the Resource Hub. We couldn’t save a picture of its first page, so that page may take longer to appear.');
    } catch (cause) {
      setError(`We couldn’t publish. ${friendlyError(cause)}`);
      // It may have stopped half way: go on from the copy as it is now.
      const now = await getResourceDraft(draft.id).catch(() => null);
      if (now && kept.current) take(now, kept.current);
    } finally { setBusy(''); }
  };
  const remove = async () => {
    const name = draft.title || `this ${kind}`;
    const message = draft.publishedAt
      ? `Delete “${name}” from the Resource Hub? It will be deleted for every teacher. Your lesson in My Files and the copies teachers made in Classes stay. You can’t undo this.`
      : `Delete “${name}” from the Resource Hub? Your lesson in My Files stays. You can’t undo this.`;
    if (!(await ask(message, { ok: `Delete ${kind}`, danger: true }))) return;
    try { gone.current = true; await deleteResource(draft.id); navigate('/resource-hub/admin', { replace: true }); }
    catch { gone.current = false; setError(`We couldn’t delete this ${kind}. Check your connection and try again.`); }
  };
  const relink = async (file: { id: string; title: string }) => { patch({ sourceFile: file.id, ...(draft.title ? {} : { title: file.title }) }); setChoosing(false); };
  const publishedId = isLesson ? `lesson-${draft.id}` : `${draft.collectionId}-${draft.number.padStart(3, '0')}`;
  const learnerCount = lesson?.sections.filter(section => section.audience === 'learner').length ?? 0;
  const noteCount = lesson?.sections.filter(section => section.audience === 'teacher').length ?? 0;
  const changed = !!lesson && draft.publishedAt != null && draft.sourceHash !== sectionsHash(lesson.sections);
  const locked = draft.publishedRevision != null;
  const editable = busy === '';
  const publishButton = <button type="button" className={phone ? 'btn primary' : 'rh-primary'} disabled={!editable || problems.length > 0 || !lesson} onClick={() => void publish()}>{busy === 'publishing' ? 'Publishing…' : draft.publishedAt ? 'Publish again' : 'Publish'}</button>;
  return <div className="rhe-linked">
    <header className="rhe-page-head">
      <div>
        <BackToPublishing />
        <span className="rh-kicker">{isLesson ? 'Lesson' : `${collectionFor(draft.collectionId)?.title ?? 'Activity'}${draft.number ? ` · ${draft.number}` : ''}`}</span>
        <h1>{draft.title || `Untitled ${kind}`}</h1>
        <p>{draft.publishedAt ? <>Published {new Date(draft.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. <Link to={`/resource-hub?activity=${publishedId}`} target="_blank" rel="noopener noreferrer">See it in the Resource Hub</Link></> : 'Not published yet. Teachers can’t see it.'}</p>
      </div>
      <div className="rhe-head-actions">
        {!phone && publishButton}
        <button type="button" className="btn small-btn rhl-more" aria-label="More" data-tip="More" disabled={!editable} onClick={event => openMenuAt(event.currentTarget, [{ label: `Delete ${kind}…`, icon: 'trash', danger: true, onClick: () => void remove() }])}><UiIcon name="more" size={16} /></button>
      </div>
    </header>
    {error && <p className="rhe-error" role="alert">{error}</p>}
    {note && <p className="rhe-note" role="status">{note}</p>}
    <section className="rhe-edit-card rhe-source">
      {!draft.sourceFile ? <><h2>No lesson linked</h2><p className="rhe-card-intro">This draft was made in the old Hub editor, which has been removed. To publish the activity, choose a lesson in My Files.</p></>
        : lessonError ? <><h2>We couldn’t open the lesson</h2><p className="rhe-error" role="alert">{lessonError}</p></>
        : !lesson ? <Loader label="Reading the lesson" />
        : <><h2>{lesson.title || 'Untitled lesson'}</h2><p className="rhe-card-intro">{learnerCount === 1 ? '1 task' : `${learnerCount} tasks`} for learners{noteCount ? ` · ${noteCount === 1 ? '1 task' : `${noteCount} tasks`} with notes for the teacher` : ''}. To change the notes, use the Notes pane under each task.</p>
          {changed && <p className="rhe-changed" role="status">The lesson has changed since you published it. Publish again to give teachers the new version.</p>}</>}
      <div className="row rhe-source-actions">
        {draft.sourceFile && <Link className="btn small-btn" to={`/doc/${draft.sourceFile}`}>Open the lesson</Link>}
        {draft.sourceFile && <button type="button" className="btn small-btn" onClick={readLesson}>Check the lesson again</button>}
        <button type="button" className="btn small-btn" onClick={() => setChoosing(true)}>{draft.sourceFile ? 'Link another lesson' : 'Link a lesson'}</button>
      </div>
      <ul className="rhl-checks">{problems.length ? problems.map(message => <li key={message} className="needs">{message}</li>) : lesson && <li className="okay">Ready to publish.</li>}</ul>
      {taken && <button type="button" className="btn small-btn rhl-free" onClick={() => patch({ number: freeNumber })}>Use {freeNumber}, the next free number</button>}
    </section>
    <section className="rhe-edit-card"><h2>Details for the Resource Hub</h2><p className="rhe-card-intro">Teachers use these details to find the right {kind} for a class. Your changes are saved as you make them. Teachers see them when you press Publish.</p>
      <div className="rhe-form-grid">
        <label>Kind<Select value={draft.resourceType ?? 'activity'} disabled={locked} options={[{ v: 'lesson', label: 'Lesson' }, { v: 'activity', label: 'Activity in a collection' }]} onChange={value => patch({ resourceType: value as 'lesson' | 'activity', ...(value === 'activity' && !draft.number.trim() ? { number: freeNumber } : {}) })} label="Kind" /></label>
        <label>Title<input value={draft.title} onChange={event => patch({ title: event.target.value })} /></label>
        {!isLesson && <label>Activity number<input value={draft.number} disabled={locked} onChange={event => patch({ number: event.target.value })} placeholder="For example: 051" /></label>}
        <label>Language focus<input value={draft.focus} onChange={event => patch({ focus: event.target.value })} /></label>
        <label>Aim<input value={draft.aim ?? ''} onChange={event => patch({ aim: event.target.value })} placeholder="What learners can do by the end" /></label>
        <label>Level<Select value={hubLevel(draft.level)} options={(!draft.level || HUB_LEVELS.includes(hubLevel(draft.level)) ? HUB_LEVELS : [...HUB_LEVELS, draft.level]).map(level => ({ v: level, label: level }))} onChange={value => patch({ level: value })} label="Level" /></label>
        <label>Time in minutes<input type="number" min={1} max={240} value={draft.minutes || ''} placeholder="For example: 35" onChange={event => patch({ minutes: Number(event.target.value) })} /></label>
        <label>Interaction<MultiSelect label="Interaction" options={INTERACTION_PATTERNS} value={interactionList(draft.interaction)} onChange={list => patch({ interaction: interactionText(list) })} /></label>
        <label>Preparation<Select value={draft.prep} options={[{ v: 'No prep', label: 'No prep' }, { v: 'Print', label: 'Print' }, { v: 'Print and cut', label: 'Print and cut' }]} onChange={value => patch({ prep: value })} label="Preparation" /></label>
        <label>Teaching mode<Select value={draft.mode} options={[{ v: 'Face-to-face and online', label: 'Face-to-face and online' }, { v: 'Face-to-face only', label: 'Face-to-face only' }, { v: 'Online only', label: 'Online only' }]} onChange={value => patch({ mode: value })} label="Teaching mode" /></label>
        <label>Energy<Select value={String(draft.energy)} options={[{ v: '1', label: 'Calm' }, { v: '2', label: 'Moving' }, { v: '3', label: 'Lively' }]} onChange={value => patch({ energy: Number(value) as 1 | 2 | 3 })} label="Energy" /></label>
        <label>Collection<Select value={draft.collectionId} disabled={locked && !isLesson} options={HUB_COLLECTIONS.map(item => ({ v: item.id, label: item.title }))} onChange={value => patch({ collectionId: value })} label="Collection" /></label>
      </div>
      <label className="rhe-wide-field">Short summary<textarea value={draft.summary} rows={2} onChange={event => patch({ summary: event.target.value })} placeholder={`What happens in this ${kind}?`} /></label>
      <label className="rhe-wide-field">Activity description<textarea value={draft.description ?? ''} rows={4} onChange={event => patch({ description: event.target.value })} placeholder="What the activity is and how to teach it, for teachers" /></label>
      <label className="rhe-wide-field">Lead in<textarea value={draft.leadIn ?? ''} rows={3} onChange={event => patch({ leadIn: event.target.value })} placeholder="How to start: a question, a picture or a short story to set the scene" /></label>
      <HubSuitsField value={draft.suits} onChange={value => patch({ suits: value })} />
      <fieldset className="rhe-style-field"><LessonStylePicker value={lessonStyleOf(draft)} onChange={value => patch({ lessonStyle: value })} /></fieldset>
      <fieldset className="rhe-visitor-field"><legend>On the public site</legend><label className="rhe-tick"><input type="checkbox" checked={!!draft.openToVisitors} onChange={event => setVisitor({ openToVisitors: event.target.checked })} /><span><b>Open to visitors</b><small>Visitors can read every page and try the activity as a learner without an account.</small></span></label><label className="rhe-tick"><input type="checkbox" checked={!!draft.onHomeAt} onChange={event => setVisitor({ onHomeAt: event.target.checked ? Date.now() : null })} /><span><b>Show on the homepage</b><small>{draft.onHomeAt ? `In “New in the Resource Hub” since ${new Date(draft.onHomeAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. The newest four show.` : 'Shows in “New in the Resource Hub”. The newest four show, newest first.'}</small></span></label>{draft.publishedRevision == null && <p className="rhe-card-intro">Visitors see these changes after you publish.</p>}{visitorError && <p className="rhe-error" role="alert">{visitorError}</p>}</fieldset>
      {locked && <p className="rhe-card-intro">{isLesson ? 'The kind can’t change after you publish. You can still move a lesson to another collection.' : 'The kind, collection and number can’t change after you publish.'}</p>}
    </section>
    <section className="rhe-edit-card"><h2>History</h2><p className="rhe-card-intro">Each time you publish, the Resource Hub keeps that copy. If you change the lesson later, the copy stays the same.</p>{editions.length ? <ul className="rhe-history">{editions.map((edition, index) => <li key={edition.edition}><strong>Edition {edition.edition}</strong><span>{new Date(edition.publishedAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>{index === 0 && <em>Published now</em>}</li>)}</ul> : <p>Nothing published yet.</p>}</section>
    {choosing && <LessonPicker uid={uid} current={draft.sourceFile} title={draft.sourceFile ? 'Link another lesson' : 'Link a lesson'} action="Link lesson" onPick={relink} onClose={() => setChoosing(false)} />}
    {phone && <PhoneFoot label="This lesson">{publishButton}</PhoneFoot>}
  </div>;
}

const BackToPublishing = () => <Link to="/resource-hub/admin" className="rh-back"><UiIcon name="back" size={16} />Publishing</Link>;

function CollectionEditor({ id, uid }: { id: HubCollectionId; uid: string }) {
  const seed = HUB_COLLECTIONS.find(item => item.id === id);
  const [busy, setBusy] = useState<'' | 'picture' | 'publishing'>(''), phone = usePhone();
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const { draft, dirty, patch, open, take, keep } = useKeptDraft<HubCollectionDraft>(saveCollectionDraft, { busy: busy === 'publishing', onError: setError, thing: 'this collection' });
  useEffect(() => {
    if (!seed) return;
    let live = true;
    getCollectionDraft(id).then(value => { if (live) open(value ?? collectionDraftFrom(uid, id, { title: seed.title, promise: seed.promise, cover: seed.cover, accent: seed.accent })); }, cause => live && setError(friendlyError(cause)));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, seed]);
  if (!seed) return <div className="rhe-loading"><BackToPublishing /><p>We couldn’t find this collection.</p></div>;
  if (!draft) return <div className="rhe-loading"><BackToPublishing />{error ? <p className="rhe-error" role="alert">{error}</p> : <Loader label="Opening" />}</div>;
  const upload = async (file: File | undefined, kind: 'cover' | 'header') => {
    if (!file || busy) return;
    setBusy('picture'); setError('');
    try { const image = await prepareHubImage(file, kind); patch(kind === 'cover' ? { cover: image } : { headerImage: image }); }
    catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(''); }
  };
  const publish = async () => {
    if (busy) return;
    setBusy('publishing'); setError(''); setNote('');
    try { const sent = await keep(); take(await publishCollection(sent, uid), sent); setNote('Published. Teachers can now see your changes in the Resource Hub.'); }
    catch (cause) { setError(`We couldn’t publish. ${friendlyError(cause)}`); }
    finally { setBusy(''); }
  };
  // Publishing leaves the draft one step on from what teachers see; a change takes it further.
  const waiting = dirty || (draft.publishedRevision == null ? draft.revision > 0 : draft.revision > draft.publishedRevision + 1);
  const editing = busy !== 'publishing';
  const publishButton = <button type="button" className={phone ? 'btn primary' : 'rh-primary'} disabled={!!busy || !waiting || !draft.title.trim() || !draft.promise.trim()} onClick={() => void publish()}>{busy === 'publishing' ? 'Publishing…' : draft.publishedAt ? 'Publish again' : 'Publish'}</button>;
  // A published pack's worksheets take the colour of their level.
  const byLevel = !!packArtOf(draft.title);
  const picture = (kind: 'cover' | 'header', now: string, add: string, replace: string, about: string) => <label className={`rhe-drop${kind === 'header' ? ' rhe-drop-wide' : ''}${now ? ' has' : ''}`} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void upload(event.dataTransfer.files?.[0], kind); }}>{now && <img src={now} alt="" />}<span className="rhe-drop-text"><b>{now ? replace : add}</b><small>{about}</small></span><input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={!!busy} onChange={event => { void upload(event.target.files?.[0], kind); event.target.value = ''; }} /></label>;
  return <div className="rhe-collection-editor">
    <header className="rhe-page-head">
      <div>
        <BackToPublishing />
        <h1>{seed.title}</h1>
        <p>{draft.publishedAt ? `Published ${new Date(draft.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. ` : ''}Your changes are saved as you make them. Teachers see them when you press Publish.</p>
      </div>
      {!phone && <div className="rhe-head-actions">{publishButton}</div>}
    </header>
    {error && <p className="rhe-error" role="alert">{error}</p>}
    {note && !waiting && <p className="rhe-note" role="status">{note}</p>}
    <div className="rhe-identity">
      <section className="rhe-identity-preview" aria-label="How it looks in the Hub">
        <span className="rh-kicker">How it looks in the Hub</span>
        <div className="rhe-identity-card" style={{ ['--id-accent' as string]: draft.accent }}><div className="rhe-identity-cover">{draft.cover ? <img src={draft.cover} alt="" /> : <span>Add a cover</span>}</div><div className="rhe-identity-copy"><strong>{draft.title || 'Collection name'}</strong><p>{draft.promise || 'One sentence about this collection, for teachers.'}</p></div></div>
        <div className="rhe-identity-paper" style={{ ['--id-accent' as string]: sheetAccent(draft, 'B1') }}><div className="rhe-identity-band">{draft.headerImage ? <img src={draft.headerImage} alt="" /> : null}<span className="rhe-identity-name">Name</span><b>{draft.title || 'Collection name'}</b></div><i /><i /><i /><span className="rhe-identity-chip">1</span></div>
        <p className="rhe-preview-note">Used on the collection’s card in the Hub and at the top of printed pages.</p>
      </section>
      <div className="rhe-identity-form">
        <section className="rhe-identity-step"><h3><span>1</span>Name and summary</h3><label className="rhe-wide-field">Name<input value={draft.title} disabled={!editing} onChange={event => patch({ title: event.target.value })} /></label><label className="rhe-wide-field">Summary <small>One sentence under the name</small><textarea value={draft.promise} disabled={!editing} rows={2} onChange={event => patch({ promise: event.target.value })} /></label></section>
        <section className="rhe-identity-step"><h3><span>2</span>Pictures</h3><div className="rhe-identity-drops">
          {picture('cover', draft.cover, 'Add a cover', 'Replace the cover', phone ? 'JPG, PNG or WebP, at least 500 × 500.' : 'Drop a picture here or choose one. JPG, PNG or WebP, at least 500 × 500.')}
          {picture('header', draft.headerImage, 'Add a page header (optional)', 'Replace the page header', 'Shown at the top of printed pages. At least 700 × 150.')}
        </div>{draft.headerImage && <button type="button" className="rhe-identity-remove" disabled={!!busy} onClick={() => patch({ headerImage: '' })}>Remove the page header</button>}</section>
        <section className="rhe-identity-step"><h3><span>3</span>Colours</h3><div className="rhe-identity-colours">{([['accent', 'On screen'], ['paperAccent', 'On paper']] as const).filter(([key]) => key === 'accent' || !byLevel).map(([key, label]) => <label key={key} className="rhe-swatch"><input type="color" value={/^#[0-9a-fA-F]{6}$/.test(draft[key]) ? draft[key] : seed.accent} disabled={!editing} onChange={event => patch(key === 'accent' ? { accent: event.target.value } : { paperAccent: event.target.value })} /><span><b>{label}</b><small>{draft[key]}</small></span></label>)}</div>{byLevel && <p className="hint">On paper, each worksheet uses the colour of its level.</p>}</section>
        <div className="rhe-visibility"><div><strong>Show it to teachers</strong><span>If you turn this setting off and publish, teachers and visitors can’t see the collection. You can still see it here in Publishing.</span></div><button type="button" role="switch" aria-label="Show it to teachers" aria-checked={draft.visible !== false} disabled={!editing} className={draft.visible !== false ? 'on' : ''} onClick={() => patch({ visible: draft.visible === false })}><span /></button></div>
      </div>
    </div>
    {phone && <PhoneFoot label="This collection">{publishButton}</PhoneFoot>}
  </div>;
}

export default ResourceHubAdminPage;
