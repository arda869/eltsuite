import { collection, doc, getDoc, getDocs, query, runTransaction, where, type DocumentData, type DocumentReference, type QueryDocumentSnapshot } from 'firebase/firestore';
import { copyName, isCopyName } from './copyName';
import { auth, db } from './firebase';

export type FileScope = { owner: string; folder?: string; path?: string };
export const normalFileName = (s: string) => s.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
export const uniqueFileName = (name: string, used: Set<string>) => {
  if (!used.has(normalFileName(name))) return name;
  // A copy beside another copy: “(copy 2)”, not “(copy) (2)”.
  if (isCopyName(name)) { let n = name; do n = copyName(n); while (used.has(normalFileName(n))); return n; }
  const ext = /\.[a-z0-9]{1,8}$/i.exec(name)?.[0] ?? '';
  const stem = ext ? name.slice(0, -ext.length) : name;
  for (let n = 2; ; n++) { const v = `${stem} (${n})${ext}`; if (!used.has(normalFileName(v))) return v; }
};
const scopeKey = (s: FileScope) => JSON.stringify([s.owner, s.folder || '', s.folder ? '' : s.path || '']);
const lockRef = async (s: FileScope) => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(scopeKey(s)));
  return doc(db, 'fileNamespaces', Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join(''));
};
class RetryNames extends Error {}
/** Two files in one folder can't have the same name: a new file, a copy or a moved one gets a number, a new name typed for a file is refused. */
export class NameTaken extends Error {
  constructor(name: string) { super(`There’s already a file called “${name}” in this folder. Choose a different name.`); }
}
/** What to say when a file couldn't be given its new name. */
export const nameFailed = (e: unknown) => (e instanceof NameTaken ? e.message : 'We couldn’t change the name. Check your connection and try again. Your work is still here.');
// The names in one folder, as they were at one version of it.
type Names = { version: number; used: (but?: string) => Set<string> };
async function readNames(lock: DocumentReference, scope: FileScope): Promise<Names> {
  const version = Number((await getDoc(lock)).data()?.version ?? 0); // before the lists
  const me = auth.currentUser?.uid || '', own = where('owner', '==', me), given = where('memberIds', 'array-contains', me), col = collection(db, 'sharedDocs');
  // A shared folder has the files of everyone in it. Anywhere else the files are its owner's.
  const lists = scope.folder ? [own, given].map((mine) => query(col, mine, where('folder', '==', scope.folder))) : [query(col, scope.owner === me ? own : given)];
  const [docs, media] = await Promise.all([Promise.all(lists.map((l) => getDocs(l))).then((all) => all.flatMap((s) => s.docs)), scope.folder ? null : getDocs(collection(db, 'users', scope.owner, 'archive'))]);
  const rows = ([] as [string, string][]).concat(
    docs.filter((d) => !d.data().deletedAt && (scope.folder || d.data().owner === scope.owner) && (d.data().folder || '') === (scope.folder || '') && (scope.folder || (d.data().path || '') === (scope.path || ''))).map((d: QueryDocumentSnapshot) => [d.ref.path, normalFileName(String(d.data().title || 'Untitled'))]),
    (media?.docs ?? []).filter((d) => !d.data().deletedAt && (d.data().folder || '') === (scope.path || '')).map((d) => [d.ref.path, normalFileName(String(d.data().name || 'Untitled'))]),
  );
  return { version, used: (but) => new Set(rows.filter(([path]) => path !== but).map(([, name]) => name)) };
}
// Names read ahead, while the person is still choosing what to make: making it then takes the one write. They are only a
// first guess. The write checks the version they were read at, so if anything in the folder has been named since, here or
// on another device, they are read again, as before.
const AHEAD = 120_000;
const ahead = new Map<string, { at: number; names: Promise<Names | null> }>();
const aheadKey = (s: FileScope) => `${auth.currentUser?.uid ?? ''} ${scopeKey(s)}`;
export function readNamesAhead(scope: FileScope) {
  const key = aheadKey(scope), had = ahead.get(key);
  if (!scope.owner || (had && Date.now() - had.at < AHEAD)) return;
  const names = lockRef(scope).then((lock) => readNames(lock, scope)).catch(() => { if (ahead.get(key)?.names === names) ahead.delete(key); return null; });
  ahead.set(key, { at: Date.now(), names });
}
/** A name is free again (a file went to the bin): what was read ahead still has it. */
export const forgetNames = () => ahead.clear();
async function takeAhead(scope: FileScope) {
  const key = aheadKey(scope), had = ahead.get(key);
  ahead.delete(key);
  return had && Date.now() - had.at < AHEAD ? had.names : null;
}
// The namespace version is read BEFORE listing legacy files. A simultaneous create/rename/move
// changes it in the same transaction as the file, forcing a fresh list instead of a duplicate.
export async function writeNamedFile(ref: DocumentReference, scope: FileScope, requested: string, patch: DocumentData, create = false, suffix = false) {
  const lock = await lockRef(scope);
  const title = requested.trim().slice(0, 120) || 'Untitled';
  for (let attempt = 0; attempt < 12; attempt++) {
    const names = (create && suffix && !attempt && (await takeAhead(scope))) || (await readNames(lock, scope));
    const { version } = names, used = names.used(ref.path);
    const name = suffix ? uniqueFileName(title, used) : title;
    if (used.has(normalFileName(name))) throw new NameTaken(title);
    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(lock);
        if (Number(snap.data()?.version ?? 0) !== version) throw new RetryNames();
        if (!create) {
          const current = await tx.get(ref);
          if (!current.exists() || current.data().purgeRequestedAt || current.data().purgingAt) throw new Error('This file is being deleted, so you can’t change it.');
        }
        tx.set(lock, { owner: scope.owner, folder: scope.folder || '', path: scope.folder ? '' : scope.path || '', version: version + 1 });
        const data = { ...patch, [ref.path.startsWith('users/') ? 'name' : 'title']: name };
        if (create) tx.set(ref, data); else tx.update(ref, data);
      });
      // The next one here starts from this one's names.
      if (create && suffix) { used.add(normalFileName(name)); ahead.set(aheadKey(scope), { at: Date.now(), names: Promise.resolve({ version: version + 1, used: () => new Set(used) }) }); }
      return name;
    } catch (e) {
      if (e instanceof RetryNames) continue;
      // A competing commit can advance the namespace before rules validate this
      // write. Retry only when that revision actually changed; real denials stay errors.
      if ((e as {code?:string})?.code === 'permission-denied'
        && Number((await getDoc(lock)).data()?.version ?? 0) !== version) continue;
      throw e;
    }
  }
  throw new Error('This folder is changing in another window. Try again.');
}

/** Files going into one folder together, in one step: each keeps its name, or gets a number when the folder has that
 *  name already. Moving them one by one made every file wait for the one before, and a long list ran out of tries. */
export async function placeNamedFiles(owner: string, path: string, files: { ref: DocumentReference; name: string }[], patch: DocumentData = {}) {
  for (let at = 0; at < files.length; at += 200) await placeSome(owner, path, files.slice(at, at + 200), patch);
}
async function placeSome(owner: string, path: string, files: { ref: DocumentReference; name: string }[], patch: DocumentData) {
  const lock = await lockRef({ owner, path }), moving = new Set(files.map((f) => f.ref.path));
  for (let attempt = 0; attempt < 12; attempt++) {
    const version = Number((await getDoc(lock)).data()?.version ?? 0); // before the lists, as in writeNamedFile
    const [docs, media] = await Promise.all([getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', owner))), getDocs(collection(db, 'users', owner, 'archive'))]);
    const used = new Set([
      ...docs.docs.filter((d) => !moving.has(d.ref.path) && !d.data().deletedAt && !d.data().folder && (d.data().path || '') === path).map((d) => String(d.data().title || 'Untitled')),
      ...media.docs.filter((d) => !moving.has(d.ref.path) && !d.data().deletedAt && (d.data().folder || '') === path).map((d) => String(d.data().name || 'Untitled')),
    ].map(normalFileName));
    const named = files.map((f) => { const name = uniqueFileName(f.name.trim().slice(0, 120) || 'Untitled', used); used.add(normalFileName(name)); return { ref: f.ref, name }; });
    try {
      await runTransaction(db, async (tx) => {
        if (Number((await tx.get(lock)).data()?.version ?? 0) !== version) throw new RetryNames();
        tx.set(lock, { owner, folder: '', path, version: version + 1 });
        for (const f of named) tx.update(f.ref, f.ref.path.startsWith('users/') ? { ...patch, folder: path, name: f.name } : { ...patch, path, title: f.name });
      });
      return;
    } catch (e) {
      if (e instanceof RetryNames) continue;
      if ((e as { code?: string })?.code === 'permission-denied' && Number((await getDoc(lock)).data()?.version ?? 0) !== version) continue;
      throw e;
    }
  }
  throw new Error('This folder is changing in another window. Try again.');
}
