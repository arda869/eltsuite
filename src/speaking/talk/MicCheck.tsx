import { useEffect, useRef, useState } from 'react';
import { petals } from './people';
import type { Talk } from './useTalk';
import { useFrame } from './voice';

const PETALS = petals(12, 49, 41);
function Level({ talk, heard }: { talk: Talk; heard: () => void }) {
  const el = useRef<HTMLSpanElement>(null), lv = useRef(0), loud = useRef(0);
  useFrame((_, dt) => {
    const m = talk.voices.current.mine; m.read(); lv.current += (m.level - lv.current) * Math.min(1, dt * 14);
    if (m.level > 0.35 && (loud.current += dt) > 0.4) heard();
    if (el.current) el.current.style.transform = `scale(${(0.72 + lv.current * 0.5).toFixed(2)}) rotate(${(lv.current * 14).toFixed(1)}deg)`;
  });
  return <span className="mc-dot" aria-hidden="true"><span ref={el}><svg viewBox="-50 -50 100 100"><path d={PETALS} /></svg></span><i /></span>;
}
/** Can we hear you? Before a conversation, when the learner wants to know. Nothing is recorded or sent. */
export function MicCheck({ talk }: { talk: Talk }) {
  const [ok, setOk] = useState(false), on = talk.checking === 'on';
  useEffect(() => { if (!on) setOk(false); }, [on]);
  return on ? <p className="mc" role="status"><Level talk={talk} heard={() => setOk(true)} />{ok ? 'We can hear you.' : 'Say hello…'}</p>
    : <button type="button" className="btn mc-ask" disabled={talk.checking === 'asking'} onClick={() => { talk.wake(); void talk.check(); }}>Check your microphone</button>;
}
