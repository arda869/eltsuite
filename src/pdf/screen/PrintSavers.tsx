import { useState } from 'react';
import { savePdf } from '../pdfExport';
import { PageCanvas } from './ArrangePages';
import { learnersCopy, printMade, teachersCopy, type CopyOf } from './copies';
import { made, useMade, type Made } from './made';
import { sheetsOf, sidesOf, type Layout } from './impose';
import { blackAndWhite, impose, type PaperSize } from './savers';
import { Ic, Panel, Seg, Switch } from './ui';

// Save paper and ink: what is on the screen is what prints, sheet by sheet.
export function useSavers(of: CopyOf | null, gone: number[], ready: boolean, sig: string) {
  const [which, setWhich] = useState<'learner' | 'teacher'>('learner'), [how, setHow] = useState<Layout>('two'), [paper, setPaper] = useState<PaperSize>('a4'), [both, setBoth] = useState(true), [plain, setPlain] = useState(false);
  const keep = (of?.pages ?? []).map((_, i) => i).filter((i) => !gone.includes(i)), first = useMade(of && ready ? async () => { const b = which === 'teacher' ? await teachersCopy(of) : await learnersCopy(of, keep.length ? keep : [0]); return plain ? blackAndWhite(b) : b; } : null, JSON.stringify([sig, which, plain, keep, of?.header]));
  const src = first.out, sheets = useMade(of && src ? async () => { const m = await made(await impose(src, how, paper)); return { ...m, how, paper }; } : null, JSON.stringify([how, paper]) + (src ? stamp(src) : ''));
  return { ...sheets, error: sheets.error || first.error, busy: first.busy || sheets.busy, retry: () => { first.retry(); sheets.retry(); }, which, setWhich, how, setHow, paper, setPaper, both: both || how === 'booklet', setBoth, plain, setPlain, pages: which === 'teacher' ? (of?.pages.length ?? 0) : keep.length };
}
const seen = new WeakMap<Uint8Array, number>();
let next = 0;
const stamp = (b: Uint8Array) => { if (!seen.has(b)) seen.set(b, ++next); return String(seen.get(b)); };
export type SaversState = ReturnType<typeof useSavers>;
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export function howMany(s: Pick<SaversState, 'pages' | 'how' | 'both' | 'paper'>) {
  const sides = sidesOf(s.pages, s.how).length, sheets = sheetsOf(sides, s.how, s.both);
  return `${many(s.pages, 'page')} on ${many(sheets, 'sheet')} of ${s.paper.toUpperCase()}`;
}

export function SaversPanel({ s, title, scanned, onClose }: { s: SaversState; title: string; scanned: boolean; onClose: () => void }) {
  const off = !s.out || s.busy, turn = s.how === 'one' ? 'long' : 'short';
  return (
    <Panel icon="savers" title="Save paper and ink" onClose={onClose} foot={<>
      <p className="sv-n" role="status"><b>{howMany(s)}</b> for each copy</p>
      <span className="pds-two"><button type="button" className="btn primary" disabled={off} onClick={() => printMade(() => s.out!.bytes)}><Ic n="print" size={16} /> Print</button><button type="button" className="btn" disabled={off} onClick={() => savePdf(s.out!.bytes, `${title} (${s.how === 'booklet' ? 'booklet' : 'to print'})`)}><Ic n="download" size={16} /> Download</button></span>
    </>}>
      <p className="pds-lead">Use less paper and less ink. Your PDF isn’t changed.</p>
      <div className="pds-f"><span>On each side</span><Seg label="On each side" value={s.how} set={s.setHow} options={[{ k: 'one', label: 'One page' }, { k: 'two', label: 'Two' }, { k: 'booklet', label: 'Booklet' }]} /></div>
      <div className="pds-f"><span>What to print</span><Seg label="What to print" value={s.which} set={s.setWhich} options={[{ k: 'learner', label: 'Learner’s copy' }, { k: 'teacher', label: 'Teacher’s copy' }]} /></div>
      <div className="pds-f"><span>Paper</span><Seg label="Paper" value={s.paper} set={s.setPaper} options={[{ k: 'a4', label: 'A4' }, { k: 'a3', label: 'A3' }]} /></div>
      <Switch label="Print on both sides" hint={s.how === 'booklet' ? 'A booklet always uses both sides' : undefined} on={s.both} disabled={s.how === 'booklet'} set={s.setBoth} />
      <Switch label="Black and white" hint="Grey and tinted backgrounds are left out, and words print darker" on={s.plain} set={s.setPlain} />
      {s.both && <p className="hint">In the print window, choose both sides and “Flip on {turn} edge”.{s.how === 'booklet' ? ' Then put the sheets together and fold the sheets in the middle.' : ''}</p>}
      {s.plain && scanned && <p className="pte-warn" role="status">This PDF has scanned pages. Clean up a scan first, so the grey of the photo doesn’t print.</p>}
    </Panel>
  );
}
type Laid = { out: (Made & { how: Layout }) | null; both: boolean; busy: boolean; error: boolean; retry: () => void };
export function SheetsView({ s, one = 'Sheet' }: { s: Laid; one?: string }) {
  const o = s.out, name = (i: number) => { const n = s.both ? Math.floor(i / 2) + 1 : i + 1; return `${one} ${n}${s.both ? (i % 2 ? ', back' : ', front') : ''}`; };
  return (
    <div className="arr sv" aria-busy={s.busy}>
      <ol className="sv-list" aria-label="The sheets as they will print">{o?.sizes.map((z, i) => <li key={i} style={{ aspectRatio: `${z.w} / ${z.h}`, ['--r' as string]: z.w / z.h }}><span className="sv-sheet"><PageCanvas pdf={o.pdf} n={i} size={z} wide={560} />{o.how !== 'one' && <i className={z.w > z.h ? 'v' : 'h'} aria-hidden="true" />}</span><b>{name(i)}</b></li>)}</ol>
      {(s.busy || s.error) && <p className="cps-say" role="status">{s.error ? <>We couldn’t lay out the sheets just now. Your PDF is safe. <button type="button" className="btn small-btn" onClick={s.retry}>Try again</button></> : 'Laying out the sheets…'}</p>}
    </div>
  );
}
