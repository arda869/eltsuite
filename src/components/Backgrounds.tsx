import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { BACKGROUNDS, drawnIn, isRoom, ownPicture, type Background } from '../lib/backgrounds';
import { callMe, ownBackgroundFailed, setBackground, type EngineState } from '../lib/callEngine';
import type { OpenCall } from '../lib/calls';
import { PictureDialog } from '../editor/Picture';

// Choosing what is behind you, before joining and in a call: one part of the ⋯ menu for both. Its small pictures
// are fetched, or drawn in the class's colour, only when the menu is open.

const small = new Map<string, string>(); // drawn once for each colour
export function Backgrounds({ s, call, close }: { s: EngineState; call: OpenCall; close: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [, drawn] = useState(0);
  useEffect(() => {
    let on = true;
    void import('../lib/classBackgrounds').then(({ drawBackground }) => {
      for (const b of BACKGROUNDS) if (b.drawn) { const c = drawnIn(b.k, call.theme), at = `${b.k} ${c}`; if (!small.has(at)) small.set(at, drawBackground(b.k, c, 320, 180).toDataURL('image/jpeg', 0.85)); }
      if (on) drawn((n) => n + 1);
    }, () => {});
    return () => { on = false; };
  }, [call.theme]);
  const tile = (k: string, label: string, pick: () => void, picture?: string) => (
    <button key={k} type="button" role="menuitemradio" aria-checked={s.bg === k} className={`ks-bg is-${k}`} onClick={pick}>
      <span className="ks-bg-p" style={picture ? { backgroundImage: `url("${picture}")` } : undefined} aria-hidden="true" />
      <span className="ks-bg-n">{label}</span>
    </button>
  );
  const ours = (b: Background) => tile(b.k, b.label, () => void setBackground(b.k), b.drawn ? small.get(`${b.k} ${drawnIn(b.k, call.theme)}`) : `/backgrounds/small/${b.k}.jpg`);
  return (
    <>
      <span className="ks-k">Background</span>
      <div className="ks-bgs" role="group" aria-label="Background">
        {tile('none', 'None', () => void setBackground('none'))}
        {tile('blur', 'Blur', () => void setBackground('blur'))}
        {BACKGROUNDS.filter((b) => !isRoom(b)).map(ours)}
        {tile('own', 'Your own picture', () => (callMe().role === 'teacher' ? (close(), choose(true)) : file.current?.click()))}
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) use(f); }} />
      </div>
      <span className="ks-k">Rooms</span>
      <div className="ks-bgs" role="group" aria-label="Rooms">{BACKGROUNDS.filter(isRoom).map(ours)}</div>
      {!s.cam && <span className="ks-bg-hint">Turn on your camera to see it.</span>}
    </>
  );
}
const use = (f: Blob) => void ownPicture(f).then((p) => setBackground('own', p), ownBackgroundFailed);

// A teacher's own picture comes from the picture window (My Files, Upload, Find a picture), shown by CallHost over
// the call or the preview, so it stays when the menu closes.
let choosing = false;
const subs = new Set<() => void>();
const choose = (on: boolean) => { choosing = on; subs.forEach((f) => f()); };
export function OwnBackground() {
  const on = useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => choosing);
  return on ? <PictureDialog classId="" onClose={() => choose(false)} pick={{ title: 'A picture for your background', options: null, onPick: (src) => void fetch(src).then((r) => r.blob()).then(use, ownBackgroundFailed) }} /> : null;
}
