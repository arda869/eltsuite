import { useEffect, useRef, useState } from 'react';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { Window } from '../../components/Window';
import { Seg, Switch } from './ui';

// Your signature: written once with a mouse, a finger or a pen (or typed), then put on a page in one press.
// It is kept in your own account, where only you can read it (firestore.rules), and only if you want it to be.
export type Sign = { src: string; ar: number };
const place = (uid: string) => doc(db, 'users', uid, 'signature', 'mine');
export async function mySignature(uid: string): Promise<Sign | null> {
  const s = (await getDoc(place(uid))).data() as Sign | undefined;
  return s?.src && s.ar ? { src: s.src, ar: s.ar } : null;
}
export const forgetSignature = (uid: string) => deleteDoc(place(uid));

const INK = '#2a4a9c', W = 520, H = 180;
type Line = [number, number][];
function draw(g: CanvasRenderingContext2D, lines: Line[]) {
  g.strokeStyle = g.fillStyle = INK; g.lineWidth = 3.2; g.lineCap = g.lineJoin = 'round';
  for (const l of lines) {
    g.beginPath(); g.moveTo(...l[0]);
    if (l.length < 3) { g.arc(l[0][0], l[0][1], 0.6, 0, 7); for (const p of l) g.lineTo(...p); }
    else for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]]; g.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
    g.stroke();
  }
}
/** Only the ink, with nothing round it: a see-through picture. */
function cut(c: HTMLCanvasElement): Sign | null {
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let l = c.width, t = c.height, r = -1, b = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 8) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r < l) return null;
  const out = document.createElement('canvas');
  out.width = r - l + 9; out.height = b - t + 9;
  out.getContext('2d')!.drawImage(c, 4 - l, 4 - t);
  return { src: out.toDataURL('image/png'), ar: out.width / out.height };
}
async function picture(how: 'draw' | 'type', lines: Line[], name: string): Promise<Sign | null> {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W * 2; c.height = H * 2; g.scale(2, 2);
  if (how === 'draw') { if (lines.length) draw(g, lines); return cut(c); }
  await document.fonts.load("52px Kalam", name).catch(() => []);
  let size = 64;
  do g.font = `${(size -= 4)}px Kalam, cursive`; while (g.measureText(name).width > W - 40 && size > 16);
  g.fillStyle = INK; g.textBaseline = 'middle'; g.fillText(name, 20, H / 2);
  return cut(c);
}

export function SignatureWindow({ uid, name, onAdd, onClose }: { uid: string; name: string; onAdd: (s: Sign) => void; onClose: () => void }) {
  const [how, setHow] = useState<'draw' | 'type'>('draw'), [lines, setLines] = useState<Line[]>([]), [typed, setTyped] = useState(name), [keep, setKeep] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const pad = useRef<HTMLCanvasElement>(null), line = useRef<Line | null>(null);
  const paint = (all: Line[]) => { const g = pad.current?.getContext('2d'); if (!g) return; g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, H); draw(g, all); };
  useEffect(() => paint(lines), [lines, how]);
  const at = (e: React.PointerEvent): [number, number] => { const r = pad.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  const some = how === 'draw' ? lines.length > 0 : !!typed.trim();
  const add = async () => {
    setBusy(true); setError('');
    try {
      const s = await picture(how, lines, typed.trim());
      if (!s) return setBusy(false);
      if (keep) await setDoc(place(uid), { ...s, at: Date.now() });
      onAdd(s);
    } catch (e) { console.error('signature', e); setBusy(false); setError('We couldn’t save your signature just now. Check your connection and try again, or turn off “Keep the signature for next time”.'); }
  };
  return (
    <Window title="Your signature" onClose={onClose} note={error ? <span role="alert">{error}</span> : undefined} actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="button" className="btn primary" disabled={!some || busy} onClick={() => void add()}>{busy ? 'One moment…' : 'Put it on the page'}</button></>}>
      <div className="sgn">
        <Seg label="How" value={how} set={setHow} options={[{ k: 'draw', label: 'Write it' }, { k: 'type', label: 'Type it' }]} />
        {how === 'draw' ? <div className="sgn-pad">
          <canvas ref={pad} width={W * 2} height={H * 2} role="img" aria-label={lines.length ? 'Your signature' : 'Write your signature here with a mouse, a finger or a pen. To use the keyboard, choose Type it.'}
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); line.current = [at(e)]; }}
            onPointerMove={(e) => { if (!line.current) return; line.current.push(at(e)); paint([...lines, line.current]); }}
            onPointerUp={() => { const l = line.current; line.current = null; if (l) setLines((all) => [...all, l]); }} onPointerCancel={() => { line.current = null; paint(lines); }} />
          {!lines.length && <span aria-hidden="true">Write here</span>}
          <button type="button" className="btn link small" disabled={!lines.length} onClick={() => setLines([])}>Start again</button>
        </div> : <label className="sgn-type"><span>Your name</span><input className="input" value={typed} maxLength={60} autoFocus onChange={(e) => setTyped(e.target.value)} /></label>}
        <Switch label="Keep the signature for next time" hint="We save your signature in your account. Only you can use the saved signature." on={keep} set={setKeep} />
        <p className="hint">Everyone who can open this PDF can see your signature.</p>
      </div>
    </Window>
  );
}
