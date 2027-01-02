import { useEffect, useRef, useState } from 'react';
import type { ActivityConfig } from './model';
import type { ActivityAction, ActivityState } from './state';
import { CARRY_WAIT } from './computerPlayer';
import { playsTheirs, waitsInTurn, waitsOn } from './carryOn';
import { useCalled } from './players';

const join = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Opening a game that went on without you is being back. Once: from then on “I’m back” does it. */
export function useBack(ready: boolean, gone: boolean, back: () => void) {
  const done = useRef(false), act = useRef(back);
  act.current = back;
  useEffect(() => { if (!ready || done.current) return; done.current = true; if (gone) act.current(); }, [ready, gone]);
}

/** Under a game that waits for one person: carrying on without them, who the others play without, and being back. */
export function CarryOn({ c, s, selfId, canAct, send }: { c: ActivityConfig; s: ActivityState; selfId: string; canAct: boolean; send: (action: ActivityAction) => void }) {
  const called = useCalled(s.people), on = waitsInTurn(c) && s.phase === 'running' && s.people.length > 1, away = on && !!s.gone?.includes(selfId);
  const waits = on ? waitsOn(c, s) : [], waiting = !away && waits.length > 0 && !waits.includes(selfId), key = `${waits.join()}:${s.waitFrom ?? 0}`;
  const [slow, setSlow] = useState('');
  useEffect(() => { if (!waiting) return; const t = window.setTimeout(() => setSlow(key), CARRY_WAIT + 1000); return () => window.clearTimeout(t); }, [waiting, key]);
  useBack(on && canAct, away, () => send({ type: 'back' }));
  if (!on) return null;
  const names = (ids: string[]) => join(ids.flatMap(id => { const p = s.people.find(x => x.id === id); return p ? [called.name(p.name)] : []; })), gone = s.people.filter(p => s.gone?.includes(p.id)).map(p => p.id);
  if (away) return <div className="ca-carry"><p role="status">{playsTheirs(c) ? 'The computer is playing for you.' : 'The others are playing without you.'}</p><button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'back' })}>I’m back</button></div>;
  const offer = waiting && slow === key;
  if (!offer && !gone.length) return null;
  return <div className="ca-carry">{gone.length > 0 && <p role="status">{playsTheirs(c) ? `The computer is playing for ${names(gone)}.` : `You’re playing without ${names(gone)} for now.`}</p>}
    {offer && <button type="button" className="btn" disabled={!canAct} onClick={() => send({ type: 'carryOn' })}>{`Carry on without ${names(waits)}`}</button>}</div>;
}
