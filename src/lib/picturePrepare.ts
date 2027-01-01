import { CantAdd } from './uploadPlan';

// Keep the picture preparation used by the editor and an older script in one pure
// module. This avoids pulling editor UI into a file-reference resolution path.
export type PicQuality = 'high' | 'standard' | 'small';
export const PIC_QUALITY: { k: PicQuality; label: string; about: string; max: [number, number]; q: number; limit: number }[] = [
  { k: 'high', label: 'High', about: 'Sharp on a big screen', max: [2000, 1500], q: 0.88, limit: 560 },
  { k: 'standard', label: 'Standard', about: 'Good for most tasks', max: [1400, 1000], q: 0.82, limit: 500 },
  { k: 'small', label: 'Small', about: 'Uses the least space', max: [900, 700], q: 0.7, limit: 220 },
];

export const isHeic = (f: Blob) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test((f as File).name ?? '');
/** A picture, the right way up. One that can't be opened here says what to do (CantAdd): only some browsers open HEIC. */
export const openPicture = (f: Blob): Promise<ImageBitmap> => createImageBitmap(f).catch(() => {
  throw new CantAdd(isHeic(f) ? 'this browser can’t open HEIC photos. Save the photo as a JPG, or take a screenshot of the photo, then add the new picture.' : 'we couldn’t open it as a picture. Save it as a JPG or PNG, then add it again.');
});
/** What to say when a picture wasn't added: why, when that is known. */
export const whyNotPicture = (e: unknown, other: string) => (e instanceof CantAdd ? e.message.charAt(0).toUpperCase() + e.message.slice(1) : other);

/** A camera calls every photo the same (“image.jpg”): its day and time are its name. */
export function photoNamed(f: File): File {
  const d = new Date(), day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }), time = [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join('.');
  return new File([f], `Photo ${day} ${time}${/\.[a-z0-9]+$/i.exec(f.name)?.[0] ?? '.jpg'}`, { type: f.type });
}
/** Drawn again as a JPG, `longest` pixels at most; null when it can't be opened here. */
export async function redrawn(f: File, longest: number, quality: number): Promise<File | null> {
  const bmp = await createImageBitmap(f).catch(() => null);
  if (!bmp) return null;
  const k = Math.min(1, longest / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', quality));
  return blob && new File([blob], f.name.replace(/\.(png|webp|hei[cf])$/i, '.jpg'), { type: 'image/jpeg' });
}
/** For a photo that is kept as a file: a phone writes in it where it was taken, and drawing it again leaves that out. A
 *  HEIC photo becomes a JPG everyone can open. Other files, and photos with nothing written in them, stay as they are. */
export async function withoutPlace(f: File, longest = 4096): Promise<File> {
  const noted = isHeic(f) || (/^image\/(jpeg|webp)$/.test(f.type) && /Exif\0|EXIF|ns\.adobe\.com\/xap/.test(new TextDecoder('latin1').decode(await f.arrayBuffer())));
  return (noted && (await redrawn(f, longest, 0.92))) || f;
}

export const shrinkPicture = async (bmp: ImageBitmap, maxW: number, maxH: number, q0: number, limitKB: number) => {
  const scale = Math.min(1, maxW / bmp.width, maxH / bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  let q = q0;
  let blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', q));
  while (blob.size > limitKB * 1024 && q > 0.4) {
    q -= 0.12;
    blob = await new Promise<Blob>((res) => c.toBlob((b) => res(b!), 'image/jpeg', q));
  }
  return { blob, canvas: c };
};

export async function preparePicture(file: Blob, quality: PicQuality = 'standard'): Promise<Blob> {
  const bmp = await openPicture(file);
  try {
    const p = PIC_QUALITY.find(x => x.k === quality) ?? PIC_QUALITY[1];
    return (await shrinkPicture(bmp, p.max[0], p.max[1], p.q, p.limit)).blob;
  } finally { bmp.close(); }
}
