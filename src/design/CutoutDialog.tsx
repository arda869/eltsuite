import { useCallback, useEffect, useRef, useState, type PointerEvent as RPE } from 'react';
import { saveImage } from '../lib/media';
import type { Ctx } from './Editor';
import { DzWindow } from './DzWindow';
import { loadPicture, storePicture, type El } from './model';
import { applyMask, brushLine, dropSpecks, feather, findSubject, kept, type Box } from './cutout';
import { Seg, Slider } from './Panels';

// Cutting out the subject of one picture (D10). It runs on the teacher's own device: nothing is sent
// anywhere and it costs nothing. The mask is kept apart from the picture, so brushes only ever hide or
// show what is there, Restore brings back what was taken away, and the original picture is kept with
// the cut-out, to open again or put back. One picture at a time, never a whole folder.

const WORK = 1400; // the longest side the mask is worked at

type Brush = 'away' | 'keep' | 'box';
type Back = 'light' | 'dark' | 'checks';

const toBlob = (c: HTMLCanvasElement) => new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('blob'))), 'image/png'));

// A mask saved as a grey picture: white keeps, black takes away.
async function maskBlob(mask: Uint8Array, w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const im = g.createImageData(w, h);
  for (let k = 0; k < mask.length; k++) (im.data[k * 4] = im.data[k * 4 + 1] = im.data[k * 4 + 2] = mask[k]), (im.data[k * 4 + 3] = 255);
  g.putImageData(im, 0, 0);
  return toBlob(c);
}

export function CutoutDialog({ cx, id, onClose }: { cx: Ctx; id: string; onClose: () => void }) {
  const e = cx.els.find((x) => x.id === id) as El | undefined;
  const src = e?.cut?.src ?? e?.img ?? '';
  const view = useRef<HTMLCanvasElement>(null);
  const work = useRef<{ px: Uint8ClampedArray; w: number; h: number; iw: number; ih: number } | null>(null);
  const [mask, setMask] = useState<Uint8Array | null>(null);
  const undo = useRef<Uint8Array[]>([]);
  const [tool, setTool] = useState<Brush>('away');
  const [size, setSize] = useState(24);
  const [soft, setSoft] = useState(50);
  const [edge, setEdge] = useState(1);
  const [back, setBack] = useState<Back>('checks');
  const [status, setStatus] = useState('One moment…');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const stroke = useRef<{ last: { x: number; y: number }; box?: { x0: number; y0: number } } | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  const find = useCallback((b?: Box) => {
    const w = work.current;
    if (!w) return;
    const m = findSubject(w.px, w.w, w.h, b ? { box: b } : {});
    dropSpecks(m, w.w, w.h, Math.round((w.w * w.h) / 4000));
    setMask((old) => (old && undo.current.push(old), m));
    const k = kept(m);
    setStatus(k > 0.97 ? 'We couldn’t find a clear background. Draw a box round the subject, or use the brushes.' : `Found the subject. ${Math.round(k * 100)}% of the picture is kept. Brush to fix the edges.`);
  }, []);

  // The original picture, at the size the mask is worked at, and the saved mask if there is one.
  useEffect(() => {
    if (!src) return;
    let on = true;
    void (async () => {
      try {
        const im = await loadPicture(cx.d.id, src);
        const iw = im.naturalWidth;
        const ih = im.naturalHeight;
        const s = Math.min(1, WORK / Math.max(iw, ih));
        const w = Math.max(1, Math.round(iw * s));
        const h = Math.max(1, Math.round(ih * s));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(im, 0, 0, w, h);
        if (!on) return;
        work.current = { px: g.getImageData(0, 0, w, h).data, w, h, iw, ih };
        if (e?.cut?.mask) {
          const mi = await loadPicture(cx.d.id, e.cut.mask);
          g.clearRect(0, 0, w, h);
          g.drawImage(mi, 0, 0, w, h);
          const d = g.getImageData(0, 0, w, h).data;
          const m = new Uint8Array(w * h);
          for (let k = 0; k < m.length; k++) m[k] = d[k * 4];
          if (on) (setMask(m), setStatus('Your cut-out, as you left it. Brush to change it, or restore everything.'));
        } else if (on) find();
      } catch {
        if (on) setError('We couldn’t open the picture just now. Close this and try again.');
      }
    })();
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, cx.d.id]);

  // The preview: the picture with the mask, softened at the edge.
  useEffect(() => {
    const c = view.current;
    const w = work.current;
    if (!c || !w || !mask) return;
    c.width = w.w;
    c.height = w.h;
    const g = c.getContext('2d')!;
    g.putImageData(new ImageData(applyMask(w.px, edge ? feather(mask, w.w, w.h, edge) : mask), w.w, w.h), 0, 0);
    if (box) {
      g.save();
      g.strokeStyle = '#3667a6';
      g.lineWidth = Math.max(2, w.w / 400);
      g.setLineDash([8, 6]);
      g.strokeRect(box.x, box.y, box.w, box.h);
      g.restore();
    }
  }, [mask, edge, box]);

  const at = (ev: RPE<HTMLCanvasElement>) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const w = work.current!;
    return { x: ((ev.clientX - r.left) / r.width) * w.w, y: ((ev.clientY - r.top) / r.height) * w.h };
  };
  const scale = () => {
    const c = view.current;
    return c ? work.current!.w / c.getBoundingClientRect().width : 1;
  };
  const down = (ev: RPE<HTMLCanvasElement>) => {
    if (!mask || !work.current) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const p = at(ev);
    if (tool === 'box') {
      stroke.current = { last: p, box: { x0: p.x, y0: p.y } };
      return;
    }
    undo.current.push(mask.slice());
    stroke.current = { last: p };
    const m = mask.slice();
    brushLine(m, work.current.w, work.current.h, p, p, (size / 2) * scale(), tool === 'keep' ? 255 : 0, soft / 100);
    setMask(m);
  };
  const move = (ev: RPE<HTMLCanvasElement>) => {
    const s = stroke.current;
    if (!s || !mask || !work.current) return;
    const p = at(ev);
    if (s.box) {
      setBox({ x: Math.min(s.box.x0, p.x), y: Math.min(s.box.y0, p.y), w: Math.abs(p.x - s.box.x0), h: Math.abs(p.y - s.box.y0) });
      return;
    }
    const m = mask.slice();
    brushLine(m, work.current.w, work.current.h, s.last, p, (size / 2) * scale(), tool === 'keep' ? 255 : 0, soft / 100);
    s.last = p;
    setMask(m);
  };
  const up = () => {
    const s = stroke.current;
    stroke.current = null;
    if (s?.box && box && box.w > 8 && box.h > 8) {
      find(box);
      setBox(null);
      setTool('away');
    } else if (s?.box) setBox(null);
  };

  const restoreAll = () => {
    const w = work.current;
    if (!w || !mask) return;
    undo.current.push(mask);
    setMask(new Uint8Array(w.w * w.h).fill(255));
    setStatus('Everything is back. Find the subject again, or brush away what you don’t want.');
  };
  const back1 = () => {
    const m = undo.current.pop();
    if (m) setMask(m);
  };

  const save = async () => {
    const w = work.current;
    if (!w || !mask || !e) return;
    setBusy(true);
    setError('');
    try {
      const m = edge ? feather(mask, w.w, w.h, edge) : mask;
      const c = document.createElement('canvas');
      c.width = w.w;
      c.height = w.h;
      c.getContext('2d')!.putImageData(new ImageData(applyMask(w.px, m), w.w, w.h), 0, 0);
      const [out, maskId] = await Promise.all([storePicture(cx.d.id, await toBlob(c)), maskBlob(mask, w.w, w.h).then((b) => saveImage('doc:' + cx.d.id, b))]);
      // One change, so one Undo puts the picture back as it was.
      cx.patch({ [e.id]: { img: out.id, iw: out.w, ih: out.h, cut: { src, iw: w.iw, ih: w.ih, mask: maskId } } }, 'cutout-' + Date.now());
      cx.say('Cut-out saved. The original picture is kept with it.');
      onClose();
    } catch {
      setError('We couldn’t save the cut-out just now. Check your connection and try again. Your picture is unchanged.');
    } finally {
      setBusy(false);
    }
  };

  if (!e) return null;
  return (
    <DzWindow
      id="dz-cutout-h"
      title="Cut out the subject"
      sub="This runs on your device. Nothing is sent anywhere and it’s free. The original picture is kept, so you can change the cut-out later or put the picture back."
      onClose={onClose}
      busy={busy}
      className="dz-cutout"
      status={error ? <p className="error" role="alert">{error}</p> : <p className="dz-win-note" role="status" aria-live="polite">{status}</p>}
      actions={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="button" className="btn primary" onClick={() => void save()} disabled={busy || !mask}>{busy ? 'Saving…' : 'Use the cut-out'}</button>
        </>
      }
    >
      <div className="dz-cut">
        <div className={'dz-cut-stage ' + back}>
          <canvas
            ref={view}
            className={'dz-cut-c' + (tool === 'box' ? ' box' : '')}
            role="img"
            aria-label={`The picture, cut out, on a ${back === 'checks' ? 'checked' : back} background`}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        </div>
        <div className="dz-cut-tools">
          <Seg<Brush>
            label="Brush"
            value={tool}
            onChange={setTool}
            options={[
              ['away', 'Take away', 'Take away: brush over what should go'],
              ['keep', 'Restore', 'Restore: brush over what should stay'],
              ['box', 'Box', 'Draw a box round the subject to find it again'],
            ]}
          />
          <Slider label="Brush size" value={size} min={4} max={120} onChange={setSize} />
          <Slider label="Soft brush" value={soft} min={0} max={100} onChange={setSoft} fmt={(v) => v + '%'} />
          <Slider label="Soften the edge" value={edge} min={0} max={6} onChange={setEdge} fmt={(v) => (v ? v + ' px' : 'Off')} />
          <Seg<Back>
            label="See it on"
            value={back}
            onChange={setBack}
            options={[
              ['light', 'Light', 'See it on a light page'],
              ['dark', 'Dark', 'See it on a dark page'],
              ['checks', 'Checks', 'See what is see-through'],
            ]}
          />
          <div className="dz-cut-btns">
            <button type="button" className="btn" onClick={() => find()} disabled={!mask || busy}>Find the subject again</button>
            <button type="button" className="btn" onClick={restoreAll} disabled={!mask || busy}>Restore everything</button>
            <button type="button" className="btn" onClick={back1} disabled={!mask || busy}>Undo a step</button>
          </div>
          <p className="dz-dr-note small">For fine edges like hair, use Restore with a small, soft brush.</p>
        </div>
      </div>
    </DzWindow>
  );
}
