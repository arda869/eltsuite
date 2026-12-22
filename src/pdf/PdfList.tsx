import { useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import { FileLink } from '../lib/openFile';
import { ago } from '../lib/activity';
import { kvGet, kvSet } from '../search/kv';
import { Window } from '../components/Window';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { MAX_PDF, filePdfInfo, forgetPdf, loadPdf, openPdf } from './pdfData';
import { blankPdf, joinPdfs, newPdf, photosToPdf, type Paper } from './pageTools';
import { Ic, type IconName } from './screen/ui';
import './screen/list.css';

// The PDF app's own part of the shared file list: ways to start, dropping a file anywhere, and each
// PDF as a picture of its first page.
export function useView(): ['pictures' | 'list', (v: 'pictures' | 'list') => void] {
  const [v, set] = useState<'pictures' | 'list'>(() => { try { return localStorage.getItem('pdf.view') === 'list' ? 'list' : 'pictures'; } catch { return 'pictures'; } });
  return [v, (n) => { set(n); try { localStorage.setItem('pdf.view', n); } catch { /* it still changes */ } }];
}
const TOO_BIG = (n: string) => `“${n}” is over 30 MB, the most a PDF here can be. Make it smaller first, for example by saving it with smaller pictures.`;
const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name), isPhoto = (f: File) => /^image\//.test(f.type);
const nameOf = (f: File) => f.name.replace(/\.[^.]+$/, '') || 'PDF';

export function usePdfMaking(me: { uid: string; name: string } | null, setBusy: (s: string) => void, open: (to: string) => void) {
  const [error, setError] = useState(''), [joining, setJoining] = useState<'' | 'pdfs' | 'photos'>(''), [chosen, setChosen] = useState<File[]>([]);
  const up = useRef<HTMLInputElement>(null), photo = useRef<HTMLInputElement>(null);
  const run = async (saying: string, wrong: string, f: () => Promise<[string, Uint8Array]>): Promise<boolean> => {
    if (!me) return false;
    setError(''); setBusy(saying);
    try {
      const [title, bytes] = await f();
      if (bytes.length > MAX_PDF) { setError(TOO_BIG(title)); return false; }
      const id = await newPdf(me, title, bytes);
      open(`/doc/${id}`);
      return true;
    } catch (e) { if (!(e instanceof Error && /^(InvalidPDF|Password)Exception$/.test(e.name))) console.error('new pdf', e); setError(e instanceof Error && e.name === 'PasswordException' ? 'That PDF has a password. Save a copy without the password, then upload it.' : wrong); return false; }
    finally { setBusy(''); }
  };
  const upload = (f: File) => (f.size > MAX_PDF ? setError(TOO_BIG(f.name)) : void run(`Uploading ${f.name}…`, `We couldn’t open “${f.name}” as a PDF. It may be damaged. Try saving it again, then upload it.`, async () => [nameOf(f), new Uint8Array(await f.arrayBuffer())]));
  const photos = (l: File[]) => { setChosen(l); setJoining('photos'); };
  const fromPhotos = (l: File[], title: string, clean: boolean) => run(clean ? 'Cleaning up the photos…' : 'Making the pages…', 'We couldn’t use one of those photos. Try JPG or PNG pictures.', async () => [title, await photosToPdf(l, clean ? (await import('./screen/CleanScan')).cleanPicture : undefined)]);
  const blank = (p: Paper) => void run('Making the page…', 'We couldn’t make the PDF just now. Check your connection and try again.', async () => [p === 'plain' ? 'Blank page' : p === 'lined' ? 'Lined page' : 'Squared page', await blankPdf(p)]);
  const join = async (files: File[], title: string) => {
    const big = files.find((f) => f.size > MAX_PDF);
    if (big) { setError(TOO_BIG(big.name)); return false; }
    return run('Joining the PDFs…', 'We couldn’t join those PDFs. One of them may be damaged or have a password.', async () => [title, await joinPdfs(await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer()))))]);
  };
  const drop = (l: File[]) => {
    const pdfs = l.filter(isPdf), pics = l.filter(isPhoto);
    if (pdfs.length > 1) { setChosen(pdfs); setJoining('pdfs'); } else if (pdfs.length) upload(pdfs[0]); else if (pics.length) photos(pics); else setError('Drop a PDF or photos here. Other files go in My Files.');
  };
  const paper: MenuItem[] = [{ label: 'Plain', drawn: <Ic n="blank" />, onClick: () => blank('plain') }, { label: 'Lined', drawn: <Ic n="lined" />, onClick: () => blank('lined') }, { label: 'Squared', drawn: <Ic n="pages" />, onClick: () => blank('squared') }];
  const menu: MenuItem[] = [{ label: 'Upload a PDF', drawn: <Ic n="upload" />, onClick: () => up.current?.click() }, { label: 'Make one from photos', drawn: <Ic n="photo" />, onClick: () => photo.current?.click() }, { label: 'Join PDFs', drawn: <Ic n="copy" />, onClick: () => (setChosen([]), setJoining('pdfs')) }, 'sep', ...paper.map((p) => (p === 'sep' ? p : { ...p, label: `${p.label} page` }))];
  const inputs = <><input ref={up} type="file" accept="application/pdf,.pdf" hidden aria-label="Upload a PDF" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) upload(f); }} /><input ref={photo} type="file" accept="image/*" multiple hidden aria-label="Choose photos" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) photos(l); }} /></>;
  return { error, forget: () => setError(''), joining, setJoining, chosen, setChosen, join, fromPhotos, drop, paper, menu, inputs, upload: () => up.current?.click(), photos: () => photo.current?.click() };
}
export type Making = ReturnType<typeof usePdfMaking>;

export function PdfStarts({ making, busy }: { making: Making; busy: boolean }) {
  const list: [IconName, string, string, (el: HTMLElement) => void, boolean?][] = [['upload', 'Upload a PDF', 'Or drop it anywhere on this page', making.upload], ['photo', 'Make one from photos', 'Paper worksheets, the board or homework', making.photos], ['copy', 'Join PDFs', 'Put two or more files together', () => (making.setChosen([]), making.setJoining('pdfs'))], ['blank', 'Start with a blank page', 'Plain, lined or squared', (el) => openMenuAt(el, making.paper), true]];
  return <div className="pl-starts">{list.map(([n, t, about, run, menu]) => <button key={t} type="button" disabled={busy} aria-haspopup={menu ? 'menu' : undefined} onClick={(e) => run(e.currentTarget)}><i><Ic n={n} size={20} /></i><span><b>{t}</b><span>{about}</span></span></button>)}</div>;
}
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
  return on ? <div className="pl-drop" role="status"><span><Ic n="file" size={24} /> Drop a PDF or photos to open them here</span></div> : null;
}
function Small({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
  return url ? <img src={url} alt="" /> : null;
}
export function JoinPdfs({ making, photos, onClose }: { making: Making; photos: boolean; onClose: () => void }) {
  const [clean, setClean] = useState(true), [files, setFiles] = useState(making.chosen), [title, setTitle] = useState(''), [busy, setBusy] = useState(false), pick = useRef<HTMLInputElement>(null);
  const move = (i: number, d: number) => setFiles((l) => { const o = [...l], [f] = o.splice(i, 1); o.splice(i + d, 0, f); return o; });
  const plain = photos ? (files.length === 1 ? nameOf(files[0]) : 'Photos of pages') : files.map(nameOf).join(' and ').slice(0, 90), name = title.trim() || plain, one = photos ? 'photo' : 'PDF', few = files.length < (photos ? 1 : 2);
  const go = async () => { setBusy(true); const ok = photos ? await making.fromPhotos(files, name, clean) : await making.join(files, name); setBusy(false); if (ok) onClose(); };
  return (
    <Window title={photos ? 'Make a PDF from photos' : 'Join PDFs'} kicker="PDF" icon={<Ic n={photos ? 'photo' : 'copy'} size={20} />} color="#a6463a" size="sm" onClose={onClose} closeDisabled={busy} outsideCloses={!files.length}
      actions={<><button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={few || busy} onClick={() => void go()}>{photos ? (busy ? 'Making…' : 'Make the PDF') : busy ? 'Joining…' : files.length > 1 ? `Join ${files.length} PDFs` : 'Join'}</button></>}>
      <p>{photos ? 'Each photo becomes a page, in this order.' : 'They go one after the other, in this order. The files you choose aren’t changed.'}</p>
      {files.length > 0 && <ol className="pl-join">{files.map((f, i) => <li key={f.name + i}><b>{i + 1}</b>{photos && <Small file={f} />}<span>{f.name}</span><button type="button" className="pds-ib up" aria-label={`Move ${f.name} up`} disabled={!i} onClick={() => move(i, -1)}><Ic n="next" size={16} /></button><button type="button" className="pds-ib down" aria-label={`Move ${f.name} down`} disabled={i === files.length - 1} onClick={() => move(i, 1)}><Ic n="next" size={16} /></button><button type="button" className="pds-ib" aria-label={`Leave out ${f.name}`} onClick={() => setFiles((l) => l.filter((_, k) => k !== i))}><Ic n="close" size={16} /></button></li>)}</ol>}
      <button type="button" className="btn" onClick={() => pick.current?.click()}>{files.length ? 'Add more' : 'Choose'} {one}s</button>
      {photos && <label className="pds-switch"><span>Clean them up<small>Straightens each page, and takes away the desk and the shadows. It happens on your computer.</small></span><input type="checkbox" className="switch" checked={clean} onChange={(e) => setClean(e.target.checked)} /></label>}
      {!few && <label className="field"><span>Name</span><input value={title} maxLength={120} placeholder={plain} onChange={(e) => setTitle(e.target.value)} /></label>}
      {making.error && <p className="error" role="alert">{making.error}</p>}
      <input ref={pick} type="file" accept={photos ? 'image/*' : 'application/pdf,.pdf'} multiple hidden aria-label={`Choose ${one}s`} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; setFiles((o) => [...o, ...l]); }} />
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
export function PdfCard({ id, at, to, title, who, people, star, setStar, menu }: { id: string; at: number; to: string; title: string; who: string; people: number; star: boolean; setStar: () => void; menu: MenuItem[] }) {
  const ref = useRef<HTMLLIElement>(null), [s, set] = useState<Shot | null>(null), [none, setNone] = useState(false);
  useEffect(() => {
    let live = true;
    const key = `pdf-first:${auth.currentUser?.uid ?? ''}:${id}`, io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      void kvGet<Shot>(key).then((k) => {
        if (!live) return;
        if (k) set(k);
        if (k?.at === at) return;
        line.push(async () => { if (!live) return; const made = await shot(id).catch(() => null); if (!made) { if (live && !k) setNone(true); return; } await kvSet(key, { ...made, at }); if (live) set({ ...made, at }); });
        next();
      });
    }, { rootMargin: '200px' });
    if (ref.current) io.observe(ref.current);
    return () => { live = false; io.disconnect(); };
  }, [id, at]);
  return (
    <li ref={ref} className="pl-card" onContextMenu={(e) => openMenu(e, menu)}>
      <FileLink to={to} className="pl-open">
        <span className="pl-pic">{s ? <img src={s.url} alt="" /> : <span className={none ? 'pl-none' : 'pl-wait'}>{none && <Ic n="file" size={32} />}</span>}</span>
        <b>{title}</b>
        <span className="pl-about">{s ? `${s.pages} ${s.pages === 1 ? 'page' : 'pages'}` : ''}{s && at ? ' · ' : ''}{at ? ago(at) : ''}</span>
        {(who || people > 0) && <span className={'pl-chip' + (people ? ' shared' : '')}>{who ? `From ${who}` : `Shared with ${people} ${people === 1 ? 'person' : 'people'}`}</span>}
      </FileLink>
      <span className="pl-acts">
        <button type="button" className={star ? 'on' : ''} aria-pressed={star} aria-label={star ? `Remove the star from ${title}` : `Star ${title}`} data-tip={star ? 'Starred' : 'Star'} onClick={setStar}><svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" fill={star ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg></button>
        <button type="button" aria-label={`More for ${title}`} data-tip="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, menu)}><Ic n="more" size={18} /></button>
      </span>
    </li>
  );
}
