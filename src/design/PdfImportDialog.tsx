import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { useAuth } from '../lib/auth';
import { newId } from '../lib/tasks';
import { newSharedDoc, useMyDocs } from '../lib/sharedDocs';
import { loadPdf, MAX_PDF, openPdf, pageSizes, pdfjs, saveFilePdf } from '../pdf/pdfData';
import { NSelect } from '../components/Select';
import type { Ctx } from './Editor';
import { DzWindow, PagePreview } from './DzWindow';
import { ensureFont, storePicture, type DPage, type El } from './model';
import { addPages } from './saveCopy';
import { blockEl, blockRect, fontFor, fontName, isBold, isItalic, overlaps, pagesFromText, pictureBoxes, plainAround, toBlocks, toLines, type Rect, type Run } from './pdfImport';

// Bringing pages in from a PDF (D09), all on the teacher's own device with pdf.js. The words become
// text boxes you can change where the page behind them is plain; pictures become pictures you can
// move where they sit on a plain page. Everything else stays a picture of the page, behind, so the
// page still looks like the original. Before anything is saved the window shows each page beside
// the original and says what changed: fonts that stand in, what stays a picture, and links, which
// are only added (as QR codes) when the teacher ticks them. The original PDF is kept in My Files.

const S = 96 / 72; // PDF points to page pixels
const HI = 2; // the page is drawn at twice its size, for sharp pictures
const MAX_PAGES = 20;

type Source = { title: string; bytes: Uint8Array; file?: string };
type LinkNote = { url: string; rect: Rect; add: boolean };
type PagePlan = {
  n: number;
  w: number;
  h: number;
  original: HTMLCanvasElement;
  background: HTMLCanvasElement;
  pictures: { key: string; canvas: HTMLCanvasElement; rect: Rect }[];
  els: El[]; // with picture keys standing in for media ids until it is saved
  texts: number;
  keptWords: number; // blocks of words left in the picture of the page
  scanned: boolean;
  links: LinkNote[];
  other: number; // notes and form fields, not brought in
  fonts: Map<string, string>;
};

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const blobOf = (c: HTMLCanvasElement, type = 'image/png') => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('blob'))), type, 0.9));
const hex = (c: number[]) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// The colour of the words in a box: the pixels least like the page behind them.
function inkOf(px: Uint8ClampedArray, w: number, r: Rect, bg: number[]): string {
  const found: [number, number, number, number][] = [];
  for (let y = Math.max(0, Math.floor(r.y)); y < Math.min(px.length / 4 / w, r.y + r.h); y += 1)
    for (let x = Math.max(0, Math.floor(r.x)); x < Math.min(w, r.x + r.w); x += 1) {
      const i = (y * w + x) * 4;
      const d = Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]);
      if (d > 60) found.push([d, px[i], px[i + 1], px[i + 2]]);
    }
  if (!found.length) return '#262420';
  found.sort((a, b) => b[0] - a[0]);
  const top = found.slice(0, Math.max(1, Math.round(found.length * 0.3)));
  const avg = [1, 2, 3].map((k) => top.reduce((s, f) => s + f[k], 0) / top.length);
  // Near-black words keep the house ink.
  return avg.every((v) => v < 60) ? '#262420' : hex(avg);
}

async function planPage(pdf: PDFDocumentProxy, n: number): Promise<PagePlan> {
  const lib = await pdfjs();
  const page: PDFPageProxy = await pdf.getPage(n);
  const vp = page.getViewport({ scale: S });
  const hi = page.getViewport({ scale: S * HI });
  const original = canvasOf(hi.width, hi.height);
  const g = original.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, original.width, original.height);
  await page.render({ canvasContext: g, viewport: hi }).promise;
  const px = g.getImageData(0, 0, original.width, original.height).data;
  const W = original.width;
  const H = original.height;
  const w = Math.round(vp.width);
  const h = Math.round(vp.height);

  // Words, in page pixels.
  const tc = await page.getTextContent();
  const fonts = new Map<string, string>();
  const runs: Run[] = [];
  for (const it of tc.items) {
    if (!('str' in it) || !it.str.trim()) continue;
    const t = lib.Util.transform(vp.transform, it.transform) as number[];
    if (Math.abs(t[1]) > 0.01 || Math.abs(t[2]) > 0.01) continue; // turned words stay in the picture
    let real = (tc.styles[it.fontName]?.fontFamily as string) || it.fontName;
    try {
      const f = page.commonObjs.get(it.fontName) as { name?: string } | undefined;
      if (f?.name) real = f.name;
    } catch {
      /* not loaded: the family name will do */
    }
    const size = Math.abs(t[3]);
    fonts.set(fontName(real), fontFor(real));
    runs.push({ str: it.str, x: t[4], base: t[5], w: it.width * S, size, font: real, bold: isBold(real), italic: isItalic(real) });
  }
  const blocks = toBlocks(toLines(runs));

  // Pictures, and whether the page is a scan.
  const ops = await page.getOperatorList();
  const boxes = pictureBoxes(ops.fnArray, ops.argsArray as unknown[][], lib.OPS as unknown as Record<string, number>, vp.transform as number[]);
  const scanned = boxes.some((b) => b.w * b.h > w * h * 0.8);

  const background = canvasOf(W, H);
  const bg = background.getContext('2d')!;
  bg.drawImage(original, 0, 0);
  const up = (r: Rect): Rect => ({ x: r.x * HI, y: r.y * HI, w: r.w * HI, h: r.h * HI });
  const els: El[] = [];
  const pictures: PagePlan['pictures'] = [];
  let z = 2;
  const pics = scanned ? [] : boxes;
  for (const r of pics) {
    const R = up(r);
    const around = plainAround(px, W, H, R);
    if (!around.plain) continue;
    const c = canvasOf(R.w, R.h);
    c.getContext('2d')!.drawImage(original, R.x, R.y, R.w, R.h, 0, 0, c.width, c.height);
    const key = `pic-${n}-${pictures.length}`;
    pictures.push({ key, canvas: c, rect: r });
    bg.fillStyle = hex(around.colour);
    bg.fillRect(R.x - 1, R.y - 1, R.w + 2, R.h + 2);
    els.push({ id: '', page: '', t: 'image', img: key, iw: c.width, ih: c.height, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h), z: z++, name: `Picture ${pictures.length} from the PDF` } as El);
  }
  let texts = 0;
  let keptWords = 0;
  for (const b of blocks) {
    const r = blockRect(b);
    const R = up(r);
    const onPicture = boxes.some((p) => overlaps(p, r) && !pictures.some((q) => q.rect === p));
    const around = plainAround(px, W, H, R);
    if (scanned || onPicture || !around.plain) {
      keptWords++;
      continue;
    }
    const ink = inkOf(px, W, R, around.colour);
    bg.fillStyle = hex(around.colour);
    bg.fillRect(R.x, R.y, R.w, R.h);
    els.push({ ...(blockEl(b, ink) as El), id: '', page: '', z: z++ });
    texts++;
  }

  // Links and other notes in the PDF.
  const links: LinkNote[] = [];
  let other = 0;
  for (const a of (await page.getAnnotations()) as { subtype: string; url?: string; rect: number[] }[]) {
    if (a.subtype === 'Link' && a.url) {
      const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect) as number[];
      links.push({ url: a.url, rect: { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }, add: false });
    } else if (a.subtype !== 'Link' && a.subtype !== 'Popup') other++;
  }
  page.cleanup();
  return { n, w, h, original, background, pictures, els, texts, keptWords, scanned, links, other, fonts };
}

// The things a page adds to the design, with links the teacher ticked as QR codes.
function pageEls(p: PagePlan): El[] {
  const base: El[] = [
    { id: 'orig', page: '', t: 'image', img: `orig-${p.n}`, x: 0, y: 0, w: p.w, h: p.h, z: 0, locked: true, hidden: true, name: 'The original page, to compare' } as El,
    { id: 'bg', page: '', t: 'image', img: `bg-${p.n}`, x: 0, y: 0, w: p.w, h: p.h, z: 1, locked: true, name: 'The rest of the PDF page' } as El,
    ...p.els.map((e, i) => ({ ...e, id: 'e' + i })),
  ];
  p.links
    .filter((l) => l.add)
    .forEach((l, i) => {
      const s = 96;
      const x = Math.min(p.w - s - 24, l.rect.x + l.rect.w + 12);
      const y = Math.max(24, Math.min(p.h - s - 40, l.rect.y - s / 2));
      base.push({ id: 'qr' + i, page: '', t: 'qr', url: l.url, text: new URL(l.url).hostname.replace(/^www\./, ''), x, y, w: s, h: s + 24, z: 100 + i, name: 'Link from the PDF' } as El);
    });
  return base;
}

const safeUrl = (u: string) => {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
  } catch {
    return '';
  }
};

export function PdfImportDialog({ cx, onClose, onDone }: { cx: Ctx; onClose: () => void; onDone: (firstPage: string) => void }) {
  const { user, profile } = useAuth();
  const { mine, withMe } = useMyDocs(user?.uid);
  const files = useMemo(() => [...(mine ?? []), ...(withMe ?? [])].filter((d) => d.kind === 'pdf'), [mine, withMe]);
  const [src, setSrc] = useState<Source | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [typed, setTyped] = useState('');
  const [plans, setPlans] = useState<PagePlan[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [pick, setPick] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const open = async (s: Source) => {
    setBusy('Opening the PDF…');
    setError('');
    try {
      const p = await openPdf(s.bytes);
      setSrc(s);
      setPdf(p);
      const first = Array.from({ length: Math.min(p.numPages, MAX_PAGES) }, (_, i) => i + 1);
      setChosen(p.numPages <= 4 ? first : [1]);
      setTyped(p.numPages <= 4 ? (p.numPages === 1 ? '1' : `1–${p.numPages}`) : '1');
    } catch {
      setError('We couldn’t open that file as a PDF. Check it opens on your device and try again.');
    } finally {
      setBusy('');
    }
  };

  // Small pictures of the pages, to choose from.
  useEffect(() => {
    if (!pdf) return;
    let on = true;
    void (async () => {
      const out: string[] = [];
      for (let i = 1; i <= Math.min(pdf.numPages, 60) && on; i++) {
        const pg = await pdf.getPage(i);
        const v0 = pg.getViewport({ scale: 1 });
        const v = pg.getViewport({ scale: 200 / Math.max(v0.width, v0.height) });
        const c = canvasOf(v.width, v.height);
        const g = c.getContext('2d')!;
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: g, viewport: v }).promise;
        out.push(c.toDataURL('image/png'));
        if (on) setThumbs([...out]);
      }
    })();
    return () => void (on = false);
  }, [pdf]);

  const fromDevice = async (f: File) => {
    if (f.size > MAX_PDF) return setError('That PDF is over 30 MB. Save it with smaller pictures and try again.');
    await open({ title: f.name.replace(/\.pdf$/i, ''), bytes: new Uint8Array(await f.arrayBuffer()) });
  };
  const fromFiles = async (id: string) => {
    const d = files.find((x) => x.id === id);
    if (!d) return;
    setBusy('Opening the PDF…');
    try {
      await open({ title: d.title, bytes: await loadPdf('file:' + id), file: id });
    } catch {
      setBusy('');
      setError('We couldn’t open that PDF just now. Try again.');
    }
  };

  const toggle = (n: number) => {
    const next = chosen.includes(n) ? chosen.filter((x) => x !== n) : [...chosen, n].sort((a, b) => a - b);
    setChosen(next.slice(0, MAX_PAGES));
    setTyped(next.join(', '));
  };

  const look = async () => {
    if (!pdf || !chosen.length) return;
    setError('');
    await Promise.all([ensureFont('Fraunces'), ensureFont('Karla')]);
    const out: PagePlan[] = [];
    try {
      for (const n of chosen) {
        setBusy(`Looking at page ${n}…`);
        out.push(await planPage(pdf, n));
      }
      setPlans(out);
    } catch {
      setError('We couldn’t read those pages. The PDF may be protected or damaged. Try other pages, or another copy of the PDF.');
    } finally {
      setBusy('');
    }
  };

  const save = async () => {
    if (!plans || !src) return;
    setError('');
    try {
      // The original is kept as it is, as its own file.
      let file = src.file;
      if (!file) {
        setBusy('Keeping the original PDF in My Files…');
        file = await newSharedDoc({ uid: user?.uid ?? '', name: profile?.displayName || user?.displayName || 'Teacher' }, 'pdf', src.title);
        await saveFilePdf(file, src.bytes, await pageSizes(pdf!));
      }
      const at = cx.pages.indexOf(cx.page) + 1;
      const pages: DPage[] = [];
      const els: El[] = [];
      for (const p of plans) {
        setBusy(`Saving page ${p.n}…`);
        const media = new Map<string, string>();
        const put = async (key: string, c: HTMLCanvasElement, type = 'image/png') => media.set(key, (await storePicture(cx.d.id, await blobOf(c, type))).id);
        await put(`orig-${p.n}`, p.original, 'image/jpeg');
        await put(`bg-${p.n}`, p.background, 'image/jpeg');
        for (const pic of p.pictures) await put(pic.key, pic.canvas);
        const pid = newId() + newId();
        pages.push({ id: pid, order: 0, w: p.w, h: p.h, bg: '#ffffff', name: `${src.title}, page ${p.n}`.slice(0, 80) });
        for (const e of pageEls(p)) els.push({ ...e, id: newId() + newId(), page: pid, ...(e.img ? { img: media.get(e.img) ?? e.img } : {}) });
      }
      const order = [...cx.pages.slice(0, at), ...pages, ...cx.pages.slice(at)].map((p, i) => ({ id: p.id, order: i }));
      pages.forEach((p) => (p.order = order.find((o) => o.id === p.id)!.order));
      setBusy('Adding the pages…');
      await addPages(cx.d.id, pages, els, order);
      await cx.setMeta({ pdfSources: [...(cx.meta.pdfSources ?? []), { file, title: src.title, at: Date.now() }] });
      cx.say(`Added ${pages.length === 1 ? '1 page' : `${pages.length} pages`} from “${src.title}”. The original PDF is in My Files.`);
      onDone(pages[0].id);
    } catch {
      setError('We couldn’t add the pages just now. Check your connection and try again. Your design is unchanged.');
    } finally {
      setBusy('');
    }
  };

  const env = (p: PagePlan) => ({ imgs: new Map<string, CanvasImageSource>([[`orig-${p.n}`, p.original], [`bg-${p.n}`, p.background], ...p.pictures.map((q) => [q.key, q.canvas] as [string, CanvasImageSource])]), view: 'all' as const, accent: cx.accent });
  const fontsUsed = plans ? [...new Map(plans.flatMap((p) => [...p.fonts])).entries()] : [];
  const links = plans?.flatMap((p) => p.links.map((l) => ({ p, l }))) ?? [];
  const setLink = (l: LinkNote, add: boolean) => setPlans((ps) => ps && ps.map((p) => ({ ...p, links: p.links.map((x) => (x === l ? { ...x, add } : x)) })));

  const status = error ? <p className="error" role="alert">{error}</p> : busy ? <p className="dz-win-note" role="status">{busy}</p> : null;

  // 3. What will change, page by page, before anything is saved.
  if (plans)
    return (
      <DzWindow
        id="dz-pdf-h"
        title="Check the pages before adding them"
        sub={`From “${src?.title}”. Nothing is saved until you add the pages.`}
        onClose={onClose}
        busy={!!busy}
        className="dz-pdf"
        status={status}
        actions={
          <>
            <button type="button" className="btn" onClick={() => setPlans(null)} disabled={!!busy}>Choose other pages</button>
            <button type="button" className="btn primary" onClick={() => void save()} disabled={!!busy}>{busy ? 'Adding…' : plans.length === 1 ? 'Add the page' : `Add ${plans.length} pages`}</button>
          </>
        }
      >
        <section className="dz-pdf-sum" aria-label="What changes">
          <ul>
            <li>{(() => { const n = plans.reduce((s, p) => s + p.texts, 0); return <><strong>{n}</strong> {n === 1 ? 'text box' : 'text boxes'} you can change</>; })()}</li>
            <li>{(() => { const n = plans.reduce((s, p) => s + p.pictures.length, 0); return <><strong>{n}</strong> {n === 1 ? 'picture' : 'pictures'} you can move</>; })()}</li>
            <li>{(() => { const n = plans.reduce((s, p) => s + p.keptWords, 0); return <><strong>{n}</strong> {n === 1 ? 'group' : 'groups'}</>; })()} of words kept as part of the page picture, because what’s behind them isn’t plain</li>
          </ul>
          <p className="dz-win-note">Lines, tables, drawings and anything else stay as a picture of the page behind, locked, so the page looks the same. The original page is kept as a hidden layer you can show to compare.</p>
          {plans.some((p) => p.scanned) && <p className="dz-win-note">{plans.filter((p) => p.scanned).map((p) => `Page ${p.n}`).join(', ')} {plans.filter((p) => p.scanned).length === 1 ? 'is a scan' : 'are scans'}, so the words stay part of the picture.</p>}
          {fontsUsed.length > 0 && (
            <>
              <h3 className="dz-dr-h">Fonts that stand in</h3>
              <ul className="dz-pdf-fonts">
                {fontsUsed.map(([from, to]) => (
                  <li key={from}><span>{from}</span> becomes <span style={{ fontFamily: `"${to}"` }}>{to}</span></li>
                ))}
              </ul>
              <p className="dz-win-note">Words may take a little more or less room. Check line breaks in the pages below.</p>
            </>
          )}
          {links.length > 0 && (
            <fieldset className="dz-pdf-links">
              <legend>Links in the PDF</legend>
              <p className="dz-win-note">Links aren’t added by themselves. Check where each one goes, then tick it to add it as a QR code.</p>
              {links.map(({ p, l }, i) => {
                const u = safeUrl(l.url);
                return (
                  <label key={i} className="dz-checkrow">
                    <input type="checkbox" checked={l.add} disabled={!u} onChange={(e) => setLink(l, e.target.checked)} />
                    <span>Page {p.n}: <code>{l.url}</code>{!u && ' (not a web link, so it can’t be added)'}</span>
                  </label>
                );
              })}
            </fieldset>
          )}
          {plans.some((p) => p.other) && <p className="dz-win-note">Notes and form fields in the PDF aren’t brought in. They stay in the original.</p>}
          <p className="dz-win-note">{src?.file ? 'The original PDF stays in My Files, as it is.' : `The original PDF is kept in My Files as “${src?.title}”, as it is.`}</p>
        </section>
        <ul className="dz-pdf-compare" aria-label="Each page beside the original">
          {plans.map((p) => (
            <li key={p.n}>
              <figure>
                <PagePreview page={{ id: 'o', order: 0, w: p.w, h: p.h, bg: '#fff' }} els={[{ id: 'o', page: 'o', t: 'image', img: `orig-${p.n}`, x: 0, y: 0, w: p.w, h: p.h, z: 0 } as El]} env={env(p)} max={260} label={`Page ${p.n} of the PDF, as it is`} />
                <figcaption>Page {p.n}, the PDF</figcaption>
              </figure>
              <figure>
                <PagePreview page={{ id: 'p', order: 0, w: p.w, h: p.h, bg: '#fff' }} els={pageEls(p).map((e) => ({ ...e, page: 'p' }))} env={env(p)} max={260} label={`Page ${p.n} in your design, with ${many(p.texts, 'text box', 'text boxes')} and ${many(p.pictures.length, 'picture', 'pictures')} to change`} />
                <figcaption>In your design: {many(p.texts, 'text box', 'text boxes')}, {many(p.pictures.length, 'picture', 'pictures')}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </DzWindow>
    );

  // 2. Which pages.
  if (pdf && src)
    return (
      <DzWindow
        id="dz-pdf-h"
        title="Choose the pages"
        sub={`“${src.title}” has ${pdf.numPages === 1 ? '1 page' : `${pdf.numPages} pages`}. You can bring in up to ${MAX_PAGES} at a time.`}
        onClose={onClose}
        busy={!!busy}
        className="dz-pdf"
        status={status}
        actions={
          <>
            <button type="button" className="btn" onClick={() => (setPdf(null), setSrc(null), setThumbs([]))} disabled={!!busy}>Choose another PDF</button>
            <button type="button" className="btn primary" onClick={() => void look()} disabled={!!busy || !chosen.length}>{busy || 'Look at the pages'}</button>
          </>
        }
      >
        <label className="dz-field dz-pdf-typed">
          <span>Pages, like 1, 3–4</span>
          <input value={typed} onChange={(e) => (setTyped(e.target.value), setChosen(pagesFromText(e.target.value, pdf.numPages).slice(0, MAX_PAGES)))} />
        </label>
        <ul className="dz-thumbs dz-pdf-pages" aria-label="Pages of the PDF">
          {Array.from({ length: Math.min(pdf.numPages, 60) }, (_, i) => i + 1).map((n) => (
            <li key={n}>
              <label className={'dz-pdf-page' + (chosen.includes(n) ? ' on' : '')}>
                <input type="checkbox" checked={chosen.includes(n)} onChange={() => toggle(n)} />
                {thumbs[n - 1] ? <img src={thumbs[n - 1]} alt="" /> : <span className="dz-pdf-wait" aria-hidden="true" />}
                <span className="dz-thumb-name">Page {n}</span>
              </label>
            </li>
          ))}
        </ul>
      </DzWindow>
    );

  // 1. Which PDF.
  return (
    <DzWindow
      id="dz-pdf-h"
      title="Bring in pages from a PDF"
      sub="It runs on your device. The PDF’s words become text you can change where the page behind them is plain. Everything else stays as a picture of the page. You see every page before anything is added."
      onClose={onClose}
      busy={!!busy}
      className="dz-pdf dz-small"
      status={status}
      actions={<button type="button" className="btn" onClick={onClose} disabled={!!busy}>Cancel</button>}
    >
      <button type="button" className="btn primary" onClick={() => input.current?.click()} disabled={!!busy}>{busy || 'Choose a PDF from your device…'}</button>
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => (e.target.files?.[0] && void fromDevice(e.target.files[0]), (e.target.value = ''))} />
      <p className="dz-win-note">A PDF from your device is also kept in My Files, as it is.</p>
      {files.length > 0 && (
        <div className="dz-row dz-pdf-files">
          <label className="dz-field">
            <span>Or a PDF in My Files</span>
            <NSelect value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">Choose a PDF</option>
              {files.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </NSelect>
          </label>
          <button type="button" className="btn" onClick={() => void fromFiles(pick)} disabled={!pick || !!busy}>Open it</button>
        </div>
      )}
    </DzWindow>
  );
}
