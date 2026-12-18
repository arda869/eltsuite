import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { collection, getDocs } from 'firebase/firestore';
import { TopBar } from '../components/TopBar';
import { Loader } from '../components/Loader';
import { INTERACTION_PATTERNS, MultiSelect, interactionList, interactionText } from '../components/MultiSelect';
import { HubSuitsField } from './HubSuitsField';
import { Select } from '../components/Select';
import { DestinationPicker } from '../components/WorkWindows';
import { useAuth } from '../lib/auth';
import { useSuper } from '../lib/admin';
import { db } from '../lib/firebase';
import { useMyDocs } from '../lib/sharedDocs';
import { HUB_ACTIVITIES, HUB_COLLECTIONS, type HubCollectionId } from './catalog';
import { openMenuAt } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { createCollectionDraft, createResourceDraft, deleteResource, getCollectionDraft, getResourceDraft, publishCollection, publishResource, returnCollectionToDraft, saveCollectionDraft, saveResourceDraft, sendCollectionForReview, sendResourceForReview, subscribePublishedResources, subscribeResourceDrafts, validateResource, type HubCollectionDraft, type HubEditorSection, type HubResourceDraft, type HubResourceEdition } from './hubEditorData';
import { isOldDraft, purgeOldDrafts, sectionsFromLesson, sectionsHash } from './hubLessonLink';
import { ResourceActivityDirectory } from './ResourceActivityDirectory';
import { ResourceActivityMetrics } from './ResourceActivityMetrics';
import { prepareStaticPage, saveStaticKitOverride, subscribeStaticKitOverride, type HubStaticOverride } from './hubStaticOverride';
import { prepareHubImage } from './hubImageUpload';
import { makeResourceLessonPdf } from './ResourceLessonPdf';
import { LessonStylePicker } from '../components/LessonStylePicker';
import { lessonStyleOf } from '../lib/lessonStyle';
import { publishedResourceToActivity } from './usePublishedHubResources';
import { usePublishedHubCollections } from './usePublishedHubCollections';
import { syncVisitorFlags, visitorFlagsOf, type VisitorFlags } from './hubPublicShelf';
import './hub-editor.css';

const STATUS = { draft: 'Draft', 'in-review': 'In review' } as const;
const friendlyError = (error: unknown) => error instanceof Error ? error.message : 'Please try again.';

// The Resource Hub has no editor of its own. A super admin makes the lesson in My Files, in the same
// lesson editor as Classes, links it here, sets its Hub details and publishes a copy.
export function ResourceHubAdminPage() {
  const { user } = useAuth();
  const isSuper = useSuper();
  const { id } = useParams<{ id?: string }>();
  const [params] = useSearchParams();
  if (isSuper === null) return <Loader full label="Checking Resource Hub access" />;
  if (!user || !isSuper) return <div className="shell rhe-shell"><TopBar /><main className="rhe-denied"><h1>Resource Hub</h1><p>Only ELT Suite super admins can publish to the Resource Hub.</p><Link to="/resource-hub">Back to the Resource Hub</Link></main></div>;
  return <div className="shell rhe-shell"><TopBar><nav className="rhe-top"><Link to="/resource-hub">Resource Hub</Link><span>/</span><Link to="/resource-hub/admin">Publishing</Link></nav></TopBar><main className="rhe-main">{id ? <LinkedResource key={id} id={id} uid={user.uid} /> : params.get('source') === 'otp-002' ? <StaticKitEditor /> : params.get('collection') ? <CollectionEditor id={params.get('collection') as HubCollectionId} uid={user.uid} /> : <EditorIndex uid={user.uid} />}</main></div>;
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
    catch (cause) { setError(`We couldn’t link that lesson just now. ${friendlyError(cause)}`); setBusy(false); }
  };
  return <div className="scrim" onClick={() => !busy && onClose()}>
    <div className="dialog rhe-link-dialog" role="dialog" aria-label={title} onClick={event => event.stopPropagation()}>
      <h2>{title}</h2>
      <p className="rhe-card-intro">Choose one of your lessons in My Files. You change the lesson there, in the lesson editor. The Resource Hub keeps the copy you publish.</p>
      <DestinationPicker label="Your lessons" loading={mine === null} items={lessons.map(file => ({ id: file.id, label: file.title || 'Untitled lesson', detail: file.id === current ? 'Linked now' : 'Lesson in My Files', icon: 'lesson' }))} selected={chosen} onSelect={setChosen} empty="No lessons in My Files yet. Make a lesson in My Files, then link it here." />
      {error && <p className="rhe-error" role="alert">{error}</p>}
      <div className="row rhe-link-actions"><Link className="btn" to="/files">Open My Files</Link><span className="grow" /><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!chosen || busy || chosen === current} onClick={() => void pick()}>{busy ? 'Linking…' : action}</button></div>
    </div>
  </div>;
}

function EditorIndex({ uid }: { uid: string }) {
  const navigate = useNavigate();
  const publishedCollections = usePublishedHubCollections();
  const [drafts, setDrafts] = useState<HubResourceDraft[] | null>(null);
  const [published, setPublished] = useState<HubResourceEdition[] | null>(null);
  const [error, setError] = useState('');
  const [linking, setLinking] = useState(false);
  const [purging, setPurging] = useState(false);
  useEffect(() => subscribeResourceDrafts(setDrafts, cause => setError(friendlyError(cause))), []);
  useEffect(() => subscribePublishedResources(setPublished, cause => setError(friendlyError(cause))), []);
  const old = (drafts ?? []).filter(isOldDraft);
  const link = async (file: { id: string; title: string }) => {
    const draft = await createResourceDraft(uid, 'otp', { resourceType: 'lesson', sourceFile: file.id, title: file.title, sections: [] });
    navigate(`/resource-hub/admin/${draft.id}`);
  };
  const purge = async () => {
    if (!old.length || purging) return;
    if (!(await ask(`Delete ${old.length === 1 ? 'the draft' : `all ${old.length} drafts`} from the old Hub editor? Published lessons and activities stay in the Resource Hub. You can’t undo this.`, { ok: old.length === 1 ? 'Delete draft' : 'Delete drafts', danger: true }))) return;
    setPurging(true); setError('');
    try { await purgeOldDrafts(old); }
    catch { setError('We couldn’t delete every old draft just now. Check your connection and try again.'); }
    finally { setPurging(false); }
  };
  return <div className="rhe-index"><header className="rhe-page-head"><div><span className="rh-kicker">SUPER ADMIN</span><h1>Publish to the Resource Hub</h1><p>Make the lesson in My Files, in the same lesson editor as Classes. Then link it here, add its Hub details and publish. Teachers see the copy you publish until you publish again.</p></div><div className="rhe-head-actions"><button type="button" className="rh-primary" onClick={() => setLinking(true)}>Link a lesson</button></div></header>
    {error && <p className="rhe-error" role="alert">{error}</p>}
    {old.length > 0 && <div className="rhe-old-drafts" role="status"><span><b>{old.length === 1 ? '1 draft' : `${old.length} drafts`} from the old Hub editor.</b> They aren’t linked to a lesson, so they can’t be published.</span><button type="button" className="btn small-btn" disabled={purging} onClick={() => void purge()}>{purging ? 'Deleting…' : 'Delete old drafts'}</button></div>}
    <ResourceActivityDirectory drafts={drafts} published={published} />
    <ResourceActivityMetrics published={published} />
    <section className="rhe-index-section"><div className="rhe-section-head"><h2>Collection identity</h2></div><div className="rhe-collection-grid">{HUB_COLLECTIONS.map(collection => <Link key={collection.id} to={`/resource-hub/admin?collection=${collection.id}`} className="rhe-collection-card"><img src={collection.cover} alt="" /><span><strong>{collection.title}</strong><small>{publishedCollections.items?.find(item => item.id === collection.id)?.visible === false ? 'Hidden from teachers' : 'Visible to teachers'} · Manage cover and visibility</small></span><b aria-hidden="true">→</b></Link>)}</div></section>
    {linking && <LessonPicker uid={uid} title="Link a lesson" action="Link lesson" onPick={link} onClose={() => setLinking(false)} />}
  </div>;
}

/** One Resource Hub lesson or activity: the lesson it comes from, its details, and publishing. */
function LinkedResource({ id, uid }: { id: string; uid: string }) {
  const navigate = useNavigate();
  const publishedCollections = usePublishedHubCollections();
  const [saved, setSaved] = useState<HubResourceDraft | null>(null);
  const [draft, setDraft] = useState<HubResourceDraft | null>(null);
  const [lesson, setLesson] = useState<{ title: string; sections: HubEditorSection[] } | null>(null);
  const [lessonError, setLessonError] = useState('');
  const [editions, setEditions] = useState<{ edition: number; publishedAt: number }[]>([]);
  const [busy, setBusy] = useState<'' | 'saving' | 'publishing'>('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [visitorError, setVisitorError] = useState('');
  useEffect(() => {
    let live = true;
    getResourceDraft(id).then(value => { if (live) { setSaved(value); setDraft(value); if (!value) setError('We couldn’t find this resource. It may have been deleted.'); } }, cause => live && setError(friendlyError(cause)));
    getDocs(collection(db, 'resourceHubPublished', id, 'editions')).then(snapshot => { if (live) setEditions(snapshot.docs.map(item => item.data() as { edition: number; publishedAt: number }).sort((a, b) => b.edition - a.edition)); }, () => {});
    return () => { live = false; };
  }, [id]);
  const sourceFile = draft?.sourceFile;
  const readLesson = () => {
    if (!sourceFile) { setLesson(null); return; }
    setLessonError('');
    sectionsFromLesson(sourceFile).then(setLesson, cause => { setLesson(null); setLessonError(friendlyError(cause)); });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(readLesson, [sourceFile]);
  const dirty = !!saved && !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const candidate = useMemo(() => draft && lesson ? { ...draft, sections: lesson.sections } : null, [draft, lesson]);
  const validation = useMemo(() => !draft ? [] : !draft.sourceFile ? ['Link a lesson to publish from.'] : candidate ? validateResource(candidate) : [], [draft, candidate]);
  if (!draft) return <div className="rhe-loading"><Link to="/resource-hub/admin">← All resources</Link>{error ? <p className="rhe-error" role="alert">{error}</p> : <Loader label="Opening" />}</div>;
  const isLesson = draft.resourceType === 'lesson';
  const kind = isLesson ? 'lesson' : 'activity';
  const patch = (value: Partial<HubResourceDraft>) => setDraft(current => current ? { ...current, ...value } : current);
  const setVisitor = (value: VisitorFlags) => {
    patch(value); setVisitorError('');
    if (draft.publishedRevision != null) void syncVisitorFlags(draft.id, { ...visitorFlagsOf(draft), ...value }).catch(() => setVisitorError('We couldn’t update the public site just now. Your choice is saved here. Try the tick box again.'));
  };
  const save = async (): Promise<HubResourceDraft> => {
    if (!saved) throw new Error('This is still opening.');
    if (!dirty) return saved;
    const next = await saveResourceDraft(draft, saved.revision);
    setSaved(next); setDraft(next);
    return next;
  };
  const saveNow = async () => {
    setBusy('saving'); setError(''); setNote('');
    try { await save(); setNote('Saved.'); }
    catch (cause) { setError(`We couldn’t save that just now. ${friendlyError(cause)} Your changes are still here.`); }
    finally { setBusy(''); }
  };
  const publish = async () => {
    if (busy || !draft.sourceFile) return;
    setBusy('publishing'); setError(''); setNote('');
    try {
      // What the lesson holds now, read again at the moment of publishing.
      const built = await sectionsFromLesson(draft.sourceFile);
      setLesson(built);
      const ready = { ...draft, sections: built.sections, sourceHash: sectionsHash(built.sections) };
      const problems = validateResource(ready);
      if (problems.length) throw new Error(problems.join(' '));
      const collectionLook = { ...HUB_COLLECTIONS.find(item => item.id === ready.collectionId)!, ...publishedCollections.items?.find(item => item.id === ready.collectionId) };
      const activity = publishedResourceToActivity({ ...ready, edition: ready.revision, publishedAt: Date.now(), publishedBy: uid } as HubResourceEdition);
      const pdf = await makeResourceLessonPdf({ activity, collection: collectionLook, learnerIds: ready.sections.filter(section => section.audience === 'learner').map(section => section.id), teacherIds: ready.sections.filter(section => section.audience === 'teacher').map(section => section.id), copies: 1, paper: 'a4', colour: 'colour' });
      if (pdf.length < 100 || new TextDecoder().decode(pdf.slice(0, 5)) !== '%PDF-') throw new Error('The printable pages could not be made.');
      const base = saved!;
      const next = await saveResourceDraft(ready, base.revision);
      await sendResourceForReview(id, next.revision);
      const edition = await publishResource(id, next.revision + 1, uid);
      const after = await getResourceDraft(id);
      setSaved(after); setDraft(after);
      setEditions(current => [{ edition: edition.edition, publishedAt: edition.publishedAt }, ...current]);
      setNote('Published. Teachers see this copy in the Resource Hub now.');
    } catch (cause) { setError(`We couldn’t publish just now. ${friendlyError(cause)}`); }
    finally { setBusy(''); }
  };
  const remove = async () => {
    const name = draft.title || `this ${kind}`;
    const message = draft.publishedAt
      ? `Delete “${name}” from the Resource Hub? It goes for every teacher. Your lesson in My Files and copies teachers made in Classes stay. You can’t undo this.`
      : `Delete “${name}” from the Resource Hub? Your lesson in My Files stays. You can’t undo this.`;
    if (!(await ask(message, { ok: `Delete ${kind}`, danger: true }))) return;
    try { await deleteResource(draft.id); setSaved(draft); navigate('/resource-hub/admin', { replace: true }); }
    catch { setError(`We couldn’t delete this ${kind} just now. Check your connection and try again.`); }
  };
  const relink = async (file: { id: string; title: string }) => { patch({ sourceFile: file.id, ...(draft.title ? {} : { title: file.title }) }); setChoosing(false); };
  const publishedId = isLesson ? `lesson-${draft.id}` : `${draft.collectionId}-${draft.number.padStart(3, '0')}`;
  const learnerCount = lesson?.sections.filter(section => section.audience === 'learner').length ?? 0;
  const noteCount = lesson?.sections.filter(section => section.audience === 'teacher').length ?? 0;
  const changed = !!lesson && draft.publishedAt != null && draft.sourceHash !== sectionsHash(lesson.sections);
  const locked = draft.publishedRevision != null;
  const editable = busy === '';
  return <div className="rhe-linked">
    <header className="rhe-page-head">
      <div>
        <Link to="/resource-hub/admin" className="rh-back">← All resources</Link>
        <span className="rh-kicker">{isLesson ? 'LESSON' : `${draft.collectionId.toUpperCase()} · ${draft.number || 'NEW'}`}</span>
        <h1>{draft.title || `Untitled ${kind}`}</h1>
        <p>{draft.publishedAt ? <>Published {new Date(draft.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}. <Link to={`/resource-hub?activity=${publishedId}`} target="_blank" rel="noopener noreferrer">See it in the Resource Hub ↗</Link></> : 'Not published yet. Teachers can’t see it.'}</p>
      </div>
      <div className="rhe-head-actions">
        <button type="button" className="rhe-outline" disabled={!dirty || !editable} onClick={() => void saveNow()}>{busy === 'saving' ? 'Saving…' : 'Save'}</button>
        <button type="button" className="rh-primary" disabled={!editable || validation.length > 0 || !lesson} onClick={() => void publish()}>{busy === 'publishing' ? 'Publishing…' : draft.publishedAt ? 'Publish again' : 'Publish'}</button>
        <button type="button" className="btn small-btn rhl-more" aria-label="More" data-tip="More" disabled={!editable} onClick={event => openMenuAt(event.currentTarget, [{ label: `Delete ${kind}…`, icon: 'trash', danger: true, onClick: () => void remove() }])}><UiIcon name="more" size={16} /></button>
      </div>
    </header>
    {error && <p className="rhe-error" role="alert">{error}</p>}
    {note && <p className="rhe-note" role="status">{note}</p>}
    <section className="rhe-edit-card rhe-source">
      <span className="rh-kicker">THE LESSON</span>
      {!draft.sourceFile ? <><h2>No lesson linked</h2><p className="rhe-card-intro">This was made in the old Hub editor, which has gone. Choose a lesson in My Files to publish it from.</p></>
        : lessonError ? <><h2>We couldn’t open the lesson</h2><p className="rhe-error" role="alert">{lessonError}</p></>
        : !lesson ? <Loader label="Reading the lesson" />
        : <><h2>{lesson.title || 'Untitled lesson'}</h2><p className="rhe-card-intro">{learnerCount === 1 ? '1 task' : `${learnerCount} tasks`} for learners{noteCount ? ` · ${noteCount === 1 ? '1 task' : `${noteCount} tasks`} with notes for the teacher` : ''}. Notes come from the Notes pane under each task.</p>
          {changed && <p className="rhe-changed" role="status">The lesson has changed since you published it. Publish again to give teachers the new version.</p>}</>}
      <div className="row rhe-source-actions">
        {draft.sourceFile && <Link className="btn small-btn" to={`/doc/${draft.sourceFile}`}>Open the lesson</Link>}
        {draft.sourceFile && <button type="button" className="btn small-btn" onClick={readLesson}>Check the lesson again</button>}
        <button type="button" className="btn small-btn" onClick={() => setChoosing(true)}>{draft.sourceFile ? 'Link another lesson' : 'Link a lesson'}</button>
      </div>
      <ul className="rhl-checks">{validation.length ? validation.map(message => <li key={message} className="needs">{message}</li>) : lesson && <li className="okay">Ready to publish.</li>}</ul>
    </section>
    <section className="rhe-edit-card"><span className="rh-kicker">FINDABLE AND PRINTABLE</span><h2>Details for the Resource Hub</h2><p className="rhe-card-intro">Teachers use these to find the right {kind} for a class. Save keeps them here; Publish puts them in the Resource Hub.</p>
      <div className="rhe-form-grid">
        <label>Kind<Select value={draft.resourceType ?? 'activity'} disabled={locked} options={[{ v: 'lesson', label: 'Lesson' }, { v: 'activity', label: 'Activity in a collection' }]} onChange={value => patch({ resourceType: value as 'lesson' | 'activity' })} label="Kind" /></label>
        <label>Title<input value={draft.title} onChange={event => patch({ title: event.target.value })} /></label>
        {!isLesson && <label>Activity number<input value={draft.number} disabled={locked} onChange={event => patch({ number: event.target.value })} placeholder="For example: 051" /></label>}
        <label>Language focus<input value={draft.focus} onChange={event => patch({ focus: event.target.value })} /></label>
        <label>Aim<input value={draft.aim ?? ''} onChange={event => patch({ aim: event.target.value })} placeholder="What learners can do by the end" /></label>
        <label>Level<input value={draft.level} onChange={event => patch({ level: event.target.value })} placeholder="For example: A2–B1" /></label>
        <label>Time in minutes<input type="number" min={1} max={240} value={draft.minutes} onChange={event => patch({ minutes: Number(event.target.value) })} /></label>
        <label>Interaction<MultiSelect label="Interaction" options={INTERACTION_PATTERNS} value={interactionList(draft.interaction)} onChange={list => patch({ interaction: interactionText(list) })} /></label>
        <label>Preparation<Select value={draft.prep} options={[{ v: 'No prep', label: 'No prep' }, { v: 'Print', label: 'Print' }, { v: 'Print and cut', label: 'Print and cut' }]} onChange={value => patch({ prep: value })} label="Preparation" /></label>
        <label>Works in<Select value={draft.mode} options={[{ v: 'Face-to-face and online', label: 'Face-to-face and online' }, { v: 'Face-to-face only', label: 'Face-to-face only' }, { v: 'Online only', label: 'Online only' }]} onChange={value => patch({ mode: value })} label="Delivery mode" /></label>
        <label>Energy<Select value={String(draft.energy)} options={[{ v: '1', label: 'Calm' }, { v: '2', label: 'Moving' }, { v: '3', label: 'Lively' }]} onChange={value => patch({ energy: Number(value) as 1 | 2 | 3 })} label="Energy" /></label>
        <label>Collection<Select value={draft.collectionId} disabled={locked} options={HUB_COLLECTIONS.map(item => ({ v: item.id, label: item.title }))} onChange={value => patch({ collectionId: value })} label="Collection" /></label>
      </div>
      <label className="rhe-wide-field">Short summary<textarea value={draft.summary} rows={2} onChange={event => patch({ summary: event.target.value })} placeholder={`What happens in this ${kind}?`} /></label>
      <label className="rhe-wide-field">Activity description<textarea value={draft.description ?? ''} rows={4} onChange={event => patch({ description: event.target.value })} placeholder="What the activity is and how it runs, for teachers" /></label>
      <label className="rhe-wide-field">Lead in<textarea value={draft.leadIn ?? ''} rows={3} onChange={event => patch({ leadIn: event.target.value })} placeholder="How to start: a question, a picture or a short story to set the scene" /></label>
      <HubSuitsField value={draft.suits} onChange={value => patch({ suits: value })} />
      <fieldset className="rhe-style-field"><LessonStylePicker value={lessonStyleOf(draft)} onChange={value => patch({ lessonStyle: value })} /></fieldset>
      <fieldset className="rhe-visitor-field"><legend>On the public site</legend><label className="rhe-tick"><input type="checkbox" checked={!!draft.openToVisitors} onChange={event => setVisitor({ openToVisitors: event.target.checked })} /><span><b>Open to visitors</b><small>Visitors can read every page and try it as a learner, without an account.</small></span></label><label className="rhe-tick"><input type="checkbox" checked={!!draft.onHomeAt} onChange={event => setVisitor({ onHomeAt: event.target.checked ? Date.now() : null })} /><span><b>Show on the homepage</b><small>{draft.onHomeAt ? `In “New in the Resource Hub” since ${new Date(draft.onHomeAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}. The newest four show.` : 'Shows in “New in the Resource Hub”. The newest four show, newest first.'}</small></span></label>{draft.publishedRevision == null && <p className="rhe-card-intro">These take effect when it’s published.</p>}{visitorError && <p className="rhe-error" role="alert">{visitorError}</p>}</fieldset>
      {locked && <p className="rhe-card-intro">The kind, collection and number stay as they were first published.</p>}
    </section>
    <section className="rhe-edit-card"><span className="rh-kicker">VERSIONS</span><h2>History</h2><p className="rhe-card-intro">Each time you publish, the Resource Hub keeps that copy. Changing the lesson doesn’t change it.</p>{editions.length ? <ul className="rhe-history">{editions.map((edition, index) => <li key={edition.edition}><strong>Edition {edition.edition}</strong><span>{new Date(edition.publishedAt).toLocaleString('en-GB')}</span>{index === 0 && <em>Published now</em>}</li>)}</ul> : <p>Nothing published yet.</p>}</section>
    {choosing && <LessonPicker uid={uid} current={draft.sourceFile} title={draft.sourceFile ? 'Link another lesson' : 'Link a lesson'} action="Link lesson" onPick={relink} onClose={() => setChoosing(false)} />}
  </div>;
}

function StaticKitEditor() {
  const builtIn = HUB_ACTIVITIES.find(activity => activity.id === 'otp-002')!;
  const [saved, setSaved] = useState<HubStaticOverride | null>(null);
  const [draft, setDraft] = useState<HubStaticOverride | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => subscribeStaticKitOverride(value => {
    const current: HubStaticOverride = { id: 'otp-002' as const, title: builtIn.title, summary: builtIn.summary, pages: builtIn.pages, focus: builtIn.focus, level: builtIn.level, minutes: builtIn.minutes, interaction: builtIn.interaction, prep: builtIn.prep, mode: builtIn.mode, energy: builtIn.energy, suits: builtIn.suits ?? null, updatedAt: 0, ...value };
    setSaved(current); setDraft(current);
  }, cause => setError(friendlyError(cause))), [builtIn]);
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);
  const patchPage = (id: string, values: Partial<HubStaticOverride['pages'][number]>) => setDraft(current => current ? { ...current, pages: current.pages.map(page => page.id === id ? { ...page, ...values } : page) } : current);
  const uploadPage = async (id: string, file?: File) => {
    if (!file) return;
    setBusy(true); setError(''); setMessage('');
    try { patchPage(id, { image: await prepareStaticPage(file) }); }
    catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!draft || !dirty || busy) return;
    setBusy(true); setError(''); setMessage('');
    try { await saveStaticKitOverride(draft); setMessage('Source pages published. Teachers will see these images when they reopen Resource Hub.'); }
    catch (cause) { setError(`Couldn’t save source pages. ${friendlyError(cause)}`); }
    finally { setBusy(false); }
  };
  if (!draft) return <div className="rhe-loading"><Link to="/resource-hub/admin">← Editor</Link>{error ? <p className="rhe-error" role="alert">{error}</p> : <Loader label="Loading source pages" />}</div>;
  return <div className="rhe-static-editor"><Link to="/resource-hub/admin" className="rh-back">← All activities</Link><Link className="rhe-published-link" to="/resource-hub?activity=otp-002" target="_blank" rel="noopener noreferrer">View published page ↗</Link><header className="rhe-page-head"><div><span className="rh-kicker">OFF THE PAGE · 002</span><h1>Edit source pages</h1><p>This activity uses four original page images. Replace or rename a page here; the artwork itself remains an image.</p></div><button type="button" className="rh-primary" disabled={!dirty || busy} onClick={() => void save()}>{busy ? 'Saving…' : 'Save and publish'}</button></header><div className="rhe-edit-card"><div className="rhe-form-grid"><label>Activity title<input value={draft.title} onChange={event => setDraft(current => current ? { ...current, title: event.target.value } : current)} /></label><label>Short summary<input value={draft.summary} onChange={event => setDraft(current => current ? { ...current, summary: event.target.value } : current)} /></label><label>Language focus<input value={draft.focus ?? ''} onChange={event => setDraft(current => current ? { ...current, focus: event.target.value } : current)} /></label><label>Level<input value={draft.level ?? ''} onChange={event => setDraft(current => current ? { ...current, level: event.target.value } : current)} /></label><label>Time in minutes<input type="number" min={1} max={240} value={draft.minutes ?? 35} onChange={event => setDraft(current => current ? { ...current, minutes: Number(event.target.value) } : current)} /></label><label>Interaction<MultiSelect label="Interaction" options={INTERACTION_PATTERNS} value={interactionList(draft.interaction ?? '')} onChange={list => setDraft(current => current ? { ...current, interaction: interactionText(list) } : current)} /></label><label>Preparation<Select value={draft.prep ?? 'Print'} label="Preparation" options={[{ v: 'No prep', label: 'No prep' }, { v: 'Print', label: 'Print' }, { v: 'Print and cut', label: 'Print and cut' }]} onChange={value => setDraft(current => current ? { ...current, prep: value } : current)} /></label><label>Works in<Select value={draft.mode ?? 'Face-to-face and online'} label="Works in" options={[{ v: 'Face-to-face and online', label: 'Face-to-face and online' }, { v: 'Face-to-face only', label: 'Face-to-face only' }, { v: 'Online only', label: 'Online only' }]} onChange={value => setDraft(current => current ? { ...current, mode: value } : current)} /></label></div><HubSuitsField value={draft.suits} onChange={value => setDraft(current => current ? { ...current, suits: value } : current)} /><div className="rhe-static-pages">{draft.pages.map((page, index) => <section className="rhe-static-page" key={page.id}><img src={page.image} alt={`Preview of ${page.title}`} /><div><span className="rh-kicker">PAGE {index + 1}</span><label>Page title<input value={page.title} onChange={event => patchPage(page.id, { title: event.target.value })} /></label><label className="rhe-upload-field"><span>Replace page image</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => { void uploadPage(page.id, event.target.files?.[0]); event.target.value = ''; }} /><span className="rhe-upload-button">Choose image</span></label><small>JPG, PNG or WebP · at least 500 × 650 pixels</small></div></section>)}</div>{dirty && <p className="rhe-action-note">Changes are not published until you save.</p>}{message && <p role="status">{message}</p>}{error && <p className="rhe-error" role="alert">{error}</p>}</div></div>;
}

function CollectionEditor({ id, uid }: { id: HubCollectionId; uid: string }) {
  const seed = HUB_COLLECTIONS.find(item => item.id === id);
  const [saved, setSaved] = useState<HubCollectionDraft | null>(null);
  const [draft, setDraft] = useState<HubCollectionDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!seed) return;
    let live = true;
    getCollectionDraft(id).then(value => { if (live) { setSaved(value); setDraft(value); } }, cause => live && setError(friendlyError(cause)));
    return () => { live = false; };
  }, [id, seed]);
  const dirty = !!saved && !!draft && JSON.stringify(saved) !== JSON.stringify(draft);
  const patch = (value: Partial<HubCollectionDraft>) => setDraft(current => current ? { ...current, ...value } : current);
  const uploadIdentity = async (file: File | undefined, kind: 'cover' | 'header') => {
    if (!file || draft?.state !== 'draft') return;
    setBusy(true); setError('');
    try { const image = await prepareHubImage(file, kind); patch(kind === 'cover' ? { cover: image } : { headerImage: image }); }
    catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };
  const start = async () => {
    if (!seed) return;
    setBusy(true); setError('');
    try { const next = await createCollectionDraft(uid, id, { title: seed.title, promise: seed.promise, cover: seed.cover, accent: seed.accent }); setSaved(next); setDraft(next); }
    catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };
  const save = async () => {
    if (!draft || !saved) return;
    setBusy(true); setError('');
    try { const next = await saveCollectionDraft(draft, saved.revision); setSaved(next); setDraft(next); }
    catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };
  const advance = async (action: 'review' | 'publish' | 'draft') => {
    if (!draft) return;
    setBusy(true); setError('');
    try { if (action === 'review') await sendCollectionForReview(id, draft.revision); else if (action === 'publish') await publishCollection(id, draft.revision, uid); else await returnCollectionToDraft(id, draft.revision); const next = await getCollectionDraft(id); setSaved(next); setDraft(next); }
    catch (cause) { setError(friendlyError(cause)); }
    finally { setBusy(false); }
  };
  if (!seed) return <div className="rhe-loading"><Link to="/resource-hub/admin">← Editor</Link><p>Unknown collection.</p></div>;
  return <div className="rhe-collection-editor"><Link to="/resource-hub/admin" className="rh-back">← Editor</Link><header className="rhe-page-head"><div><span className="rh-kicker">COLLECTION IDENTITY</span><h1>{seed.title}</h1><p>A private draft can change the collection’s look while the published edition stays as it is.</p></div><span className="rhe-collection-stage">{draft ? STATUS[draft.state] : 'No draft yet'}</span></header>{!draft ? <div className="rhe-empty"><p>{error || 'Start a private collection draft from the current look.'}</p><button type="button" className="rh-primary" disabled={busy} onClick={() => void start()}>Start collection draft</button></div> : <div className="rhe-identity">
      <section className="rhe-identity-preview" aria-label="How teachers will see this collection">
        <span className="rh-kicker">PREVIEW</span>
        <div className="rhe-identity-card" style={{ ['--id-accent' as string]: draft.accent }}><div className="rhe-identity-cover">{draft.cover ? <img src={draft.cover} alt="" /> : <span>Add a cover</span>}</div><div className="rhe-identity-copy"><small>BY ELT SUITE</small><strong>{draft.title || 'Collection name'}</strong><p>{draft.promise || 'One sentence that tells teachers what this collection is for.'}</p></div></div>
        <div className="rhe-identity-paper" style={{ ['--id-accent' as string]: draft.paperAccent }}><div className="rhe-identity-band">{draft.headerImage ? <img src={draft.headerImage} alt="" /> : null}<span className="rhe-identity-name">Name</span><b>{draft.title || 'Collection name'}</b></div><i /><i /><i /><span className="rhe-identity-chip">1</span></div>
        <p className="rhe-preview-note">The card on Discover and the top of a printed page.</p>
      </section>
      <div className="rhe-identity-form">
        <section className="rhe-identity-step"><h3><span>1</span>Name and promise</h3><label className="rhe-wide-field">Name<input value={draft.title} disabled={draft.state !== 'draft'} onChange={event => patch({ title: event.target.value })} /></label><label className="rhe-wide-field">Promise <small>One sentence teachers see under the name</small><textarea value={draft.promise} disabled={draft.state !== 'draft'} rows={2} onChange={event => patch({ promise: event.target.value })} /></label></section>
        <section className="rhe-identity-step"><h3><span>2</span>Pictures</h3><div className="rhe-identity-drops">
          <label className={`rhe-drop${draft.cover ? ' has' : ''}`} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!(draft.state !== 'draft') && !busy) void uploadIdentity(event.dataTransfer.files?.[0], 'cover'); }}>{draft.cover && <img src={draft.cover} alt="Current cover" />}<span className="rhe-drop-text"><b>{draft.cover ? 'Replace the cover' : 'Add a cover'}</b><small>Drop a picture here or choose one · JPG, PNG or WebP, at least 500 × 500</small></span><input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={draft.state !== 'draft' || busy} onChange={event => { void uploadIdentity(event.target.files?.[0], 'cover'); event.target.value = ''; }} /></label>
          <label className={`rhe-drop rhe-drop-wide${draft.headerImage ? ' has' : ''}`} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!(draft.state !== 'draft') && !busy) void uploadIdentity(event.dataTransfer.files?.[0], 'header'); }}>{draft.headerImage && <img src={draft.headerImage} alt="Current printed-page header" />}<span className="rhe-drop-text"><b>{draft.headerImage ? 'Replace the page header' : 'Add a page header (optional)'}</b><small>Shown at the top of printed pages · at least 700 × 150</small></span><input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={draft.state !== 'draft' || busy} onChange={event => { void uploadIdentity(event.target.files?.[0], 'header'); event.target.value = ''; }} /></label>
        </div>{draft.headerImage && <button type="button" className="rhe-identity-remove" disabled={draft.state !== 'draft' || busy} onClick={() => patch({ headerImage: '' })}>Remove page header</button>}</section>
        <section className="rhe-identity-step"><h3><span>3</span>Colours</h3><div className="rhe-identity-colours">{([['accent', 'On screen'], ['paperAccent', 'On paper']] as const).map(([key, label]) => <label key={key} className="rhe-swatch"><input type="color" value={/^#[0-9a-fA-F]{6}$/.test(draft[key]) ? draft[key] : '#74762f'} disabled={draft.state !== 'draft'} onChange={event => patch(key === 'accent' ? { accent: event.target.value } : { paperAccent: event.target.value })} /><span><b>{label}</b><small>{draft[key]}</small></span></label>)}</div></section>
        <div className="rhe-visibility"><div><strong>Visible to teachers</strong><span>Hidden collections stay in the editor but don’t appear in Resource Hub after you publish.</span></div><button type="button" role="switch" aria-label="Visible to teachers" aria-checked={draft.visible !== false} disabled={draft.state !== 'draft'} className={draft.visible !== false ? 'on' : ''} onClick={() => patch({ visible: draft.visible === false })}><span /></button></div>
        <footer className="rhe-identity-actions"><span>{draft.publishedAt ? `Published ${new Date(draft.publishedAt).toLocaleDateString()} · changes stay private until you publish` : 'Not published yet'}</span>{error && <p className="rhe-error" role="alert">{error}</p>}<div className="rhe-actions">{draft.state === 'draft' ? <><button type="button" className="rh-primary" disabled={!dirty || busy} onClick={() => void save()}>Save draft</button><button type="button" className="rhe-outline" disabled={dirty || busy || !draft.title.trim() || !draft.promise.trim()} onClick={() => void advance('review')}>Send for review</button></> : <><button type="button" className="rh-primary" disabled={busy} onClick={() => void advance('publish')}>Publish collection</button><button type="button" className="rhe-outline" disabled={busy} onClick={() => void advance('draft')}>Return to draft</button></>}</div>{dirty && <p className="rhe-action-note">Save changes before review.</p>}</footer>
      </div>
    </div>}</div>;
}

export default ResourceHubAdminPage;
