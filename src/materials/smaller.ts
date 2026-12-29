// A page's picture, made small enough to import: 1536 pixels on its longest side, as a JPEG.
export const LONGEST = 1536;
/** Six pictures taken with a phone fit in one import together (2 MB). */
export const FROM_PHONE = 440_000;

export function asJpeg(source: CanvasImageSource, from: { x: number; y: number; w: number; h: number }, qualities: number[], most: number): string {
  const scale = Math.min(1, LONGEST / Math.max(from.w, from.h)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(from.w * scale));
  canvas.height = Math.max(1, Math.round(from.h * scale));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, from.x, from.y, from.w, from.h, 0, 0, canvas.width, canvas.height);
  for (const q of qualities) {
    const data = canvas.toDataURL('image/jpeg', q);
    if (data.length <= most) return data;
  }
  throw Error('That page is too detailed. Crop it to the task you need.');
}

export async function jpeg(blob: Blob, qualities = [0.8, 0.5], most = 530_000) {
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width * bitmap.height > 50000000) throw Error('That image is too large. Upload a smaller copy.');
    return asJpeg(bitmap, { x: 0, y: 0, w: bitmap.width, h: bitmap.height }, qualities, most);
  } finally {
    bitmap.close();
  }
}
/** The steps down for a phone's picture: a page keeps its small print, and a very detailed one still fits. */
export const PHONE_STEPS = [0.8, 0.65, 0.5, 0.35, 0.2];
