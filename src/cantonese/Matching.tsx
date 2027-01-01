import { useEffect, useMemo, useRef, useState } from 'react';
import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import { levelOf } from '../../functions/cantonese/levels.js';
import { UiIcon } from '../components/UiIcon';
import type { Phrase, Settings } from './data';
import { useStudies, type Doing } from './log';
import { useRowSounds } from './rowSounds';

// Matching: each phrase with its meaning. A phrase is heard as it is pressed. Only the ones whose characters are being
// learned show them, whole; the others show their Jyutping. It warms up and changes nothing in the spacing.

const mixed = <T,>(list: T[]) => list.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
export function Matching({ uid, phrases, settings, onDone }: { uid: string; phrases: Phrase[]; settings: Settings; onDone: () => void }) {
  const { log, speak } = useStudies(), [left] = useState(() => mixed(phrases.map((p) => p.id))), [right] = useState(() => mixed(phrases.map((p) => p.id))), by = useMemo(() => new Map(phrases.map((p) => [p.id, p])), [phrases]);
  const [one, setOne] = useState<{ side: 'l' | 'r'; id: string } | null>(null), [done, setDone] = useState<string[]>([]), [off, setOff] = useState<[string, string] | null>(null), sounds = useRowSounds(uid, phrases, settings.voice, true), missed = useRef(new Set<string>()), doing = useRef<Doing | null>(null);
  // The time goes to the phrase being looked for.
  useEffect(() => () => doing.current?.drop(), []);
  const press = (side: 'l' | 'r', id: string) => {
    if (done.includes(id) || off) return;
    const p = by.get(id)!;
    if (side === 'l' && one?.id !== id) void sounds.press(p);
    if (!one || one.side === side) { setOne(one?.id === id && one.side === side ? null : { side, id }); doing.current?.drop(); doing.current = log.begin(p, 'match'); return; }
    const a = side === 'l' ? id : one.id, b = side === 'l' ? one.id : id;
    if (a === b) { const line = doing.current ?? log.begin(p, 'match'); doing.current = null; line.end({ result: missed.current.has(a) ? 'wrong' : 'right', level: levelOf(speak.progress[a]) }); setDone([...done, a]); setOne(null); }
    else { missed.current.add(a); setOff([a, b]); window.setTimeout(() => { setOff(null); setOne(null); }, 700); }
  };
  const all = done.length === phrases.length;
  const tile = (side: 'l' | 'r', id: string) => {
    const p = by.get(id)!, on = one?.side === side && one.id === id, hit = done.includes(id), wrong = off && (side === 'l' ? off[0] : off[1]) === id;
    return <button key={id} type="button" className={'cy-tile' + (on ? ' on' : '') + (hit ? ' is-done' : '') + (wrong ? ' is-off' : '')} aria-pressed={on} disabled={hit} onClick={() => press(side, id)}>{side === 'r' ? meaningsOf(p.english).first : p.learn ? <b lang="yue-Hant-HK">{p.text}</b> : <b>{p.jyutping}</b>}{hit && side === 'l' && <UiIcon name="check" size={16} />}</button>;
  };
  return (
    <div className="cy-match">
      <p className="cy-ask">{all ? 'All matched.' : 'Match each phrase with what it means.'}</p>
      <div className="cy-tiles"><div>{left.map((id) => tile('l', id))}</div><div>{right.map((id) => tile('r', id))}</div></div>
      <p className="sr-only" role="status">{off ? 'Not a pair. Try again.' : done.length ? `${done.length} of ${phrases.length} matched.` : ''}</p>
      {all && <button type="button" className="btn primary cy-next" onClick={onDone}>Next</button>}
    </div>
  );
}
