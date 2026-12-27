import { useEffect, useRef, useState } from 'react';
import type { LiveState } from '../lib/live';

const QUIET = 4000; // ms with nothing touched
const WRITES = 'textarea, [contenteditable="true"], input:not([type=radio], [type=checkbox], [type=button], [type=range])';

/** Whether taking the task away now would cut the learner off: they are in something they write in, recording, or
 *  listening, or they touched the page a moment ago. */
function busy(body: HTMLElement | null, touched: number) {
  const at = document.activeElement;
  return Date.now() - touched < QUIET || (!!at?.matches(WRITES) && !!at.closest('.lesson-layout')) || !!document.querySelector('[role="dialog"]')
    || !!body?.querySelector('button[aria-label^="Stop"]') || [...document.querySelectorAll<HTMLMediaElement>('audio, video')].some((m) => !m.paused && !m.srcObject);
}

/** The live lesson this learner is in ends: `show` is called once they have stopped working. Until then `waiting` is true,
 *  and `now` goes at once. Only the teacher's End counts, never a teacher whose connection went. */
export function useLessonOver({ live, itemId, here, on, within, show, leave }: { live: LiveState | null; itemId: string; here: boolean; on: boolean; within: () => HTMLElement | null; show: () => void; leave: () => void }) {
  const was = useRef(''), touched = useRef(0);
  const [state, setState] = useState<'' | 'waiting' | 'shown'>('');
  const ended = !here && (!live || !live.teaching || live.itemId !== itemId);
  useEffect(() => {
    if (here) { was.current = itemId; if (state === 'shown') leave(); if (state) setState(''); }
    else if (was.current === itemId && ended) { was.current = ''; if (on) setState('waiting'); }
  }, [here, ended, itemId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setState(''); }, [itemId]);
  const go = useRef(() => {});
  go.current = () => { setState('shown'); show(); };
  useEffect(() => {
    const t = () => { touched.current = Date.now(); };
    const kinds = ['keydown', 'pointerdown', 'input'] as const;
    kinds.forEach((k) => window.addEventListener(k, t, true));
    return () => kinds.forEach((k) => window.removeEventListener(k, t, true));
  }, []);
  useEffect(() => {
    if (state !== 'waiting') return;
    const t = window.setInterval(() => { if (!busy(within(), touched.current)) go.current(); }, 500);
    return () => window.clearInterval(t);
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  return { waiting: state === 'waiting', shown: state === 'shown', now: () => go.current(), clear: () => setState((s) => (s === 'shown' ? '' : s)) };
}
