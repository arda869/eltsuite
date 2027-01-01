import { useEffect, useMemo, useRef, useState } from 'react';
import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import { levelOf } from '../../functions/cantonese/levels.js';
import { UiIcon } from '../components/UiIcon';
import type { Phrase, Settings } from './data';
import { useStudies, type Doing } from './log';
import { deal } from './plan';
import { useRowSounds } from './rowSounds';

// Matching: each phrase, by its sound alone, with its meaning. What it is called is written only once it has its pair, and
// then the two stand side by side. A wrong pair says what was heard. It warms up and changes nothing in the spacing.

export function Matching({ uid, phrases, settings, onDone }: { uid: string; phrases: Phrase[]; settings: Settings; onDone: () => void }) {
  const { log, hear } = useStudies(), [[left, right]] = useState(() => deal(phrases.map((p) => p.id))), by = useMemo(() => new Map(phrases.map((p) => [p.id, p])), [phrases]), first = (id: string) => meaningsOf(by.get(id)!.english).first;
  const [one, setOne] = useState<{ side: 'l' | 'r'; id: string } | null>(null), [done, setDone] = useState<string[]>([]), [off, setOff] = useState<[string, string] | null>(null), [missed, setMissed] = useState<string[]>([]), sounds = useRowSounds(uid, phrases, settings.voice, true), doing = useRef<Doing | null>(null);
  // The time goes to the phrase being looked for.
  useEffect(() => () => doing.current?.drop(), []);
  const press = (side: 'l' | 'r', id: string) => {
    if (side === 'l' && (done.includes(id) || one?.id !== id || one.side !== 'l')) void sounds.press(by.get(id)!);
    if (done.includes(id)) return;
    const p = by.get(id)!;
    setOff(null);
    if (!one || one.side === side) { setOne(one?.id === id && one.side === side ? null : { side, id }); doing.current?.drop(); doing.current = log.begin(p, 'match', { side: 'hear' }); return; }
    const a = side === 'l' ? id : one.id, b = side === 'l' ? one.id : id;
    if (a === b) { const line = doing.current ?? log.begin(p, 'match', { side: 'hear' }); doing.current = null; line.end({ result: missed.includes(a) ? 'wrong' : 'right', level: levelOf(hear.progress[a]) }); setDone([...done, a]); }
    else { setMissed([...new Set([...missed, a])]); setOff([a, b]); }
    setOne(null);
  };
  const all = done.length === phrases.length, clean = phrases.length - missed.length, order = (ids: string[]) => [...done, ...ids.filter((id) => !done.includes(id))];
  return (
    <div className="cy-match">
      <p className="cy-ask">{all ? (clean === phrases.length ? 'Each one at the first try.' : `${clean} of ${phrases.length} at the first try.`) : 'Listen, then choose what it means.'}</p>
      <div className="cy-tiles">
        <div>{order(left).map((id, i) => { const p = by.get(id)!, hit = done.includes(id), on = one?.side === 'l' && one.id === id, plays = sounds.on?.id === id; return <button key={id} type="button" className={'cy-tile is-sound' + (on ? ' on' : '') + (hit ? ' is-done' : '') + (off?.[0] === id ? ' is-off' : '')} aria-pressed={hit ? undefined : on} aria-label={hit ? `Play “${first(id)}”` : `Sound ${i + 1}`} onClick={() => press('l', id)}><UiIcon name={plays ? 'pause' : 'play'} size={20} />{hit && <b>{p.jyutping}</b>}</button>; })}</div>
        <div>{order(right).map((id) => { const hit = done.includes(id), on = one?.side === 'r' && one.id === id; return <button key={id} type="button" className={'cy-tile' + (on ? ' on' : '') + (hit ? ' is-done' : '') + (off?.[1] === id ? ' is-off' : '')} aria-pressed={hit ? undefined : on} disabled={hit} onClick={() => press('r', id)}>{first(id)}{hit && !missed.includes(id) && <UiIcon name="check" size={16} />}</button>; })}</div>
      </div>
      <p className="cy-matchsays" role="status">{off ? <>What you heard means “{first(off[0])}”, not “{first(off[1])}”.</> : done.length && !all ? `${done.length} of ${phrases.length} matched.` : ''}</p>
      {all && <button type="button" className="btn primary cy-next" onClick={onDone}>Next</button>}
    </div>
  );
}
