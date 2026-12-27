// Stand-in for functions/stock/search.js: the same answers, with pictures drawn here. Nothing leaves the browser.
// Switches for the journeys (localStorage): mockStockSearch = 'busy' | 'down' | 'slow', mockStockCopy = 'space' | 'down'.
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../src/lib/firebase';

const LOOKS = [['#cfe0e8', '#7f9aa8', '#4d6675'], ['#f3dfc1', '#d99b66', '#8a5a3c'], ['#d9e6cf', '#8fae7c', '#55704a'], ['#e6d9ea', '#a58bb3', '#69507a'], ['#f2d5d0', '#cf8478', '#83483f']];
const SHAPES = [[640, 427], [640, 480], [427, 640], [640, 360], [500, 500]];
// A window with weather in it, hills or a street: enough to tell one from another.
export function drawn(n: number, scale = 1) {
  const [w, h] = SHAPES[n % SHAPES.length], [sky, mid, dark] = LOOKS[n % LOOKS.length];
  const rain = n % 3 === 0 ? Array.from({ length: 40 }, (_, i) => `<path d="M${(i * 97) % w} ${(i * 53) % h}l-8 26" stroke="#fff" stroke-width="3" opacity=".75"/>`).join('') : '';
  const sun = n % 3 === 1 ? `<circle cx="${w * 0.72}" cy="${h * 0.28}" r="${h * 0.12}" fill="#fff4cf"/>` : '';
  const homes = n % 3 === 2 ? [0.15, 0.4, 0.66].map((x, i) => `<path d="M${w * x} ${h * 0.75}v-${h * (0.22 + i * 0.05)}l${w * 0.09}-${h * 0.09} ${w * 0.09} ${h * 0.09}v${h * (0.22 + i * 0.05)}z" fill="${dark}"/>`).join('') : '';
  return { w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${sky}"/>${sun}<path d="M0 ${h * 0.7}Q${w * 0.3} ${h * 0.45} ${w * 0.55} ${h * 0.68}T${w} ${h * 0.6}V${h}H0z" fill="${mid}"/>${homes}<path d="M0 ${h * 0.84}Q${w * 0.5} ${h * 0.7} ${w} ${h * 0.86}V${h}H0z" fill="${dark}"/>${rain}</svg>` };
}
// Two seconds of one of these pictures, sliding.
async function moving(n: number): Promise<Blob> {
  const img = new Image();
  img.src = 'data:image/svg+xml,' + encodeURIComponent(drawn(n).svg);
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 640, height: 360 }), g = c.getContext('2d')!;
  const rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), bits: Blob[] = [], from = performance.now();
  rec.ondataavailable = (e) => bits.push(e.data);
  const done = new Promise<void>((r) => { rec.onstop = () => r(); });
  rec.start();
  await new Promise<void>((r) => { const draw = () => { const t = performance.now() - from; g.drawImage(img, -40 + t / 60, -20, 700, 440); if (t < 2100) setTimeout(draw, 40); else r(); }; draw(); });
  rec.stop();
  await done;
  return new Blob(bits, { type: 'video/webm' });
}
const fail = (code: string, reason: string, message: string) => Object.assign(Error(message), { code: 'functions/' + code, details: { reason } });
const busy = () => fail('resource-exhausted', 'busy', 'Stock search is busy just now. Try again in a few minutes. Your own files are still here.');
const NAMES = ['Rainy window, glass, grey', 'Hills, evening, sun', 'Village street, houses', 'Storm, clouds, sky', 'Morning, field, light'];
const MAKERS = ['Ada Moss', 'Ben Hale', 'Cleo Park'];

export async function mockStock(name: string, d: any, uid?: string) {
  ((window as any).__stockAsked ??= []).push({ name, ...d });
  const read = async (path: string) => (await getDoc(doc(db, path))).data() as any;
  const [user, account, facts] = uid ? await Promise.all([read('users/' + uid), read('accounts/' + uid), read('admin/stock')]) : [];
  if (user?.role !== 'teacher') throw fail('permission-denied', '', 'Only teachers can search stock pictures.');
  if (account?.org && (await read('orgs/' + account.org))?.policy?.stock === false) throw fail('permission-denied', 'off', 'Stock pictures are off for your organisation. Its admins can turn them on in Rules.');
  if (!Object.values(facts?.services ?? {}).some((x: any) => x.set)) throw fail('failed-precondition', 'off', 'Stock pictures aren’t set up just now.');
  const mode = localStorage.getItem(name === 'stockSearch' ? 'mockStockSearch' : 'mockStockCopy');
  await new Promise((r) => setTimeout(r, mode === 'slow' ? 1500 : 120));
  if (mode === 'busy') throw busy();
  if (mode === 'down') throw name === 'stockSearch' ? fail('unavailable', 'unreachable', 'We couldn’t reach the stock library just now. Check your connection and try again.') : fail('unavailable', 'copy', 'We couldn’t add this picture. Try another one.');
  const one = (n: number) => {
    const { w, h, svg } = drawn(n), title = NAMES[n % 5], by = MAKERS[n % 3], page = `https://pixabay.com/photos/stand-in-${n}/`;
    return { id: String(n), service: 'pixabay', source: 'Pixabay', from: 'f'.repeat(64), title, by, page, thumb: 'data:image/svg+xml,' + encodeURIComponent(svg), w: w * 6, h: h * 6, credit: `“${title}” by ${by}, Pixabay Content License, via Pixabay. Source: ${page}` };
  };
  if (name === 'stockSearch' && d.kind === 'video') {
    return { pictures: d.words.trim().toLowerCase() === 'zzz' ? [] : Array.from({ length: 12 }, (_, i) => { const x = one(300 + i), page = `https://pixabay.com/videos/stand-in-${300 + i}/`; return { ...x, page, credit: x.credit.replace(/https.*$/, page), seconds: 8 + i * 7, preview: x.thumb }; }), more: false };
  }
  if (name === 'stockCopy' && d.to === 'video' && !mode) {
    const n = Number(d.id), film = n >= 300 && n < 400, x = one(n), id = `stock_pixabay_${film ? 'v' : 'p'}${n}_${uid}`;
    const credit = film ? x.credit.replace(/https.*$/, `https://pixabay.com/videos/stand-in-${n}/`) : x.credit;
    const blob = film ? await moving(n) : await (await fetch(x.thumb)).blob().then(async (b) => { const img = new Image(); img.src = x.thumb; await img.decode(); const c = Object.assign(document.createElement('canvas'), { width: 640, height: 427 }); c.getContext('2d')!.drawImage(img, 0, 0, 640, 427); return new Promise<Blob>((r) => c.toBlob((v) => r(v ?? b), 'image/jpeg', 0.9)); });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    const asset = { name: x.title, kind: film ? 'video' : 'image', duration: film ? 2 : 5, credit };
    await setDoc(doc(db, 'videoAssets', id, 'parts', '0'), { data: btoa(text), size: bytes.length });
    await setDoc(doc(db, 'videoAssets', id), { ...asset, owner: uid, ownerName: '', type: blob.type.split(';')[0], size: bytes.length, parts: 1, description: '', voice: '', org: '', readers: [], createdAt: Date.now(), ready: true });
    return { asset: { id, ...asset } };
  }
  if (name === 'stockSearch') {
    if (d.words.trim().toLowerCase() === 'zzz') return { pictures: [], more: false };
    const start = (d.page - 1) * 30 + (d.kind === 'drawing' ? 100 : d.kind === 'photo' ? 200 : 0);
    return { pictures: Array.from({ length: d.page > 1 ? 7 : 30 }, (_, i) => one(start + i)), more: d.page === 1 };
  }
  if (mode === 'space') throw fail('resource-exhausted', 'space', 'We couldn’t add this picture. There may not be enough space left for it. Delete something you don’t need, then add it again.');
  const n = Number(d.id), { w, h, svg } = drawn(n, 2), img = new Image();
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 });
  c.getContext('2d')!.drawImage(img, 0, 0, w * 2, h * 2);
  return { type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.9).split(',')[1], title: one(n).title, credit: one(n).credit };
}
