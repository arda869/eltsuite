import { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { collection, getDocs, onSnapshot, query, where } from 'firebase/firestore';
import { app, db } from '../lib/firebase';
import { drawCode } from '../lib/lessonCode';
import { learnOrigin } from '../lib/site';
import type { Block, MediaInfo } from '../lib/worksheet';
import type { MiniGame, MiniResult } from './model';

// A minigame's own link: anyone who has it plays, without an account (src/pages/MinigamePage.tsx). The server makes
// the code and checks it each time (functions/minigames/link.js); a teacher reads what came back here.

/** Where a game is: a file of its own, or in a task of a class lesson or of a lesson file. */
export type MiniPlace = { docId: string } | { docId: string; taskId: string; gameId: string } | { classId: string; itemId: string; taskId: string; gameId: string };
export type MiniScore = { id: string; name: string; score: number; right: number; total: number; seconds: number; missed: string[]; at: number };
export type GuestGame = Omit<MiniGame, 'settings'> & { settings: Partial<MiniGame['settings']>; sounds?: { say: string; audioId: string; by: 'own' | 'voice' }[] };

const call = <I, O>(name: string, input: I) => httpsCallable<I, O>(getFunctions(app, 'us-central1'), name)(input).then((r) => r.data);
export const miniAddress = (code: string) => `${learnOrigin()}/g/${code}`;
/** The same words the server keeps for a place (keyOf in link.js). */
const keyOf = (p: MiniPlace) => ('classId' in p ? ['class', p.classId, p.itemId, p.taskId, p.gameId] : ['doc', p.docId, ...('taskId' in p ? [p.taskId, p.gameId] : [])]).join('/');

export const linkOn = (p: MiniPlace) => call<object, { code: string }>('minigameLink', { action: 'on', ...p }).then((r) => r.code);
export const linkOff = (p: MiniPlace) => call('minigameLink', { action: 'off', ...p });
export const clearScores = (p: MiniPlace) => call('minigameLink', { action: 'clear', ...p });

/** The address of a game that already has a link. Reading it never turns one on. */
export async function linkOf(p: MiniPlace, uid: string): Promise<string | null> {
  const s = await getDocs(query(collection(db, 'miniShares'), where('owner', '==', uid), where('key', '==', keyOf(p))));
  const code = s.docs[0]?.data().code as string | null | undefined;
  return code ? miniAddress(code) : null;
}

/** The game's link and its scores, as they come in. undefined while it is being read. */
export function useMiniLink(p: MiniPlace, uid: string) {
  const [share, setShare] = useState<{ id: string; code: string | null } | null | undefined>(undefined);
  const [scores, setScores] = useState<MiniScore[]>([]);
  const [error, setError] = useState(false), [attempt, setAttempt] = useState(0);
  const key = keyOf(p), id = share?.id;
  useEffect(() => {
    setError(false);
    return onSnapshot(query(collection(db, 'miniShares'), where('owner', '==', uid), where('key', '==', key)),
      (s) => setShare(s.empty ? null : { id: s.docs[0].id, code: (s.docs[0].data().code as string | null) ?? null }), () => setError(true));
  }, [key, uid, attempt]);
  useEffect(() => {
    if (!id) return setScores([]);
    return onSnapshot(query(collection(db, 'miniPlays'), where('owner', '==', uid), where('share', '==', id)),
      (s) => setScores(s.docs.map((d) => ({ id: d.id, ...d.data() } as MiniScore)).sort((a, b) => b.at - a.at)), () => setError(true));
  }, [id, uid, attempt]);
  return { share, scores, error, retry: () => setAttempt((n) => n + 1) };
}
/** The words missed in most games first. */
export function mostMissed(scores: MiniScore[]) {
  const n = new Map<string, number>();
  scores.forEach((s) => s.missed.forEach((w) => n.set(w, (n.get(w) ?? 0) + 1)));
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
export const miniTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

// ---- the player's side
export const openGuest = (code: string) => call<object, GuestGame>('minigamePlay', { action: 'open', code });
export const checkNickname = (name: string) => call<object, { name: string }>('minigamePlay', { action: 'name', name }).then((r) => r.name);
export const sendResult = (code: string, name: string, play: string, r: MiniResult) => call<object, { kept: boolean }>('minigamePlay', { action: 'finish', code, name, play, result: { score: r.score, right: r.right, total: r.total, seconds: r.seconds, missed: r.missed } });
/** One of this game's own recordings, as a data address: what MiniVoice asks its `load` for. */
export const guestSounds = (code: string) => (audioId: string) => call<object, { data: string }>('minigamePlay', { action: 'sound', code, id: audioId }).then((r) => r.data);

// ---- on paper: a QR code for the link stands in the game's place
/** The block a printed page has where the game is. `id` is the game's id; its code is under the same id in `sounds`. */
export const miniPaperBlock = (id: string, title: string): Block => ({ kind: 'media', id, title, video: false, mode: 'none', game: true, guest: true });
/** The codes for games about to be printed, by game id, to go with a worksheet's `sounds`. A game in a lesson gets its
 *  link here, the first time it is printed. One that can't have a link is left out, and prints its name only. */
export async function miniPaperCodes(games: { id: string; title: string; place: MiniPlace }[]): Promise<Record<string, MediaInfo>> {
  const out: Record<string, MediaInfo> = {};
  await Promise.all(games.map(async ({ id, title, place }) => {
    const code = await linkOn(place).catch((e) => (console.error(e), ''));
    if (code) out[id] = { ...(await drawCode(miniAddress(code))), title, video: false, script: [] };
  }));
  return out;
}
