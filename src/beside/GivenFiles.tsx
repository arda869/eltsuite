import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { UiIcon } from '../components/UiIcon';
import { SoundPlayer } from '../media/Player';
import { formatBytes } from '../lib/archive';
import { download } from '../lib/fileJobs';
import { extOf } from '../lib/fileStore';
import { openPictures } from '../lib/pictures';
import { toolOf } from '../lib/itemKind';
import type { Item } from '../lib/classes';
import { fileWords, listThings, readThing, type Thing } from './files';

// A file or a folder of the teacher's, in a class. What is in it is asked for each time it opens, so it always follows My Files.
const PdfPages = lazy(() => import('./PdfPages').then((m) => ({ default: m.PdfPages })));

const ICON: Record<Thing['kind'], string> = { file: 'page', pdf: 'page', image: 'picture', audio: 'mic', video: 'video' };
const WHAT: Record<Thing['kind'], string> = { file: 'File', pdf: 'PDF', image: 'Picture', audio: 'Recording', video: 'Video' };
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/webm': 'webm', 'video/mp4': 'mp4', 'video/webm': 'webm', 'application/pdf': 'pdf' };
/** The name it is saved under: as the teacher called it, with the ending its kind has. */
const fileName = (t: Thing, type: string) => { const x = extOf(t.file) || EXT[type.split(';')[0]] || '', name = t.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'File'; return x && !name.toLowerCase().endsWith('.' + x) ? `${name}.${x}` : name; };

export function Files({ classId, item, teacher }: { classId: string; item: Item; teacher?: boolean }) {
  const kind = toolOf(item) === 'folder' ? 'folder' as const : 'file' as const;
  const [got, setGot] = useState<Awaited<ReturnType<typeof listThings>> | null>(null), [error, setError] = useState(''), [open, setOpen] = useState<{ id: string; url: string; pdf?: boolean } | null>(null), [busy, setBusy] = useState('');
  const blobs = useRef(new Map<string, Promise<Blob>>()), urls = useRef<string[]>([]);
  const load = useCallback(() => { setError(''); listThings(classId, item.id, kind).then(setGot, (e) => { console.error(e); setError(fileWords(e) || 'We couldn’t open this just now. Check your connection and try again.'); }); }, [classId, item.id, kind]);
  useEffect(() => { blobs.current.clear(); load(); }, [load]);
  useEffect(() => { const mine = urls.current; return () => mine.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const read = (t: Thing) => {
    const had = blobs.current.get(t.id);
    if (had) return had;
    const p = readThing(classId, item.id, t);
    p.catch(() => blobs.current.delete(t.id));
    blobs.current.set(t.id, p);
    return p;
  };
  const save = (t: Thing) => void download(t.name, async () => { const b = await read(t); (await import('../lib/worksheet')).saveBlob(fileName(t, b.type), b); });
  const things = got?.things ?? [], can = things.filter((t) => !t.link);
  const show = async (t: Thing) => {
    if (t.kind === 'image') return openPictures(things.filter((x) => x.kind === 'image' && !x.link).map((x) => ({ key: x.id, name: x.name, own: true, load: async () => URL.createObjectURL(await read(x)), download: async () => save(x) })), t.id);
    if (open?.id === t.id) return setOpen(null);
    if (busy) return;
    setBusy(t.id);
    try { const url = URL.createObjectURL(await read(t)); urls.current.push(url); setOpen({ id: t.id, url, pdf: t.kind === 'pdf' }); }
    catch (e) { console.error(e); setError(fileWords(e) || 'We couldn’t open this file. Check your connection and try again.'); }
    setBusy('');
  };
  const all = () => void download(item.title, async (at) => {
    const { zipSync } = await import('fflate'), files: Record<string, Uint8Array> = {};
    for (const [n, t] of can.entries()) {
      at(n / can.length);
      const b = await read(t), name = fileName(t, b.type), dot = name.lastIndexOf('.'), dir = t.folder ? t.folder + '/' : '';
      let path = dir + name;
      for (let k = 2; files[path]; k++) path = dir + (dot > 0 ? `${name.slice(0, dot)} (${k})${name.slice(dot)}` : `${name} (${k})`);
      files[path] = new Uint8Array(await b.arrayBuffer());
    }
    (await import('../lib/worksheet')).saveBlob(`${item.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Folder'}.zip`, new Blob([zipSync(files, { level: 0 })] as BlobPart[], { type: 'application/zip' }));
  });
  if (error && !got) return <div className="ma-empty" role="alert"><strong>{error}</strong><button type="button" className="btn" onClick={load}>Try again</button></div>;
  if (!got) return <p className="placeholder" role="status">One moment…</p>;
  if (!things.length) return <div className="ma-empty"><strong>{kind === 'folder' ? 'This folder is empty' : 'This file isn’t here any more'}</strong><span className="hint">{!teacher ? 'Ask your teacher about it.' : got.mine && kind === 'folder' ? 'Put files in the folder in My Files, and they appear here.' : 'It was taken out of My Files, or the teacher whose it is has left the class. Learners see that it’s gone. You can delete it from the class.'}</span></div>;
  const pdf = open?.pdf ? things.find((t) => t.id === open.id) : undefined;
  if (pdf && open) return <section className="bs-pdf" aria-label={pdf.name}><div className="bs-pdf-bar"><button type="button" className="btn" onClick={() => setOpen(null)}><UiIcon name="back" size={16} /> Back to the {kind}</button><strong>{pdf.name}</strong><button type="button" className="btn" onClick={() => save(pdf)}>Download</button></div><Suspense fallback={<p className="placeholder" role="status">Opening the PDF…</p>}><PdfPages src={open.url} name={pdf.name} /></Suspense></section>;
  let folder = '';
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {teacher && kind === 'folder' && <p className="hint">Learners see what is in this folder now. Files you add to it in My Files appear here too.</p>}
      {can.length > 1 && <p className="bs-all"><span className="hint">{can.length} files</span><button type="button" className="btn" onClick={all}><UiIcon name="download" size={16} /> Download all</button></p>}
      <ul className="bs-things">
        {things.map((t) => {
          const head = t.folder !== folder ? (folder = t.folder) : null, plays = t.kind === 'audio' || t.kind === 'video', opens = plays || t.kind === 'pdf' || t.kind === 'image';
          return <li key={t.id}>
            {head !== null && <h2 className="bs-in">{head.split('/').join(' › ')}</h2>}
            <div className="bs-thing">
              <UiIcon name={ICON[t.kind]} size={20} />
              <span className="bs-thing-n"><strong>{t.name}</strong><small>{[t.kind === 'file' ? extOf(t.file).toUpperCase() || 'File' : WHAT[t.kind], t.size ? formatBytes(t.size) : ''].filter(Boolean).join(' · ')}</small></span>
              {t.link ? <a className="btn" href={t.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${t.name}, on another website`}>Open</a> : <>
                {opens && <button type="button" className="btn" aria-label={`${plays ? (open?.id === t.id ? 'Close' : 'Play') : 'Open'} ${t.name}`} aria-expanded={plays ? open?.id === t.id : undefined} disabled={busy === t.id} onClick={() => void show(t)}>{busy === t.id ? 'Opening…' : plays ? (open?.id === t.id ? 'Close' : 'Play') : 'Open'}</button>}
                <button type="button" className="btn" aria-label={`Download ${t.name}`} onClick={() => save(t)}>Download</button>
              </>}
            </div>
            {open?.id === t.id && (t.kind === 'audio' ? <SoundPlayer url={open.url} title={t.name} id={t.id} /> : t.kind === 'video' && <video className="bs-video" src={open.url} controls playsInline aria-label={t.name} />)}
          </li>;
        })}
      </ul>
    </>
  );
}
