import { onPhone } from '../lib/useMedia';
import { SheetRow } from '../components/phone/PhoneSheet';
import { insideCommunicativeActivity } from '../communicative/pictureContext';
import { copyPrivateActivityPicture } from '../communicative/privatePictures';
import { MakePicture } from './MakePicture';
import { isProxyTab } from '../lib/proxy';
import { PictureSearch } from './PictureSearch';
import { webPictures } from '../lib/webPictures';
import { useStockOn } from '../lib/stock';
import { type Editor } from '@tiptap/react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PIC_QUALITY, type PicQuality } from '../lib/picturePrepare';
import { uploadActivityPicture, uploadPicture } from '../lib/uploadPicture';
import { useAuth } from '../lib/auth';
import { mediaIn, type ArchiveItem } from '../lib/archive';
import { imageToData } from '../lib/flash';
import { audioUrl as mediaUrl } from '../lib/media';
import { UiIcon } from '../components/UiIcon';
import { AddWindow } from '../components/AddWindow';
import { FileBrowser } from '../components/FileBrowser';
import { insertPictures, addPictureFiles, PIC_MARKS, PIC_SIZES, type PicSize, type PicMark } from './Picture';

// "Image" from + Add or /: upload pictures, choose them from the resources library, or use a web address.
const segOf = <K extends string>(list: { k: K; label: string }[], cur: K, set: (k: K) => void, aria: string) => (
  <span className="seg small-seg" role="radiogroup" aria-label={aria}>
    {list.map((o) => (
      <button key={o.k || 'none'} type="button" role="radio" aria-checked={cur === o.k} className={cur === o.k ? 'on' : ''} onClick={() => set(o.k)}>
        {o.label}
      </button>
    ))}
  </span>
);
const savedQuality = (): PicQuality => {
  try {
    const q = localStorage.getItem('ll.picQuality');
    return q === 'high' || q === 'small' ? q : 'standard';
  } catch {
    return 'standard';
  }
};

// pick: the window for one card's picture (src/communicative/CardEditor.tsx). The picture goes to
// onPick in place of the task, kept private to the activity, and the card's own options (where the
// picture goes) take the place of size and label.
// find: words to look for first, so the window opens on Find a picture with them typed in.
// `open`: an ordinary picture of the lesson, kept with its others, for a photo learners simply see.
export type PicturePick = { title: string; find?: string; options: ReactNode; /** A picture of the task itself (not a card's): kept with the class, like any other. */ task?: boolean; open?: boolean; onPick: (src: string, about: { alt: string; credit: string }) => void };
export function PictureDialog({ editor, classId, onClose, pick }: { editor?: Editor; classId: string; onClose: () => void; pick?: PicturePick }) {
  const { user, profile } = useAuth();
  // Learners can add pictures to a document they may edit, but AI is for teachers.
  const canMake = profile?.role === 'teacher' && !isProxyTab();
  const [tab, setTab] = useState<'new' | 'archive' | 'web' | 'ai'>(pick?.find ? 'web' : onPhone() ? 'new' : 'archive');
  // Stock libraries are searched only when one has a key and the teacher's organisation allows it.
  const stockOn = useStockOn(canMake);
  const web = useMemo(() => webPictures(stockOn), [stockOn]);
  const [alt, setAlt] = useState('');
  const [size, setSize] = useState<PicSize>('m');
  const [quality, setQualityState] = useState<PicQuality>(savedQuality);
  const setQuality = (q: PicQuality) => {
    setQualityState(q);
    try {
      localStorage.setItem('ll.picQuality', q);
    } catch {
      /* fine */
    }
  };
  const [mark, setMark] = useState<PicMark>(() => {
    let m: PicMark = '';
    editor?.state.doc.descendants((n) => {
      if (n.type.name === 'picture') m = (n.attrs.mark as PicMark) ?? '';
    });
    return m;
  });
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null), camera = useRef<HTMLInputElement>(null);
  const inActivity = () => (!!pick && !pick.task && !pick.open) || (!!editor && insideCommunicativeActivity(editor));
  const place = (srcs: string[], opts: Parameters<typeof insertPictures>[2]) => {
    if (pick) { if (srcs[0]) pick.onPick(srcs[0], { alt: opts?.alt ?? '', credit: opts?.credits?.[0] ?? opts?.credit ?? '' }); }
    else if (editor) insertPictures(editor, srcs, opts);
  };
  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    if (!pick && editor) { onClose(); addPictureFiles(editor, classId, list, { quality, size, mark, alt, caption: alt }); return; }
    setBusy(list.length > 1 ? `Uploading ${list.length} pictures…` : 'Uploading…');
    try {
      const srcs: string[] = [];
      // In a class the picture is stored with the class. Elsewhere (a document, notes) it sits in the
      // page itself; either way a copy is kept in My files.
      for (const f of list) {
        if (classId) srcs.push(inActivity()?await uploadActivityPicture(classId,f,quality):await uploadPicture(classId,f,quality));
        else {
          srcs.push(await imageToData(f, 1100));
          if (user) void uploadPicture('user:' + user.uid, f, quality).catch(() => {});
        }
      }
      place(srcs, { size, mark, alt, caption: alt });
      onClose();
    } catch {
      setBusy('We couldn’t upload the picture. Try a smaller one, or a lower quality.');
    }
  };
  const fromArchive = async (items: ArchiveItem[]) => {
    if (!user || !items.length) return;
    setBusy(items.length > 1 ? `Adding ${items.length} pictures…` : 'Adding…');
    try {
      const srcs: string[] = [], credits: string[] = [];
      for (const it of items) {
        let src = '';
        if (it.link) src = it.link;
        else if (classId) src = inActivity()?await copyPrivateActivityPicture(classId,it):'media:'+(await mediaIn(user.uid,it,classId));
        else if (it.home) src = await imageToData(await (await fetch(await mediaUrl(it.home.classId, it.home.mediaId))).blob(), 1100);
        if (src) { srcs.push(src); credits.push(it.credit ?? ''); }
      }
      place(srcs, { size, mark, alt, caption: alt, credits });
      onClose();
    } catch {
      setBusy('We couldn’t add that picture.');
    }
  };
  // From Wikimedia Commons or a stock library: kept as an uploaded picture is, with its credit, and a copy in My Files.
  const fromSearch = async (blob: Blob, title: string, credit: string) => {
    let src: string;
    if (classId) src = inActivity() ? await uploadActivityPicture(classId, blob, quality, title, credit) : await uploadPicture(classId, blob, quality, title, '', false, credit);
    else {
      src = await imageToData(blob, 1100);
      if (user) void uploadPicture('user:' + user.uid, blob, quality, title, '', false, credit).catch(() => {});
    }
    place([src], { size, mark, alt: alt || title, caption: alt, credit });
    onClose();
  };
  // A picture made with AI is stored as an uploaded one is, with a copy in My Files; its description is its alt text.
  const useMade = async (blob: Blob, about: string) => {
    const name = about.length > 80 ? about.slice(0, 79) + '…' : about;
    let src: string;
    if (classId) src = inActivity() ? await uploadActivityPicture(classId, blob, quality, name) : await uploadPicture(classId, blob, quality, name);
    else {
      src = await imageToData(blob, 1100);
      if (user) void uploadPicture('user:' + user.uid, blob, quality, name).catch(() => {});
    }
    place([src], { size, mark, alt: about, caption: alt });
    onClose();
  };
  // A picture copied anywhere (a screenshot, a map, a page) can be pasted while this is open.
  const uploadRef = useRef(upload);
  uploadRef.current = upload;
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      void uploadRef.current(files);
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, []);
  // A picture in a message is only the picture: its size, label and caption belong to lessons and documents.
  const look = (
    <>
      <div className="field">
        <span>Size</span>
        {segOf(PIC_SIZES, size, setSize, 'Size')}
      </div>
      <div className="field">
        <span>Label</span>
        {segOf(PIC_MARKS, mark, setMark, 'Label in the corner')}
      </div>
      <label className="field aw-desc">
        <span>Caption</span>
        <input aria-label="Caption" value={alt} placeholder="Shown under the picture" onChange={(e) => setAlt(e.target.value)} />
      </label>
    </>
  );
  const phone = onPhone(), myFiles = { k: 'archive' as const, label: 'My Files', icon: 'folder', about: 'Pictures in your folders. The last folder you used opens first.' };
  const SOURCES = [
    ...(phone ? [] : [myFiles]),
    { k: 'new' as const, label: phone ? 'Photos and camera' : 'Upload', icon: phone ? 'picture' : 'upload', about: phone ? 'Each picture is also saved in My Files.' : 'From your computer or phone. Each picture is also saved in My Files.' },
    ...(phone ? [myFiles] : []),
    ...(canMake ? [{ k: 'ai' as const, label: 'Make a picture with AI', icon: 'ai', about: 'Describe the picture you want, then check what we make.' }] : []),
    { k: 'web' as const, label: 'Find a picture', icon: 'search', about: `Free photos and drawings from ${stockOn ? 'stock libraries and ' : ''}Wikimedia Commons, with the credit line added for you.` },
  ];
  return (
    <AddWindow title={pick?.title ?? 'Add pictures'} sources={SOURCES} source={tab} onSource={(k) => { setTab(k); setBusy(''); }} onClose={onClose} options={pick ? pick.options : classId.startsWith('chat:') || phone ? undefined : look} status={busy} onDropFiles={(f) => void upload(Array.from(f).slice(0, pick ? 1 : undefined))} wide={SOURCES.some((s) => s.k === 'archive')}>
      {tab === 'new' ? (
        <>
          {phone ? <div className="pic-ways">
            <SheetRow icon="picture" label="Photos" hint={pick ? 'Choose a picture on this phone' : 'Choose one or more on this phone'} onClick={() => file.current?.click()} />
            <SheetRow icon="camera" label="Take a photo" onClick={() => camera.current?.click()} />
          </div> : <div
            className={'pic-drop' + (over ? ' over' : '')}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(false);
              upload(e.dataTransfer.files);
            }}
            onClick={() => file.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), file.current?.click())}
            role="button"
            tabIndex={0}
          >
            <UiIcon name="upload" size={26} />
            <strong>{pick ? 'Choose a picture' : 'Choose pictures'}</strong>
            <span className="hint">{pick ? 'or drop it here, or paste one you copied.' : 'or drop them here, or paste one you copied. If you choose several, they go side by side.'}</span>
          </div>}
          <div className="field" style={{ gap: 6 }}>
            <span>Quality</span>
            {segOf(
              PIC_QUALITY.map((q) => ({ k: q.k, label: q.label })),
              quality,
              setQuality,
              'Quality',
            )}
            <span className="hint">{PIC_QUALITY.find((q) => q.k === quality)?.about}. Smaller pictures use less of your space.</span>
          </div>
        </>
      ) : tab === 'ai' ? null
        : tab === 'web' ? <PictureSearch key="web" source={web} onPick={fromSearch} find={pick?.find} />
        : <ArchivePicker uid={user?.uid} kind="image" multiple={!pick} onPick={fromArchive} busy={!!busy} onUpload={() => file.current?.click()} />}
      {phone && <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label="Take a photo" onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ''; }} />}
      {/* The chooser opens at once from every Upload in this window. */}
      <input ref={file} type="file" accept="image/*" multiple={!pick} hidden onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ''; }} />
      {/* Kept while the window is open, so a description or a picture being made isn’t lost by looking elsewhere. */}
      {canMake && <div hidden={tab !== 'ai'}><MakePicture onUse={useMade} /></div>}
    </AddWindow>
  );
}

// Choose from My Files: folders, search, one or several at once (see FileBrowser).
export function ArchivePicker({ uid, kind, multiple, onPick, busy, onUpload }: { uid?: string; kind: ArchiveItem['kind'] | 'sound' | 'media'; multiple?: boolean; onPick: (items: ArchiveItem[]) => void; busy?: boolean; onUpload?: () => void }) {
  return <FileBrowser uid={uid} kind={kind} multiple={multiple} onPick={onPick} busy={busy} onUpload={onUpload} addLabel={(n) => (kind === 'image' ? (n > 1 ? `Add ${n} pictures` : 'Add picture') : kind === 'media' && n > 1 ? `Add ${n} files` : 'Add')} />;
}
