import { useState } from 'react';
import { savePdf } from '../pdfExport';
import { printMade, type CopyOf } from './copies';
import { largerCopy } from './larger';
import { made, useMade } from './made';
import { Ic, Panel, Seg, Switch } from './ui';

// Larger print: what is on the screen is what prints.
export function useLarger(of: CopyOf | null, gone: number[], ready: boolean, sig: string) {
  const [paper, setPaper] = useState<'a4' | 'a3'>('a4'), [k, setK] = useState<'1.25' | '1.5' | '2'>('1.5'), [clear, setClear] = useState(false);
  const all = (of?.pages ?? []).map((_, i) => i), some = all.filter((i) => !gone.includes(i)), keep = some.length ? some : all;
  const m = useMade(of && ready ? async () => { const r = await largerCopy(of, keep, { paper, k: Number(k), clear }); return { ...r, ...(await made(r.bytes)), how: 'one' as const, paper }; } : null, JSON.stringify([sig, paper, k, clear, keep, of?.header]));
  return { ...m, both: false, paper, setPaper, k, setK, clear, setClear };
}
export type LargerState = ReturnType<typeof useLarger>;
const list = (l: number[]) => (l.length === 1 ? `Page ${l[0] + 1}` : `Pages ${l.slice(0, -1).map((n) => n + 1).join(', ')} and ${l[l.length - 1] + 1}`);
const pt = (n: number) => String(Math.round(n));

export function LargerPanel({ s, title, onClose }: { s: LargerState; title: string; onClose: () => void }) {
  const o = s.out, off = !o || s.busy;
  return (
    <Panel icon="larger" title="Larger print" onClose={onClose} foot={<>
      <p className="sv-n" role="status">{o && !s.busy ? <><b>{o.sizes.length} {o.sizes.length === 1 ? 'page' : 'pages'} of {o.paper.toUpperCase()}</b>{o.from ? <>. Most words are {pt(o.from)} pt in the PDF and {pt(o.to)} pt here.</> : null}</> : 'Making the words larger…'}</p>
      <span className="pds-two"><button type="button" className="btn primary" disabled={off} onClick={() => printMade(() => o!.bytes)}><Ic n="print" size={16} /> Print</button><button type="button" className="btn" disabled={off} onClick={() => savePdf(o!.bytes, `${title} (larger print)`)}><Ic n="download" size={16} /> Download</button></span>
    </>}>
      <p className="pds-lead">A copy with bigger words, for learners who need larger print. Your PDF isn’t changed.</p>
      <div className="pds-f"><span>Paper</span><Seg label="Paper" value={s.paper} set={s.setPaper} options={[{ k: 'a4', label: 'A4, more pages' }, { k: 'a3', label: 'A3' }]} /></div>
      {s.paper === 'a4' ? <><div className="pds-f"><span>How much bigger</span><Seg label="How much bigger" value={s.k} set={s.setK} options={[{ k: '1.25', label: 'A quarter' }, { k: '1.5', label: 'Half' }, { k: '2', label: 'Double' }]} /></div>
        <p className="hint">Pages are divided only where they are white, and read in the same order. The line at the foot of each page is left out, and the new pages are numbered.</p></>
        : <p className="hint">Every page is printed as it is, on a sheet twice the size. Your printer needs A3 paper.</p>}
      <Switch label="Clearer font" hint="Atkinson Hyperlegible, where the words can be edited" on={s.clear} set={s.setClear} />
      {o && !s.busy && s.clear && o.left > 0 && <p className="hint" role="status">{o.left === 1 ? 'One piece of text keeps' : `${o.left} pieces of text keep`} the page’s own font, because the clearer one doesn’t fit there or hasn’t got the letters.</p>}
      {o && !s.busy && o.poor.length > 0 && <p className="pte-warn" role="status">{list(o.poor)} can’t be made larger well{s.paper === 'a4' ? ' on A4: part of the page is one wide or tall piece. Try A3, or a smaller step.' : ', because the page is large already.'}</p>}
    </Panel>
  );
}
