import { savePrivateActivityPicture } from '../communicative/privatePictures';
import { boxAdded } from '../messages/boxPhotos';
import { archiveAdd, resourceFolderForClass } from './archive';
import { auth } from './firebase';
import { isLearnerEmail } from './learners';
import { saveImage } from './media';
import { openPicture, PIC_QUALITY, preparePicture, shrinkPicture as shrink, type PicQuality } from './picturePrepare';

// Picture quality when uploading: smaller files take less space in the resources library.
// Shrinks a picture and stores it with the class: "media:<id>", its size and a small preview.
export async function uploadPictureFull(classId: string, file: Blob, quality: PicQuality = 'standard') {
  const bmp = await openPicture(file);
  const p = PIC_QUALITY.find((x) => x.k === quality) ?? PIC_QUALITY[1];
  const { blob } = await shrink(bmp, p.max[0], p.max[1], p.q, p.limit);
  const thumb = await shrink(bmp, 240, 180, 0.7, 24);
  const preview = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(thumb.blob);
  });
  return { src: 'media:' + (await saveImage(classId, blob)), size: blob.size, thumb: preview };
}
// A picture for a communicative activity is kept apart from the class's others (a hidden card's picture stays
// hidden), so its copy in My Files is the teacher's own.
export async function uploadActivityPicture(classId: string, file: File | Blob, quality: PicQuality = 'standard', name?: string, credit = '') {
  const src = await savePrivateActivityPicture(classId, await preparePicture(file, quality));
  const u = auth.currentUser;
  if (u && !isLearnerEmail(u.email)) void uploadPicture('user:' + u.uid, file, quality, name, '', false, credit).catch(() => {});
  return src;
}
// Every picture a teacher uploads also goes into their resources library, to use again anywhere.
// Sizes in the archive are the space the picture takes as stored (a third more than the file).
export async function uploadPicture(classId: string, file: File | Blob, quality: PicQuality = 'standard', name?: string, folder = '', mustList = false, credit = '', turn?: () => Promise<unknown>) {
  const r = await uploadPictureFull(classId, file, quality);
  const u = auth.currentUser;
  if (u && !isLearnerEmail(u.email)) {
    const destination = await resourceFolderForClass(u.uid,classId,folder);
    await turn?.();
    const kept = await archiveAdd(u.uid, {
      kind: 'image',
      name: (name ?? (file instanceof File ? file.name : '')).replace(/\.[a-z0-9]+$/i, '').trim() || 'Picture',
      folder: destination,
      tags: [],
      size: Math.round((r.size * 4) / 3),
      home: { classId, mediaId: r.src.slice(6) },
      thumb: r.thumb,
      ...(credit ? { credit } : {}),
      // mustList: in My Files the entry is the picture, so one that wasn't kept is said, not passed over.
    }).catch((e) => { if (mustList) throw e; });
    if (kept && classId.startsWith('chat:')) boxAdded(classId, r.src, kept);
  }
  return r.src;
}
