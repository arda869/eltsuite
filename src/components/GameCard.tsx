import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';
import { Window } from './Window';
import type { Msg, Person } from '../lib/chat';
import { endOf, gameName, keepPlay, saidOf, usePlays, type ChatPlay } from '../lib/chatGames';
import { miniNeeds } from '../minigames/needs';
import { miniOf } from '../minigames/MiniTask';
import { lookOf, miniName, type MiniGame } from '../minigames/model';
import type { MiniPlay } from '../minigames/rules';
import { pictureOf } from '../minigames/worlds';
import { gameAhead, type Next } from '../minigames/phone/ahead';
import { AppGame } from '../minigames/phone/AppGame';
import { onGamePhone } from '../minigames/phone/phone';
import './game-card.css';

// A minigame in a message (lib/chatGames.ts): its picture, its name and Play. It opens large over the chat, and closing
// it goes back to the same place. Nothing of the game itself is loaded before Play is pressed.

const Player = lazy(() => import('../minigames/MiniPlayer').then((m) => ({ default: m.MiniPlayer })));
// A game closed half way waits here, on this page, and carries on when it is opened again.
const waiting = new Map<string, MiniPlay>();

export const Stars = ({ n }: { n: number }) => <span className="gamecard-stars" role="img" aria-label={`${n} of 3 stars`}>{[1, 2, 3].map((i) => <svg key={i} width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l3 6.500 7 .9-5.100 4.900 1.300 7L12 17.900l-6.200 3.400 1.300-7L2 9.400l7-.9z" className={i <= n ? 'on' : ''} /></svg>)}</span>;
const goes = (n: number) => (n === 1 ? '1 go' : `${n} goes`);
const Score = ({ game, p }: { game: MiniGame; p: ChatPlay }) => <span className="gamecard-score"><b>{saidOf(game, p)}</b>{p.st !== undefined && <Stars n={p.st} />}<small>{goes(p.goes)}</small></span>;

/** The card, with nothing to press: in the box where a message is written. */
export function GamePicture({ game, onOpen, children }: { game: MiniGame; /** On a phone the picture itself opens the game too. */ onOpen?: (from: DOMRect) => void; children?: ReactNode }) {
  return (
    <div className="gamecard">
      <img src={pictureOf(game.game, lookOf(game))} alt="" loading="lazy" onClick={onOpen && ((e) => onOpen(e.currentTarget.getBoundingClientRect()))} />
      <div className="gamecard-t"><b>{gameName(game)}</b><span>Minigame{game.title.trim() && game.title.trim() !== miniName(game.game) ? ` · ${miniName(game.game)}` : ''}</span>{children}</div>
    </div>
  );
}

/** A minigame in a chat, played by this person: what they have, and the game itself while it is open. For the card below and the
 * learners' shelf of games (GamesShelf.tsx). */
export function useChatGame({ attrs, m, chatId, me, sender, next }: { attrs: JSONContent['attrs']; m: Msg; chatId: string; me: Person; sender: string; next?: Next | null }) {
  const id = String(attrs?.id ?? ''), json = JSON.stringify(attrs?.mini ?? null), game = useMemo(() => miniOf({ mini: JSON.parse(json) }), [json]);
  const mine = m.by === me.key, key = [chatId, m.id, id].join('/');
  const { mine: own, all } = usePlays(chatId, m, id, me.key, !!id && !m.waiting);
  const [phone] = useState(onGamePhone), [open, setOpen] = useState<{ from: DOMRect | null; start: boolean } | null>(null), [play, setPlay] = useState<MiniPlay | null>(() => waiting.get(key) ?? null), [kept, setKept] = useState<'' | 'saving' | 'yes' | 'no'>('');
  const change = (p: MiniPlay) => { waiting.set(key, p); setPlay(p); };
  const keep = async (end: ReturnType<typeof endOf>) => {
    if (mine) return;
    setKept('saving');
    try { await keepPlay(chatId, m.id, id, me, end, () => setKept('no')); setKept('yes'); } catch (e) { console.error(e); setKept('no'); }
  };
  const done = () => { const p = waiting.get(key) ?? play; if (p) void keep(endOf(game, p)); };
  const name = gameName(game), picture = pictureOf(game.game, lookOf(game));
  const note = mine ? 'Only you see this score.' : kept === 'saving' ? 'Saving your score…' : kept === 'yes' ? `${sender} can see your best score.` : kept === 'no' ? 'We couldn’t save your score.' : '';
  const aside = note ? <div className="mini-sent" role="status">{note}{kept === 'no' && <button type="button" className="btn small-btn" onClick={done}>Try again</button>}</div> : undefined;
  const shown = open && (phone ? <AppGame key={key} from={open.from} picture={picture} onLeave={() => setOpen(null)} next={next && { ...next, go: () => { next.go(); setOpen(null); } }} game={game} learner start={open.start} space={'chat:' + chatId} saved={play} onPlay={change} onDone={done} aside={aside} /> : (
    <Window title={name} label={name} size="xl" steady className="gamecard-win" bodyClassName="gamecard-win-b" contained="keys" outsideCloses={false} onClose={() => setOpen(null)}>
      <Suspense fallback={<p className="gamecard-wait" role="status">One moment…</p>}>
        <Player game={game} fill learner start space={'chat:' + chatId} saved={play} onPlay={change} onDone={done} aside={aside} />
      </Suspense>
    </Window>
  ));
  return { game, name, picture, phone, own, all, begun: !!play && !play.d, shown, start: (from: DOMRect | null, start: boolean) => { setKept(''); setOpen({ from, start }); } };
}

export function GameCard({ attrs, m, chatId, me, sender, two, onKeep, onLesson, openFile, past }: {
  attrs: JSONContent['attrs']; m: Msg; chatId: string; me: Person;
  /** The first name of who sent it. */ sender: string; /** A chat of two: there is no one else’s score to see. */ two?: boolean;
  /** For colleagues: a file of their own, and a task in a lesson. */ onKeep?: (game: MiniGame) => void; onLesson?: () => void;
  openFile?: ReactNode;
  /** In a chat people can only read: nothing to play. */ past?: boolean;
}) {
  const { game, name, phone, own, all, begun, shown, start } = useChatGame({ attrs, m, chatId, me, sender }), mine = m.by === me.key, soon = miniNeeds(game);
  // On a phone the game is ready before the picture is tapped, when the connection has room.
  useEffect(() => (soon || past ? undefined : gameAhead(game.game, lookOf(game))), [game, !!soon, !!past]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <GamePicture game={game} onOpen={phone && !soon && !past ? (from) => start(from, false) : undefined}>
        {!mine && own && <Score game={game} p={own} />}
        {soon ? <span>This game isn’t ready yet.</span> : past ? null : <span className="gamecard-acts">
          <button type="button" className="btn small-btn primary" aria-label={`Play ${name}`} onClick={(e) => start(e.currentTarget.closest('.gamecard')?.querySelector('img')?.getBoundingClientRect() ?? null, true)}><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500z" fill="currentColor" /></svg>{begun ? 'Carry on' : 'Play'}</button>
          {onKeep && <button type="button" className="btn link small" onClick={() => onKeep(game)}>Keep a copy</button>}
          {onLesson && <button type="button" className="btn link small" onClick={onLesson}>Add to a lesson…</button>}
          {openFile}
        </span>}
      </GamePicture>
      {all && !soon && (
        <div className="gamecard-plays">
          <span className={all.length ? 'bub-answers-h' : 'gamecard-none'}>{all.length ? `Played · ${all.length}` : 'Nobody has played yet. Best scores appear here.'}</span>
          {!!all.length && <ul>{all.map((p) => <li key={p.by}><span>{p.by === me.key ? 'You' : p.name}</span><Score game={game} p={p} /></li>)}</ul>}
        </div>
      )}
      {!mine && !all && !soon && !past && <span className="hint gamecard-note">{m.shareAnswers && !two ? 'Play to see everyone’s best scores.' : two ? `${sender} sees your best score.` : `Only ${sender} sees your score.`}</span>}
      {shown}
    </>
  );
}
