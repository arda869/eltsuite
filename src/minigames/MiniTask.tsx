import { useMySupport } from '../lib/support';
import { lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { serverNow, watchServerTime } from '../lib/serverTime';
import { ordinal } from './final';
import { MiniAnswers } from './MiniAnswers';
import { lookOf, MINI_SETTINGS, miniName, newMini, wholeItems, type MiniGame, type MiniLook } from './model';
import { withWatcher } from './classicRules';
import { asAnswer, hasPlayed, playFrom, type MiniPlay } from './rules';
import type { Whole } from './FinalScores';
import type { Sound } from './sound';
import { MiniFlow } from './phone/flow';
import { MiniFace, MiniFinals, MiniStyle, MiniTogether, type MiniPlace } from './together';
import './minigames.css';

// A minigame in a task, wherever the task is shown. It is played where answers can be given; where they can only be
// looked at, it shows what was answered, word by word.

const Player = lazy(() => import('./MiniPlayer')), FinalScores = lazy(() => import('./FinalScores'));
/** Whatever an element holds, made whole. */
export const miniOf = (attrs: JSONContent['attrs']): MiniGame => { const m = (attrs?.mini ?? {}) as Partial<MiniGame>; return { ...newMini(), ...m, items: wholeItems(m.items), settings: { ...MINI_SETTINGS, ...m.settings } }; };

export function MiniTask({ attrs, value, onChange, locked, still, space }: { attrs: JSONContent['attrs']; value: unknown; /** Where the recordings of its words are kept (media.ts). */ space?: string; onChange?: (v: unknown) => void; /** Its answers can't be changed: they are shown. */ locked?: boolean; /** In the editor, or while the answers load: to look at only. */ still?: boolean }) {
  const together = useContext(MiniTogether), look = useContext(MiniStyle), simply = !!useMySupport()?.simple, face = useContext(MiniFace), id = String(attrs?.id ?? ''), json = JSON.stringify(attrs?.mini ?? null);
  const people = useMemo(() => together && withWatcher(together.people, together.me, !together.shared), [together]);
  const game = useMemo(() => miniOf({ mini: JSON.parse(json) }), [json]);
  const saved = useMemo(() => playFrom(value), [value]);
  useEffect(() => { if (together) watchServerTime(); }, [together]);
  // On a phone: the game the shelf or “Next game” asked for opens by itself, and leaving it leaves the page as it was.
  const flow = useContext(MiniFlow), asked = !!flow && flow.open === id, shut = !!locked && hasPlayed(value);
  useEffect(() => { if (asked && shut) flow.missed(); }, [asked, shut]); // eslint-disable-line react-hooks/exhaustive-deps
  const alone = !still && !together?.people.length && !together?.shared, byItself = asked && alone;
  useEffect(() => { if (byItself) flow.here(); }, [byItself]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = game.title.trim() || miniName(game.game), { screen, again } = useFinals(id, game, saved, lookOf(game, look, simply));
  if (locked && hasPlayed(value)) return <>
    <section className="mini-kept" aria-label={name}><h3>{name}</h3><MiniAnswers game={game} play={saved} space={space} who={(uid) => together?.people.find((p) => p.id === uid)?.name ?? ''} />{again}</section>
    {screen && <div className="mini-outer mf-alone"><div className="mini is-wide" data-look={lookOf(game, look, simply)} data-game={game.game}>{screen(() => {})}</div></div>}
  </>;
  const board = !together?.shared ? together?.boards?.[id] : undefined, place = board?.some((x) => x.me) ? placeOf(board, board.find((x) => x.me)!) : 0;
  return (
    <Suspense fallback={<div className="mini-soon" />}>
      <Player key={id + (byItself ? ' asked' : flow?.open && flow.open !== id ? ' waits' : '')} {...(byItself ? { opened: { grown: true, leave: flow.left } } : {})} next={alone ? flow?.next(id) : null} game={game} look={look} space={space || undefined} still={still} learner={!still} saved={saved} onPlay={onChange && !still ? (p: MiniPlay) => onChange(asAnswer(p)) : undefined}
        seed={together?.shared ? id : undefined} me={together?.me ?? ''} people={people ?? undefined} face={face} clock={together ? serverNow : undefined} missedToo={!together || !!together.people.find((p) => p.id === together.me)?.teacher}
        place={place ? ordinal(place) : ''} aside={board?.length || again ? <>{!!board?.length && <MiniBoard list={board} />}{again}</> : undefined} finals={screen} />
    </Suspense>
  );
}
/** The final scores of this game, while the teacher has them up. A learner can go back to their own game or result, and to the
 * scores again; when they finish, the scores come back by themselves. */
function useFinals(id: string, game: MiniGame, play: MiniPlay | null, look: MiniLook) {
  const all = useContext(MiniFinals), f = all?.of[id], up = !!f?.up && !!f.l?.length, [left, setLeft] = useState(0), teacher = !!all?.hide, away = !teacher && left === f?.t;
  const done = !!play?.d, was = useRef(done);
  useEffect(() => {
    const now = done && !was.current; was.current = done;
    if (!now || !up || !away) return;
    const t = window.setTimeout(() => setLeft(0), 4000); return () => window.clearTimeout(t);
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!up || !f) return { screen: null, again: null };
  const groups = !!f.l?.some((l) => l.w), leave = done ? 'See your result' : play ? 'Carry on playing' : 'Go to the game';
  return {
    screen: away ? null : (sound: (s: Sound) => void, whole?: Whole) => <Suspense fallback={null}><FinalScores key={f.t} game={game} look={look} title={game.title.trim() || miniName(game.game)} final={f} sound={sound} groups={groups} {...(teacher ? { onHide: () => all!.hide!(id), whole } : { onLeave: () => setLeft(f.t), leave })} /></Suspense>,
    again: away ? <p className="mf-again"><button type="button" className="mini-other" onClick={() => setLeft(0)}>See the final scores</button></p> : null,
  };
}

/** The same score is the same place. */
const placeOf = (list: MiniPlace[], x: MiniPlace) => list.filter((o) => o.s > x.s).length + 1;

/** The best five of the class, and this learner's own line when it is further down. */
export function MiniBoard({ list }: { list: MiniPlace[] }) {
  return (
    <div className="mini-board"><h4>Class leaderboard</h4><ol>
      {list.filter((x, i) => i < 5 || x.me).map((x, i) => <li key={i} className={x.me ? 'is-me' : ''}><b>{placeOf(list, x)}</b><span>{x.me ? 'You' : x.n}</span><i>{x.s}</i></li>)}
    </ol></div>
  );
}
