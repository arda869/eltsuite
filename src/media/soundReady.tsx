import { useEffect, useState, useSyncExternalStore } from 'react';
import { FloatBy } from '../components/FloatBy';
import { useLiveAudio } from '../lib/liveAudio';
import { browserMayPlay, openSounds, tryToPlay } from './sounds';

// “I play, every device plays”: before the teacher starts, how many learners’ sound is ready. Ready means that the
// recording is loaded on their device and their browser may play it. A learner says so with their presence, once for
// each task (presenceBeat.ts), not again and again.

/** A learner: the recordings of the task on screen that are ready, as one text. on: the teacher plays them for every device. */
export function useSoundsReady(live: boolean) {
  const la = useLiveAudio(), on = live && la.live && la.mode === 'together', [ready, setReady] = useState('');
  useEffect(() => {
    if (!on) return setReady('');
    // Most browsers let a page make a sound once it has been touched.
    const touched = () => { if (browserMayPlay() !== true) tryToPlay(); };
    tryToPlay();
    window.addEventListener('pointerup', touched, true); window.addEventListener('keydown', touched, true);
    const look = () => { const open = openSounds(); for (const s of open) void s.prepare(); setReady(browserMayPlay() ? [...new Set(open.filter((s) => s.st.ready).map((s) => s.mediaId))].sort().slice(0, 20).join('|') : ''); };
    look();
    const t = window.setInterval(look, 1000);
    return () => { window.clearInterval(t); window.removeEventListener('pointerup', touched, true); window.removeEventListener('keydown', touched, true); };
  }, [on]);
  return ready;
}

type Here = { id?: string; name: string; learnerId?: string; sound?: string };
let here: Here[] | null = null;
const told = new Set<() => void>(), hear = (f: () => void) => { told.add(f); return () => void told.delete(f); };
/** Who was here, also when they have left. */ const names = new Map<string, string>();
export const nameHere = (uid: string) => names.get(uid) ?? '';
export const useHere = () => useSyncExternalStore(hear, () => here);
/** The teaching screen: the learners in this lesson now. */
export function useClassHere(list: Here[] | null) {
  const key = JSON.stringify(list?.map((p) => [p.id ?? '', p.name, p.sound ?? '']) ?? null);
  useEffect(() => { here = list; list?.forEach((p) => { if (p.id) names.set(p.id, p.name); }); told.forEach((f) => f()); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { here = null; told.forEach((f) => f()); }, []);
}

/** Beside a recording the teacher is about to play. Its names come at a press. */
export function ClassReady({ media }: { media: string }) {
  const la = useLiveAudio(), list = useSyncExternalStore(hear, () => here), [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (ev: Event) => { if (!(ev.target as Element).closest?.('.mp-ready')) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  if (!la.live || !la.teacher || la.mode !== 'together' || !list?.length) return null;
  const wait = list.filter((p) => !(p.sound ?? '').split('|').includes(media)), n = list.length - wait.length;
  return (
    <span className="mp-ready" onKeyDown={(ev) => { if (ev.key === 'Escape' && open) { ev.stopPropagation(); setOpen(false); } }}>
      <button type="button" data-all={!wait.length || undefined} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}><i aria-hidden="true" />{n} of {list.length} ready</button>
      {open && <FloatBy className="mp-menu mp-names" role="dialog" label="Whose sound is ready">
        {wait.length ? <><b>Not ready yet</b>{wait.map((p, i) => <span key={p.learnerId || i}>{p.name}</span>)}<span className="mp-why">They may need to tap their screen once, so their browser lets the sound play.</span></> : <b>Everyone’s sound is ready</b>}
      </FloatBy>}
    </span>
  );
}

/** A learner whose browser won’t play yet: one press is enough. */
export function GetReady() {
  const [may, setMay] = useState(browserMayPlay());
  useEffect(() => { const t = window.setInterval(() => setMay(browserMayPlay()), 500); return () => window.clearInterval(t); }, []);
  return may === false ? <button type="button" className="btn small-btn" onClick={tryToPlay}>Turn my sound on</button> : null;
}

const BIG = 'll.bigPlay';
let big = (() => { try { return localStorage.getItem(BIG) === '1'; } catch { return false; } })();
const bigTold = new Set<() => void>();
/** On the class screen, if the teacher likes: a Play that is easy to see and press from the front of the room. */
export function useBigPlay(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore((f) => { bigTold.add(f); return () => void bigTold.delete(f); }, () => big);
  return [on, (x) => { big = x; try { if (x) localStorage.setItem(BIG, '1'); else localStorage.removeItem(BIG); } catch { /* for now only */ } bigTold.forEach((f) => f()); }];
}
