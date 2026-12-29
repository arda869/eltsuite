// What a lesson's slides need from this browser: its pictures, sounds, the class's cover, the logo, and drawings
// of the pieces that can't be text. Everything is read from the lesson and drawn here: nothing is sent anywhere.
import { coverMarkup } from '../components/Covers';
import { atOnce } from '../lib/atOnce';
import { loadTeacherManifest, soundUrl } from '../lib/archive';
import { brandMark } from '../lib/brand';
import { auth } from '../lib/firebase';
import { hasLessonCode } from '../lib/lessonCode';
import { sheetPictures, sheetSounds } from '../lib/sheetMedia';
import { placeOfKey } from '../lib/recordingPart';
import { cutPart } from '../media/cutPart';
import { collectMedia, mediaNumbers, type Block, type WsItem } from '../lib/worksheet';
import { inlineWorksheetHtml, plainCoverColours } from '../lib/worksheetHtml';
import { linkOf } from '../minigames/share';
import type { LessonStyle } from '../lib/lessonStyle';
import type { CardLook } from './look';
import type { Pic, Sound, Ctx } from './pieces';

/** Files up to this go inside the slides, in bytes. Anything larger stays a link and a QR code. */
export const MOST = { audio: 15e6, video: 40e6, all: 80e6 } as const;
/** What PowerPoint plays on Windows and on a Mac. */
const PLAYS: Record<string, string> = { 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'm4a', 'video/mp4': 'mp4', 'video/quicktime': 'mov' };

export type Gathered = Pick<Ctx, 'pics' | 'sounds' | 'games' | 'draw'> & { /** The small pictures in a task's head (inLesson.tsx). */ icons: Record<string, Pic> };
const asData = (blob: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
const loaded = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(Error('picture')); i.src = src; });

/** A picture file PowerPoint can hold: anything that isn't a PNG or JPEG is drawn again as one. */
async function flat(p: Pic): Promise<Pic | null> {
  if (/^data:image\/(png|jpeg);base64,/.test(p.data)) return p;
  try {
    const img = await loaded(p.data), w = img.naturalWidth || p.w, h = img.naturalHeight || p.h, k = Math.min(1, 2000 / Math.max(w, h)), c = document.createElement('canvas');
    // A drawing without a size of its own is made large.
    const up = /svg/.test(p.data.slice(0, 40)) ? Math.max(1, 1200 / Math.max(w, h)) : 1;
    c.width = Math.round(w * k * up); c.height = Math.round(h * k * up);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/png'), w: c.width, h: c.height };
  } catch { return null; }
}

/** The round button that plays a sound, in the class colour. */
function playButton(accent: string, behind: string, video = false): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = video ? 1280 : 320; c.height = video ? 720 : 320;
  // Corners in the box's own colour: some programs put see-through corners on black.
  g.fillStyle = video ? '#262420' : behind; g.fillRect(0, 0, c.width, c.height);
  button(g, c.width / 2, c.height / 2, video ? 96 : 158, accent);
  return c;
}
function button(g: CanvasRenderingContext2D, x: number, y: number, r: number, accent: string) {
  g.fillStyle = accent; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineJoin = 'round'; g.lineWidth = r * 0.12;
  g.beginPath(); g.moveTo(x - r * 0.26, y - r * 0.42); g.lineTo(x + r * 0.46, y); g.lineTo(x - r * 0.26, y + r * 0.42); g.closePath(); g.fill(); g.stroke();
}
/** A video's first picture, with the button that plays it. */
async function firstFrame(url: string, accent: string): Promise<string> {
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.src = url;
  try {
    await new Promise<void>((res, rej) => { const t = window.setTimeout(() => rej(Error('slow')), 6000); v.onseeked = () => { clearTimeout(t); res(); }; v.onloadeddata = () => { v.currentTime = Math.min(0.5, (v.duration || 1) / 4); }; v.onerror = () => { clearTimeout(t); rej(Error('video')); }; });
    const c = document.createElement('canvas'), g = c.getContext('2d')!;
    c.width = 1280; c.height = 720;
    const k = Math.min(1280 / v.videoWidth, 720 / v.videoHeight);
    g.fillStyle = '#262420'; g.fillRect(0, 0, 1280, 720);
    g.drawImage(v, (1280 - v.videoWidth * k) / 2, (720 - v.videoHeight * k) / 2, v.videoWidth * k, v.videoHeight * k);
    button(g, 640, 360, 80, accent);
    return c.toDataURL('image/png');
  } catch { return playButton(accent, '', true).toDataURL('image/png'); } finally { v.removeAttribute('src'); v.load(); }
}

export type Place = { /** The class, or `user:` and a lesson file's owner: where its pictures and sounds are. */ space: string; classId: string; itemId: string };

/** Everything the slides of these tasks need. look: the card of this lesson. */
export async function gather(at: Place, items: WsItem[], look: CardLook, style: LessonStyle): Promise<Gathered> {
  const { headIcons, lessonDrawer } = await import('./inLesson'), accent = look.strong;
  const linked = hasLessonCode(at.space), list = collectMedia(items), numbers = mediaNumbers(items);
  const [raw, info] = await Promise.all([sheetPictures(at.space, items), sheetSounds(at.space, items, accent, linked)]);
  const pics: Ctx['pics'] = {};
  await Promise.all(Object.entries(raw).map(async ([key, p]) => { const got = await flat(p); if (got) pics[key] = got; }));

  const sounds: Record<string, Sound> = {};
  let room: number = MOST.all;
  // Fetched several at a time, then put in in the lesson's order, so the first ones are inside when there isn't room for all.
  const found = await atOnce(list, async ({ id }) => {
    if (!info[id]) return null;
    try {
      // What is on another site stays a link: only our own sounds go inside.
      const { media, part } = placeOfKey(id), m = await loadTeacherManifest(at.space, media), url = !m ? '' : m.kind !== 'link' ? await soundUrl(at.space, media, m) : m.url?.startsWith('data:') ? m.url : '', whole = url ? await (await fetch(url)).blob() : null;
      // Only a part of it is used: a file of that part.
      const blob = whole && part ? await cutPart(whole, part) : whole;
      return { m, url, blob };
    } catch { return null; } // it stays a link
  }, 4);
  for (const [i, { id }] of list.entries()) {
    const s = info[id];
    if (!s) continue;
    const made: Sound = { title: s.title, label: labelOf(numbers[id], s.video), video: s.video, script: s.script, ...(s.url ? { url: s.url, qr: s.png } : {}) };
    try {
      const { m = null, url = '', blob = null } = found[i] ?? {};
      const ext = blob && PLAYS[(blob.type || m?.type || '').split(';')[0]];
      if (blob?.size && ext && blob.size <= (s.video ? MOST.video : MOST.audio) && blob.size <= room) {
        room -= blob.size;
        const data = await asData(blob);
        Object.assign(made, { data: data.replace(/^data:[^;,]*/, `data:${s.video ? 'video' : 'audio'}/${ext}`).replace(/^(data:[^;,]*)[^,]*,/, '$1;base64,'), ext, cover: s.video ? await firstFrame(url, accent) : playButton(accent, look.card).toDataURL('image/png') });
      }
    } catch { /* it stays a link */ }
    sounds[id] = made;
  }
  return { pics, sounds, games: await gamesOf(at, items), icons: await headIcons(items, look, style), draw: drawer(lessonDrawer(look, style), (what, width) => onPaper(pics, look, what, width)) };
}
const labelOf = (n: ReturnType<typeof mediaNumbers>[string] | undefined, video: boolean) => (n as unknown as { label?: string } | undefined)?.label ?? (video ? 'Video' : 'Listening');

/** Minigames that can already be played from a link. */
async function gamesOf(at: Place, items: WsItem[]): Promise<Ctx['games']> {
  const uid = auth.currentUser?.uid, out: Ctx['games'] = {};
  if (!uid) return out;
  const games = items.flatMap((i) => { const found: { taskId: string; gameId: string }[] = []; if (i.kind !== 'task' || !i.task.id) return found; const id = i.task.id; const walk = (list: Block[]) => list.forEach((b) => { if (b.kind === 'live' && b.type === 'miniGame' && b.attrs.id) found.push({ taskId: id, gameId: String(b.attrs.id) }); if ('blocks' in b && Array.isArray(b.blocks)) walk(b.blocks as Block[]); if (b.kind === 'panels') b.panels.forEach((p) => walk(p.blocks)); }); walk(i.task.blocks); return found; });
  await Promise.all(games.map(async (g) => {
    const url = await linkOf(at.classId.startsWith('file:') ? { docId: at.classId.slice(5), ...g } : { classId: at.classId, itemId: at.itemId, ...g }, uid).catch(() => null);
    if (url) out[g.gameId] = { url, qr: await (await import('qrcode')).toDataURL(url, { margin: 1, width: 480, errorCorrectionLevel: 'M' }) };
  }));
  return out;
}

type Draw = Ctx['draw'];
/** A piece of the lesson as it looks in the lesson, drawn once. What can't be (a board without its players and dice)
 * is drawn as it is on paper. */
function drawer(inLesson: Draw, onPaper: Draw): Draw {
  const drawnOnce = new Map<string, Promise<Pic | null>>();
  return (what, width) => {
    const key = JSON.stringify([what, width]);
    let made = drawnOnce.get(key);
    if (!made) drawnOnce.set(key, (made = inLesson(what, width).then((p) => p ?? onPaper(what, width)).catch(() => null)));
    return made;
  };
}
/** A board for the front of the room: the words on its squares are as large as all of them allow. */
const BOARD = `
.pa-sq { font-size: var(--pt, 13px) !important; } .pa-up { padding: 25px 8px 5px !important; } .pa-up > .n { left: 8px !important; top: 6px !important; font-size: 17px !important; }
.pa-counter-slot { width: 18px !important; height: 18px !important; right: 6px !important; top: 5px !important; } .pa-ring small { display: none !important; }`;
function boardWords(d: Document) {
  const root = d.documentElement, over = () => [...d.querySelectorAll('.pa-sq .pa-up')].some((x) => { const last = x.lastElementChild; return last && !last.matches('.n, i, svg') && (last.getBoundingClientRect().top < x.getBoundingClientRect().top + 25 || (!!last.clientWidth && last.scrollWidth > last.clientWidth + 1)); });
  for (let pt = 24; pt >= 11; pt -= 0.5) { root.style.setProperty('--pt', `${pt}px`); if (!over()) return; }
}
async function onPaper(pics: Ctx['pics'], look: CardLook, what: Parameters<Draw>[0], width: number): Promise<Pic | null> {
  const { paperPng } = await import('../collab/paperImage');
  let html = inlineWorksheetHtml({ title: '', instructions: '', blocks: 'block' in what ? [what.block] : [], answers: [] } as unknown as Parameters<typeof inlineWorksheetHtml>[0], pics);
  if ('activity' in what) {
    const { printActivity } = await import('../communicative/print'), a = what.activity.activity;
    if (!a) return null;
    const pieces = printActivity(a, { media: pics }).filter((p) => !p.teacher && !p.cutout);
    html = `<div class="doc-worksheet">${pieces.slice(0, 1).map((p) => p.html).join('')}</div>`;
  }
  const got = await paperPng(html, 'Fraunces', width, { accent: look.strong, back: look.card, scale: Math.min(3, 2400 / width), ...(/pa-board|pa-ct/.test(html) ? { extra: BOARD, ready: boardWords } : {}) });
  if (!got) return null;
  return { data: 'data:image/png;base64,' + base64(got.png), w: got.w, h: got.h };
}
const base64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };

/** The class's cover, cut to the top of the title slide. */
export async function coverPic(cover: string | null | undefined, space: string, accent: string, w = 2044, h = 560): Promise<Pic | null> {
  try {
    const html = plainCoverColours(await coverMarkup(cover, space), accent), src = html.startsWith('<svg') ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(html.replace('width="100%" height="100%"', `width="${w}" height="${h}"`)) : /src="([^"]+)"/.exec(html)?.[1];
    if (!src) return null;
    const img = await loaded(src), c = document.createElement('canvas'), g = c.getContext('2d')!, k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    c.width = w; c.height = h;
    g.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    return { data: c.toDataURL(html.startsWith('<svg') ? 'image/png' : 'image/jpeg', 0.9), w, h };
  } catch { return null; }
}
export async function logoPic(): Promise<(Pic & { name: string }) | null> { const b = await brandMark().catch(() => null); return b && { data: b.dataUrl, w: b.w, h: b.h, name: b.name }; }
