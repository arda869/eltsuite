import { collection, deleteDoc, doc, getDoc, getDocs, limit, query, runTransaction, setDoc, where } from 'firebase/firestore';
// @ts-expect-error the server's own file, without types
import { recordingAction } from '../../functions/learning/recording-core.js';

// The real server code for recordings (functions/learning/recording-core.js) on the stand-in
// database, with a pretend Daily: a file is ready as soon as it is stopped.
const wrap = (path: string) => ({
  path,
  get: async () => { const s = await getDoc(doc({} as never, path)); return { exists: s.exists(), id: s.id, data: () => s.data() }; },
  set: (d: object, o?: { merge?: boolean }) => setDoc(doc({} as never, path), d, o as never),
  delete: () => deleteDoc(doc({} as never, path)),
});
const list = (path: string, cons: unknown[] = []) => ({
  where: (f: string, op: string, v: unknown) => list(path, [...cons, where(f, op as never, v)]),
  limit: (n: number) => list(path, [...cons, limit(n)]),
  get: async () => ({ docs: (await getDocs(query(collection({} as never, path), ...(cons as never[])))).docs.map((d) => ({ id: d.id, data: () => d.data(), ref: wrap(`${path}/${d.id}`) })) }),
});
const db = {
  doc: wrap,
  collection: (path: string) => list(path),
  runTransaction: (f: (tx: unknown) => Promise<unknown>) => runTransaction({} as never, (t) => f({ get: async (r: { path: string }) => wrap(r.path).get(), set: (r: { path: string }, d: object, o?: object) => t.set(doc({} as never, r.path), d, o as never) })),
};
const say = (line: string) => localStorage.setItem('mockDaily', JSON.stringify([...JSON.parse(localStorage.getItem('mockDaily') || '[]'), line]));
const api = async (path: string, body?: { instanceId?: string }, method = body ? 'POST' : 'GET') => {
  say(`${method} ${path}`);
  if (path.endsWith('/recordings/start')) return localStorage.getItem('mockDailyFails') ? { ok: false, status: 500, j: {} } : { ok: true, status: 200, j: { recordingId: 'f-' + body!.instanceId } };
  if (path.includes('/access-link')) return { ok: true, status: 200, j: { download_link: '/landing/demo/bingo.mp4' } };
  return { ok: true, status: 200, j: path.startsWith('/recordings/') ? { id: path.split('/')[2], status: 'finished' } : {} };
};
export async function lessonRecording(uid: string | undefined, data: unknown) {
  return { data: await recordingAction({ db, api, uid, data }) };
}
