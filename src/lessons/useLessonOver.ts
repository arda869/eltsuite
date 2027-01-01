import { useEffect, useRef, useState } from 'react';
import { isLive, type LiveState } from '../lib/live';

const QUIET = 4000; // ms with nothing touched
const WRITES = 'textarea, [contenteditable="true"], input:not([type=radio], [type=checkbox], [type=button], [type=range])';

/** Whether taking the task away now would cut the learner off: they are in something they write in, recording, or
 *  listening, or they touched the page a moment ago. */
function busy(body: HTMLElement | null, touched: number) {
  const at = document.activeElement;
  return Date.now() - touched < QUIET || (!!at?.matches(WRITES) && !!at.closest('.lesson-layout')) || !!document.querySelector('[role="dialog"]')
    || !!body?.querySelector('button[aria-label^="Stop"]') || [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some((m) => !m.paused && !m.srcObject);
}

/** The live lesson this learner is in ends: `show` is called once they have stopped working, which puts the end of the lesson
 *  in the address (`shown`). Until then `waiting` is true, and `now` goes at once. Only the teacher's End counts, never a
 *  teacher whose connection went, and not a teacher who goes on with another lesson (`moving`: useLessonMoves). */
export function useLessonOver({ live, itemId, here, on, moving, shown, within, show, leave }: { live: LiveState | null; itemId: string; here: boolean; on: boolean; moving: boolean; shown: boolean; within: () => HTMLElement | null; show: () => void; leave: () => void }) {
  const was = useRef(''), touched = useRef(0);
  const [waiting, setWaiting] = useState(false);
  const ended = !here && !moving && (!live || !live.teaching || live.itemId !== itemId);
  useEffect(() => {
    if (here) { was.current = itemId; setWaiting(false); }
    else if (was.current === itemId && ended) { was.current = ''; if (on) setWaiting(true); }
  }, [here, ended, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Taught again: the page gives way to the lesson, also when it came up in the same moment or after a reload.
  useEffect(() => { if (here && shown) leave(); }, [here, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setWaiting(false); }, [itemId]);
  const go = useRef(() => {});
  go.current = () => { setWaiting(false); show(); };
  useEffect(() => {
    const t = () => { touched.current = Date.now(); };
    const kinds = ['keydown', 'pointerdown', 'input'] as const;
    kinds.forEach((k) => window.addEventListener(k, t, true));
    return () => kinds.forEach((k) => window.removeEventListener(k, t, true));
  }, []);
  useEffect(() => {
    if (!waiting) return;
    const t = window.setInterval(() => { if (!busy(within(), touched.current)) go.current(); }, 500);
    return () => window.clearInterval(t);
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps
  return { waiting, now: () => go.current() };
}

/** The teacher goes on with another lesson of the class: a learner who is in this one goes along. `go` takes them there,
 *  and says false when that lesson isn't for them to open; then this one is over for them. */
export function useLessonMoves({ live, itemId, here, stays, go }: { live: LiveState | null; itemId: string; here: boolean; /** In a test with its own time, and the like. */ stays: () => boolean; go: (to: LiveState) => Promise<boolean> }) {
  const [inside, setInside] = useState('');
  const next = live && isLive(live) && live.itemId !== itemId && inside === itemId ? live.itemId : '';
  useEffect(() => { if (here) setInside(itemId); else if (!isLive(live)) setInside(''); }, [here, itemId, live]);
  useEffect(() => {
    if (!next || !live) return;
    let on = true;
    void (stays() ? Promise.resolve(false) : go(live)).catch(() => false).then((went) => { if (on && !went) setInside(''); });
    return () => { on = false; };
  }, [next]); // eslint-disable-line react-hooks/exhaustive-deps
  return !!next;
}
