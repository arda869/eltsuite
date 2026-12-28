import { archiveAdd, replaceSound, resourceFolderForClass, saveSound, type ArchiveItem } from '../lib/archive';
import type { VideoEngine } from './engine';
import type { Making } from './FinishWindow';
import { captionScript, LIBRARY_LIMIT, pictureBits, recordAs, type FinishChoices } from './finish';
import { toMp4 } from './library';
import { duration, type VideoProject } from './model';
import { withLength } from './webm';

export type Finished = { said: string; mediaId?: string; archiveId?: string };

function download(blob: Blob, title: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url;
  a.download = `${title.replace(/[\\/:*?"<>|]/g, '-') || 'Video'}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Finish: the pictures and sound are put together in this tab, the MP4 is made here or on our servers, and the
// one file goes to My Files, to the downloads, or both. before: the finished video it takes the place of.
export async function makeVideo({ engine, project, projectId, credits, choices: c, uid, space, before, progress }: { engine: VideoEngine; project: VideoProject; projectId: string; credits: string[]; choices: FinishChoices; uid: string; space: string; before: ArchiveItem | null; progress: (m: Making) => void }): Promise<Finished> {
  const seconds = duration(project), type = recordAs(c.format);
  if (!type) throw Error('This browser can’t make videos. Use Chrome or Edge on a computer. Your project is still here.');
  const at = (stage: Making['stage']) => (p: number) => progress({ stage, p: Math.min(1, p), seconds });
  let blob = await engine.export({ width: c.width, height: c.height, bits: pictureBits(c.width, c.height, c.smaller), type, captions: c.captions === 'picture' }, at('record'));
  let note = '';
  if (!type.startsWith('video/mp4')) {
    blob = await withLength(blob, seconds);
    if (c.format === 'mp4') {
      // The video itself is made: if the MP4 can't be, the teacher still gets it.
      try {
        blob = await toMp4(blob, seconds, uid, (p, what) => progress({ stage: what, p, seconds }));
      } catch (e) {
        console.warn('MP4 not made', e);
        note = 'We couldn’t make an MP4, so we made a WebM instead. You can open it in Google Chrome or Edge. ';
      }
    }
  }
  const file = blob.type.includes('mp4') ? 'MP4' : 'WebM';
  const tooBig = c.library && blob.size > LIBRARY_LIMIT;
  const out: Finished = { said: '' };
  let notKept = false;
  if (c.library && !tooBig) {
    const script = captionScript(project), save = at('save');
    save(0);
    try {
      if (c.replace && before) {
        await replaceSound(uid, before, blob, { script, duration: seconds, videoProject: projectId, credits }, save);
        Object.assign(out, { archiveId: before.id, mediaId: before.home?.mediaId });
      } else {
        const { mediaId } = await saveSound(space, blob, { title: project.title, script, duration: seconds, video: true, videoProject: projectId }, save);
        out.mediaId = mediaId;
        out.archiveId = await archiveAdd(uid, { name: project.title, kind: 'video', folder: await resourceFolderForClass(uid, space), tags: [], size: blob.size, home: { classId: space, mediaId }, script, duration: seconds, videoProject: projectId, ...(credits.length ? { credits } : {}) });
      }
    } catch (e) {
      // Making it took as long as the video plays, so it isn't thrown away.
      console.warn('Video not saved', e);
      notKept = true;
      delete out.mediaId;
    }
  }
  if (c.download || tooBig || notKept) download(blob, project.title);
  out.said = note + (tooBig
    ? `This video is larger than 100 MB, so we couldn’t save it in My Files. The ${file} is in your downloads.`
    : notKept ? `We couldn’t save the video to My Files. The ${file} is in your downloads, and your project is still here. Check your connection and your space, then try again.`
    : `Your video is ready. ${c.library ? `It’s in My Files${c.download ? `, and the ${file} is in your downloads` : ''}.` : `The ${file} is in your downloads.`}`);
  return out;
}
