import { useEffect, useRef, useState } from 'react';
import type { Ctx } from './kinds';
import { playable } from './model';
import { gatesOf, keyOf, linesIn, questionOf } from './dashRules';
import { asksFrom, boardOf, matchOf, promptAt, rowsFor, shownSet, SIDES, trayAt, votesOf } from './classicRules';
import { markOf, seedOf } from './rules';
import type { Sound } from './sound';

// Noughts and crosses, Odd one out and What’s missing with nothing drawn: the same board, set and tray, as buttons and words.
// What is typed or chosen stands over them (MiniAsk.tsx), as in the worlds.
export type ClassicProps = { ctx: Ctx; off: boolean; reply: (v: string) => void; sound: (n: Sound) => void; picture: (src: string) => Promise<string> };

function Pic({ src, picture }: { src?: string; picture: ClassicProps['picture'] }) {
  const [url, setUrl] = useState('');
  useEffect(() => { let on = true; if (src) void picture(src).then((u) => { if (on) setUrl(u); }).catch(() => {}); return () => { on = false; }; }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  return url ? <img src={url} alt="" /> : null;
}
export function PlainClassic(p: ClassicProps) {
  const { ctx: c, sound } = p, m = markOf(c.play, c.i), was = useRef({ i: c.i, n: m.n ?? 0, ended: c.ended });
  useEffect(() => {
    const b = was.current; was.current = { i: c.i, n: m.n ?? 0, ended: c.ended };
    if (b.i !== c.i) return;
    if (c.ended && !b.ended) sound(m.r ? 'word' : 'lost'); else if ((m.n ?? 0) > b.n) sound('wrong');
  });
  return c.game.game === 'noughts' ? <PlainBoard {...p} /> : c.game.game === 'track' ? <PlainGates {...p} /> : c.game.game === 'odd' ? <PlainSet {...p} /> : <PlainTray {...p} />;
}
function PlainBoard({ ctx: c, off, reply }: ClassicProps) {
  const all = playable(c.game.items, 'noughts'), { size } = boardOf(c.game.settings), m = matchOf(c.game, c.play, all.length), t = c.ended ? m.turns[c.i] : null, board = t?.board ?? m.board, n = t?.game ?? m.game, picked = markOf(c.play, c.i).q;
  return <div className="mini-grid" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }} role="group" aria-label="The board">{board.map((x, q) => {
    const word = all[promptAt(all.length, seedOf(c.play), size * size, n, q)].w;
    return <button key={q} type="button" data-point={'q' + q} className={(x === null ? '' : x ? 'is-o' : 'is-x') + (q === picked ? ' is-now' : '') + (t?.line?.includes(q) ? ' is-line' : '')} aria-label={x === null ? `Square ${q + 1}: ${word}` : `Square ${q + 1}: ${SIDES[x].toLowerCase()}`} disabled={off || x !== null || picked !== undefined} onClick={() => reply('q:' + q)}>{x === null ? word : x ? '○' : '✕'}</button>;
  })}</div>;
}
/** The answers of one question, over their tracks. */
function PlainGates({ ctx: c, off, reply, picture }: ClassicProps) {
  const it = linesIn(c.game, seedOf(c.play))[c.i], { right } = questionOf(it), said = markOf(c.play, c.i).w?.at(-1);
  return <div className="mini-choices is-tracks" role="group" aria-label="The three tracks">{gatesOf(c.game, it, keyOf(seedOf(c.play), c.i, c.from)).map((x, i) => (x
    ? <button key={i} type="button" data-point={'l' + i} disabled={off} className={c.ended && x.w === right ? 'is-right' : c.ended && x.w === said ? 'is-wrong' : ''} onClick={() => reply('a:' + x.w)}><Pic src={x.p} picture={picture} />{x.w}</button> : null))}</div>;
}
function PlainSet({ ctx: c, off, reply, picture }: ClassicProps) {
  const it = playable(c.game.items, 'odd')[c.i], k = markOf(c.play, c.i), shown = shownSet(it, c.i, seedOf(c.play)), votes = votesOf(k, c.people);
  return <div className="mini-choices" role="group" aria-label="The set">{shown.map((t, i) => (
    <button key={i} type="button" data-point={'t' + i} disabled={off || !!k.p || k.w?.includes(t.w)} className={(c.ended || k.p) && t.odd ? 'is-right' : k.w?.includes(t.w) ? 'is-wrong' : ''} onClick={() => reply('t:' + i)}>
      <Pic src={t.p} picture={picture} />{t.w}{!k.p && votes.some((v) => v.c === 't:' + i) && <span className="mini-votes">{votes.filter((v) => v.c === 't:' + i).map((v) => <i key={v.id}>{v.name}</i>)}</span>}
    </button>
  ))}</div>;
}
function PlainTray({ ctx: c, picture }: ClassicProps) {
  const all = playable(c.game.items, 'missing'), t = trayAt(all, c.game.settings, seedOf(c.play), c.i), at = c.g - c.from, dark = !c.ended && at >= t.see && at < asksFrom(t), list = at < t.see && !c.ended ? t.before : c.ended ? t.before : t.after;
  let from = 0;
  return <div className={'mini-tray' + (dark ? ' is-dark' : '')} role="group" aria-label={dark ? 'The lights are off' : 'On the table'}>{rowsFor(list.length).map((n, r) => {
    const row = list.slice(from, from += n);
    return <ul key={r}>{row.map((x, i) => <li key={i} className={x === null ? 'is-gap' : c.ended && t.answers.includes(x) ? 'is-right' : ''}>{x === null || dark ? '' : <><Pic src={all[x].p?.[0]} picture={picture} />{all[x].w}</>}</li>)}</ul>;
  })}</div>;
}
