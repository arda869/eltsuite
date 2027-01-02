import { uploadPicture } from './uploadPicture';
import { openPicture, type PicQuality } from './picturePrepare';
import { archiveAdd, saveSound } from './archive';
import { encodeSound, keepAsIs, type SoundQuality } from './audioEncode';
import { MAX_FILE, saveAnyFile, type InLine } from './fileStore';
import { decodeSound } from './sound';
import { isProgram, PROGRAM_WHY } from './programFile';
import { CantAdd, NotHere, type UploadKind } from './uploadPlan';

// One file, kept in My Files as what it is: a picture, a PDF to write on, a sound or video to play, or the
// file itself. What can't be taken says why (CantAdd). The PDF tools load only when there is a PDF.
export type SaveOptions = { me: { uid: string; name: string }; folder: string; picture: PicQuality; sound: SoundQuality; at?: (part: number) => void; /** A file waits for this before it is listed, so it comes after those chosen before it. */ turn?: () => Promise<unknown>; make?: InLine['make']; create?: InLine['create']; /** Whose space it takes, when that isn't the teacher's own. */ whose?: string };
export const MOST_VIDEO = 100 * 1024 * 1024, MOST_MINUTES = 20;
const bare = (name: string) => name.replace(/\.[a-z0-9]+$/i, '').trim();
const big = (n: number) => new CantAdd(`it’s larger than ${n} MB, which is the limit for one file. Make it smaller, then add it again.`);

export async function saveUpload(f: File, kind: UploadKind, o: SaveOptions): Promise<string | void> {
  const space = 'user:' + o.me.uid;
  try {
    if (await isProgram(f)) throw new NotHere(PROGRAM_WHY);
    if (kind === 'picture') {
      (await openPicture(f)).close();
      await uploadPicture(space, f, o.picture, undefined, o.folder, true, '', o.turn);
      return;
    }
    if (kind === 'pdf') return await savePdf(f, o);
    if (kind === 'sound') return await saveSoundFile(f, space, o);
    if (kind === 'video') return await saveVideoFile(f, space, o);
    if (f.size > MAX_FILE) throw big(30);
    return await saveAnyFile(o.me, f, o.folder, o.at, o);
  } catch (e) {
    if ((e as { code?: string })?.code === 'permission-denied') throw new CantAdd(o.whose ? `there may not be enough space left for “${o.whose}”. Ask one of your organisation’s admins.` : 'you may not have enough space left. Delete something you don’t need, then add it again.');
    throw e;
  }
}

async function savePdf(f: File, o: SaveOptions) {
  const [{ MAX_PDF, openPdf }, { newPdf }] = await Promise.all([import('../pdf/pdfData'), import('../pdf/pageTools')]);
  if (f.size > MAX_PDF) throw new CantAdd('it’s larger than 30 MB, which is the limit for a PDF. Make it smaller first, for example by saving it with smaller pictures.');
  const bytes = new Uint8Array(await f.arrayBuffer());
  await openPdf(bytes).then((p) => p.destroy?.()).catch((e: Error) => {
    throw new CantAdd(e?.name === 'PasswordException' ? 'it has a password. Save a copy without the password, then add the copy.' : 'we couldn’t open it as a PDF. Check that it opens on your device, then add it again.');
  });
  return newPdf(o.me, bare(f.name) || 'PDF', bytes, o.folder, o.at, o);
}

async function saveSoundFile(f: File, space: string, o: SaveOptions) {
  const buffer = await decodeSound(f).catch(() => { throw new CantAdd('we couldn’t open it as a sound. Try an MP3, M4A or WAV file.'); });
  const duration = buffer.duration;
  if (duration > MOST_MINUTES * 60) throw new CantAdd(`it’s ${Math.round(duration / 60)} minutes long. Sounds can be up to ${MOST_MINUTES} minutes, so make it shorter first.`);
  const blob = keepAsIs(f, duration, o.sound) ? new Blob([f], { type: f.type || (/\.(m4a|aac)$/i.test(f.name) ? 'audio/mp4' : 'audio/mpeg') }) : (await encodeSound(f, o.sound)).blob;
  await listed(blob, 'audio', bare(f.name) || 'Recording', duration, space, o);
}

async function saveVideoFile(f: File, space: string, o: SaveOptions) {
  if (f.size > MOST_VIDEO) throw big(100);
  const duration = await videoLength(f).catch(() => { throw new CantAdd('we couldn’t play it here. Save it as an MP4, then add it again.'); });
  await listed(new Blob([f], { type: f.type || 'video/mp4' }), 'video', bare(f.name) || 'Video', duration, space, o);
}

async function listed(blob: Blob, kind: 'audio' | 'video', name: string, duration: number, space: string, o: SaveOptions) {
  const { mediaId, bytes } = await saveSound(space, blob, { title: name, duration, ...(kind === 'video' ? { video: true } : {}) }, (p) => { try { o.at?.(p); } catch { /* its pieces are all on their way already */ } });
  await o.turn?.();
  await archiveAdd(o.me.uid, { kind, name, folder: o.folder, tags: [], size: Math.round((bytes * 4) / 3), home: { classId: space, mediaId }, script: [], duration });
}

function videoLength(f: File) {
  return new Promise<number>((resolve, reject) => {
    const v = document.createElement('video'), url = URL.createObjectURL(f), done = (go: () => void) => { window.clearTimeout(t); v.removeAttribute('src'); URL.revokeObjectURL(url); go(); };
    const t = window.setTimeout(() => done(() => reject(new Error('The video did not open'))), 30000);
    v.preload = 'metadata';
    v.onloadedmetadata = () => { const s = v.duration, seen = v.videoWidth > 0; done(() => (seen ? resolve(Number.isFinite(s) ? s : 0) : reject(new Error('No picture')))); };
    v.onerror = () => done(() => reject(new Error('This browser can’t play this video')));
    v.src = url;
  });
}
