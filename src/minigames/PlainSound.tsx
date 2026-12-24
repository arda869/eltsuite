import { useEffect, useRef } from 'react';
import type { MiniItem } from './model';
import { markOf, seedOf, type MiniPlay } from './rules';
import type { Sound } from './sound';
import { beatsOf, FRIENDS, holder, nextHolder, passedTo, rhythm, tapOnto, tapsIn, tapsSaid, verdict, type Passed } from './soundRules';

// Stress drums and Hot potato with nothing drawn: the same drums and the same potato, as buttons.
export type PlainProps = {
  it: MiniItem; play: MiniPlay; moment: { i: number; from: number; ended: boolean }; off: boolean;
  me: string; people: { id: string; name: string }[]; now: () => number; sound: (n: Sound) => void; listen: () => void;
  act: { right: () => void; wrong: (said: string) => void; placed: (n: number) => void; steer: (v: unknown) => void };
};
const steerOf = (play: MiniPlay, from: number) => (play.m && play.m.t >= from ? play.m : null);

export function PlainDrums({ it, play, moment, off, me, now, sound, listen, act }: PlainProps) {
  const beats = beatsOf(it.c), mark = markOf(play, moment.i), n = mark.n ?? 0, steer = steerOf(play, moment.from), taps = tapsIn(steer, n);
  const latest = useRef({ steer, n }), told = useRef('');
  latest.current = { steer, n };
  useEffect(() => {
    if (off) return;
    const t = window.setInterval(() => {
      const s = latest.current, key = `${moment.i}:${s.n}`; if (told.current === key) return;
      const r = verdict(s.steer, me, s.n, beatsOf(it.c), now());
      if (r.state === 'going') return;
      told.current = key;
      if (r.state === 'right') act.right(); else act.wrong(tapsSaid(tapsIn(s.steer, s.n)));
    }, 100);
    return () => window.clearInterval(t);
  }, [off, moment.i, it.c, me, now, act]);
  // How it should go, once it is over: on the drums, then said.
  useEffect(() => {
    if (!moment.ended) return;
    const r = rhythm(beatsOf(it.c)), all = beatsOf(it.c).map((b, i) => window.setTimeout(() => sound(b.strong ? 'boom' : 'tok'), 500 + r.at[i] * 1000));
    all.push(window.setTimeout(listen, 800 + r.long * 1000));
    return () => all.forEach((x) => window.clearTimeout(x));
  }, [moment.ended, moment.i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (n && !moment.ended) { sound('wrong'); const t = window.setTimeout(listen, 700); return () => window.clearTimeout(t); } }, [n]); // eslint-disable-line react-hooks/exhaustive-deps
  const tap = (big: boolean) => { const more = tapOnto(steer, me, n, beats, big, now()); if (more) { sound(big ? 'boom' : 'tok'); act.steer(more); } };
  return <>
    {moment.ended
      ? <p className="mini-beats">{beats.map((b, i) => <b key={i} className={b.strong ? 'is-strong' : ''}>{b.s}</b>)}</p>
      : <p className="mini-beats" role="img" aria-label={taps.length ? `Your taps: ${tapsSaid(taps)}` : 'No taps yet'}>{taps.map((x, i) => <i key={i} className={x.big ? 'is-strong' : ''} />)}</p>}
    <div className="mini-choices" role="group" aria-label="Drums">
      <button type="button" data-point="small" disabled={off} onClick={() => tap(false)}>Small drum<small>a light syllable</small></button>
      <button type="button" data-point="big" disabled={off} onClick={() => tap(true)}>Big drum<small>the strong syllable</small></button>
    </div>
  </>;
}

export function PlainPotato({ play, moment, off, me, people, sound, act }: PlainProps) {
  const alone = people.length < 2, there = alone ? FRIENDS : people, seed = seedOf(play), steer = steerOf(play, moment.from), has = holder(there, seed, moment.i, passedTo(steer)), n = markOf(play, moment.i).p ?? 0;
  const mine = alone || has === me, name = there.find((p) => p.id === has)?.name || 'Somebody', many = n === 1 ? '1 pass' : `${n} passes`;
  useEffect(() => { if (moment.ended) sound('splat'); }, [moment.ended]); // eslint-disable-line react-hooks/exhaustive-deps
  const pass = () => { sound('hop'); act.steer({ to: nextHolder(there, seed, has), n: n + 1 } satisfies Passed); act.placed(n + 1); };
  return <>
    <p className="mini-tell" role="status">{moment.ended ? `The potato went off. Mash for everybody. ${many}.` : alone ? 'Whoever has the potato says an answer, then passes it on.' : mine ? 'You have the potato. Say an answer, then pass it on.' : `${name} has the potato.`}</p>
    <div className="mini-choices is-one"><button type="button" data-point="potato" disabled={off || !mine} onClick={pass}>Pass it on</button></div>
  </>;
}
