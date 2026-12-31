import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { keyed } from './together';
import type { MiniGame, MiniItem } from './model';
import { baseOf, markOf, wordsOf, type MiniPlay } from './rules';
import { bare, bugOn, chose, complete, couple, crawlers, endOf, huntOf, lineIn, looseOf, mends, PLAYS, sentenceOf, textOf, timesHeard, trainOf, tried, wordsNow } from './sentences';
import type { Sound } from './sound';

// Sentence train, Echo cave and Bug hunt with nothing drawn: the same sentences and the same rules, as buttons. Nothing
// fades here, and what can't be heard can be read.

type Act = { right: () => void; wrong: (said: string) => void; placed: (n: number) => void; mended: (n: number) => void; steer: (v: unknown) => void };
type Common = { play: MiniPlay; moment: { i: number; from: number; ended: boolean }; off: boolean; act: Act; sound: (n: Sound) => void; read: (text: string) => Promise<boolean> };

export function PlainOrder({ game, play, moment, off, act, sound, read, now, typed }: Common & { game: MiniGame; now: () => number; typed: MutableRefObject<((k: string) => boolean) | null> }) {
  const { i } = moment, words = wordsOf(game), mark = markOf(play, i), line = lineIn(game, words, i), p = mark.p ?? 0, used = trainOf(line, p), whole = sentenceOf(words[baseOf(i)].w);
  const echo = game.game === 'echo', most = Math.max(1, Math.round(game.settings.plays ?? PLAYS)), m = play.m && play.m.t >= moment.from ? play.m : null, heard = echo ? timesHeard(m?.v) : 0;
  const [shown, setShown] = useState(false), timer = useRef(0), done = useRef(0);
  // One press plays it for everyone in the copy. Where it can't be said, it is shown for as long.
  useEffect(() => {
    if (!m || heard <= done.current) return;
    done.current = heard;
    if (now() - m.t > 1.5) return;
    void read(whole).then((ok) => { if (ok) return; setShown(true); timer.current = window.setTimeout(() => setShown(false), 1200 + words[baseOf(i)].w.split(' ').length * 420); });
  }, [heard]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const ended = moment.ended, box = useRef<HTMLDivElement>(null);
  const take = (c: number) => {
    const next = couple(line, p, c);
    if (next === null) { sound('wrong'); act.wrong(tried(line, p, c)); return; }
    sound('place'); act.placed(next); if (complete(line, next)) act.right();
  };
  // The first letter of a word finds it, as in the worlds: the one that comes next, if it can be that one.
  typed.current = (k) => {
    if ([...k].length !== 1 || off || !box.current) return false;
    const like = line.cars.flatMap((x, c) => (!used.includes(c) && x.toLocaleLowerCase('en').startsWith(k.toLocaleLowerCase('en')) ? [c] : [])), c = like.find((x) => couple(line, p, x) !== null) ?? like[0];
    if (c === undefined) return false;
    keyed(box.current.querySelector(`[data-point="${echo ? 'b' : 'c'}${c}"]`)); take(c); return true;
  };
  useEffect(() => { if (mark.r) { sound('word'); void read(whole); } }, [mark.r]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <p className="mini-line" aria-live="polite">{shown || ended ? whole : <>{textOf(line, p)} {!complete(line, p) && <i aria-label="next word" role="img" />}{endOf(line)}</>}</p>
    {echo && !ended && <button type="button" className="mini-listen" data-point="listen" disabled={off || heard >= most} onClick={() => act.steer({ heard: heard + 1 })}>{!heard ? 'Listen' : heard < most ? `Listen again (${most - heard} left)` : 'You have listened'}</button>}
    {(!echo || heard > 0) && !shown && <div ref={box} className="mini-choices is-words" role="group" aria-label="Words">{looseOf(line, `${play.k}:${play.go}:${i}`).map((c) => <button key={c} type="button" data-point={(echo ? 'b' : 'c') + c} disabled={off || used.includes(c)} onClick={() => take(c)}>{line.cars[c]}</button>)}</div>}
  </>;
}

export function PlainMend({ it, play, moment, off, act, sound, read }: Common & { it: MiniItem }) {
  const hunt = huntOf(it), mark = markOf(play, moment.i), f = mark.d ?? 0, all = (1 << hunt.bugs.length) - 1, seed = `${play.k}:${play.go}:${moment.i}`;
  const open = (play.m && play.m.t >= moment.from ? (play.m.v as { open?: number } | null)?.open : undefined) ?? -1, on = open >= 0 && hunt.bugs[open] && !(f & (1 << open)) ? open : -1;
  const list = wordsNow(hunt, moment.ended ? all : f), bugs = moment.ended ? [] : crawlers(hunt, f, mark.w ?? [], seed).map((c) => c.word);
  useEffect(() => { if (f === all && !mark.r && !off) act.right(); }, [f]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (mark.r) { sound('word'); void read(sentenceOf(it.w)); } }, [mark.r]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <div className="mini-choices is-words is-text" role="group" aria-label="The sentence">{list.map((w) => {
      const bug = w.was >= 0 && bugs.includes(w.was), k = w.was < 0 ? -1 : bugOn(hunt, w.was, f);
      return <button key={w.id} type="button" data-point={w.id} disabled={off} aria-label={bare(w.text) + (bug ? ', with a bug' : '')} aria-pressed={k >= 0 && k === on} className={(bug ? 'has-bug' : '') + (w.was < 0 ? ' is-new' : '')} onClick={() => {
        if (k >= 0) { sound('tap'); act.steer({ open: k === on ? -1 : k }); } else if (bug) { sound('wrong'); act.wrong(bare(w.text)); } else sound('tap');
      }}>{w.text}</button>;
    })}</div>
    {on >= 0 && !moment.ended && <div className="mini-choices" role="group" aria-label="Choose the right words">{mends(hunt, on, seed).map((o, n) => {
      const said = chose(hunt, on, o.text), had = mark.w?.includes(said);
      return <button key={n} type="button" data-point={'o' + n} disabled={off || had} className={had ? 'is-wrong' : ''} onClick={() => { if (o.ok) { sound('place'); act.mended(on); } else { sound('wrong'); act.wrong(said); } }}>{o.text}</button>;
    })}</div>}
  </>;
}
