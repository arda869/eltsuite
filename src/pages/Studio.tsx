import { ScriptEditor } from '../media/ScriptEditor';
import { saveScript } from '../editor/MediaNode';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { From } from '../lib/openFile';
import { useAuth } from '../lib/auth';
import { Loader } from '../components/Loader';
import { findUses, loadManifest, loadTeacherManifest, replaceSound, soundUrl, useArchive, type ArchiveItem, type Manifest } from '../lib/archive';
import { bufferOf, decodeSound } from '../lib/sound';
import { SoundEditor, type SavedSound, type SoundSource } from '../media/SoundEditor';
import { EditorBarYours, EditorMark, useMediaPlace } from '../media/EditorBar';
import { showToast } from '../components/Window';
import { openProject, parseProject } from '../media/trackStore';

const VideoEditor = lazy(() => import('../video/VideoEditor').then(module => ({ default: module.VideoEditor })));

// The studios: full-screen editors that open in their own tab, with room to work.
// Task editor (a task in the resources library) and Sound editor (a sound in the library).

// Where a studio goes when it closes: back to the place the recording was opened from. A lesson opens it in
// a tab of its own, which closes. Otherwise, Media Editor's list.
function useFinish() {
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: From } | null)?.from;
  return { from, finish: () => (from ? navigate(from.to, { state: from.state }) : window.opener ? window.close() : navigate('/media')) };
}

// The bar of the pages around an editor (choosing a file, saved, unavailable): the same top left.
function StudioBar({ title, kind = 'audio', classId = '' }: { title: ReactNode; kind?: 'audio' | 'video'; classId?: string }) {
  const { from, finish } = useFinish();
  const place = useMediaPlace(classId);
  return (
    <header className="studio-bar">
      <EditorMark kind={kind} where={place} back={{ to: from?.to ?? '/media', state: from?.state, label: `Back to ${from?.label ?? 'Media Editor'}` }}><b className="ed-title">{title}</b></EditorMark>
      <span style={{ flex: 1 }} />
      <button type="button" className="btn studio-bar-done" onClick={finish}>
        Done
      </button>
      <EditorBarYours />
    </header>
  );
}

// Standalone tasks are retired: every task lives in a lesson. An old link to one lands here.
export function TaskStudio() {
  return (
    <div className="shell">
      <main className="dp-msg">
        <h1>Tasks now live in lessons</h1>
        <p>Tasks are no longer kept on their own. Make a lesson in My Files or Classes and add your tasks there.</p>
        <Link className="btn primary" to="/my-files">Open My Files</Link>
      </main>
    </div>
  );
}

// Each recording opens an editor of its own, also when one leads to another (a slower version).
export function SoundStudio() {
  const { id = '' } = useParams();
  const [query] = useSearchParams();
  return <SavedRecording key={query.get('media') || id} />;
}

function SavedRecording() {
  const { id = '' } = useParams();
  const [query] = useSearchParams();
  const { user } = useAuth();
  const uid = user?.uid;
  const items = useArchive(uid);
  const archived = items?.find(i => i.id === id);
  const classId = query.get('class') || archived?.home?.classId || '';
  const mediaId = query.get('media') || archived?.home?.mediaId || '';
  const [source, setSource] = useState<SoundSource | null>(null);
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [stemWarning,setStemWarning]=useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const opened = useRef('');
  const { from, finish } = useFinish();
  useEffect(() => {
    if (!classId || !mediaId || opened.current === classId + '/' + mediaId) return;
    opened.current = classId + '/' + mediaId;
    let active = true;
    (async () => {
      try {
        const m = await loadTeacherManifest(classId, mediaId);
        if (!m) throw Error('missing');
        if (!active) return;
        setManifest(m);
        if (m.kind === 'link' || m.video) return;
        // Saved with its tracks: open each track again, not the mix.
        const saved = parseProject(m.project);
        if (saved) {
          try {
            const opened = await openProject(saved);
            const firstId = Object.keys(opened.sources)[0];
            if (active && firstId) { setSource({ buffer: bufferOf(opened.sources[firstId], opened.rate), name: archived?.name || m.title || 'Recording', timedScript: m.script ?? archived?.script ?? [], opened }); return; }
          } catch { if (active) setStemWarning('Some of the separate tracks are unavailable, so the mixed recording is open instead. It can still be edited and saved.'); }
        }
        const url = await soundUrl(classId, mediaId, m);
        const response = await fetch(url);
        if (!response.ok) throw Error('unavailable');
        const buffer = await decodeSound(await response.blob());
        let stems: {vocals:AudioBuffer;instrumental:AudioBuffer}|undefined;
        if(m.stems){try{
          const read=async(id:string)=>{const manifest=await loadManifest(classId,id);if(!manifest)throw Error('missing stem');const response=await fetch(await soundUrl(classId,id,manifest));if(!response.ok)throw Error('unavailable stem');return decodeSound(await response.blob());};
          const [vocals,instrumental]=await Promise.all([read(m.stems.vocals),read(m.stems.instrumental)]);stems={vocals,instrumental};
        }catch{if(active)setStemWarning('A separate song track is unavailable. The original recording is open and can still be used.');}} 
        if (active) setSource({ buffer:stems?.vocals||buffer, name: archived?.name || m.title || 'Recording', timedScript: m.script ?? archived?.script ?? [],...(stems?{songStems:true,songVocalsMuted:!!m.stems?.vocalsOff,extra:[{name:'Sing-along backing',buffer:stems.instrumental,at:0}]}:{}) });
      } catch { if (active) setError('We couldn’t open this recording. Check that you have access to its lesson and try again.'); }
    })();
    return () => { active = false; opened.current = ''; };
  }, [classId, mediaId]);
  // Include the lesson copy even when a legacy resource omitted it from its copy map.
  const item: ArchiveItem | null = manifest ? archived ? { ...archived, copies: { ...archived.copies, ...(archived.home?.classId !== classId ? { [classId]: mediaId } : {}) } } : {
    id: '', kind: 'audio', name: manifest.title || 'Recording', folder: '', tags: [], size: 0, createdAt: 0, home: { classId, mediaId },
  } : null;
  const missing = !!items && (!classId || !mediaId);
  const saveLines = (lines: import('../lib/archive').ScriptLine[]) => saveScript(uid, classId, mediaId, archived?.id || '', lines);
  if (error || missing) return <div className="studio"><StudioBar title="Recording unavailable" classId={classId} /><p className="hint studio-missing">{error || 'This recording is no longer available.'}</p></div>;
  if (done) return <div className="studio"><StudioBar title={archived?.name || manifest?.title || 'Recording'} classId={classId} /><div className="studio-done"><strong>Saved</strong><span className="hint">The linked lessons have the updated recording and script.</span><button type="button" className="btn primary" onClick={finish}>Done</button></div></div>;
  if (manifest && (manifest.kind === 'link' || manifest.video)) return <div className="studio"><StudioBar title={archived?.name || manifest.title || 'Script and timing'} kind={manifest.video ? 'video' : 'audio'} classId={classId} /><ScriptEditor embedded classId={classId} mediaId={mediaId} manifest={manifest} title={archived?.name || manifest.title} onSave={saveLines} onClose={finish} /></div>;
  return <div className="studio studio-dark"><main className="studio-sound">{stemWarning&&<p className="hint" role="status">{stemWarning}</p>}{source && item && uid ? <SoundEditor
    source={source} classId={classId} rec={mediaId} folder={item.folder} backLabel={`Back to ${from?.label ?? 'Media Editor'}`} onBack={finish} onSaved={(_, leaving) => (leaving ? finish() : setDone(true))} onSaveScript={saveLines}
    replace={{ name: item.name, uses: () => findUses(item), run: (blob, meta, progress) => replaceSound(uid, item, blob, meta, progress) }}
  /> : <Loader label="Opening the recording" />}</main></div>;
}

// A new recording. On its own it is a blank recording that saves to My Files; opened from a lesson
// (?class=…&target=…) it is the page to choose a file for that lesson.
export function SoundUploadStudio() {
  const [query] = useSearchParams();
  return query.get('class') ? <LessonUpload /> : <NewRecording />;
}

// ?start=speech or ?start=song opens Make speech or Make song at once, over the blank recording.
function NewRecording() {
  const [query] = useSearchParams();
  const start = query.get('start');
  const { user } = useAuth();
  const { from, finish } = useFinish();
  const [source] = useState<SoundSource>(() => ({ blank: true, recorded: true, name: 'Recording', buffer: new AudioBuffer({ length: 1, sampleRate: 48000 }) }));
  if (!user) return <Loader label="Opening the Recording editor" />;
  const onSaved = (s: SavedSound) => { showToast(`“${s.title}” is in My Files.`); finish(); };
  return <div className="studio studio-dark"><main className="studio-sound"><SoundEditor source={source} classId={'user:' + user.uid} backLabel={`Back to ${from?.label ?? 'Media Editor'}`} start={start === 'speech' || start === 'song' ? start : undefined} onBack={finish} onSaved={onSaved} /></main></div>;
}

function LessonUpload() {
  const [query] = useSearchParams();
  const classId = query.get('class') || '';
  const target = query.get('target') || '';
  const [source, setSource] = useState<SoundSource | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [added, setAdded] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (!target) return;
    const connection = new BroadcastChannel('elt-recording-upload');
    channel.current = connection;
    connection.onmessage = (event: MessageEvent) => {
      if (event.data?.type === 'added' && event.data.target === target) setAdded(true);
    };
    return () => { connection.close(); channel.current = null; };
  }, [target]);
  const openFile = async (file?: File) => {
    if (!file) return;
    setError('');
    if (file.type.startsWith('video/')) { setVideoFile(file); return; }
    setBusy(true);
    try {
      const buffer = await decodeSound(file);
      if (buffer.duration > 20 * 60) throw Error('Recordings can be up to 20 minutes. Trim this file first or use a link.');
      setSource({ buffer, name: file.name.replace(/\.[a-z0-9]+$/i, '') || 'Recording', file });
    } catch (cause) {
      setError(cause instanceof Error && cause.message.startsWith('Recordings can') ? cause.message : 'We couldn’t open that sound. Try an MP3, M4A, WAV or OGG file.');
    } finally { setBusy(false); }
  };
  const onSaved = (result: Pick<SavedSound, 'mediaId' | 'archiveId' | 'title'>, kind: 'audio' | 'video' = 'audio') => {
    setSaved(true);
    if (target) channel.current?.postMessage({ type: 'saved', target, classId, kind, mediaId: result.mediaId, archiveId: result.archiveId, title: result.title });
  };
  const { finish } = useFinish();
  if (saved) return <div className="studio"><StudioBar title={videoFile ? 'Video saved' : 'Recording saved'} kind={videoFile ? 'video' : 'audio'} classId={classId} /><div className="studio-done"><strong>{videoFile ? 'Video saved' : 'Recording saved'}</strong><span className="hint">{added ? videoFile ? 'The video was added to your lesson.' : 'The recording and its script were added to your lesson.' : 'This file is in My Files. If the lesson tab has closed, add it from there.'}</span><button type="button" className="btn primary" onClick={finish}>Done</button></div></div>;
  if (videoFile) return <div className="sx-full" role="dialog" aria-modal="true" aria-label="Media Editor: video"><Suspense fallback={<Loader label="Opening your video" />}><VideoEditor initialFile={videoFile} classId={classId} onBack={() => setVideoFile(null)} onSaved={result => onSaved(result, 'video')} /></Suspense></div>;
  if (source) return <div className="studio studio-dark"><main className="studio-sound"><SoundEditor source={source} classId={classId} onOpenVideo={(f) => { setSource(null); setVideoFile(f); }} onSaved={(r) => onSaved(r)} onBack={() => setSource(null)} backLabel="Choose another file" /></main></div>;
  return <div className="studio"><StudioBar title="Upload sound or video" classId={classId} /><main className="studio-upload"><h1>Upload sound or video</h1><p>Choose a file. A sound opens in the Recording editor and a video in the Video editor, both in Media Editor, while your lesson stays open in its tab. For recordings with speech, we’ll draft an editable script.</p><label className="studio-upload-pick btn primary">Choose a file<input type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg" hidden onChange={event => { void openFile(event.target.files?.[0]); event.target.value = ''; }} /></label><p className="hint">Sound: MP3, M4A, WAV or OGG, up to 20 minutes · Video: up to 100 MB</p>{busy && <p role="status">Opening the recording…</p>}{error && <p role="alert">{error}</p>}</main></div>;
}
