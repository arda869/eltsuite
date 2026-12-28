import { useEffect, useState } from 'react';
import { ask } from '../../lib/ask';
import { sizeText } from '../../lib/fileStore';
import { smallerFile } from '../edit/client';
import type { Level } from '../edit/smaller';
import { loadOriginalPdf } from '../pdfData';
import { hasVersion } from '../versions';
import { useMade } from './made';
import type { Setup } from './setup';
import { Ic, Panel, Seg } from './ui';

// Smaller file: the size before and after, and the original to bring back.
export type SmallerNote = NonNullable<Setup['smaller']>;
export function SmallerPanel({ id, rev, scanned, note, put, busy, apply, saveOriginal, onClose }: {
  id: string; rev: number; scanned: boolean; note?: SmallerNote; put: (s: Setup) => void; busy: boolean;
  apply: (bytes: Uint8Array, note: Omit<SmallerNote, 'rev'> | null, done: string) => Promise<boolean>; saveOriginal: (bytes: Uint8Array) => Promise<void>; onClose: () => void;
}) {
  const [level, setLevel] = useState<Level>('print'), [kept, setKept] = useState<SmallerNote | null>(null), src = 'file:' + id;
  // A copy of the file has no original of its own.
  useEffect(() => { let live = true; setKept(null); if (note) void hasVersion(id, note.was).then((yes) => { if (live && yes) setKept(note); }, () => { /* not here */ }); return () => { live = false; }; }, [id, note?.was, note?.rev, note?.to]); // eslint-disable-line react-hooks/exhaustive-deps
  const m = useMade(() => smallerFile({ src, rev }, level), `${src}#${rev}|${level}`), o = m.busy ? null : m.out, gain = !!o && o.to < o.from, same = kept?.rev === rev;
  const original = () => loadOriginalPdf(src, '', kept!.was);
  const make = async () => { if (o) await apply(o.bytes, { was: kept?.was ?? rev, from: kept?.from ?? o.from, to: o.to }, `The file is ${sizeText(o.to)} now. The file was ${sizeText(o.from)}.`); };
  const forget = async () => { if (await ask(`Stop keeping the original? The larger file (${sizeText(kept!.from)}) is deleted within 30 days, and stops counting towards your space. After that you can’t get the larger file back.`, { ok: 'Stop keeping the original' })) put({ smaller: undefined }); };
  return (
    <Panel icon="smaller" title="Smaller file" onClose={onClose} foot={<button type="button" className="btn primary" disabled={!gain || busy} onClick={() => void make()}>Make the file smaller</button>}>
      <p className="pds-lead">Makes the pictures in the PDF lighter, so the PDF opens and sends faster. {scanned ? 'The words on scanned pages are part of a picture, so those keep more detail.' : 'The words stay sharp.'}</p>
      <div className="pds-f"><span>Good for</span><Seg label="Good for" value={level} set={setLevel} options={[{ k: 'print', label: 'Printing' }, { k: 'screen', label: 'Screens only' }]} /></div>
      <div className="sf-sizes" role="status" aria-busy={m.busy}>
        {m.error ? <p className="pte-warn">We couldn’t read the pictures in this PDF. Your PDF is unchanged. <button type="button" className="btn link" onClick={m.retry}>Try again</button></p>
          : !o ? <p>Working out the size…</p>
            : gain ? <><p><span>Now</span><b>{sizeText(o.from)}</b></p><p><span>After</span><b className="sf-to">{sizeText(o.to)}</b></p><i aria-hidden="true"><i style={{ width: `${Math.max(2, (100 * o.to) / o.from)}%` }} /></i></>
              : <p>{kept && same ? `The file is as small as we can make it: ${sizeText(o.from)}.` : `This PDF is ${sizeText(o.from)}. Its pictures can’t be made much smaller.`}</p>}
      </div>
      {gain && o.left > 0 && <p className="hint">{o.left === 1 ? 'One picture stays' : `${o.left} pictures stay`} as they are, to keep {o.left === 1 ? 'its' : 'their'} colours right.</p>}
      {kept ? <div className="sf-was">
        <p><b>The original is kept with your PDF.</b> It is {sizeText(kept.from)}, and counts towards your space.</p>
        {same ? <button type="button" className="btn sm" disabled={busy} onClick={() => void original().then((b) => apply(b, null, 'The original is back.'))}><Ic n="undo" size={16} /> Bring the original back</button>
          : <><p className="hint">You changed the pages after making the file smaller, so the original opens as a PDF of its own.</p><button type="button" className="btn sm" disabled={busy} onClick={() => void original().then(saveOriginal)}>Save the original as a new PDF</button></>}
        <button type="button" className="btn link" disabled={busy} onClick={() => void forget()}>Stop keeping the original</button>
      </div> : gain && <p className="hint">We keep the original with your PDF, so you can bring the original back.</p>}
    </Panel>
  );
}
