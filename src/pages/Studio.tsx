import { HelpMenu } from '../help/HelpMenu';
import { ScriptEditor } from '../media/ScriptEditor';
import { saveScript } from '../editor/MediaNode';
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { SuiteMark } from '../components/Wordmark';
import { SUITE_APPS } from '../components/AppGrid';
import { Loader } from '../components/Loader';
import { TaskEditor } from '../editor/TaskEditor';
import { InstrEditor } from '../editor/InstrEditor';
import { updateLibTask, type LibTask } from '../lib/libtasks';
import { findUses, loadManifest, loadTeacherManifest, replaceSound, soundUrl, useArchive, type ArchiveItem, type Manifest } from '../lib/archive';
import { bufferOf, decodeSound } from '../lib/sound';
import { SoundEditor, type SavedSound, type SoundSource } from '../media/SoundEditor';
import { openProject, parseProject } from '../media/trackStore';
import { ChainIcon } from './LibraryParts';
import { setFileFavicon } from '../components/FileIcon';

const RECORDINGS_COLOR = SUITE_APPS.find((a) => a.k === 'recordings')?.color ?? '#a8473a';

const VideoEditor = lazy(() => import('../video/VideoEditor').then(module => ({ default: module.VideoEditor })));

// The studios: full-screen editors that open in their own tab, with room to work.
// Task editor (a task in the resources library) and Sound editor (a sound in the library).

function StudioBar({ app, where, status, children }: { app: string; where: ReactNode; status?: ReactNode; children?: ReactNode }) {
  useEffect(() => {
    const old = document.title;
    document.title = `${app} · ELT Suite`;
    setFileFavicon(/sound|record/i.test(app) ? 'audio' : 'task');
    return () => void (document.title = old);
  }, [app]);
  return (
    <header className="studio-bar">
      <Link to="/recordings" className="studio-brand" aria-label={`ELT Suite ${app}: go to the start of Recordings`}>
        <SuiteMark app={app} color={RECORDINGS_COLOR} iconKey="recordings" />
      </Link>
      <span className="studio-where">{where}</span>
      <span style={{ flex: 1 }} />
      {status}
      {children}
      <HelpMenu />
      <button type="button" className="btn small-btn" onClick={() => (window.opener ? window.close() : (window.location.href = '/my-files'))}>
        Done
      </button>
    </header>
  );
}

export function TaskStudio() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const uid = user?.uid;
  const [task, setTask] = useState<LibTask | null | undefined>(undefined);
  const [draft, setDraft] = useState<{ title: string; instructions: string; instrDoc: JSONContent | null; content: JSONContent } | null>(null);
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'users', uid, 'libTasks', id),
      (s) => {
        if (!s.exists()) return setTask(null);
        const x = s.data() as Partial<LibTask>;
        setTask({ id: s.id, title: x.title ?? 'Task', instructions: x.instructions ?? '', instrDoc: x.instrDoc ?? null, content: x.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }, folder: x.folder ?? '', uses: x.uses ?? [], createdAt: x.createdAt ?? 0, updatedAt: x.updatedAt ?? 0 });
      },
      () => setTask(null),
    );
  }, [uid, id]);
  // The draft is taken once; after that, what you type is the truth here.
  useEffect(() => {
    if (task && !draft) setDraft({ title: task.title, instructions: task.instructions, instrDoc: task.instrDoc ?? null, content: task.content });
  }, [task, draft]);
  const pending = useRef<Record<string, unknown> | null>(null);
  const timer = useRef(0);
  const flush = async () => {
    window.clearTimeout(timer.current);
    const p = pending.current;
    if (!p || !uid) return;
    pending.current = null;
    try {
      await updateLibTask(uid, id, p);
      setStatus(pending.current ? 'saving' : 'saved');
    } catch {
      setStatus('error');
    }
  };
  const change = (p: Partial<NonNullable<typeof draft>>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    pending.current = { ...(pending.current ?? {}), ...p };
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 800);
  };
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (pending.current) void flush(), e.preventDefault();
    };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  });
  if (task === undefined || (task && !draft)) return <Loader label="Opening the task" />;
  if (task === null || !draft)
    return (
      <div className="studio">
        <StudioBar app="Task editor" where="Not found" />
        <p className="hint studio-missing">This task is no longer in your resources library.</p>
      </div>
    );
  return (
    <div className="studio">
      <StudioBar
        app="Task editor"
        where={
          <>
            My Files{task.folder ? ` › ${task.folder.split('/').join(' › ')}` : ''}
            {task.uses.length > 0 && (
              <span className="lib-link small">
                <ChainIcon /> In {task.uses.length} {task.uses.length === 1 ? 'lesson' : 'lessons'}: changes reach {task.uses.length === 1 ? 'it' : 'them all'}
              </span>
            )}
          </>
        }
        status={<span className={'lt-status ' + status}>{status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : 'Saved'}</span>}
      />
      <main className="studio-task">
        <div className="frame-inner studio-sheet">
          <div className="frame-head">
            <input className="task-title input" value={draft.title} placeholder="Task title" aria-label="Task title" onChange={(e) => change({ title: e.target.value })} />
            <InstrEditor classId={'user:' + uid} doc={draft.instrDoc} text={draft.instructions} onChange={(d, t) => change({ instrDoc: d, instructions: t })} />
          </div>
          <div className="frame-body">
            <TaskEditor content={draft.content} onChange={(c) => change({ content: c })} classId={'user:' + uid} />
          </div>
        </div>
      </main>
    </div>
  );
}

export function SoundStudio() {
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
  const finish = () => window.opener ? window.close() : (window.location.href = '/recordings');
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
  if (error || missing) return <div className="studio"><StudioBar app="Recordings" where="Recording unavailable" /><p className="hint studio-missing">{error || 'This recording is no longer available.'}</p></div>;
  if (done) return <div className="studio"><StudioBar app="Recordings" where="Saved" /><div className="studio-done"><strong>Saved</strong><span className="hint">The linked lessons have the updated recording and script.</span><button type="button" className="btn primary" onClick={finish}>Done</button></div></div>;
  if (manifest && (manifest.kind === 'link' || manifest.video)) return <div className="studio"><StudioBar app="Recordings" where={archived?.name || manifest.title || 'Script and timing'} /><ScriptEditor embedded classId={classId} mediaId={mediaId} manifest={manifest} title={archived?.name || manifest.title} onSave={saveLines} onClose={finish} /></div>;
  return <div className="studio studio-dark"><main className="studio-sound">{stemWarning&&<p className="hint" role="status">{stemWarning}</p>}{source && item && uid ? <SoundEditor
    source={source} classId={classId} folder={item.folder} backLabel="Close without saving" onBack={finish} onSaved={() => setDone(true)} onSaveScript={saveLines}
    replace={{ name: item.name, uses: () => findUses(item), run: (blob, meta, progress) => replaceSound(uid, item, blob, meta, progress) }}
  /> : <Loader label="Opening the recording" />}</main></div>;
}

export function SoundUploadStudio() {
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
  const finish = () => window.opener ? window.close() : (window.location.href = '/recordings');
  if (!classId) return <div className="studio"><StudioBar app="Recordings" where="Upload" /><p className="hint studio-missing">Open this from a lesson to add a recording.</p></div>;
  if (saved) return <div className="studio"><StudioBar app="Recordings" where="Saved" /><div className="studio-done"><strong>{videoFile ? 'Video saved' : 'Recording saved'}</strong><span className="hint">{added ? videoFile ? 'The video was added to your lesson.' : 'The recording and its script were added to your lesson.' : 'This file is in My Files. If the lesson tab has closed, add it from there.'}</span><button type="button" className="btn primary" onClick={finish}>Done</button></div></div>;
  if (videoFile) return <div className="sx-full" role="dialog" aria-label="Video editor"><Suspense fallback={<Loader label="Opening the video editor" />}><VideoEditor initialFile={videoFile} classId={classId} onBack={() => setVideoFile(null)} onSaved={result => onSaved(result, 'video')} /></Suspense></div>;
  if (source) return <div className="studio studio-dark"><main className="studio-sound"><SoundEditor source={source} classId={classId} onSaved={onSaved} onBack={() => setSource(null)} backLabel="Choose another file" /></main></div>;
  return <div className="studio"><StudioBar app="Recordings" where="Upload to lesson" /><main className="studio-upload"><h1>Upload sound or video</h1><p>Choose a file. It will open here for editing while your lesson stays open in its tab. For recordings with speech, we’ll draft an editable script.</p><label className="studio-upload-pick btn primary">Choose a file<input type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg" hidden onChange={event => { void openFile(event.target.files?.[0]); event.target.value = ''; }} /></label><p className="hint">Sound: MP3, M4A, WAV or OGG, up to 20 minutes · Video: up to 100 MB</p>{busy && <p role="status">Opening the recording…</p>}{error && <p role="alert">{error}</p>}</main></div>;
}
