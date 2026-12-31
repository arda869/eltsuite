import { ProblemButton } from '../components/ProblemWindow';
import { usePhone } from '../lib/useMedia';
import { PhoneMediaBar } from '../media/phone/ListenView';
import { handedOver } from '../media/make/maker';
import { stillGoing } from '../media/away';
import { ScriptEditor } from '../media/ScriptEditor';
import { saveScript } from '../editor/MediaNode';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { From } from '../lib/openFile';
import { useAuth } from '../lib/auth';
import { Loader } from '../components/Loader';
import { changedSince, loadManifest, lessonTracks, loadTeacherManifest, replaceSound, soundUrl, useArchive, usesOf, whenTracksCome, type ArchiveItem, type Manifest } from '../lib/archive';
import { bufferOf, decodeSound } from '../lib/sound';
import { SoundEditor, type SavedSound, type SoundSource } from '../media/SoundEditor';
import { EditorBarYours, EditorMark, useMediaPlace } from '../media/EditorBar';
import { showToast } from '../components/Window';
import { openProject, parseProject } from '../media/trackStore';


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
function StudioBar({ title, kind = 'audio', classId = '', done = true }: { title: ReactNode; kind?: 'audio' | 'video'; classId?: string; done?: boolean }) {
  const { from, finish } = useFinish();
  const place = useMediaPlace(classId), phone = usePhone();
  if (phone) return <PhoneMediaBar title={typeof title === 'string' ? title : 'Recording'} label={from?.label ?? 'Media Editor'} onBack={finish} />;
  return (
    <header className="studio-bar">
      <EditorMark kind={kind} where={place} back={{ to: from?.to ?? '/media', state: from?.state, label: `Back to ${from?.label ?? 'Media Editor'}` }}><b className="ed-title">{title}</b></EditorMark>
      <span style={{ flex: 1 }} />
      {done && <button type="button" className="btn studio-bar-done" onClick={finish}>
        Done
      </button>}
      <EditorBarYours />
    </header>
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
  const [coming, setComing] = useState(false), [asOne, setAsOne] = useState(false), [looked, look] = useState(0);
  const opened = useRef('');
  const { from, finish } = useFinish();
  useEffect(() => {
    if (!classId || !mediaId || opened.current === classId + '/' + mediaId) return;
    opened.current = classId + '/' + mediaId;
    let active = true, stopLooking = () => {};
    (async () => {
      try {
        await stillGoing(mediaId); // closed a moment ago: its tracks are still on their way
        const m = await loadTeacherManifest(classId, mediaId);
        if (!m) throw Error('missing');
        if (!active) return;
        // Its tracks are still coming from the browser it was made in: never opened as one track, unless the teacher says so.
        if (m.tracksComing && !m.project && !asOne) {
          setComing(true);
          opened.current = '';
          stopLooking = whenTracksCome(classId, mediaId, () => { setComing(false); look((n) => n + 1); });
          if (uid) void import('../media/goOn').then((g) => g.goOnKeeping(uid)).catch(() => {}); // it may have been this one
          return;
        }
        setManifest(m);
        if (m.kind === 'link' || m.video) return;
        // Saved with its tracks: open each track again, not the mix.
        let mixOnly = !!m.tracksComing && !m.project;
        if (mixOnly) setStemWarning('The recording is open as one track. What you change is kept as a new recording, and the first recording stays as it is.');
        const saved = parseProject(m.project ?? (m.aiGenerated ? await lessonTracks(classId, mediaId, m) : undefined));
        if (saved) {
          try {
            const opened = await openProject(saved);
            const firstId = Object.keys(opened.sources)[0];
            if (active && firstId) { setSource({ buffer: bufferOf(opened.sources[firstId], opened.rate), name: archived?.name || m.title || 'Recording', timedScript: m.script ?? archived?.script ?? [], opened, way: m.way, aiMade: m.aiGenerated }); return; }
          } catch { if (active) setStemWarning('Some of the separate tracks are unavailable, so the mixed recording is open instead. What you change is kept as a new recording, and the original stays as it is.'); mixOnly = true; }
        }
        const url = await soundUrl(classId, mediaId, m);
        const response = await fetch(url);
        if (!response.ok) throw Error('unavailable');
        const buffer = await decodeSound(await response.blob());
        let stems: {vocals:AudioBuffer;instrumental:AudioBuffer}|undefined;
        if(m.stems){try{
          const read=async(id:string)=>{const manifest=await loadManifest(classId,id);if(!manifest)throw Error('missing stem');const response=await fetch(await soundUrl(classId,id,manifest));if(!response.ok)throw Error('unavailable stem');return decodeSound(await response.blob());};
          const [vocals,instrumental]=await Promise.all([read(m.stems.vocals),read(m.stems.instrumental)]);stems={vocals,instrumental};
        }catch{if(active)setStemWarning('We couldn’t load a separate song track, so we’ve opened the original recording. You can still use it.');}} 
        if (active) setSource({ buffer:stems?.vocals||buffer, name: archived?.name || m.title || 'Recording', timedScript: m.script ?? archived?.script ?? [], way: m.way, aiMade: m.aiGenerated && !m.stems, mixOnly,...(stems?{songStems:true,songVocalsMuted:!!m.stems?.vocalsOff,extra:[{name:'Sing-along backing',buffer:stems.instrumental,at:0}]}:{}) });
      } catch (e) { if (active) setError((e as Error).message === 'missing' ? 'gone' : 'failed'); }
    })();
    return () => { active = false; opened.current = ''; stopLooking(); };
  }, [classId, mediaId, uid, asOne, looked]);
  // Include the lesson copy even when a legacy resource omitted it from its copy map.
  const item: ArchiveItem | null = manifest ? archived ? { ...archived, copies: { ...archived.copies, ...(archived.home?.classId !== classId ? { [classId]: mediaId } : {}) } } : {
    id: '', kind: 'audio', name: manifest.title || 'Recording', folder: '', tags: [], size: 0, createdAt: 0, home: { classId, mediaId },
  } : null;
  const missing = !!items && (!classId || !mediaId);
  const saveLines = (lines: import('../lib/archive').ScriptLine[]) => saveScript(uid, classId, mediaId, archived?.id || '', lines);
  if (error || missing) return <div className="studio"><StudioBar title="Recording" classId={classId} done={false} /><main className="dp-msg">{error === 'failed'
    ? <><h1>We couldn’t open this recording</h1><p>Check your connection and try again.</p></>
    : <><h1>We couldn’t find this recording</h1><p>It may have been deleted, or it isn’t shared with you.</p></>}<Link className="btn primary" to="/media">Open Media Editor</Link><ProblemButton /></main></div>;
  if (coming && !manifest) return <div className="studio"><StudioBar title={archived?.name || 'Recording'} classId={classId} done={false} /><main className="dp-msg"><h1>The tracks of this recording are still arriving</h1>
    <p>The tracks are coming from the browser the recording was made in. The recording opens here by itself when every track has arrived.</p>
    <p>If you don’t want to wait, open the recording as one track. What you change is then kept as a new recording, and the first recording stays as it is.</p>
    <button type="button" className="btn" onClick={() => { setComing(false); setAsOne(true); }}>Open as one track</button></main></div>;
  if (manifest && (manifest.kind === 'link' || manifest.video)) return <div className="studio"><StudioBar title={archived?.name || manifest.title || 'Script and timing'} kind={manifest.video ? 'video' : 'audio'} classId={classId} /><ScriptEditor embedded classId={classId} mediaId={mediaId} manifest={manifest} title={archived?.name || manifest.title} onSave={saveLines} onClose={finish} /></div>;
  return <div className="studio"><main className="studio-sound">{stemWarning&&<p className="hint" role="status">{stemWarning}</p>}{source && item && uid ? <SoundEditor
    source={source} classId={classId} rec={mediaId} folder={item.folder} backLabel={`Back to ${from?.label ?? 'Media Editor'}`} onBack={finish} onSaved={(s, __, going) => { showToast(s.mediaId ? `“${s.title}” is in My Files.` : `“${s.title}” is up to date.`); if (!going) finish(); }} onSaveScript={saveLines}
    replace={source.mixOnly && item.id ? undefined : { name: item.name, ...(item.id ? { file: { archiveId: item.id, v: manifest!.v ?? 0 } } : {}), uses: () => usesOf(uid, item), changed: () => changedSince(classId, mediaId, manifest!), run: (blob, meta, progress) => replaceSound(uid, item, blob, meta, progress) }}
  /> : <Loader label="Opening the recording" />}</main></div>;
}

// A new recording: a blank one that is kept in My Files.
// One made with AI and opened here comes with its tracks (make/maker.ts).
// New… opens another one: each has an editor of its own.
export function SoundUploadStudio() {
  return <NewRecording key={useLocation().key} />;
}
function NewRecording() {
  const { user } = useAuth();
  const { from, finish } = useFinish();
  const handed = (useLocation().state as { handed?: string } | null)?.handed;
  const [source] = useState<SoundSource>(() => (handedOver(handed) ?? { blank: true, recorded: true, name: 'Recording', buffer: new AudioBuffer({ length: 1, sampleRate: 48000 }) }));
  if (!user) return <Loader label="Opening the Recording editor" />;
  const onSaved = (s: SavedSound, _leaving?: boolean, going?: boolean) => { showToast(`“${s.title}” is in My Files.`); if (!going) finish(); };
  return <div className="studio"><main className="studio-sound"><SoundEditor source={source} classId={'user:' + user.uid} backLabel={`Back to ${from?.label ?? 'Media Editor'}`} onBack={finish} onSaved={onSaved} /></main></div>;
}

