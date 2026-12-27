import type { JSONContent } from '@tiptap/core';
import { collection, doc, getDoc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { unitOf } from '../minigames/final';
import { gameForLesson, gameInFile } from '../minigames/fromFile';
import { kindOf } from '../minigames/kinds';
import { miniNeeds } from '../minigames/MiniFields';
import { miniName, type MiniGame } from '../minigames/model';
import { resultOf, scoreOf, wordsOf, type MiniPlay } from '../minigames/rules';
import { msgsCol, type Msg, type Person } from './chat';
import { db } from './firebase';
import { carryMedia, mediaIds, remap } from './fullcopy';
import { onItsWay } from './onItsWay';
import { fileCard } from './sendMaterial';
import { newSharedDoc, removeSharedDoc, type SharedDoc } from './sharedDocs';
import { newId } from './tasks';

// Minigames in messages. The game in a message is a copy made when it was sent, with its pictures and recordings in the
// chat, so it opens for everyone there and never changes afterwards. Whoever plays keeps one record beside the message,
// their best go: the sender sees them all, the others their own, and everyone's after playing when the sender allows it,
// as with answers. It is a score, never a mark.

export type ChatPlay = { by: string; name: string; at: number; /** Score, right, of how many, seconds. */ s: number; r: number; of: number; sec: number; /** Not in a game with no stars. */ st?: number; goes: number };

export const gameName = (game: Pick<MiniGame, 'game' | 'title'>) => game.title.trim() || miniName(game.game);

/** How one play ended, as it is kept. */
export function endOf(game: MiniGame, play: MiniPlay): Pick<ChatPlay, 's' | 'r' | 'of' | 'sec' | 'st'> {
  const x = resultOf(game, play), kind = kindOf(game.game), whole = (n: number, most: number) => Math.max(0, Math.min(most, Math.round(n) || 0));
  const said = kind.result?.({ game, play, words: wordsOf(game, play), i: -1, from: 0, g: play.e, ended: true, me: '', people: [] } as never)?.stars;
  const of = whole(x.total, 1000), r = whole(x.right, of);
  // The usual stars: as the player gives them.
  const st = kind.talk || said === null ? undefined : said ?? (!r ? 0 : !x.missed.length ? 3 : r / of >= 0.6 ? 2 : 1);
  return { s: whole(scoreOf(play, game), 1_000_000), r, of, sec: whole(x.seconds, 86_400), ...(st === undefined ? {} : { st }) };
}
/** “90 points”, “6 of 10” for a game that isn't played for points, or “Finished” where people only talk. */
export function saidOf(game: MiniGame, p: Pick<ChatPlay, 's' | 'r' | 'of'>) {
  const kind = kindOf(game.game);
  return kind.talk ? 'Finished' : kind.progress && !p.s ? `${p.r} of ${p.of}` : unitOf(game).say(p.s);
}

const playsCol = (chatId: string, msgId: string, gameId: string) => collection(msgsCol(chatId), msgId, 'games', gameId, 'plays');
/** One more go: the best is kept, and the goes are counted. */
export function withGo(was: ChatPlay | null, me: Person, end: ReturnType<typeof endOf>, at: number): ChatPlay {
  const better = !was || end.s > was.s || (end.s === was.s && end.r > was.r), best = better ? end : { s: was.s, r: was.r, of: was.of, sec: was.sec, ...(was.st === undefined ? {} : { st: was.st }) };
  return { by: me.key, name: me.name.slice(0, 120), at, ...best, goes: Math.min(9999, (was?.goes ?? 0) + 1) };
}
/** Kept on this device without a connection, and sent once it is back. If this person also played somewhere else meanwhile,
 * the two are put together. */
export async function keepPlay(chatId: string, msgId: string, gameId: string, me: Person, end: ReturnType<typeof endOf>, late: () => void) {
  const ref = doc(playsCol(chatId, msgId, gameId), me.key), at = Date.now();
  const put = async () => { const now = await getDoc(ref).then((s) => (s.exists() ? (s.data() as ChatPlay) : null), () => null); return setDoc(ref, withGo(now, me, end, at)); };
  // Refused when a better score is already there from another device: read again, and put on top of it.
  await onItsWay(put().catch(put), (e) => { console.error(e); late(); });
}

/** mine: this person's own (null: not played yet). all: everyone's, for the sender, and for the others once they have played when the sender allows it. */
export function usePlays(chatId: string, m: Msg, gameId: string, me: string, on: boolean) {
  const [mine, setMine] = useState<ChatPlay | null | undefined>(undefined), [all, setAll] = useState<ChatPlay[] | null>(null), sender = m.by === me;
  useEffect(() => {
    if (!on || sender) return;
    return onSnapshot(doc(playsCol(chatId, m.id, gameId), me), (s) => setMine(s.exists() ? (s.data() as ChatPlay) : null), () => setMine(null));
  }, [chatId, m.id, gameId, me, on, sender]);
  const canList = on && (sender || (!!m.shareAnswers && !!mine));
  useEffect(() => {
    if (!canList) return setAll(null);
    return onSnapshot(playsCol(chatId, m.id, gameId), (s) => setAll(s.docs.map((d) => d.data() as ChatPlay).sort((a, b) => b.s - a.s || b.r - a.r || a.at - b.at)), () => setAll(null));
  }, [chatId, m.id, gameId, canList]);
  return { mine, all };
}

/** Enough in it to be played. */
export const gameReady = (d: Pick<SharedDoc, 'title' | 'mini'>) => !miniNeeds(gameInFile(d));
export const gameNode = (mini: MiniGame): JSONContent => ({ type: 'miniGame', attrs: { id: 'm' + newId(), mini, board: false } });
/** A minigame file as a game to play in one chat, with the teacher's words over it. For colleagues who can open the file too, `file` leads to it. */
export async function gameMessage(d: SharedDoc, me: Person, chatId: string, note = '', withFile = false): Promise<ReturnType<typeof fileCard>> {
  const mini = await gameForLesson(d, 'chat:' + chatId), card = fileCard(d, me, '', note);
  return {
    text: [note.trim(), `Minigame: ${gameName(mini)}`].filter(Boolean).join(' '), blocks: 1, shareAnswers: true,
    content: { type: 'doc', content: [...(card.content?.content ?? []), gameNode(mini)] }, ...(withFile ? { file: card.file } : {}),
  };
}

/** A game from a message as a file of the teacher's own, with its pictures and recordings. */
export async function keepCopy(chatId: string, game: MiniGame, me: { uid: string; name: string }): Promise<string> {
  const from = 'chat:' + chatId, id = await newSharedDoc(me, 'minigame', gameName(game), '', { mini: game }), ids = new Set<string>();
  try {
    mediaIds(game, ids);
    const map = await carryMedia(from, 'doc:' + id, [game]);
    if ([...ids].some((x) => !map[x])) throw new Error('A picture or recording could not be copied.');
    if (ids.size) await updateDoc(doc(db, 'sharedDocs', id), { mini: remap(game, map) as MiniGame });
  } catch (e) { void removeSharedDoc(id).catch(() => {}); throw e; }
  return id;
}
