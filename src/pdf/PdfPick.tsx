import { useRef, useState } from 'react';
import * as Y from 'yjs';
import { yXmlFragmentToProsemirrorJSON } from 'y-prosemirror';
import type { JSONContent } from '@tiptap/react';
import { useAuth } from '../lib/auth';
import { useMyDocs } from '../lib/sharedDocs';
import { RtdbProvider } from '../collab/provider';
import { MAX_PDF, filePdfInfo, loadPdf, openPdf, pageSizes, saveClassPdf, type PageSize } from './pdfData';
import { keptEdits } from './edit/records';
import { gapBoxes } from './gapBoxes';
import { newId } from '../lib/tasks';
import { FileIcon } from '../components/FileIcon';
import { AddWindow } from '../components/AddWindow';
import { UiIcon } from '../components/UiIcon';
import '../components/work-windows.css';

// Adding a PDF to a task: one from Files, with its text boxes and highlights, or a new upload.
// The lesson gets its own copy, so learners in the class can open it and the tasks in its boxes
// are part of the task.

type Unit = { name: string; from: number; to: number };
async function blockOf(docKey: string, uid: string): Promise<{ notes: JSONContent[]; units: Unit[] }> {
  const doc = new Y.Doc();
  const p = new RtdbProvider(docKey, doc, uid);
  try {
    await new Promise<void>((res) => {
      p.whenSynced(() => res());
      window.setTimeout(res, 8000);
    });
    const json = yXmlFragmentToProsemirrorJSON(doc.getXmlFragment('default')) as JSONContent;
    const b = json.content?.[0];
    return { notes: (b?.content ?? []) as JSONContent[], units: ((b?.attrs?.units as Unit[]) ?? []) as Unit[] };
  } finally {
    p.destroy();
    doc.destroy();
  }
}

type ChosenPdf = { id?: string; title: string; bytes: Uint8Array; pages: PageSize[]; units: Unit[]; notes: JSONContent[]; gaps?: JSONContent[] };
type PdfSource = 'mine'|'upload'|'shared'|'link';
export function PdfPick({ classId, onPick, onClose }: { classId: string; onPick: (node: JSONContent) => void; onClose: () => void }) {
  const { user } = useAuth();
  const { mine, withMe } = useMyDocs(user?.uid);
  const [source, setSource] = useState<PdfSource>('mine'), [query, setQuery] = useState(''), [url, setUrl] = useState('');
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState<ChosenPdf | null>(null);
  const [range, setRange] = useState<[number, number]>([1, 1]);
  const prepare = (pdf: ChosenPdf) => { setChosen(pdf); setRange([1, pdf.pages.length]); };
  const choose = async (id: string, title: string, docKey: string) => {
    if (!user || !classId || busy) return;
    setBusy('Opening the PDF…'); setError('');
    try {
      const [bytes, info, content] = await Promise.all([loadPdf('file:' + id), filePdfInfo(id), blockOf(docKey, user.uid)]);
      const pages = info?.pages ?? await pageSizes(await openPdf(bytes));
      // Gaps made in its words become boxes to write in.
      const kept = await keptEdits(id, info?.rev ?? null), gaps = kept ? await gapBoxes({ src: 'file:' + id, rev: kept.rev }, kept.edits, pages.map((_, i) => i), pages, newId) : [];
      prepare({id,title,bytes,pages,...content,gaps});
    } catch { setError('We couldn’t open the PDF. Try again.'); } finally { setBusy(''); }
  };
  const upload = async (file: File) => {
    if (busy) return;
    setError('');
    if (file.size > MAX_PDF) return setError('That PDF is larger than 30 MB. Save it with smaller pictures and try again.');
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return setError('Choose a PDF file.');
    setBusy('Opening the PDF…');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pages = await pageSizes(await openPdf(bytes));
      prepare({title:file.name.replace(/\.pdf$/i,''),bytes,pages,units:[],notes:[]});
      setSource('upload');
    } catch { setError('We couldn’t open that file as a PDF.'); } finally { setBusy(''); }
  };
  const fromLink = async () => {
    if (busy) return;
    setError('');
    let link: URL;
    try { link = new URL(url); if (link.protocol !== 'https:') throw new Error(); } catch { return setError('Enter an https link to a PDF.'); }
    setBusy('Opening the PDF link…');
    try {
      const response = await fetch(link.href);
      if (!response.ok) throw new Error();
      if (Number(response.headers.get('content-length')) > MAX_PDF) throw new Error('large');
      const reader = response.body?.getReader();
      if (!reader) throw new Error();
      const parts: Uint8Array[] = []; let total = 0;
      for (;;) { const chunk = await reader.read(); if (chunk.done) break; total += chunk.value.length; if (total > MAX_PDF) { await reader.cancel(); throw new Error('large'); } parts.push(chunk.value); }
      const bytes = new Uint8Array(total); let at = 0; for (const part of parts) { bytes.set(part,at); at += part.length; }
      const pages = await pageSizes(await openPdf(bytes));
      prepare({title:decodeURIComponent(link.pathname.split('/').pop() || 'PDF').replace(/\.pdf$/i,''),bytes,pages,units:[],notes:[]});
    } catch (e) { setError(e instanceof Error && e.message === 'large' ? 'That PDF is larger than 30 MB.' : 'That site didn’t send a PDF we can read. Download the file and choose Upload.'); } finally { setBusy(''); }
  };
  const add = async () => {
    if (!chosen || !classId || busy) return;
    setBusy('Copying the PDF into the class…'); setError('');
    try {
      const first = range[0] - 1, last = range[1] - 1;
      const pages = chosen.pages.slice(first,last + 1);
      const notes = [...(chosen.gaps ?? []), ...chosen.notes].filter(node => (Number(node.attrs?.page) || 0) >= first && (Number(node.attrs?.page) || 0) <= last).map(node => ({...node,attrs:{...node.attrs,page:(Number(node.attrs?.page) || 0) - first}}));
      // Only the pages chosen go into the lesson: the rest of the file (its answer pages, perhaps) stays with the teacher.
      const some = pages.length !== chosen.pages.length, bytes = some ? await import('./pageTools').then(m => m.onlyPages(chosen.bytes,pages.map((_,i) => first + i))) : chosen.bytes;
      const mediaId = await saveClassPdf(classId,bytes,pages,chosen.title);
      const part = some ? first === last ? ` (page ${first + 1})` : ` (pages ${first + 1}–${last + 1})` : '';
      onPick({type:'pdfBlock',attrs:{src:'media:' + mediaId,pages,title:chosen.title + part,...(chosen.id ? {from:chosen.id} : {}),inLesson:true,first:0,...(first ? {begins:first} : {})},content:notes});
    } catch { setError('We couldn’t add the PDF. Try again.'); } finally { setBusy(''); }
  };
  const files = (source === 'shared' ? withMe : mine)?.filter(file => file.kind === 'pdf' && file.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <AddWindow title="Add a PDF" sources={[{k:'mine',label:'My Files',icon:'folder',about:'Choose a PDF. Your lesson gets a separate copy with its text boxes and highlights.'},{k:'upload',label:'Upload',icon:'upload',about:'Drop or paste a PDF anywhere in this window. Up to 30 MB.'},{k:'shared',label:'Shared with me',icon:'groups',about:'PDFs that other people have shared with you.'},{k:'link',label:'From a link',icon:'link',about:'Use a direct https link to a PDF.'}]} source={source} onSource={setSource} onClose={() => !busy && onClose()} onDropFiles={files => files[0] && void upload(files[0])} status={busy || error || (chosen ? `${chosen.title} · ${range[1] - range[0] + 1} of ${chosen.pages.length} pages selected` : 'Choose a PDF to select its pages.')} options={<div className="library-options">{chosen && <><label className="field"><span>Pages</span><input type="number" min={1} max={chosen.pages.length} value={range[0]} style={{width:64}} aria-label="From page" disabled={!!busy} onChange={e => {const start = Math.max(1,Math.min(chosen.pages.length,Number(e.target.value) || 1));setRange([start,Math.max(start,range[1])]);}}/></label><label className="field"><span>to</span><input type="number" min={range[0]} max={chosen.pages.length} value={range[1]} style={{width:64}} aria-label="To page" disabled={!!busy} onChange={e => setRange([range[0],Math.max(range[0],Math.min(chosen.pages.length,Number(e.target.value) || range[0]))])}/></label><button type="button" className="btn small-btn" disabled={!!busy} onClick={() => setRange([1,chosen.pages.length])}>All pages</button></>}<span style={{flex:1}}/><button type="button" className="btn" disabled={!!busy} onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!chosen || !!busy || !classId} onClick={() => void add()}>Add {chosen ? range[1] - range[0] + 1 : ''} {chosen && range[1] === range[0] ? 'page' : 'pages'}</button></div>}>
    <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={e => {if (e.target.files?.[0]) void upload(e.target.files[0]);e.target.value = '';}}/>
    {(source === 'mine' || source === 'shared') && <><span className="ma-search-wrap"><UiIcon name="search" size={15}/><input className="ma-search" type="search" aria-label="Search PDFs" placeholder="Search PDFs" value={query} onChange={e => setQuery(e.target.value)}/></span><div className="library-task-list">{files === undefined || files === null ? <p role="status" className="hint">Opening files…</p> : files.length ? files.map(file => <button key={file.id} type="button" className="library-task-row" aria-pressed={chosen?.id === file.id} disabled={!!busy} onClick={() => void choose(file.id,file.title,file.docKey)}><FileIcon kind="pdf" size={30}/><span><strong>{file.title}</strong><small>{file.owner === user?.uid ? 'Your file' : `From ${file.ownerName}`}</small></span><span aria-hidden="true">{chosen?.id === file.id ? '✓' : '+'}</span></button>) : <p className="hint">{query ? 'No PDFs match your search.' : source === 'shared' ? 'No PDFs have been shared with you.' : 'No PDFs in My Files yet. Choose Upload to add one.'}</p>}</div></>}
    {source === 'upload' && <button type="button" className="pic-drop" disabled={!!busy} onClick={() => input.current?.click()}><FileIcon kind="pdf" size={44}/><strong>Choose a PDF</strong><span>Drop or paste a file here · up to 30 MB</span></button>}
    {source === 'link' && <><label className="field"><span>PDF link</span><input type="url" value={url} disabled={!!busy} placeholder="https://…/file.pdf" onChange={e => setUrl(e.target.value)}/></label><button type="button" className="btn" disabled={!url.trim() || !!busy} onClick={() => void fromLink()}>Open PDF</button></>}
    {chosen && <section className="destination-summary"><strong>{chosen.title}</strong><p>{chosen.pages.length} {chosen.pages.length === 1 ? 'page' : 'pages'}. Choose which pages you want below.</p>{chosen.units.length > 0 && <div className="pdf-pick-opts">{chosen.units.map(unit => <button type="button" key={unit.name + unit.from} className="btn small-btn" onClick={() => setRange([Math.max(1,unit.from),Math.min(chosen.pages.length,unit.to)])}>{unit.name} · {unit.from}–{unit.to}</button>)}</div>}</section>}
  </AddWindow>;
}
