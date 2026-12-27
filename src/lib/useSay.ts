import { useEffect, useRef, useState } from 'react';
import { showDone } from '../components/UndoToast';
import { say, saidWhy, stopSaying, TODAY, type Said, type ToSay } from './aiVoice';

// Listening on the screen: a press that says something, what it is doing meanwhile, and what is said when it can't.

/** Says it, and if it can't be had says so, with a way to try again. For small places with no room for a message. */
export async function sayOrTell(what: ToSay, how: Parameters<typeof say>[1] = {}): Promise<Said> {
  const done = await say(what, how);
  if (done === 'failed') { if (saidWhy() === TODAY) showDone(TODAY, 'Close', () => {}); else showDone('We couldn’t get the sound just now.', 'Try again', () => void sayOrTell(what, how)); }
  return done;
}

export type Saying = '' | 'getting' | 'saying';
/** For something that is listened to: what it is doing now, and a press that says it, or stops it. */
export function useSay({ tell = true } = {}) {
  const [now, setNow] = useState<Saying>(''), [failed, setFailed] = useState(''), alive = useRef(true), going = useRef(0);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (going.current) stopSaying(); }; }, []);
  const press = async (what: ToSay, how: { rate?: number } = {}): Promise<Said> => {
    const n = ++going.current;
    setFailed(''); setNow('getting');
    const done = await (tell ? sayOrTell : say)(what, { ...how, start: () => { if (alive.current && n === going.current) setNow('saying'); } });
    if (n === going.current) { going.current = 0; if (alive.current) { setNow(''); if (done === 'failed') setFailed(saidWhy()); } }
    return done;
  };
  return { now, failed, press, stop: () => { going.current = 0; setNow(''); stopSaying(); } };
}
