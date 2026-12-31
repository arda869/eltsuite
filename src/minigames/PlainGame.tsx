import type { MutableRefObject } from 'react';
import { kindOf, type Ctx } from './kinds';
import { PlainClassic } from './PlainClassic';
import type { MiniGame } from './model';
import { baseOf, choicesFor, markOf, nextSlot, slotsOf, traysOf, usedTiles, wordsOf, type MiniPlay } from './rules';
import { PlainMend, PlainOrder } from './PlainSentence';
import type { Sound } from './sound';
import { Worn } from './Worn';
import { PlainDrums, PlainPotato } from './PlainSound';

// The same words and the same rules with nothing drawn in 3D: for a device that can't show the worlds. Every game has
// it: its letters are put in order, or its answers are chosen (kinds.ts). `hurry`: seconds a word may take.
export function PlainGame({ game, play, moment, act, ready, hurry, sound, listen, read, me, people, now, ctx, typed }: {
  game: MiniGame; play: MiniPlay; moment: { i: number; from: number; ended: boolean }; ready: boolean; hurry: number | null; sound: (n: Sound) => void;
  act: { right: () => void; wrong: (said: string) => void; placed: (n: number) => void; steer: (v: unknown) => void; reply: (v: string) => void; mended: (n: number) => void };
  /** What a letter does where words are found by their first one. */
  typed: MutableRefObject<((k: string) => boolean) | null>; ctx: Ctx;
  /** Says the word again. */
  listen: () => void; read: (text: string) => Promise<boolean>; me: string; people: { id: string; name: string }[]; now: () => number;
}) {
  const it = wordsOf(game, play)[baseOf(moment.i)], mark = markOf(play, moment.i), kind = kindOf(game.game), seed = `${play.k}:${play.go}:${moment.i}`, off = !ready || moment.ended;
  if (!it) return null;
  if (kind.plain === 'classic') return <PlainClassic ctx={ctx} off={off} reply={act.reply} sound={sound} />;
  const rush = hurry !== null && !off && <p className="mini-hurry">{kind.rush?.name}: be quick</p>;
  if (kind.plain === 'letters') {
    const slots = slotsOf(it.w), placed = mark.p ?? 0, next = nextSlot(slots, placed), trays = traysOf(it.w, seed);
    let part = 0, from = 0;
    while (part < trays.length - 1 && placed >= from + trays[part].length) from += trays[part++].length;
    const tray = trays[part] ?? [], used = usedTiles(tray, slots.filter((s) => !s.given).slice(from), placed - from);
    let n = 0;
    return <>
      <p className="mini-slots" role="img" aria-label={`${placed} of ${slots.filter((s) => !s.given).length} letters in place`}>{slots.map((s, i) => { const has = s.given || n++ < placed || moment.ended; return s.ch === ' ' ? <i key={i} className="gap" /> : <i key={i} className={(has ? 'in' : '') + (i === next && !moment.ended ? ' next' : '')}>{has ? s.ch : ''}</i>; })}</p>
      {rush}
      <div className="mini-choices is-letters" role="group" aria-label="Letters">{tray.map((ch, i) => <button key={i} type="button" data-point={'t' + i} disabled={off || used.has(i)} onClick={() => {
        if (slots[next]?.ch !== ch) { sound('wrong'); act.wrong(ch); return; }
        sound('place'); act.placed(placed + 1);
        if (nextSlot(slots, placed + 1) < 0) { sound('word'); act.right(); }
      }}>{ch}</button>)}</div>
    </>;
  }
  if (kind.plain === 'drums' || kind.plain === 'potato') { const Plain = kind.plain === 'drums' ? PlainDrums : PlainPotato; return <Plain it={it} play={play} moment={moment} off={off} me={me} people={people} now={now} sound={sound} listen={listen} act={act} />; }
  if (kind.plain === 'order') return <>{rush}<PlainOrder key={moment.i} game={game} play={play} moment={moment} off={off} act={act} sound={sound} read={read} now={now} typed={typed} /></>;
  if (kind.plain === 'mend') return <PlainMend key={moment.i} it={it} play={play} moment={moment} off={off} act={act} sound={sound} read={read} />;
  const right = kind.answer(it);
  return <>{rush}<div className="mini-choices" role="group" aria-label="Words">{choicesFor(game, moment.i, kind.choices, seed).map((w) => {
    const tried = mark.w?.includes(w);
    return <button key={w} type="button" data-point={w} disabled={off || tried} className={moment.ended && w === right ? 'is-right' : tried ? 'is-wrong' : ''} onClick={() => { if (w === right) { sound('word'); act.right(); } else { sound('wrong'); act.wrong(w); } }}><Worn text={w} side={game.game === 'sort' ? 'c' : 'w'} /></button>;
  })}</div></>;
}
