import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TopicChoice } from '../components/TopicChoice';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { later } from '../components/later';
import { formatBytes, leafOf, parentOf, useArchive, useFolders, type ArchiveItem } from '../lib/archive';
import { savedQ } from '../lib/audioEncode';
import { useAuth } from '../lib/auth';
import { placeOf } from '../lib/openFile';
import type { SharedDoc } from '../lib/sharedDocs';
import { ownCopies, useSchoolFiles } from '../lib/schoolFiles';
import { newId } from '../lib/tasks';
import { FileToClass, type ToClass } from '../tools/FileToClass';
import { addAddress } from '../tools/model';
import { useSavedFiles } from '../tools/SavedFiles';
import { askLacks, MOST_CHOICES, newAsk } from './ask';
import { DOC_WAY, docWrites, giveAsk, giveDoc, giveLink, giveMedia, giveSurvey } from './give';
import { linkUrl } from './link';
import { fileWords, giveFiles } from './files';
import { hostOf, youtubeId } from '../editor/linkUrl';
import { useMaker } from '../media/make/maker';
import { DocHow, ScriptHow } from './ways';
import { useLearners } from '../lib/learners';
import { questionsOf, readySurvey } from '../../functions/surveys/model.js';
import { surveyOf } from '../surveys/making';
import { TOO_FEW } from '../surveys/inLesson';
import '../feedback/feedback.css';
import '../tools/tools.css';
import './beside.css';

// Add → Materials and Quick question, in a class (components/AddToClass.tsx). What is a file is chosen or made in the window
// everything an app makes has (tools/FileToClass.tsx); a link and a question are typed here.

const MediaDialog = later(() => import('../media/MediaDialog').then((m) => m.MediaDialog), true);
const FAILED = 'Check your connection and try again. What you typed is still here.';
const day = (d: SharedDoc) => { const at = d.updatedAt?.toMillis?.(); return at ? `Changed ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : 'In My Files'; };
/** Uploaded here, it is kept in My Files like anything else a teacher uploads. */
const upload = (me: { uid: string; name: string }) => async (f: File): Promise<string | void> => {
  const [{ saveUpload }, { uploadKind }] = await Promise.all([import('../lib/uploadToFiles'), import('../lib/uploadPlan')]);
  return saveUpload(f, uploadKind(f) === 'word' ? 'other' : uploadKind(f), { me, folder: '', picture: 'standard', sound: savedQ() });
};
/** School files go to a class through a copy of the teacher's own (lib/schoolFiles.ts). */
const useCopies = (me: { uid: string; name: string }) => useMemo(() => ownCopies(me), [me.uid, me.name]); // eslint-disable-line react-hooks/exhaustive-deps
const useMe = () => { const { user } = useAuth(); return { uid: user?.uid ?? '', name: user?.displayName || 'Teacher' }; };

export function DocToClass(p: ToClass) {
  const me = useMe(), files = useSavedFiles(['doc']), school = useSchoolFiles(['doc']), own = useCopies(me), [way, setWay] = useState(DOC_WAY), { c } = p;
  return <FileToClass {...p} what={{
    title: 'Collab document', thing: 'document', own: !docWrites(way.role) || way.scope === 'class', kind: 'doc', files, school, copies: true, line: day, due: docWrites(way.role),
    add: (d, at) => own(d, (mine) => giveDoc(mine, way, { classId: c.id, className: c.name, ...at })),
    more: (d, busy) => d && <DocHow way={way} set={setWay} disabled={busy} docKey={d.owner === me.uid ? d.docKey : undefined} />,
  }} />;
}

export function SurveyToClass(p: ToClass) {
  const files = useSavedFiles(['survey']), school = useSchoolFiles(['survey']), own = useCopies(useMe()), learners = useLearners(p.c.id), { c } = p, few = !!learners && learners.length < 5;
  const asked = (d: SharedDoc) => questionsOf(readySurvey(surveyOf(d.survey))).length, anonymous = (d: SharedDoc) => surveyOf(d.survey).anonymous;
  return <FileToClass {...p} what={{
    title: 'Survey', thing: 'survey', kind: 'survey', files, school, copies: true, due: false,
    line: (d) => `${anonymous(d) ? 'Anonymous' : 'With names'} · ${asked(d) === 1 ? '1 question' : `${asked(d)} questions`}`,
    off: (d) => (!asked(d) ? 'No finished questions yet' : few && anonymous(d) ? TOO_FEW : ''),
    add: (d, at) => own(d, (mine) => giveSurvey(mine.id, { classId: c.id, className: c.name, ...at })),
    more: (d) => <p className="xt-note">{d ? `Learners can answer as soon as you add it. ${anonymous(d) ? 'Their answers are anonymous.' : 'You see each learner’s name with their answers.'} You see the answers in Surveys.` : few ? 'This class has fewer than five learners, so the survey has to be with names.' : 'You choose in the survey whether names go with the answers.'}</p>,
  }} />;
}

/** Only the open PDF can make the learners' copy (pdf/given), so the one chosen opens, with its Add to a class ready. */
export function PdfToClass(p: ToClass) {
  const me = useMe(), files = useSavedFiles(['pdf']), school = useSchoolFiles(['pdf']), own = useCopies(me), [mine, setMine] = useState<SharedDoc[]>([]), navigate = useNavigate(), here = placeOf(useLocation(), p.c.name);
  const all = Array.isArray(files) ? [...mine, ...files] : files;
  // One uploaded just now has no boxes to write in yet, so it opens for that first.
  const isNew = (d: SharedDoc) => mine.some((m) => m.id === d.id);
  return <FileToClass {...p} what={{
    title: 'PDF', thing: 'PDF', files: all, school, copies: true, line: day, due: false, button: 'Next', none: 'No PDFs yet. Upload one, and it’s kept in My Files too.',
    starts: [{ name: 'Upload a PDF', about: 'From your computer or phone', accept: '.pdf,application/pdf', file: async (f) => {
      const id = await upload(me)(f);
      if (id) setMine((l) => [{ id, title: f.name.replace(/\.pdf$/i, ''), kind: 'pdf', owner: me.uid, ownerName: me.name } as SharedDoc, ...l]);
      return id;
    } }],
    add: async (d, at) => { const id = await own(d, async (mine) => mine.id); p.onClose(); navigate(addAddress(id, { classId: p.c.id, ...at }, isNew(d)), { state: { from: here } }); return ''; },
    more: (d) => d && <p className="xt-note">{isNew(d) ? `The PDF opens next. Put in boxes for the answers if you want them, then choose Add to a class. ${p.c.name} is chosen there already.` : 'The PDF opens next. There you choose whether learners read it, or each write on a copy.'}</p>,
  }} />;
}

type Kept = { id: string; title: string; item: ArchiveItem };
export function MediaToClass(p: ToClass) {
  const me = useMe(), archive = useArchive(me.uid), [script, setScript] = useState(true), [making, setMaking] = useState<'record' | 'upload' | ''>(''), [made, setMade] = useState(''), { c } = p;
  const files = useMemo(() => archive?.filter((x) => x.kind !== 'image').map((item): Kept => ({ id: item.id, title: item.name, item })) ?? null, [archive]);
  const make = useMaker({ into: 'class', classId: `user:${me.uid}`, onPick: (x) => setMade(x.archiveId) });
  return <>
    <FileToClass<Kept> {...p} what={{
      title: 'Recording or video', thing: 'recording or video', files, due: false, made, button: 'Add to the class', none: 'No recordings or videos yet. Record or upload one, and it’s kept in My Files too.',
      line: ({ item }) => [item.link ? 'Link' : item.kind === 'video' ? 'Video' : 'Recording', item.duration ? `${Math.floor(item.duration / 60)}:${String(Math.round(item.duration % 60)).padStart(2, '0')}` : ''].filter(Boolean).join(' · '),
      starts: [{ name: 'Record', about: 'Record your voice here', icon: 'mic', open: () => setMaking('record') }, { name: 'Upload, or make with AI', about: 'A sound or a video of your own, a listening or a song', open: () => setMaking('upload') }],
      add: ({ item }, at) => giveMedia(item, me.uid, script, { classId: c.id, className: c.name, ...at }),
      more: (f, busy) => f && (f.item.script?.length ? <ScriptHow on={script} set={setScript} disabled={busy} /> : <p className="xt-note">Learners play it here, as often as they like. There’s nothing to hand in.</p>),
    }} />
    {making && <MediaDialog classId={`user:${me.uid}`} into="class" tab={making} onClose={() => setMaking('')} onPick={(x) => { setMaking(''); setMade(x.archiveId); }} onMake={make} />}
  </>;
}

/** A file learners open or download: anything uploaded, a picture too. */
type AnyFile = { id: string; title: string; line: string; at: number; };
const fileRow = (d: SharedDoc): AnyFile => ({ id: 'd-' + d.id, title: d.title, line: [d.file?.name.split('.').pop()?.toUpperCase() ?? 'File', d.file?.bytes ? formatBytes(d.file.bytes) : ''].filter(Boolean).join(' · '), at: d.updatedAt?.toMillis?.() ?? 0 });
export function FileOfMineToClass(p: ToClass) {
  const me = useMe(), docs = useSavedFiles(['file']), library = useSchoolFiles(['file']), own = useCopies(me), archive = useArchive(me.uid), [more, setMore] = useState<AnyFile[]>([]), [made, setMade] = useState(''), navigate = useNavigate(), here = placeOf(useLocation(), p.c.name), { c } = p;
  const files = useMemo(() => {
    if (docs === 'error') return 'error' as const;
    if (!docs || !archive) return null;
    const own = [...docs.filter((d) => !d.folder && d.uploadStatus !== 'uploading').map(fileRow),
      ...archive.filter((x) => x.kind === 'image' || made === 'a-' + x.id).map((x): AnyFile => ({ id: 'a-' + x.id, title: x.name, line: x.kind === 'image' ? 'Picture' : x.kind === 'video' ? 'Video' : 'Recording', at: x.createdAt }))].sort((a, b) => b.at - a.at);
    return [...more.filter((m) => !own.some((o) => o.id === m.id)), ...own];
  }, [docs, archive, more, made]);
  const [wanted, setWanted] = useState<string | null>(null);
  // A picture, a sound or a video is listed a moment after it is up.
  useEffect(() => { const it = wanted !== null && archive?.find((x) => !wanted.includes(x.id)); if (it) { setWanted(null); setMade('a-' + it.id); } }, [archive, wanted]);
  return <FileToClass<AnyFile> {...p} what={{
    title: 'File', thing: 'file', own: true, files, school: library && { name: library.name, files: library.files.map(fileRow) }, copies: true, line: (f) => f.line, due: false, made, none: 'No files yet. Upload one, and it’s kept in My Files too.',
    starts: [{ name: 'Upload a file', about: 'From your computer or phone', accept: '', photos: true, file: async (f) => {
      const { uploadKind } = await import('../lib/uploadPlan'), kind = uploadKind(f), was = (archive ?? []).map((x) => x.id).join(' '), id = await upload(me)(f);
      if (kind === 'pdf' && id) { p.onClose(); navigate(addAddress(id, { classId: c.id, topicId: p.topicId }), { state: { from: here } }); return; }
      if (!id) return setWanted(was);
      { setMore((l) => [{ id: 'd-' + id, title: f.name, line: formatBytes(f.size), at: Date.now() }, ...l]); return 'd-' + id; }
    } }],
    add: async (f, at) => { const ofSchool = library?.files.find((d) => 'd-' + d.id === f.id), at2 = { classId: c.id, className: c.name, ...at }; try { return ofSchool ? await own(ofSchool, (mine) => giveFiles({ id: 'd-' + mine.id }, f.title, at2)) : await giveFiles({ id: f.id }, f.title, at2); } catch (e) { throw Object.assign(e as Error, { said: fileWords(e) }); } },
    more: (f) => <p className="xt-note">{f ? 'Learners open the file or download it. If you delete it from My Files, it goes from the class too.' : ''}</p>,
  }} />;
}

export function FolderToClass(p: ToClass) {
  const me = useMe(), kept = useFolders(me.uid), docs = useSavedFiles(['file', 'pdf']), archive = useArchive(me.uid), { c } = p;
  const files = useMemo(() => {
    if (docs === 'error') return 'error' as const;
    if (!docs || !archive) return null;
    const paths = [...docs.filter((d) => !d.folder).map((d) => d.path ?? ''), ...archive.map((x) => x.folder)], all = new Set<string>();
    for (const f of [...kept, ...paths]) for (let at = f; at; at = parentOf(at)) all.add(at);
    return [...all].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).map((f) => ({ id: f, title: leafOf(f), n: paths.filter((x) => x === f || x.startsWith(f + '/')).length }));
  }, [docs, archive, kept]);
  return <FileToClass<{ id: string; title: string; n: number }> {...p} what={{
    title: 'Folder', thing: 'folder', own: true, files, due: false, starts: [], none: 'No folders yet. Make one in My Files, and put the files for your class in it.',
    line: (f) => [parentOf(f.id) && `In ${parentOf(f.id).split('/').join(' › ')}`, `${f.n} ${f.n === 1 ? 'file' : 'files'}`].filter(Boolean).join(' · '),
    add: async (f, at) => { try { return await giveFiles({ folder: f.id }, f.title, { classId: c.id, className: c.name, ...at }); } catch (e) { throw Object.assign(e as Error, { said: fileWords(e) }); } },
    more: (f) => <p className="xt-note">{f ? 'Files you add to this folder later appear here too, and files you take out go. Learners see the files, PDFs, pictures, recordings and videos in it and in its folders, and nothing else of yours.' : 'Files you add to a folder later appear in the class too.'}</p>,
  }} />;
}

type Place = { topicId: string | null };
/** What is typed here rather than chosen: the same frame, topic and buttons. */
function Typed({ p, title, thing, lack, give, children }: { p: ToClass; title: string; thing: string; lack: string; give: (at: Place) => Promise<string>; children: ReactNode }) {
  const [topicId, setTopicId] = useState(p.topicId ?? ''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => setError(''), [lack]);
  const go = async () => {
    if (busy) return;
    if (lack) return setError(lack);
    setBusy(true); setError('');
    try { p.onAdded(await give({ topicId: topicId || null }), topicId || null, false); }
    catch (e) { console.error(e); setError((e as { said?: string }).said || `We couldn’t add the ${thing}. ${FAILED}`); setBusy(false); }
  };
  return (
    <Window size="md" steady kicker={`Add to ${p.c.name}`} title={title} onClose={p.onClose} closeDisabled={busy} onSubmit={() => void go()} bodyClassName="xt-add"
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<><button type="button" className="btn" disabled={busy} onClick={p.onClose}>Cancel</button><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Adding…' : `Add ${thing}`}</button></>}>
      {children}
      <TopicChoice topics={p.topics} value={topicId} onChange={setTopicId} />
    </Window>
  );
}

export function LinkFields({ v, set }: { v: { url: string; title: string; about: string }; set: (v: { url: string; title: string; about: string }) => void }) {
  const url = linkUrl(v.url), tube = !!youtubeId(url);
  return <>
    <label className="field"><span>Link</span><input data-autofocus type="text" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={2000} value={v.url} placeholder="https://" onChange={(e) => set({ ...v, url: e.target.value })} /></label>
    <label className="field"><span>Name</span><input value={v.title} maxLength={120} placeholder={url ? hostOf(url) : 'For example, Listen to a story'} onChange={(e) => set({ ...v, title: e.target.value })} /></label>
    <label className="field"><span>A line about the link (optional)</span><input value={v.about} maxLength={200} placeholder="For example, Read the first part only" onChange={(e) => set({ ...v, about: e.target.value })} /></label>
    <p className="xt-note">{tube ? 'Learners watch the video here, in the class.' : 'Learners open the page in a new tab. We tell them that it leaves ELT Suite. We don’t tell that page who your learners are.'}</p>
  </>;
}
export const linkLacks = (v: { url: string }) => (!v.url.trim() ? 'Paste the link first.' : !linkUrl(v.url) ? 'This link doesn’t work. Copy it again from the page. It starts with https://' : '');
export function LinkToClass(p: ToClass) {
  const [v, set] = useState({ url: '', title: '', about: '' }), { c } = p;
  return <Typed p={p} title="Web link" thing="link" lack={linkLacks(v)} give={(at) => giveLink({ ...v, title: v.title.trim() || hostOf(linkUrl(v.url)) }, { classId: c.id, className: c.name, ...at })}><LinkFields v={v} set={set} /></Typed>;
}

export function AskFields({ a, set, fixed }: { a: ReturnType<typeof newAsk>; set: (a: ReturnType<typeof newAsk>) => void; /** Somebody has answered, so the choices stay. */ fixed?: boolean }) {
  const choice = (i: number, t: string) => set({ ...a, options: a.options.map((o, k) => (k === i ? t : o)) });
  return <>
    <label className="field"><span>Question</span><input data-autofocus value={a.q} maxLength={200} placeholder="For example, Which topic shall we do next?" onChange={(e) => set({ ...a, q: e.target.value })} /></label>
    <fieldset className="field bs-choices"><legend>Choices</legend>
      {a.options.map((o, i) => <span key={i} className="bs-choice"><input aria-label={`Choice ${i + 1}`} value={o} maxLength={100} disabled={fixed} placeholder={`Choice ${i + 1}`} onChange={(e) => choice(i, e.target.value)} />
        {a.options.length > 2 && !fixed && <button type="button" className="icon-btn" aria-label={`Take out choice ${i + 1}`} data-tip="Take out" onClick={() => set({ ...a, options: a.options.filter((_, k) => k !== i) })}><UiIcon name="close" size={16} /></button>}</span>)}
      {a.options.length < MOST_CHOICES && !fixed && <button type="button" className="btn small-btn" onClick={() => set({ ...a, options: [...a.options, ''] })}><UiIcon name="plus" size={16} /> Add a choice</button>}
    </fieldset>
    <label className="switch-row"><span>Learners see the results after they answer<small>Only the numbers, never the names</small></span><input type="checkbox" className="switch" checked={a.show === 'after'} onChange={() => set({ ...a, show: a.show === 'after' ? 'never' : 'after' })} /></label>
  </>;
}
export function AskToClass(p: ToClass) {
  const [a, set] = useState(() => newAsk(newId())), { c } = p;
  return <Typed p={p} title="Quick question" thing="question" lack={askLacks(a)} give={(at) => giveAsk(a, { classId: c.id, className: c.name, ...at })}><AskFields a={a} set={set} /></Typed>;
}
