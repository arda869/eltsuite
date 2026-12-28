// The server's own code for calls on our own tool (functions/calls), on the stand-in databases. The relay is
// test/relay.mjs: `mockrelay` in localStorage is the address of its key service. Without it there is no key.
// `mockrelaydown` = the relay's service refuses the key.
import { adminDb, adminRtdb } from './quiz-admin';
import { getAuth } from './auth';
import { doc, getDoc, getDocs, collection, updateDoc } from './firestore';
// @ts-expect-error the server's own file, without types
import * as core from '../../functions/calls/own-core.js';
// @ts-expect-error the server's own file, without types
import { turnService } from '../../functions/calls/turn.js';

const me = () => getAuth().currentUser?.uid as string | undefined;
const turn = () => { const host = localStorage.getItem('mockrelay'); return host ? turnService({ keyId: 'key', token: localStorage.getItem('mockrelaydown') ? 'wrong' : 'secret', host, fetcher: (u: string, o: RequestInit) => fetch(u, o) }) : null; };
const daily = async (by: string, what: string) => {
  const free = (await getDocs(collection({} as never, 'callRooms') as never)).docs.find((r) => r.data().state === 'free');
  if (!free) throw Object.assign(Error('No call room is free right now. Try again in a few minutes.'), { code: 'resource-exhausted' });
  await updateDoc(free.ref as never, { state: 'used', by, usedAt: Date.now(), for: what });
  return { url: free.data().url as string, name: free.id };
};
const read = async (path: string) => (await getDoc(doc({} as never, path) as never)).data() as Record<string, any> | undefined;
export async function startOwn(what: string) {
  const [kind, id] = what.split(':'), uid = me();
  if (kind !== 'chat' || !uid) return null;
  const user = await read(`users/${uid}`), learner = user?.role === 'learner';
  return core.reserveOwnCall(adminDb, { uid, key: learner ? user!.learnerId : uid, learner, chatId: id, chat: await read(`chats/${id}`), connected: !!turn() }) as Promise<{ url: string; name: string } | null>;
}
export async function ownCall(data: any) {
  const run = { join: core.joinOwnCall, left: core.leaveOwnCall, off: core.turnOff, remove: core.removeOne, studio: core.relayForStudio, used: core.relayUsed, tools: core.callTools, check: core.callTools }[data.do as string];
  await new Promise((r) => setTimeout(r, 40));
  return run({ db: adminDb, rtdb: adminRtdb, turn: turn(), daily, uid: me(), data, keys: { id: !!turn(), token: !!turn() } });
}
