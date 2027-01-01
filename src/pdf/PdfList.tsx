import { usePhone } from '../lib/useMedia';
import { PhotoRows, usePhotos } from '../components/phone/Photos';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { auth } from '../lib/firebase';
import { kvGet, kvSet } from '../search/kv';
import { Window } from '../components/Window';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { MAX_PDF, filePdfInfo, forgetPdf, loadPdf, openPdf } from './pdfData';
import type { MakeCard } from '../startPages/MakeRow';
import { BlankPage, UploadPage } from '../startPages/Preview';
import { TEMPLATES } from '../startPages/catalogue';
import { tooBig, type useMake } from '../startPages/useMake';
import { joinPdfs, newPdf, photosToPdf } from './pageTools';
import { Ic, type IconName } from './screen/ui';
import './screen/list.css';

// The PDF app's own part of the shared start page: its ways to start, dropping a file anywhere, and the
// picture of a PDF's first page on its card.
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name), isPhoto = (f: File) => /^image\//.test(f.type);
const nameOf = (f: File) => f.name.replace(/\.[^.]+$/, '') || 'PDF';
const PAPER = ['blank', 'lined', 'squared', 'dotted'].map((id) => TEMPLATES.pdf.find((t) => t.id === id)!);
const Art = ({ n }: { n: IconName }) => <span className="mk-paper mk-blank" data-light-ok="" aria-hidden="true"><Ic n={n} size={34} w={1.5} /></span>;

export function usePdfMaking(starter: ReturnType<typeof useMake>) {
  const [joining, setJoining] = useState<'' | 'pdfs' | 'photos'>(''), [chosen, setChosen] = useState<File[]>([]);
  const phone = usePhone();
  const up = useRef<HTMLInputElement>(null);
  const run = (doing: string, wrong: string, title: string, make: () => Promise<Uint8Array>) => starter.run(doing, wrong, async (me) => {
    const bytes = await make();
    if (bytes.length > MAX_PDF) throw new Error(tooBig(title), { cause: 'say' });
    return newPdf(me, title, bytes);
  });
  const photos = (l: File[]) => { setChosen(l); setJoining('photos'); }, joinPick = () => { setChosen([]); setJoining('pdfs'); };
  const ask = usePhotos(photos, { title: 'Make a PDF from photos', many: true, label: 'Choose photos' });
  const fromPhotos = (l: File[], title: string, clean: boolean) => run(clean ? 'Cleaning up the photos…' : 'Making the pages…', 'We couldn’t use one of those photos. Try JPG or PNG pictures.', title, async () => photosToPdf(l, clean ? (await import('./screen/CleanScan')).cleanPicture : undefined));
  const join = (files: File[], title: string) => run('Joining the PDFs…', 'We couldn’t join those PDFs. One of them may be damaged, protected or have a password.', title, async () => {
    const big = files.find((f) => f.size > MAX_PDF);
    if (big) throw new Error(tooBig(big.name), { cause: 'say' });
    return joinPdfs(await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer()))));
  });
  const drop = (l: File[]) => {
    const pdfs = l.filter(isPdf), pics = l.filter(isPhoto);
    if (pdfs.length > 1) { setChosen(pdfs); setJoining('pdfs'); } else if (!pdfs.length && pics.length) photos(pics); else if (l.length) void starter.uploadPdf(pdfs[0] ?? l[0]);
  };
  const paper = (one = ''): MenuItem[] => PAPER.map((t) => ({ label: one ? t.name : t.name.replace(/ page$/, ''), drawn: <Ic n={t.id === 'blank' ? 'blank' : t.id === 'lined' ? 'lined' : 'pages'} />, onClick: () => starter.fromTemplate(t, document.body) }));
  const menu: MenuItem[] = [{ label: 'Upload a PDF', drawn: <Ic n="upload" />, onClick: () => up.current?.click() }, { label: 'Make one from photos', drawn: <Ic n="photo" />, onClick: ask.open }, { label: 'Join PDFs', drawn: <Ic n="copy" />, onClick: joinPick }, 'sep', ...paper('page')];
  // Four ways to start, then pages ready to write on.
  const cards: MakeCard[] = [
    { id: 'new', name: 'Upload a PDF', about: phone ? 'From this device' : 'Or drop the PDF anywhere here', art: <UploadPage />, onPick: () => up.current?.click() },
    { id: 'photos', name: 'Make one from photos', about: 'Worksheets, the board, learners’ work', art: <Art n="photo" />, onPick: ask.open },
    { id: 'join', name: 'Join PDFs', about: 'Put two or more together', art: <Art n="copy" />, onPick: joinPick },
    { id: 'blank', name: 'Blank page', about: 'Plain, lined, squared or dotted', art: <BlankPage />, menu: true, onPick: (el) => openMenuAt(el, paper()) },
    ...TEMPLATES.pdf.filter((t) => !PAPER.includes(t)).map((t) => starter.card(t)),
  ];
  const inputs = <><input ref={up} type="file" accept="application/pdf,.pdf" hidden aria-label="Upload a PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void starter.uploadPdf(f); }} />{ask.fields}</>;
  return { joining, setJoining, chosen, join, fromPhotos, drop, menu, cards, inputs };
}
export type Making = ReturnType<typeof usePdfMaking>;

export function PdfDrop({ onDrop }: { onDrop: (l: File[]) => void }) {
  const [on, setOn] = useState(false), f = useRef(onDrop);
  f.current = onDrop;
  useEffect(() => {
    let deep = 0;
    const files = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files') && !document.querySelector('.wn-back');
    const enter = (e: DragEvent) => { if (files(e)) { deep++; setOn(true); } }, leave = (e: DragEvent) => { if (files(e) && --deep <= 0) { deep = 0; setOn(false); } }, over = (e: DragEvent) => { if (files(e)) e.preventDefault(); };
    const drop = (e: DragEvent) => { if (!files(e)) return; e.preventDefault(); deep = 0; setOn(false); f.current([...(e.dataTransfer?.files ?? [])]); };
    window.addEventListener('dragenter', enter); window.addEventListener('dragleave', leave); window.addEventListener('dragover', over); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragenter', enter); window.removeEventListener('dragleave', leave); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);
  return on ? <div className="pl-drop" role="status"><span><Ic n="file" size={24} /> Drop a PDF or photos here</span></div> : null;
}
function Small({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return url ? <img src={url} alt="" /> : null;
}
export function JoinPdfs({ making, photos, onClose }: { making: Making; photos: boolean; onClose: () => void }) {
  const [clean, setClean] = useState(true), [files, setFiles] = useState(making.chosen), [title, setTitle] = useState(''), [busy, setBusy] = useState(false), pick = useRef<HTMLInputElement>(null);
  const more = usePhotos((l) => setFiles((o) => [...o, ...l]), { title: 'Add photos', many: true, label: 'Choose photos' });
  const move = (i: number, d: number) => setFiles((l) => { const o = [...l], [f] = o.splice(i, 1); o.splice(i + d, 0, f); return o; });
  const plain = photos ? (files.length === 1 ? nameOf(files[0]) : 'Photos of pages') : files.map(nameOf).join(' and ').slice(0, 90), name = title.trim() || plain, one = photos ? 'photo' : 'PDF', few = files.length < (photos ? 1 : 2);
  const go = async () => { setBusy(true); const ok = photos ? await making.fromPhotos(files, name, clean) : await making.join(files, name); setBusy(false); if (ok) onClose(); };
  return (
    <Window steady title={photos ? 'Make a PDF from photos' : 'Join PDFs'} size="sm" onClose={onClose} closeDisabled={busy} outsideCloses={!files.length}
      actions={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={few || busy} onClick={() => void go()}>{photos ? (busy ? 'Making…' : 'Make the PDF') : busy ? 'Joining…' : files.length > 1 ? `Join ${files.length} PDFs` : 'Join'}</button></>}>
      <p>{photos ? 'Each photo becomes a page, in this order.' : 'The PDFs are joined in this order. The files you choose stay as they are.'}</p>
      {files.length > 0 && <ol className="pl-join">{files.map((f, i) => <li key={f.name + i}><b>{i + 1}</b>{photos && <Small file={f} />}<span>{f.name}</span><button type="button" className="pds-ib up" aria-label={`Move ${f.name} up`} disabled={!i} onClick={() => move(i, -1)}><Ic n="next" size={16} /></button><button type="button" className="pds-ib down" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1} onClick={() => move(i, 1)}><Ic n="next" size={16} /></button><button type="button" className="pds-ib" aria-label={`Leave out ${f.name}`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><Ic n="close" size={16} /></button></li>)}</ol>}
      {photos && more.phone ? <PhotoRows photos={more} again={files.length > 0} disabled={busy} /> : <button type="button" className="btn" onClick={() => (photos ? more.choose() : pick.current?.click())}>{files.length ? 'Add more' : 'Choose'} {one}s</button>}
      {photos && <label className="pds-switch"><span>Clean up the photos<small>Straightens each page and removes the desk and shadows. The cleaning happens on your {more.phone ? 'phone' : 'computer'}.</small></span><input type="checkbox" className="switch" checked={clean} onChange={(e) => setClean(e.target.checked)} /></label>}
      {!few && <label className="field"><span>Name</span><input value={title} maxLength={120} placeholder={plain} onChange={(e) => setTitle(e.target.value)} /></label>}
      {photos ? more.fields : <input ref={pick} type="file" accept="application/pdf,.pdf" multiple hidden aria-label="Choose PDFs" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; setFiles((o) => [...o, ...l]); }} />}
    </Window>
  );
}

// The first page as a small picture, kept in this browser until the file changes. Two are made at a time.
type Shot = { at: number; url: string; pages: number };
const line: (() => Promise<void>)[] = [];
let going = 0;
const next = () => { while (going < 2 && line.length) { going++; void line.shift()!().finally(() => { going--; next(); }); } };
async function shot(id: string): Promise<Omit<Shot, 'at'> | null> {
  const info = (await filePdfInfo(id)) as ({ pages: { w: number; h: number }[]; rev?: number }) | null;
  if (!info) return null;
  const src = 'file:' + id, pdf = await openPdf((await loadPdf(src, '', info.rev ?? 0)).slice());
  try {
    const pg = await pdf.getPage(1), vp = pg.getViewport({ scale: 440 / pg.getViewport({ scale: 1 }).width }), c = document.createElement('canvas');
    c.width = 440; c.height = Math.round(Math.min(vp.height, 620));
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: g, viewport: vp } as Parameters<typeof pg.render>[0]).promise;
    return { url: c.toDataURL('image/jpeg', 0.82), pages: info.pages.length };
  } finally { void (pdf as unknown as { loadingTask?: { destroy: () => Promise<void> } }).loadingTask?.destroy(); forgetPdf(src); }
}
// How many pages a PDF has, for its row. Known in this browser once the PDF has been open or shown as a card, and only
// while the file hasn't changed since: the list never reads a file to count them.
const pagesKey = (id: string) => `pdf-pages:${auth.currentUser?.uid ?? ''}:${id}`;
type Counted = { at: number; pages: number };
export const notePages = (id: string, at: number, pages: number) => void kvSet(pagesKey(id), { at, pages } satisfies Counted);
export function usePdfPages(files: { id: string; at: number }[]): Record<string, number> {
  const [known, setKnown] = useState<Record<string, number>>({}), key = files.map((f) => `${f.id}@${f.at}`).join(' ');
  useEffect(() => {
    let live = true;
    void Promise.all(files.map(async (f) => [f.id, (await kvGet<Counted>(pagesKey(f.id)).catch(() => undefined))] as const)).then((all) => {
      if (live) setKnown(Object.fromEntries(all.flatMap(([id, k]) => (k && k.at === files.find((f) => f.id === id)!.at ? [[id, k.pages]] : []))));
    });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return known;
}
/** A PDF's first page on its card; `instead` (the drawn page) until it is ready, and when it can't be made. */
export function PdfPicture({ id, at, instead }: { id: string; at: number; instead: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null), [s, set] = useState<Shot | null>(null);
  useEffect(() => {
    let live = true;
    const key = `pdf-first:${auth.currentUser?.uid ?? ''}:${id}`, io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      void kvGet<Shot>(key).then((k) => {
        if (!live) return;
        if (k) set(k);
        if (k?.at === at) return;
        line.push(async () => { if (!live) return; const made = await shot(id).catch(() => null); if (!made) return; await kvSet(key, { ...made, at }); notePages(id, at, made.pages); if (live) set({ ...made, at }); });
        next();
      });
    }, { rootMargin: '200px' });
    if (ref.current) io.observe(ref.current);
    return () => { live = false; io.disconnect(); };
  }, [id, at]);
  return <span ref={ref} className="pl-pic">{s ? <><img src={s.url} alt="" draggable={false} /><span className="pl-n">{s.pages} {s.pages === 1 ? 'page' : 'pages'}</span></> : instead}</span>;
}
