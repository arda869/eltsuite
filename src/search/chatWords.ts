import { collection, getDocs, limit, orderBy, query, where, type DocumentData } from 'firebase/firestore';
import { msgsCol, type Chat } from '../lib/chat';
import { db } from '../lib/firebase';
import { withoutAddress } from '../../functions/messaging/preview.js';
import { textOf } from '../../functions/messaging/voice-words.js';
import { kvDrop, kvGet, kvKeys, kvSet } from './kv';

// The words in chats, for Search and for the find box in People.
export type MsgRow = { id: string; at: number; text: string; name: string };
type MsgCache = { upTo: number; /** The newest voice note written down that these words have. */ voiceUpTo?: number; revision: number; hiddenBefore: number; rows: MsgRow[] };
const PER_CHAT = 3000;
// A file, a folder or a copy is found by its name as well as by the words sent with it. Its address is never shown.
const spoken = (x: DocumentData) => { const words = withoutAddress(x.text), name = String(x.share?.title ?? x.file?.title ?? x.place?.title ?? ''); return !name || words.includes(name) ? words : [words, name].filter(Boolean).join(' · '); };

// A chat's words, topped up with what is new since last time.
export async function chatMessages(me: string, c: Chat): Promise<MsgRow[]> {
  const key = `m2:${me}:${c.id}`;
  const revision = c.searchRev ?? 0;
  const hiddenBefore = c.hidden?.[me] ?? 0;
  const previous = await kvGet<MsgCache>(key);
  // An edit or deletion can change an old message without moving lastAt. A cleared chat can
  // also reveal stale local text if its hidden marker is ignored. Refetch on either change.
  const cached = previous?.revision === revision && previous.hiddenBefore === hiddenBefore
    ? previous : { upTo: 0, revision, hiddenBefore, rows: [] };
  const saidUpTo = cached.voiceUpTo ?? 0, more = (c.voiceAt ?? 0) > saidUpTo;
  if (c.lastAt <= cached.upTo && !more) return cached.rows;
  const since = cached.upTo;
  const snap = await getDocs(since ? query(msgsCol(c.id), where('at', '>', since), orderBy('at', 'asc'), limit(2000)) : query(msgsCol(c.id), orderBy('at', 'desc'), limit(1500)));
  const fresh = snap.docs.map((d) => { const x = d.data(); return { id: d.id, at: Number(x.at) || 0, text: x.deleted ? '' : spoken(x), name: String(x.name ?? '') }; });
  const byId = new Map(cached.rows.map((r) => [r.id, r]));
  for (const r of fresh) byId.set(r.id, r);
  // What was said in voice notes: written down after they were sent, so asked for by when that was.
  const notes = more ? (await getDocs(query(collection(db, 'chats', c.id, 'voice'), where('at', '>', saidUpTo), orderBy('at', 'desc'), limit(500)))).docs : [];
  // Written again, the new words stand in place of the old ones.
  for (const d of notes) { const r = byId.get(d.id), x = d.data() as { w?: string[]; lang?: string }; if (r?.text && x.w?.length) byId.set(d.id, { ...r, text: `${r.text.match(/^Voice note · \d+:\d\d/)?.[0] ?? r.text} · ${textOf(x.w, x.lang)}` }); }
  const rows = [...byId.values()].filter((r) => r.text && r.at > hiddenBefore).sort((a, b) => a.at - b.at).slice(-PER_CHAT);
  const upTo = Math.max(since, ...fresh.map((r) => r.at));
  void kvSet(key, { upTo, voiceUpTo: Math.max(saidUpTo, ...notes.map((d) => Number(d.data().at) || 0)), revision, hiddenBefore, rows });
  return rows;
}
/** The words kept here of chats this person isn't in any more: a class they stopped teaching, a chat that was deleted. */
export async function forgetChats(me: string, now: string[]) {
  const mine = `m2:${me}:`, there = new Set(now.map((id) => mine + id));
  await kvDrop((await kvKeys(mine)).filter((k) => !there.has(k)));
}
