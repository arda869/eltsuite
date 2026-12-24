import { emojiHtml } from '../emoji/pictures';
import { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { ClassDoc } from '../lib/classes';
import { theme } from '../lib/themes';
import { coverMarkup } from '../components/Covers';
import { WinActions, Window } from '../components/Window';
import { PrintPreview } from '../components/PrintPreview';
import { PdfPreview } from '../components/PdfPreview';
import { PrintChoice, PrintTick } from '../components/PrintChoices';
import { pdfName, worksheetPdf } from '../lib/pdfMake';
import { notebookHtml } from './printHtml';
import { pageOf, readPage, type ReadPage } from './read';
import type { Page, Tab } from './data';
import type { PageDoc } from './pageDoc';

export type PrintScope = 'page' | 'section' | 'all';

// Print the notebook, or make a PDF of it: the settings on the left, the pages as they will print on the right,
// as for a lesson (components/WorksheetDialog.tsx).
export function PrintNotebook({ classId, tabs, pages, page, tab, open, first, only, teacher, onClose }: { classId: string; tabs: Tab[]; pages: Page[]; page?: Page; tab?: Tab; open: PageDoc | null; first: PrintScope; /** In a lesson: its own section only. */ only?: boolean; teacher: boolean; onClose: () => void }) {
  const [scope, setScope] = useState<PrintScope>(first === 'page' && !page ? 'section' : first);
  const [lines, setLines] = useState(true);
  const [name, setName] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mono, setMonoState] = useState(() => { try { return localStorage.getItem('print-colour') === 'mono'; } catch { return false; } });
  const setMono = (v: boolean) => { setMonoState(v); try { localStorage.setItem('print-colour', v ? 'mono' : 'colour'); } catch { /* the choice is a convenience */ } };
  const [wide, setWide] = useState(false);
  const [cls, setCls] = useState<ClassDoc | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [busy, setBusy] = useState(''), [error, setError] = useState('');
  const [pdf, setPdf] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  useEffect(() => {
    getDoc(doc(db, 'classes', classId)).then(async (d) => {
      const c = d.exists() ? ({ id: d.id, ...d.data() } as ClassDoc) : null;
      setCls(c);
      setCover(await coverMarkup(c?.cover, classId).catch(() => ''));
    }, () => setCover(''));
  }, [classId]);

  // In the notebook's own order: the sections down the left, and the pages of each.
  const inScope = useMemo(() => (scope === 'page' ? (page ? [page] : []) : tabs.filter((t) => scope === 'all' || t.id === tab?.id).flatMap((t) => pages.filter((p) => p.sid === t.id))), [scope, page, pages, tab?.id, tabs]);
  const kept = inScope.filter((p) => !p.shown).length;
  const list = scope === 'page' || hidden ? inScope : inScope.filter((p) => p.shown);
  const read = useRef(new Map<string, Promise<ReadPage>>());
  const reading = (p: Page) => {
    if (open?.pid === p.id) return Promise.resolve(pageOf(open.doc)); // with what was written a moment ago
    let got = read.current.get(p.id);
    if (!got) { got = readPage(classId, p.id); read.current.set(p.id, got); got.catch(() => read.current.delete(p.id)); }
    return got;
  };
  const html = async () => {
    const all = await Promise.all(list.map(async (p) => ({ id: p.id, title: p.title, section: tabs.find((t) => t.id === p.sid)?.title ?? '', at: p.at, read: await reading(p) })));
    // A page nobody has written on is left out, unless it is the one asked for.
    const written = scope === 'page' ? all : all.filter((p) => p.read.items.length);
    return emojiHtml(await notebookHtml(written.length ? written : all.slice(0, 1), { classId, className: cls?.name ?? '', level: cls?.level ?? '', accent: theme(cls?.themeColor).accent, cover: cover ?? '', name, lines, mono, wide, origin: location.origin }));
  };
  const nothing = !list.length;
  const print = async () => {
    // The window opens inside the click, then fills once the pages are read.
    const w = window.open('', '_blank');
    if (!w) return setError('Your browser blocked the print window. Allow pop-ups for this site.');
    setError('');
    try {
      const made = await html();
      (w as unknown as { __autoPrint: boolean }).__autoPrint = true;
      w.document.write(made); w.document.close(); w.focus();
    } catch (e) { console.error('notebook print', e); w.close(); setError('We couldn’t get the pages ready to print. Check your connection and try again.'); }
  };
  const makePdf = async () => {
    setError(''); setBusy('Making the PDF…');
    try { setPdf({ bytes: await worksheetPdf(await html()), name: pdfName(scope === 'page' ? page?.title || 'Untitled page' : scope === 'section' ? tab?.title : 'Class notebook', cls?.name) }); }
    catch (e) { console.error('notebook pdf', e); setError('We couldn’t make the PDF. Check your connection and try again.'); }
    finally { setBusy(''); }
  };
  return <>
    <Window steady title="Print the notebook" className="ws-dialog" bodyClassName="wn-split" contained onClose={onClose}>
      <div className="ws-set">
        <fieldset className="ws-group">
          <legend>Pages</legend>
          {([['page', 'This page', page?.title || 'Untitled page', !!page], ['section', 'This section', tab?.title ?? '', !!tab], ['all', 'The whole notebook', '', !only]] as const).filter((x) => x[3]).map(([k, label, about]) => (
            <label key={k} className="ws-tick">
              <input type="radio" name="cnb-print" checked={scope === k} onChange={() => setScope(k)} />
              <span>{label}{about && <small>{about}</small>}</span>
            </label>
          ))}
          {teacher && scope !== 'page' && kept > 0 && <PrintTick label="Pages learners can’t see" about={kept === 1 ? '1 page is hidden from learners.' : `${kept} pages are hidden from learners.`} on={hidden} onChange={() => setHidden(!hidden)} />}
        </fieldset>
        <fieldset className="ws-group">
          <legend>Look</legend>
          <PrintChoice name="Colour" said="Print in colour or black and white" value={mono} set={setMono} all={[[false, 'Colour'], [true, 'Black and white']]} />
          <PrintChoice name="Paper" said="Which way up the paper is" value={wide} set={setWide} all={[[false, 'Upright'], [true, 'Sideways']]} />
        </fieldset>
        <fieldset className="ws-group">
          <legend>Include</legend>
          <PrintTick label="Lines and page colour" on={lines} onChange={() => setLines(!lines)} />
          <PrintTick label="Name box in the header" on={name} onChange={() => setName(!name)} />
        </fieldset>
        {error && <span className="load-error" role="alert">{error}</span>}
      </div>
      <PrintPreview draw={html} none={cover === null ? '' : 'There are no pages to print here yet.'} on={nothing || cover === null ? '' : JSON.stringify([list.map((p) => [p.id, p.title]), lines, name, mono, wide, cover.length])} />
      <WinActions note={busy}>
        <button type="button" className="btn" disabled={nothing || !!busy} onClick={() => void makePdf()}>PDF</button>
        <button type="button" className="btn primary" disabled={nothing || !!busy} onClick={() => void print()}>Print</button>
      </WinActions>
    </Window>
    {pdf && <PdfPreview bytes={pdf.bytes} name={pdf.name} onClose={() => setPdf(null)} />}
  </>;
}
