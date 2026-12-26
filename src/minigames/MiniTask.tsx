import { lazy, Suspense, useContext, useEffect, useMemo } from 'react';
import type { JSONContent } from '@tiptap/core';
import { serverNow, watchServerTime } from '../lib/serverTime';
import { MiniAnswers } from './MiniAnswers';
import { MINI_SETTINGS, miniName, newMini, wholeItems, type MiniGame } from './model';
import { asAnswer, hasPlayed, playFrom, type MiniPlay } from './rules';
import { MiniFace, MiniStyle, MiniTogether, type MiniPlace } from './together';

// A minigame in a task, wherever the task is shown. It is played where answers can be given; where they can only be
// looked at, it shows what was answered, word by word.

const Player = lazy(() => import('./MiniPlayer'));
/** Whatever an element holds, made whole. */
export const miniOf = (attrs: JSONContent['attrs']): MiniGame => { const m = (attrs?.mini ?? {}) as Partial<MiniGame>; return { ...newMini(), ...m, items: wholeItems(m.items), settings: { ...MINI_SETTINGS, ...m.settings } }; };

export function MiniTask({ attrs, value, onChange, locked, still, space }: { attrs: JSONContent['attrs']; value: unknown; /** Where the recordings of its words are kept (media.ts). */ space?: string; onChange?: (v: unknown) => void; /** Its answers can't be changed: they are shown. */ locked?: boolean; /** In the editor, or while the answers load: to look at only. */ still?: boolean }) {
  const together = useContext(MiniTogether), look = useContext(MiniStyle), face = useContext(MiniFace), id = String(attrs?.id ?? ''), json = JSON.stringify(attrs?.mini ?? null);
  const game = useMemo(() => miniOf({ mini: JSON.parse(json) }), [json]);
  const saved = useMemo(() => playFrom(value), [value]);
  useEffect(() => { if (together) watchServerTime(); }, [together]);
  if (locked && hasPlayed(value)) return <section className="mini-kept" aria-label={game.title.trim() || miniName(game.game)}><h3>{game.title.trim() || miniName(game.game)}</h3><MiniAnswers game={game} play={saved} space={space} who={(uid) => together?.people.find((p) => p.id === uid)?.name ?? ''} /></section>;
  const board = !together?.shared ? together?.boards?.[id] : undefined, place = board?.some((x) => x.me) ? placeOf(board, board.find((x) => x.me)!) : 0;
  return (
    <Suspense fallback={<div className="mini-soon" />}>
      <Player game={game} look={look} space={space || undefined} still={still} learner={!still} saved={saved} onPlay={onChange && !still ? (p: MiniPlay) => onChange(asAnswer(p)) : undefined}
        seed={together?.shared ? id : undefined} me={together?.me ?? ''} people={together?.people} face={face} clock={together ? serverNow : undefined}
        place={place ? ordinal(place) : ''} aside={board?.length ? <MiniBoard list={board} /> : undefined} />
    </Suspense>
  );
}
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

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
