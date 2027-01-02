// Several files added to My Files at once. Each is saved on its own (three at a time), so one that can't
// be taken never stops the others, and the teacher is told about every file that was left out, and why.

type Named = { name: string; type: string };
export type UploadKind = 'picture' | 'pdf' | 'word' | 'sound' | 'video' | 'other';
const ext = (name: string) => /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
// Some computers send no type for some files: then the end of the name says what it is.
export function uploadKind(f: Named): UploadKind {
  const x = ext(f.name);
  if (f.type === 'application/pdf' || x === 'pdf') return 'pdf';
  if (x === 'docx' || f.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') return 'word';
  if (f.type.startsWith('image/')) return 'picture';
  if (f.type.startsWith('audio/') || (!f.type && ['mp3', 'm4a', 'wav', 'aac', 'ogg'].includes(x))) return 'sound';
  if (f.type.startsWith('video/') || (!f.type && ['mp4', 'webm', 'mov', 'm4v'].includes(x))) return 'video';
  return 'other';
}
/** One file on its own opens (a PDF, a sound, a video) or asks (Word), as it always has. With more, all are saved first. */
export const opensAlone = (files: Named[]) => files.length === 1 && ['pdf', 'sound', 'video'].includes(uploadKind(files[0]));

/** A reason a teacher can read: `why` finishes “name”: …  */
export class CantAdd extends Error {}
/** It never will be: there is nothing to try again. */
export class NotHere extends CantAdd {}
export class CantDownload extends Error {}
/** The teacher pressed Cancel: nothing went wrong, so nothing is said. */
export class Stopped extends Error {}
export type LeftOut = { name: string; why: string; never?: boolean };
export async function uploadEach<F extends Named>(files: F[], save: (f: F, kind: UploadKind) => Promise<unknown>, saying: (f: F, n: number, of: number) => void = () => {}): Promise<LeftOut[]> {
  const left: LeftOut[] = [];
  for (const [i, f] of files.entries()) {
    saying(f, i + 1, files.length);
    try { await save(f, uploadKind(f)); } catch (e) {
      if (e instanceof Stopped) continue;
      if (!(e instanceof CantAdd)) console.error('A file was not added', e);
      left.push({ name: f.name, why: e instanceof CantAdd ? e.message : 'the upload didn’t finish. Check your connection and try again.', ...(e instanceof NotHere ? { never: true } : {}) });
    }
  }
  return left;
}
export const leftOutTitle = (n: number, of: number) => (of === 1 ? 'We couldn’t add this file.' : n === 1 ? 'We couldn’t add one of the files.' : n === of ? 'We couldn’t add these files.' : `We couldn’t add ${n} of the files.`);
export const leftOutLine = (l: LeftOut) => `“${l.name}”: ${l.why}`;
