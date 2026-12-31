import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Panel } from './kinds';
import { Worn } from './Worn';

// What a learner answers with, laid over the picture: answers to choose from, a box to type in, or something to say aloud that
// somebody then judges. The game decides what it is (kinds.ts, panel) and what comes of it (reply).
/** What is half typed, and for which question: a game played together can drop out for a moment and come back, and the words are still there. */
let half = { at: '', said: '' };
export function MiniAsk({ panel: p, at, ready, low, reply, tried }: { panel: Panel; at: string; ready: boolean; low: boolean; reply: (v: string) => void; tried: number }) {
  const [said, setSaid] = useState(() => (half.at === at ? half.said : '')), [shown, setShown] = useState(false), box = useRef<HTMLInputElement>(null), first = useRef<HTMLDivElement>(null);
  // The box is ready to type in at once, but a phone's keyboard waits for a tap.
  useEffect(() => {
    if (!p.can) return;
    if (p.how === 'type' && window.matchMedia('(pointer: fine)').matches) box.current?.focus({ preventScroll: true });
  }, [p.how, p.can]);
  // Not right: the words stay, chosen, to be changed.
  useEffect(() => { if (tried) box.current?.select(); }, [tried]);
  const send = (e: FormEvent) => { e.preventDefault(); if (said.trim()) reply('a:' + said.trim()); };
  const judge = !p.first || shown;
  return (
    <div ref={first} className={`mini-ask is-${p.how}${low ? ' is-small' : ''}`} role="group" aria-label="Your answer">
      {p.note && <p>{p.note}</p>}
      {p.how === 'choose' && <div className={'mini-choices' + (p.long ? ' is-long' : '') + (p.options!.every((o) => o.label.length < 12) ? ' is-brief' : '')}>{p.options!.map((o) => (
        <button key={o.v} type="button" data-point={o.v} disabled={!ready || !p.can || o.tried || o.got} className={o.got ? 'is-right' : o.tried ? 'is-wrong' : ''} onClick={() => reply(o.v)}><Worn text={o.label} side="c" />{o.votes?.length ? <span className="mini-votes">{o.votes.map((n, i) => <i key={i}>{n}</i>)}</span> : null}</button>
      ))}</div>}
      {p.how === 'type' && p.can && <form onSubmit={send}>
        <label>{p.frame && <span>{p.frame[0]}</span>}
          <input ref={box} type="text" value={said} maxLength={80} aria-label="Your answer" placeholder={p.frame ? '' : 'Type your answer'} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" disabled={!ready} onChange={(e) => { half = { at, said: e.target.value }; setSaid(e.target.value); }} />
          {p.frame && <span>{p.frame[1]}</span>}</label>
        <button type="submit" className="mini-go" disabled={!ready || !said.trim()}>Check</button>
      </form>}
      {p.how === 'say' && p.can && <>
        {p.show && shown && <p className="mini-show"><Worn text={p.show} over /></p>}
        <div className="mini-row">
          {p.show && !shown && <button type="button" className={p.first ? 'mini-go' : 'mini-other'} onClick={() => setShown(true)}>{p.first ? 'Show the answer' : 'Show a reason'}</button>}
          {judge && <><button type="button" className="mini-go" disabled={!ready} onClick={() => reply('ok')}>{p.yes}</button><button type="button" className="mini-other" disabled={!ready} onClick={() => reply('no')}>{p.no}</button></>}
        </div>
      </>}
    </div>
  );
}
