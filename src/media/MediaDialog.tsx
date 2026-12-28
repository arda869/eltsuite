import { useReturnFocus } from './returnFocus';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { archiveAdd, mediaIn, resourceFolderForClass, saveLink, youTubeId, type ArchiveItem, type ScriptLine } from '../lib/archive';
import { useAuth } from '../lib/auth';
import { tell } from '../lib/ask';
import { decodeSound } from '../lib/sound';
import { ArchivePicker } from '../editor/PictureDialog';
import { UiIcon } from '../components/UiIcon';
import { AddWindow } from '../components/AddWindow';
import type { SoundSource } from './SoundEditor';
import type { MakeKind } from './make/maker';
import { isVideoUrl } from './Player';
import { later } from '../components/later';
const SoundEditor = later(() => import('./SoundEditor').then((m) => m.SoundEditor), true);

const VideoEditor = lazy(() => import('../video/VideoEditor').then(m => ({ default: m.VideoEditor })));

// Adding a sound or video: record it here, upload a sound file, use one from the resources library,
// or link to YouTube or a file on the web.

// record and video open their editor straight away; the others are pages of the window.
export type MediaTab = 'record' | 'video' | 'upload' | 'archive' | 'link' | MakeKind;
export type Picked = { mediaId: string; archiveId: string; kind: 'audio' | 'video'; title: string };
const MAX_MIN = 20;

export function MediaDialog({ classId, tab: start = 'record', onPick, onClose, folder = '', noArchive, file: dropped, onPictures, into = 'task', source: given, onMake }: { /** A recording that was made elsewhere, open in the editor. */ source?: SoundSource; /** Offers Make a listening and Make a song. */ onMake?: (kind: MakeKind) => void; classId: string; /** Where it goes, in words. */ into?: 'task' | 'lesson' | 'page' | 'message'; tab?: MediaTab; onPick: (p: Picked) => void; onClose: () => void; folder?: string; noArchive?: boolean; file?: File; onPictures?: (files: File[]) => void }) {
  const { user } = useAuth();
  useReturnFocus();
  const [tab, setTab] = useState<MediaTab>(start);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [source, setSource] = useState<SoundSource | null>(given ?? null);
  const [busy, setBusy] = useState('');
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  // In the resources library one window adds everything: pictures go straight in, a sound opens the editor.
  const take2 = (list: FileList | File[]) => {
    const files = Array.from(list);
    // Pictures, or several files at once: My Files keeps them all.
    if (onPictures && (files.length > 1 || files[0]?.type.startsWith('image/'))) {
      onPictures(files);
      return onClose();
    }
    const snd = files.find((f) => !f.type.startsWith('image/'));
    if (snd) void open(snd);
    if (files.length > 1) void tell(`This takes one file at a time, so only “${(snd ?? files[0]).name}” was opened.`);
  };
  const open = async (f: File) => {
    if (f.type.startsWith('video/')) { setVideoFile(f); return; }
    setBusy('Opening the recording…');
    try {
      const buffer = await decodeSound(f);
      if (buffer.duration > MAX_MIN * 60) return setBusy(`That’s ${Math.round(buffer.duration / 60)} minutes long. Sounds can be up to ${MAX_MIN} minutes, so trim it first or use a link.`);
      setBusy('');
      setSource({ buffer, name: f.name.replace(/\.[a-z0-9]+$/i, '') || 'Recording', file: f });
    } catch {
      setBusy('We couldn’t open that file as a sound. Try an MP3, M4A or WAV file.');
    }
  };
  // Recording opens the editor straight away, ready to record.
  const blank = (): SoundSource => ({ blank: true, recorded: true, name: 'Recording', buffer: new AudioBuffer({ length: 1, sampleRate: 48000 }) });
  const startedBlank = useRef(false);
  useEffect(() => {
    if (start === 'record' && !dropped && !given) (startedBlank.current = true), setSource(blank());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (dropped) void open(dropped);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dropped]);
  const fromArchive = async ([it]: ArchiveItem[]) => {
    if (!user || !it) return;
    setBusy('Adding…');
    try {
      const mediaId = await mediaIn(user.uid, it, classId);
      onPick({ mediaId, archiveId: it.id, kind: it.kind === 'video' ? 'video' : 'audio', title: it.name });
    } catch {
      setBusy('We couldn’t add that. Try again.');
    }
  };
  const addLink = async () => {
    const u = url.trim();
    if (!user || !/^https:\/\/\S+$/.test(u)) return;
    setBusy('Adding…');
    const video = isVideoUrl(u);
    const name = title.trim() || (youTubeId(u) ? 'YouTube video' : decodeURIComponent(u.split('/').pop()?.split('?')[0] ?? '') || 'Link');
    try {
      const mediaId = await saveLink(classId, u, { title: name, video });
      const archiveId = await archiveAdd(user.uid, { kind: video ? 'video' : 'audio', name, folder:await resourceFolderForClass(user.uid,classId,folder), tags: [], size: 0, link: u, home: { classId, mediaId }, script: [] as ScriptLine[] });
      onPick({ mediaId, archiveId, kind: video ? 'video' : 'audio', title: name });
    } catch {
      setBusy('We couldn’t add that link. Check it and try again.');
    }
  };

  const makes: { k: MediaTab; label: string; icon: string; about: string; act: () => void }[] = onMake ? [
    { k: 'listening', label: 'Make a listening', icon: 'announce', about: 'AI writes a script and reads it aloud.', act: () => { onClose(); onMake('listening'); } },
    { k: 'song', label: 'Make a song', icon: 'music', about: 'AI writes lyrics and sings them.', act: () => { onClose(); onMake('song'); } },
  ] : [];
  const TABS: { k: MediaTab; label: string; icon: string; about: string }[] = onPictures ? [
    { k: 'upload', label: 'Upload', icon: 'upload', about: 'Pictures, sounds or videos from your computer or phone.' },
    ...makes,
    { k: 'record', label: 'Record', icon: 'mic', about: 'Record your voice here and tidy it up.' },
  ] : [
    { k: 'archive', label: 'My Files', icon: 'folder', about: 'Recordings and videos you have used before. Opens where you were last time.' },
    { k: 'upload', label: 'Upload', icon: 'upload', about: 'A sound or a video from your computer or phone.' },
    ...makes,
    { k: 'record', label: 'Record', icon: 'mic', about: 'Record your voice here and tidy it up.' },
    { k: 'link', label: 'YouTube or link', icon: 'link', about: 'Nothing is uploaded, so links take no space.' },
  ];
  if (videoFile || start === 'video') return createPortal(<div className="sx-full" role="dialog" aria-modal="true" aria-label="Media Editor: video"><Suspense fallback={<div role="status">Opening your video…</div>}><VideoEditor initialFile={videoFile ?? undefined} classId={classId} onBack={onClose} onSaved={s => onPick({ ...s, kind: 'video' })} /></Suspense></div>, document.body);
  if (source)
    return createPortal(
      <div className="sx-full" role="dialog" aria-modal="true" aria-label="Recording editor" onKeyDown={(e) => e.stopPropagation()}>
        <SoundEditor
          source={source}
          classId={classId}
          folder={folder}
          backLabel={noArchive ? 'Back to My Files' : 'Back without adding it'}
          add={noArchive ? undefined : `Add to the ${into}`}
          /* Opened straight on this sound: leaving it goes back to where the teacher was, not to a window they never opened. */
          onBack={() => (source === given || (source.blank && startedBlank.current) || (dropped && source.file === dropped) ? onClose() : setSource(null))}
          onSaved={(s) => onPick({ mediaId: s.mediaId, archiveId: s.archiveId, kind: 'audio', title: s.title })}
        />
      </div>,
      document.body,
    );
  const sources = TABS.filter((t) => !(noArchive && t.k === 'archive'));
  return (
    <AddWindow
      title={onPictures ? 'Add media' : 'Add a recording or video'}
      sources={sources}
      source={tab}
      onSource={(k) => (k === 'record' ? setSource(blank()) : (setTab(k), setBusy('')))}
      onClose={onClose}
      status={busy}
      onDropFiles={(f) => take2(f)}
      wide={!noArchive}
    >
      {tab === 'upload' || tab === 'record' ? (
        <>
          <div
            className={'pic-drop' + (over ? ' over' : '')}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(false);
              if (e.dataTransfer.files.length) take2(e.dataTransfer.files);
            }}
            onClick={() => file.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), file.current?.click())}
            role="button"
            tabIndex={0}
          >
            <UiIcon name="upload" size={26} />
            <strong>{onPictures ? 'Choose pictures, sound or video' : 'Choose a sound or video file'}</strong>
            <span className="hint">{onPictures ? `Pictures (JPG, PNG) go straight in. Sounds (MP3, M4A, WAV, up to ${MAX_MIN} minutes) open in the editor to trim and clean up.` : `or drop it here. A sound of up to ${MAX_MIN} minutes, or a video of up to 100 MB. You can trim it before it goes in.`}</span>
            <input ref={file} type="file" accept={onPictures ? 'image/*,audio/*,video/*' : 'audio/*,video/*'} multiple={!!onPictures} hidden onChange={(e) => (e.target.files && take2(e.target.files), (e.target.value = ''))} />
          </div>
        </>
      ) : tab === 'archive' ? (
        <ArchivePicker uid={user?.uid} kind="sound" onPick={fromArchive} busy={!!busy} onUpload={() => setTab('upload')} />
      ) : (
        <>
          <label className="field">
            <span>Address</span>
            <input value={url} autoFocus placeholder="https://www.youtube.com/watch?v=…  or a link to an MP3 or MP4 file" onChange={(e) => setUrl(e.target.value)} />
          </label>
          {youTubeId(url) && <img className="md-yt" src={`https://img.youtube.com/vi/${youTubeId(url)}/mqdefault.jpg`} alt="" />}
          <label className="field">
            <span>Name</span>
            <input value={title} placeholder="For example: Unit 4 video" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <span className="hint">You can add a karaoke script after adding it.</span>
          <span className="pe-actions">
            <span style={{ flex: 1 }} />
            <button type="button" className="btn primary" disabled={!/^https:\/\/\S+$/.test(url.trim()) || !!busy} onClick={addLink}>
              Add
            </button>
          </span>
        </>
      )}
    </AddWindow>
  );
}
