import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from './firebase';
import { learnOrigin } from './site';
import { mediaNumbers, type LessonCode, type WsItem } from './worksheet';

// The one QR code of a printed lesson. It opens a page (src/pages/ListenPage.tsx) with everything the print
// calls Listening 1, Listening 2, Video 1… The server makes the code and keeps its list as printed
// (functions/media/lesson-code.js); the same list printed again has the same code.

/** The code for these pages, or null when there is nothing to play. Throws when the server can't make one. */
export async function makeLessonCode({ classId, itemId, title, accent, items }: { classId: string; itemId: string; title: string; accent: string; items: WsItem[] }): Promise<LessonCode | null> {
  const list = Object.values(mediaNumbers(items)).filter((m) => m.taskId);
  if (!list.length || !hasLessonCode(classId)) return null;
  const call = httpsCallable<{ classId: string; itemId: string; title: string; accent: string; items: { mediaId: string; taskId: string; title: string; video: boolean }[] }, { code: string }>(getFunctions(app, 'us-central1'), 'makeLessonCode');
  const { code } = (await call({ classId, itemId, title, accent: accent.replace('#', ''), items: list.map((m) => ({ mediaId: m.id, taskId: m.taskId, title: m.title, video: m.video })) })).data;
  return drawCode(`${learnOrigin()}/p/${code}`);
}

/** Only a class's sounds and videos open without signing in: a lesson in My Files has no code. */
export const hasLessonCode = (space: string) => !!space && !space.includes(':');

export async function drawCode(url: string): Promise<LessonCode> {
  const QR = await import('qrcode');
  const look = { margin: 0, errorCorrectionLevel: 'M' as const, color: { dark: '#2b2a28', light: '#ffffff' } };
  const png = await QR.toDataURL(url, { ...look, margin: 1, width: 400 });
  const { size, data } = QR.create(url, { errorCorrectionLevel: 'M' }).modules;
  return { url, svg: codeSvg(size, (x, y) => !!data[y * size + x]), png };
}

/** The code as it prints: soft bars for its squares, and its three corners in the class colour, darkened.
 *  Full squares and square corner frames on purpose: thinner bars or rounder frames look softer, and stricter scanners then fail. */
export function codeSvg(size: number, on: (x: number, y: number) => boolean) {
  const eye = (x: number, y: number) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
  let bars = '';
  // Squares that touch, one above the other, are one bar.
  for (let x = 0; x < size; x++) for (let y = 0; y < size; y++) {
    if (!on(x, y) || eye(x, y)) continue;
    let end = y;
    while (end + 1 < size && on(x, end + 1) && !eye(x, end + 1)) end++;
    bars += `<rect x="${x}" y="${y}" width="1" height="${end - y + 1}" rx=".3"/>`;
    y = end;
  }
  const corner = (x: number, y: number) => `<rect x="${x + 0.5}" y="${y + 0.5}" width="6" height="6" fill="none" stroke="currentColor"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx=".5" fill="currentColor"/>`;
  return `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code" fill="#2b2a28"><g>${bars}</g><g class="qr-eyes">${corner(0, 0)}${corner(size - 7, 0)}${corner(0, size - 7)}</g></svg>`;
}

// Where the code goes, drawn in the Paper view. It is not a code: a real one is made only when the lesson prints.
const corner = (x: number, y: number) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z" fill-rule="evenodd"/><path d="M${x + 2} ${y + 2}h3v3h-3z"/>`;
export const CODE_DRAWING: LessonCode = {
  url: '', png: '',
  svg: `<svg viewBox="0 0 21 21" role="img" aria-label="The QR code goes here" fill="#a9a49d">${corner(0, 0)}${corner(14, 0)}${corner(0, 14)}<path d="M9 1h2v2h-2zM9 6h3v1h-3zM1 9h2v2h-2zM6 9h1v3h-1zM9 9h3v3h-3zM14 9h2v1h-2zM18 10h2v2h-2zM9 15h1v3h-1zM12 14h2v2h-2zM16 15h3v1h-3zM15 18h2v2h-2zM19 18h2v3h-2zM11 19h2v2h-2z"/></svg>`,
};
