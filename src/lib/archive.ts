import { inWords } from '../../functions/emoji/teaching.js';
import { atOnce } from './atOnce';
import { CantDownload } from './uploadPlan';
import type { Way } from '../../functions/speech/ways.js';
import { sameSound } from './mix';
import { mediaExt } from './mediaExt';
import { serverNow } from './serverTime';
import { forgetNames, writeNamedFile } from './fileNames';
import { addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, onSnapshot, orderBy, query, runTransaction, setDoc, updateDoc, where, writeBatch, type WriteBatch } from 'firebase/firestore';
import { useEffect, useMemo, useState } from 'react';
import { db } from './firebase';
import { mediaCol, mediaDoc, bringOne, lessonIn, mediaGet } from './media';
import { getClass, notSession } from './classes';

// The resources library: every picture, sound and video a teacher adds, kept so it can be used again in
// any lesson or class. The archive entry lives with the teacher; the media itself lives in each class
// that uses it (so that class's learners can open it), copied there the first time it is used.

export type ScriptLine = { t: number | null; text: string; who?: string; e?: number }; // who: the speaker, when there is more than one; e: when the line ends
export type ArchiveKind = 'image' | 'audio' | 'video';
export type ArchiveItem = {
  id: string;
  deletedAt?: number;
  purgeRequestedAt?: number;
  purgingAt?: number;
  kind: ArchiveKind;
  name: string;
  folder: string; // '' for the top level
  tags: string[];
  size: number; // bytes stored (0 for links)
  link?: string; // a web address (YouTube or a file) instead of an upload
  home?: { classId: string; mediaId: string }; // where it was first uploaded
  copies?: Record<string, string>; // classId → media id in that class
  thumb?: string; // a small preview for pictures
  credit?: string; // a picture from Wikimedia Commons or a stock library: who made it, its licence and where it is from
  way?: Way; // how the AI voices in a recording speak
  script?: ScriptLine[]; // karaoke script for audio and video
  duration?: number;
  credits?: string[]; // a finished video: a line for each credited picture and video in it
  videoProject?: string; // a finished video: the Media Editor project it was made from
  kept?: boolean; // a recording that keeps itself (src/media/SoundEditor.tsx): usedAt says every time it was picked for something
  usedAt?: number; // when it was last picked from My Files for a lesson or anything else
  tracks?: { classId: string; mediaId: string }[]; // every separate track it ever had, so they go when it is deleted for good
  createdAt: number;
  updatedAt?: number;
};

const col = (uid: string) => collection(db, 'users', uid, 'archive');
const mediaRef = (classId: string, id: string) => mediaDoc(classId, id);

const withDefaults = (id: string, d: Record<string, unknown>): ArchiveItem => {
  const x = d as Partial<ArchiveItem>;
  return { ...(x as ArchiveItem), id, folder: x.folder ?? '', tags: x.tags ?? [], size: x.size ?? 0, name: x.name ?? 'Untitled', createdAt: x.createdAt ?? 0 };
};

export function useArchive(uid?: string | null, includeDeleted = false) {
  const [items, setItems] = useState<ArchiveItem[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      query(col(uid), orderBy('createdAt', 'desc')),
      (s) => setItems(s.docs.map((d) => withDefaults(d.id, d.data()))),
      () => setItems([]),
    );
  }, [uid]);
  return useMemo(() => includeDeleted ? items : items?.filter((i) => !i.deletedAt) ?? null, [items, includeDeleted]);
}

export const newArchiveId = (uid: string) => doc(col(uid)).id;
export async function archiveAdd(uid: string, item: Omit<ArchiveItem, 'id' | 'createdAt'>, /** Chosen before (newArchiveId). */ id?: string) {
  const clean = Object.fromEntries(Object.entries(item).filter(([, v]) => v !== undefined));
  const r = id ? doc(col(uid), id) : doc(col(uid));
  await writeNamedFile(r, { owner: uid, path: item.folder }, item.name, { ...clean, createdAt: Date.now() }, true, true);
  return r.id;
}

export async function archiveGet(uid: string, id: string): Promise<ArchiveItem | null> {
  const s = await getDoc(doc(col(uid), id));
  return s.exists() ? withDefaults(s.id, s.data()) : null;
}

// Rename, move to a folder, tag, or change the script. A new script reaches every class that uses it.
export async function archiveUpdate(uid: string, item: ArchiveItem, patch: Partial<Pick<ArchiveItem, 'name' | 'folder' | 'tags' | 'script' | 'duration'>>, /** A name nobody typed gets a number when the folder has it already. */ numbered = false) {
  let name = patch.name;
  if (patch.name !== undefined || patch.folder !== undefined) name = await writeNamedFile(doc(col(uid), item.id), { owner: uid, path: patch.folder ?? item.folder }, patch.name ?? item.name, { ...patch, ...(Object.keys(patch).every((k) => k === 'name' || k === 'folder') ? {} : { updatedAt: Date.now() }) }, false, numbered || patch.name === undefined);
  else await updateDoc(doc(col(uid), item.id), { ...patch, updatedAt: Date.now() });
  if (patch.script !== undefined || patch.name !== undefined) {
    const places = [...(item.home ? [[item.home.classId, item.home.mediaId] as const] : []), ...Object.entries(item.copies ?? {})];
    const seen = new Set<string>();
    await Promise.all(
      places
        .filter(([c, m]) => !seen.has(c + m) && (seen.add(c + m), true))
        .map(async ([c, m]) => {
          if (patch.script !== undefined) await setManifestScript(c, m, patch.script);
          if (patch.name !== undefined) {
            // An older manifest may still carry a public script during rollout.
            // Clear it first or the new write rule would reject a title-only edit.
            if (patch.script === undefined) {
              const current = await loadManifest(c, m);
              if (current?.script !== undefined) await setManifestScript(c, m, current.script);
            }
            await updateDoc(mediaRef(c, m), { title: name });
          }
        }),
    );
  }
  return name;
}

// Removing from the archive leaves the media in the lessons that already use it.
// Removing a file removes it everywhere: from the library and from every class that uses it, so it
// takes no space any more. Lessons that showed it say the file was removed.
export async function archiveRemove(uid: string, id: string, _item?: ArchiveItem) {
  forgetNames();
  await updateDoc(doc(col(uid), id), { deletedAt: Date.now() });
}
export async function archiveRestore(uid: string, item: ArchiveItem) {
  const { deleteField } = await import('firebase/firestore');
  await writeNamedFile(doc(col(uid), item.id), { owner: uid, path: item.folder }, item.name, { deletedAt: deleteField() }, false, true);
}
export const requestArchivePurge = (uid: string, id: string) => updateDoc(doc(col(uid), id), { purgeRequestedAt: Date.now() });

export const formatBytes = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`);

export async function resourceFolderForClass(uid:string,classId:string,folder='') {
  if(folder||!classId||classId.startsWith('user:')||lessonOf(classId))return folder;
  const cls=await getClass(classId).catch(()=>null);
  return cls&&notSession(cls)&&(cls.teacherId===uid||cls.teacherIds?.includes(uid))?`Classes/${cls.name.replace(/\//g,'-')}`:'';
}

// ------------------------------------------------------------------ class media

// Audio parts and manifests remain available to learners and worksheet QR codes. Class
// scripts live separately so a Hidden or After listening script cannot be read there.
const PART = 450 * 1024;
const generatedScriptRef = (classId: string, id: string) => lessonOf(classId) ? doc(db, 'sharedDocs', lessonOf(classId), 'mediaScripts', id) : doc(db, 'classes', classId, 'mediaScripts', id);
// A shared lesson file keeps them apart too.
const lessonOf = (space: string) => (space.startsWith('lesson:') ? space.slice(7) : '');
export const isClassSpace = (space: string) => !space.includes(':') || !!lessonOf(space);
const classScript = (script: ScriptLine[], aiGenerated = false) => ({ script, aiGenerated, updatedAt: Date.now() });
async function saveClassScript(classId: string, id: string, script: ScriptLine[], aiGenerated = false) {
  if (isClassSpace(classId)) await setDoc(generatedScriptRef(classId, id), classScript(script, aiGenerated));
}
export type SongStemIds = {vocals:string;instrumental:string;vocalsOff?:boolean};
export type SongStemBlobs = {vocals:Blob;instrumental:Blob};
export type StemSource = {classId:string;stems:SongStemIds};
// Where the learner’s player stops in a lesson: seconds, a name, a question, how long it waits (none: until they
// press Play on) and whether they write an answer.
// id: the same one while the teacher moves or renames it, so a learner’s written answer stays with it.
export type PausePoint = { id: string; t: number; name: string; ask?: string; wait?: number; answer?: boolean };
export type Manifest = { /** It is in a lesson and still on its way up (lib/soundOnWay.ts): since when. Nothing here plays yet. */ coming?: number; /** It couldn't go up. */ late?: boolean; /** How the AI voices speak. */ way?: Way; pauses?: PausePoint[]; project?: string; /** Its separate tracks are still on their way from the browser it was made in: until they are here it is never saved over. */ tracksComing?: boolean; aiGenerated?:boolean; stems?:SongStemIds; kind: 'audio' | 'link'; title?: string; type?: string; size: number; parts?: number; url?: string; script?: ScriptLine[]; duration?: number; video?: boolean; videoProject?: string; public?: boolean; v?: number; first?: number; /** Marked by the clean-up of deleted recordings (scripts/recording-tracks.mjs): it may go at any moment. */ purgingAt?: number };

// The pieces a sound is kept in, by id. A new version’s pieces are numbered from `first`, so they never go over
// the ones learners are still playing. A sound that was never replaced has no `first`: its pieces start at 0.
export const pieceIds = (id: string, m: { parts?: unknown; first?: unknown }) =>
  Array.from({ length: Number(m.parts ?? 0) || 0 }, (_, k) => `${id}_p${(Number(m.first ?? 0) || 0) + k}`);

export const toBase64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// project may still be on its way (its tracks are being kept): the sound goes up meanwhile, and the file is finished once it is here.
export async function saveSound(classId: string, blob: Blob, meta: { title: string; script?: ScriptLine[]; duration?: number; stems?:SongStemIds; project?: string | Promise<string | undefined>; pauses?: PausePoint[]; video?: boolean; videoProject?: string; way?: Way; /** Chosen before (newMediaId). */ id?: string; tracksComing?: boolean }, onProgress?: (p: number) => void) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const ref = meta.id ? doc(mediaCol(classId), meta.id) : doc(mediaCol(classId));
  const parts = Math.max(1, Math.ceil(bytes.length / PART));
  let done = 0;
  onProgress?.(0);
  // All parts at once: the database takes them side by side, which is much faster than one by one.
  const sent = await Promise.allSettled(pieceIds(ref.id, { parts }).map((p, k) => {
    const chunk = bytes.subarray(k * PART, (k + 1) * PART);
    return setDoc(mediaRef(classId, p), { part: k, data: toBase64(chunk), size: chunk.length, public: true }).then(() => onProgress?.(++done / (parts + 1)));
  }));
  let project: string | undefined;
  try {
    const failed = sent.find((x) => x.status === 'rejected');
    if (failed) throw (failed as PromiseRejectedResult).reason;
    project = await meta.project;
  } catch (e) {
    // Nothing points at these pieces, so they don’t stay and take up space.
    pieceIds(ref.id, { parts }).forEach((p) => void deleteDoc(mediaRef(classId, p)).catch(() => {}));
    throw e;
  }
  if (isClassSpace(classId)) await saveClassScript(classId, ref.id, meta.script ?? []);
  const m: Manifest = { kind: 'audio', title: meta.title, type: blob.type || 'audio/mpeg', size: 0, parts, ...(!isClassSpace(classId) ? {script: meta.script ?? []} : {}), duration: meta.duration ?? 0, public: true, ...(meta.tracksComing ? { tracksComing: true } : {}), ...(meta.video ? { video: true } : {}), ...(meta.videoProject ? { videoProject: meta.videoProject } : {}), ...(meta.stems?{stems:meta.stems}:{}), ...(project?{project}:{}), ...(meta.way ? { way: meta.way } : {}), ...(meta.pauses?.length ? { pauses: meta.pauses } : {}) };
  await setDoc(ref, m);
  onProgress?.(1);
  return { mediaId: ref.id, bytes: bytes.length };
}

export async function saveLink(classId: string, url: string, meta: { title: string; script?: ScriptLine[]; video?: boolean }) {
  const r = doc(mediaCol(classId));
  if (isClassSpace(classId)) await saveClassScript(classId, r.id, meta.script ?? []);
  await setDoc(r, { kind: 'link', url, title: meta.title, size: 0, ...(!isClassSpace(classId) ? {script: meta.script ?? []} : {}), video: !!meta.video, public: true } satisfies Manifest);
  return r.id;
}

// A sound put in a lesson while it is still on its way up. In this tab it plays from here at once, and goes on playing
// from here when the stored one arrives, so nothing stops in the middle.
const onTheWay = new Map<string, { m: Manifest; landed?: boolean }>();
export const newMediaId = (classId: string) => doc(mediaCol(classId)).id;
export function playFromHere(classId: string, id: string, blob: Blob, m: Pick<Manifest, 'title' | 'script' | 'duration'>) {
  onTheWay.set(classId + '/' + id, { m: { ...m, kind: 'audio', type: blob.type, size: 0, parts: 1, public: true } });
  hereNow(classId, id, blob);
}
/** Says that a sound is on its way, for everyone who has the lesson open, until the sound itself is saved in its place. */
export const sayComing = (classId: string, id: string, title: string, late = false) =>
  setDoc(mediaRef(classId, id), { kind: 'audio', title, size: 0, public: true, coming: serverNow(), ...(late ? { late: true } : {}) } satisfies Manifest);
/** A sound made on this page: it plays from here, with nothing to fetch. */
export const hereNow = (classId: string, id: string, blob: Blob) => void blobCache.set(`${classId}/${id}/0`, Promise.resolve(URL.createObjectURL(blob)));
function hereOr(key: string, stored: Manifest | null): Manifest | null {
  const here = onTheWay.get(key);
  if (!here) return stored;
  if (!stored || stored.coming) return here.landed ? stored : here.m;
  here.landed = true;
  return stored.v ? stored : { ...stored, parts: here.m.parts, script: stored.script ?? here.m.script };
}

export function useManifest(classId?: string, id?: string) {
  const [m, setM] = useState<Manifest | null | undefined>(undefined); // undefined while loading, null if missing
  useEffect(() => {
    const key = classId + '/' + id;
    setM(onTheWay.has(key) ? hereOr(key, null) ?? undefined : undefined);
    if (!classId || !id) return setM(null);
    let live = true, tried = false;
    const stop = onSnapshot(
      mediaRef(classId, id),
      (s) => {
        if (s.exists() || !lessonIn(classId) || tried) return setM(hereOr(key, s.exists() ? (s.data() as Manifest) : null));
        tried = true; // beside a shared lesson, it may still be on its way there: if it comes, this hears of it
        void bringOne(classId, id).finally(() => { if (live) setM((m) => m ?? hereOr(key, null)); });
      },
      () => setM(hereOr(key, null)),
    );
    return () => { live = false; stop(); };
  }, [classId, id]);
  return m;
}

// Change the script of media that is not in the archive (it was copied in with a lesson).
export async function setManifestScript(classId: string, id: string, script: ScriptLine[]) {
  const m = await loadManifest(classId, id);
  if (!m) throw Error('We couldn’t find the recording. It may have been deleted.');
  if (isClassSpace(classId)) {
    const batch = writeBatch(db);
    batch.set(generatedScriptRef(classId, id), classScript(script, !!m.aiGenerated));
    if (m.script !== undefined) batch.update(mediaRef(classId, id), { script: deleteField() });
    await batch.commit();
    return;
  }
  await updateDoc(mediaRef(classId, id), { script });
}

/** Its tracks are here, or it has changed some other way (or gone): it can be looked at again. */
export function whenTracksCome(classId: string, id: string, then: () => void) {
  let done = false;
  return onSnapshot(mediaRef(classId, id), (s) => { if (!done && !(s.data() as Manifest | undefined)?.tracksComing) { done = true; then(); } }, () => {});
}

export async function loadManifest(classId: string, id: string): Promise<Manifest | null> {
  const s = await mediaGet(classId, id);
  return s.exists() && !s.data().coming ? (s.data() as Manifest) : null; // one still on its way isn't there yet
}

// Call only in a teacher workflow. Learners can read the manifest for playback but
// Firestore rules deny them this separate transcript document.
export async function loadTeacherManifest(classId: string, id: string): Promise<Manifest | null> {
  const manifest = await loadManifest(classId, id);
  if (!manifest || !isClassSpace(classId)) return manifest;
  const script = await getDoc(generatedScriptRef(classId, id)).then(s => s.data()?.script as ScriptLine[] | undefined, () => undefined);
  return script?.length ? { ...manifest, script } : manifest;
}

// The separate tracks of a listening made with a lesson, for its teachers only. Only those of the sound that is there now.
export async function lessonTracks(classId: string, id: string, m: Manifest): Promise<string | undefined> {
  if (!isClassSpace(classId)) return undefined;
  const kept = await getDoc(generatedScriptRef(classId, id + '_tracks')).then((s) => s.data(), () => undefined);
  return kept && (kept.v ?? 0) === (m.v ?? 0) ? kept.project as string : undefined;
}

// Copy and export must report a failed private read. The player uses the
// tolerant loader above so a temporary script outage never stops the audio.
export async function loadTeacherManifestStrict(classId: string, id: string): Promise<Manifest | null> {
  const manifest = await loadManifest(classId, id);
  if (!manifest || !isClassSpace(classId)) return manifest;
  const privateDoc = await getDoc(generatedScriptRef(classId, id));
  if (!privateDoc.exists()) return manifest; // Older and script-free media have no private document.
  const script: unknown = privateDoc.data()?.script;
  if (!Array.isArray(script)) throw Error('We couldn’t read the recording’s script. Try again.');
  return { ...manifest, script: script as ScriptLine[] };
}

const blobCache = new Map<string, Promise<string>>();
export function soundUrl(classId: string, id: string, m: Manifest) {
  const k = classId + '/' + id + '/' + (m.v ?? 0);
  if (!blobCache.has(k)) {
    const forget = () => { blobCache.delete(k); };
    const asked = Promise.all(pieceIds(id, { ...m, parts: m.parts ?? 1 }).map((p) => getDoc(mediaRef(classId, p)))).then(async (parts) => {
      if (parts.some((s) => !s.exists())) {
        forget();
        // A piece that has gone because a new version came while this one was being fetched: never play what is left of it.
        const now = await loadManifest(classId, id);
        if (m.first || (now?.v ?? 0) !== (m.v ?? 0)) throw Error('A part of this recording is missing.');
      }
      const bytes = parts.map((s) => Uint8Array.from(atob(String(s.data()?.data ?? '')), (c) => c.charCodeAt(0)));
      return URL.createObjectURL(new Blob(bytes, { type: m.type || 'audio/mpeg' }));
    });
    blobCache.set(k, asked);
    // One that couldn’t be fetched is asked for again next time.
    asked.catch(forget);
  }
  return blobCache.get(k)!;
}

// What one save of a song’s parts made: the sounds the song points at, and their files in My Files.
export type SavedStems = StemSource & {rows:string[]};
// Each stem is a normal reusable resource with a file of its own, and the full recording links to both.
export async function saveStems(uid:string,classId:string,name:string,folder:string,blobs:SongStemBlobs,script:ScriptLine[],duration:number,vocalsOff=false):Promise<SavedStems>{
  folder=await resourceFolderForClass(uid,classId,folder);
  const made:SavedStems={classId,stems:{vocals:'',instrumental:'',...(vocalsOff?{vocalsOff:true}:{})},rows:[]};
  try{
    for(const key of ['vocals','instrumental'] as const){
      const title=name+(key==='vocals'?' · Vocals':' · Sing-along backing');
      const saved=await saveSound(classId,blobs[key],{title,script,duration});
      made.stems[key]=saved.mediaId;
      made.rows.push(await archiveAdd(uid,{kind:'audio',name:title,folder,tags:[],size:Math.round(saved.bytes*4/3),home:{classId,mediaId:saved.mediaId},script,duration,kept:true}));
    }
  }catch(e){await dropStems(uid,made);throw e;}
  return made;
}
// For a song that couldn’t be saved: only the parts that very save made go, and no song points at them.
// A part whose file can’t be taken away keeps its sound, so the teacher can still delete it.
export async function dropStems(uid:string,{classId,stems,rows}:SavedStems):Promise<void>{
  for(const [k,id] of [stems.vocals,stems.instrumental].entries())if(id)try{
    if(rows[k])await deleteDoc(doc(col(uid),rows[k]));
    const m=await loadManifest(classId,id);
    await Promise.all([...pieceIds(id,{...m,parts:m?.parts??1}),id].map(p=>deleteDoc(mediaRef(classId,p))));
  }catch(e){console.warn('A part of a song that wasn’t saved was left',e);}
}
// The song’s parts as they are now, for a new save that sounds the same (sameSound in mix.ts): they aren’t made and
// listed again. None when one is missing, or its file is in the recycle bin.
export async function keptStems(uid:string,classId:string,mediaId:string,project:string|undefined,vocalsOff=false):Promise<StemSource|undefined>{
  try{
    const old=await loadManifest(classId,mediaId);
    if(!old?.stems||!sameSound(old.project,project))return undefined;
    const {vocals,instrumental}=old.stems;
    for(const id of [vocals,instrumental]){
      if((await loadManifest(classId,id))?.kind!=='audio')return undefined;
      if((await getDocs(query(col(uid),where('home.mediaId','==',id)))).docs.some(d=>d.data().deletedAt))return undefined;
    }
    return {classId,stems:{vocals,instrumental,...(vocalsOff?{vocalsOff:true}:{})}};
  }catch{return undefined;} // they are made again
}
export async function copySoundStems(source:StemSource,classId:string):Promise<SongStemIds>{
 if(source.classId===classId)return source.stems;
 const result:SongStemIds={vocals:'',instrumental:'',...(source.stems.vocalsOff?{vocalsOff:true}:{})};
 for(const key of ['vocals','instrumental'] as const){
  const id=source.stems[key],m=await loadTeacherManifestStrict(source.classId,id);if(!m||m.kind!=='audio')throw Error('A saved song track is missing.');
  const r=doc(mediaCol(classId));
  const whole={...m,parts:m.parts??1},into=pieceIds(r.id,whole);
  await Promise.all(pieceIds(id,whole).map(async(p,i)=>{const part=await getDoc(mediaRef(source.classId,p));if(!part.exists())throw Error('A saved song track is incomplete.');await setDoc(mediaRef(classId,into[i]),part.data());}));
  const {stems:_nested,script,...plain}=m;
  if(isClassSpace(classId))await saveClassScript(classId,r.id,script??[],!!m.aiGenerated);
  await setDoc(r,{...plain,...(!isClassSpace(classId)?{script}:{} )});result[key]=r.id;
 }
 return result;
}

// The media for an archive item in a class: the one there already, or a copy made now.
export async function mediaIn(uid: string, item: ArchiveItem, classId: string): Promise<string> {
  const there = item.home?.classId === classId ? item.home.mediaId : item.copies?.[classId];
  // Picked: from now on the Recording editor asks before a change to it reaches anyone.
  if (there) { if (item.kind !== 'image') await markUsed(uid, item.id); return there; }
  let id = '';
  if (item.link) id = await saveLink(classId, item.link, { title: item.name, script: item.script, video: item.kind === 'video' });
  else if (item.home && item.kind === 'image') {
    const s = await getDoc(mediaRef(item.home.classId, item.home.mediaId));
    const r = await addDoc(mediaCol(classId), { data: s.data()?.data ?? '', type: s.data()?.type ?? 'image/jpeg', size: s.data()?.size ?? 0 });
    id = r.id;
  } else if (item.home) {
    const from = item.home;
    const m = await loadTeacherManifestStrict(from.classId, from.mediaId);
    if (!m) throw new Error('missing');
    const ref = doc(mediaCol(classId));
    const whole = { ...m, parts: m.parts ?? 1 }, into = pieceIds(ref.id, whole);
    await Promise.all(pieceIds(from.mediaId, whole).map(async (piece, k) => {
      const p = await getDoc(mediaRef(from.classId, piece));
      await setDoc(mediaRef(classId, into[k]), p.data() ?? {});
    }));
    const stems=m.stems?await copySoundStems({classId:from.classId,stems:m.stems},classId):undefined;
    const {script:_sourceScript,...publicManifest}=m;
    const script=item.script??m.script??[];
    if(isClassSpace(classId))await saveClassScript(classId,ref.id,script,!!m.aiGenerated);
    await setDoc(ref, { ...publicManifest, ...(stems?{stems}:{}), title: item.name, ...(!isClassSpace(classId)?{script}:{}) });
    id = ref.id;
  }
  if (!id) throw new Error('missing');
  await updateDoc(doc(col(uid), item.id), { copies: { ...(item.copies ?? {}), [classId]: id }, ...(item.kind !== 'image' ? { usedAt: Date.now() } : {}) });
  return id;
}
export const markUsed = (uid: string, id: string) => updateDoc(doc(col(uid), id), { usedAt: Date.now() });

// Folders are paths on the items ("Unit 2/Reading"); '' is the archive itself. An empty folder
// is kept as a marker document.
const folderId = (name: string) => name.replace(/\//g, '__');
export const parentOf = (f: string) => (f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '');
export const leafOf = (f: string) => f.slice(f.lastIndexOf('/') + 1);
export const inTree = (f: string, root: string) => !root || f === root || f.startsWith(root + '/');
export async function addFolder(uid: string, name: string) {
  await setDoc(doc(db, 'users', uid, 'archiveFolders', folderId(name)), { name, at: Date.now() });
}
export function useFolders(uid?: string | null) {
  const [folders, setFolders] = useState<string[]>([]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db, 'users', uid, 'archiveFolders'), (s) => setFolders(s.docs.map((d) => String(d.data().name ?? d.id)).sort()), () => setFolders([]));
  }, [uid]);
  return folders;
}
// Forgets a folder and the folders under it, once what was inside has gone to the
// recycle bin or moved. Files in the bin keep their path, so restoring one brings its
// folder back. The parent folder is kept, even if it is now empty.
export async function removeFolderMarks(uid: string, name: string, folders: string[] = []) {
  const up = parentOf(name);
  const b = writeBatch(db);
  [name, ...folders.filter((f) => f.startsWith(name + '/'))].forEach((f) => b.delete(doc(db, 'users', uid, 'archiveFolders', folderId(f))));
  if (up) b.set(doc(db, 'users', uid, 'archiveFolders', folderId(up)), { name: up, at: Date.now() });
  await b.commit();
}
/** A folder's own record under its new name, with the folders in it, once its files have gone there. */
export async function moveFolderMarks(uid: string, from: string, to: string, folders: string[]) {
  const map = (f: string) => to + f.slice(from.length);
  const b = writeBatch(db);
  [from, ...folders.filter((f) => f.startsWith(from + '/'))].forEach((f) => {
    b.delete(doc(db, 'users', uid, 'archiveFolders', folderId(f)));
    b.set(doc(db, 'users', uid, 'archiveFolders', folderId(map(f))), { name: map(f), at: Date.now() });
  });
  await b.commit();
  // A class that has this folder goes on showing it (beside/files.ts).
  await import('../beside/files').then((m) => m.folderMoved(from, to)).catch((e) => console.warn('classes with this folder', e));
}
export const itemRef = (uid: string, id: string) => doc(col(uid), id);
// Tasks live in lessons; the library only remembers which folder each one is shown in.
export const placeKey = (classId: string, taskId: string) => `${classId}__${taskId}`;
export function useLibPlaces(uid?: string | null) {
  const [m, setM] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db, 'users', uid, 'libPlaces'), (s) => setM(Object.fromEntries(s.docs.map((d) => [d.id, String(d.data().folder ?? '')]))), () => setM({}));
  }, [uid]);
  return m;
}
export async function placeTasks(uid: string, keys: string[], folder: string) {
  const b = writeBatch(db);
  keys.forEach((k) => b.set(doc(db, 'users', uid, 'libPlaces', k), { folder, at: Date.now() }));
  await b.commit();
}
// YouTube links: the video id, for the player.
export function youTubeId(url: string) {
  const m = /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/.exec(url);
  return m ? m[1] : '';
}

// ------------------------------------------------------------------ editing a sound in the archive

// Every class that has a copy of the item (the teacher's own space is not a class).
export const placesOf = (item: ArchiveItem) => {
  const seen = new Map<string, string>();
  if (item.home) seen.set(item.home.classId, item.home.mediaId);
  Object.entries(item.copies ?? {}).forEach(([c, m]) => !seen.has(c) && seen.set(c, m));
  return [...seen].map(([classId, mediaId]) => ({ classId, mediaId }));
};

// Where an item is used: each lesson and task that has it.
export async function findUses(item: ArchiveItem): Promise<{ cls: string; lesson: string; task: string; classId: string; itemId: string }[]> {
  const { collection: col2, getDocs } = await import('firebase/firestore');
  type Use = { cls: string; lesson: string; task: string; classId: string; itemId: string };
  return (await atOnce(placesOf(item), async ({ classId, mediaId }) => {
    if (classId.startsWith('user:') || lessonOf(classId)) return [];
    const [cls, items] = await Promise.all([getDoc(doc(db, 'classes', classId)).catch(() => null), getDocs(col2(db, 'classes', classId, 'items')).catch(() => null)]);
    return (await atOnce(items?.docs ?? [], async (it) => {
      const out: Use[] = [];
      const tasks = await getDocs(col2(db, 'classes', classId, 'items', it.id, 'tasks')).catch(() => null);
      for (const t of tasks?.docs ?? []) {
        const json = JSON.stringify(t.data().content ?? '');
        if (json.includes(`"${mediaId}"`) || json.includes(`media:${mediaId}`)) out.push({ cls: String(cls?.data()?.name ?? 'A class'), lesson: String(it.data().title ?? 'Lesson'), task: String(t.data().title ?? 'Task'), classId, itemId: it.id });
      }
      return out;
    })).flat();
  }, 3)).flat();
}

// Every lesson that plays it: those of its classes, and the teacher's own lessons in My Files, which play it from there.
export async function usesOf(uid: string, item: ArchiveItem) {
  const out = await findUses(item);
  const ids = placesOf(item).map((x) => x.mediaId);
  const files = await getDocs(query(collection(db, 'sharedDocs'), where('owner', '==', uid), where('kind', '==', 'lesson')));
  await Promise.all(files.docs.filter((f) => !f.data().deletedAt).map(async (f) => {
    for (const t of (await getDocs(collection(db, 'sharedDocs', f.id, 'tasks'))).docs) {
      const json = JSON.stringify(t.data().content ?? '');
      if (ids.some((id) => json.includes(id))) out.push({ cls: 'My Files', lesson: String(f.data().title ?? 'Lesson'), task: String(t.data().title ?? 'Task'), classId: '', itemId: f.id });
    }
  }));
  return out;
}

// A sound nothing points at: one that couldn't be put in My Files, or a take that was thrown away.
export async function dropMedia(classId: string, id: string): Promise<void> {
  const m = await loadManifest(classId, id);
  await Promise.all([...pieceIds(id, m ?? {}), id].map((p) => deleteDoc(mediaRef(classId, p))));
}

// The two parts of a song that keeps itself. Unchanged ones stay. Changed ones take the place of the old, which are
// only this song's as long as nobody picked them for something; then a new pair is made, as when a song is first kept.
export async function freshStems(uid: string, classId: string, mediaId: string, name: string, folder: string, blobs: SongStemBlobs, script: ScriptLine[], duration: number, project: string | undefined, vocalsOff: boolean, sameQuality: boolean): Promise<StemSource> {
  const same = sameQuality ? await keptStems(uid, classId, mediaId, project, vocalsOff) : undefined;
  if (same) return same;
  const old = (await loadManifest(classId, mediaId))?.stems;
  if (old) {
    const rows = await Promise.all([old.vocals, old.instrumental].map(async (id) => (await getDocs(query(col(uid), where('home.mediaId', '==', id)))).docs.map((d) => withDefaults(d.id, d.data()))[0]));
    if (rows.every((x) => x?.kept && !x.usedAt && !x.deletedAt)) {
      await replaceSound(uid, rows[0], blobs.vocals, { script, duration });
      await replaceSound(uid, rows[1], blobs.instrumental, { script, duration });
      return { classId, stems: { vocals: old.vocals, instrumental: old.instrumental, ...(vocalsOff ? { vocalsOff: true } : {}) } };
    }
  }
  return saveStems(uid, classId, name, folder, blobs, script, duration, vocalsOff);
}

// A song that keeps itself is in My Files before the teacher names it, so its parts take its new name. One that
// was given a name of its own, or picked for something, keeps the name it has.
export async function nameStems(uid: string, stems: SongStemIds, was: string, now: string) {
  if (was === now) return;
  for (const [id, end] of [[stems.vocals, ' · Vocals'], [stems.instrumental, ' · Sing-along backing']]) {
    const row = (await getDocs(query(col(uid), where('home.mediaId', '==', id)))).docs.map((d) => withDefaults(d.id, d.data()))[0];
    if (row?.kept && !row.usedAt && !row.deletedAt && row.name === was + end) await archiveUpdate(uid, row, { name: now + end });
  }
}

// Whether somebody has saved a newer version since this one was opened.
export const changedSince = async (classId: string, mediaId: string, opened: Manifest) => ((await loadManifest(classId, mediaId))?.v ?? 0) !== (opened.v ?? 0);

// Put a new version of a sound in every place it is kept; the lessons that use it change too.
// Every piece goes up beside the old ones first, and only then does each place change over in one write. Until
// that moment learners have the whole old sound, and after it the whole new one. The old pieces go last.
// blob null: the sound is as it was, and only its words, points or name change. expect: the version this one was made
// from; when another has been kept since, nothing is changed (ChangedElsewhere).
export class ChangedElsewhere extends Error { constructor() { super('A newer version of this recording has been kept.'); } }
export async function replaceSound(uid: string, item: ArchiveItem, blob: Blob | null, meta: { title?: string; script: ScriptLine[]; duration: number; stemSource?:StemSource; project?: string; pauses?: PausePoint[]; videoProject?: string; credits?: string[]; way?: Way }, onProgress?: (p: number) => void, opts: { expect?: number; v?: number; tracks?: ArchiveItem['tracks'] } = {}): Promise<string> {
  const bytes = blob && new Uint8Array(await blob.arrayBuffer());
  const parts = bytes ? Math.max(1, Math.ceil(bytes.length / PART)) : 0;
  const places = placesOf(item);
  const v = opts.v ?? Date.now(); // the new version, and the number its pieces start at
  let done = 0;
  const total = places.length * (parts + 1);
  const drop = (classId: string, ids: string[]) => Promise.all(ids.map((p) => deleteDoc(mediaRef(classId, p)).catch(() => {})));
  const waiting = new Set(places);
  try {
    // All of them end before anything is tidied up, whichever failed.
    const all = await Promise.allSettled(places.map(async (place) => {
      const { classId, mediaId } = place;
      const old = await loadManifest(classId, mediaId);
      const sent = await Promise.allSettled(pieceIds(mediaId, { parts, first: v }).map((p, k) => {
        const chunk = bytes!.subarray(k * PART, (k + 1) * PART);
        return setDoc(mediaRef(classId, p), { part: k, data: toBase64(chunk), size: chunk.length, public: true }).then(() => onProgress?.(++done / total));
      }));
      const failed = sent.find((x) => x.status === 'rejected');
      if (failed) throw (failed as PromiseRejectedResult).reason;
      const stems = meta.stemSource ? await copySoundStems(meta.stemSource, classId) : undefined;
      return { place, old, stems };
    }));
    const lost = all.find((x) => x.status === 'rejected');
    if (lost) throw (lost as PromiseRejectedResult).reason;
    const ready = all.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []));
    for (const { place, old, stems } of ready) {
      const { classId, mediaId } = place;
      // The old tracks go with the old sound: kept beside a new one, the editor would open the wrong recording.
      const {stems:_previous,script:_oldScript,pauses:_oldPauses,project:_oldProject,way:_oldWay,tracksComing:_arrived,...previous}=old??{};
      const put = (change: Pick<WriteBatch, 'set'>) => {
      if(isClassSpace(classId))change.set(generatedScriptRef(classId,mediaId),classScript(meta.script,!!old?.aiGenerated));
      change.set(mediaRef(classId, mediaId), { ...previous, ...(meta.title?{title:meta.title}:{}), ...(stems??(blob?undefined:old?.stems)?{stems:stems??old?.stems}:{}), ...(meta.project?{project:meta.project}:{}), ...(meta.way?{way:meta.way}:{}), ...(meta.videoProject?{videoProject:meta.videoProject}:{}), ...(meta.pauses?.length ? { pauses: meta.pauses } : {}), kind: 'audio', ...(blob ? { type: blob.type || 'audio/mpeg', parts, first: v } : {}), size: 0, duration: meta.duration, ...(!isClassSpace(classId)?{script:meta.script}:{}), public: true, v });
      };
      if (opts.expect !== undefined && place === places[0]) await runTransaction(db, async (tx) => {
        if (((await tx.get(mediaRef(classId, mediaId))).data()?.v ?? 0) !== opts.expect) throw new ChangedElsewhere();
        put(tx as unknown as Pick<WriteBatch, 'set'>);
      });
      else { const change = writeBatch(db); put(change); await change.commit(); }
      waiting.delete(place);
      if (blob && old?.kind === 'audio') await drop(classId, pieceIds(mediaId, old));
      onProgress?.(++done / total);
    }
  } catch (e) {
    // Nothing points at the new pieces of a place that didn’t change over.
    for (const { classId, mediaId } of waiting) void drop(classId, pieceIds(mediaId, { parts, first: v }));
    throw e;
  }
  const row = { ...(bytes ? { size: Math.round((bytes.length * 4) / 3) } : {}), ...(opts.tracks ? { tracks: opts.tracks } : {}), duration: meta.duration, script: meta.script, ...(meta.videoProject ? { videoProject: meta.videoProject } : {}), ...(meta.credits ? { credits: meta.credits } : {}), ...(meta.way || item.way ? { way: meta.way ?? deleteField() } : {}), updatedAt: Date.now() };
  if (!item.id) return meta.title || item.name;
  // A new name, with a number after it when the folder has that name already. The recording is saved either way.
  if (meta.title && meta.title !== item.name) {
    try { return await writeNamedFile(doc(col(uid), item.id), { owner: uid, path: item.folder }, meta.title, row, false, true); }
    catch (e) { console.warn('The new name was not kept', e); }
  }
  await updateDoc(doc(col(uid), item.id), row);
  return item.name;
}

// The file itself, to save on the computer.
// The file behind an item, for a download: its address and a file name.
export async function itemFile(item: ArchiveItem): Promise<{ url: string; name: string } | null> {
  if (item.link || !item.home) return null;
  const { classId, mediaId } = item.home;
  let url = '';
  let ext = 'bin';
  if (item.kind === 'image') {
    const { audioUrl } = await import('./media');
    url = await audioUrl(classId, mediaId);
    ext = /^data:image\/png/.test(url) ? 'png' : 'jpg';
  } else {
    const m = await loadManifest(classId, mediaId);
    if (!m) return null;
    url = await soundUrl(classId, mediaId, m);
    ext = mediaExt(m.type, item.kind === 'video');
  }
  return { url, name: `${safeName(item.name) || 'media'}.${ext}` };
}
// The karaoke script as a plain text transcript, with times where the lines are timed.
export function transcriptOf(item: ArchiveItem): string | null {
  const lines = (item.script ?? []).filter((l) => l.text.trim());
  if (!lines.length) return null;
  const t = (x: number) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  return `${item.name}\n\n` + lines.map((l) => { const body = l.who ? `${l.who}: ${l.text}` : l.text; return l.t === null || l.t === undefined ? body : `[${t(l.t)}] ${body}`; }).join('\n') + '\n';
}
const saveText = (text: string, name: string) => {
  const url = URL.createObjectURL(new Blob([inWords(text)], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
};
export const safeName = (n: string) => n.replace(/[\\/:*?"<>|]+/g, '').trim();
export async function downloadItem(item: ArchiveItem) {
  const f = item.link ? null : await itemFile(item);
  if (!f && !item.link) throw new Error('The file behind this item is missing.');
  const tr = transcriptOf(item);
  if (tr) saveText(tr, `${safeName(item.name) || 'media'} transcript.txt`);
  if (!f) return void window.open(item.link, '_blank', 'noopener');
  const a = document.createElement('a');
  a.href = f.url;
  a.download = f.name;
  a.click();
}
// Several items (or whole folders) as one zip, with the folders inside it. Links go in a text file.
// files: anything else made for the download (documents as Word and PDF, flashcards as Excel…).
export async function downloadZip(items: ArchiveItem[], zipName: string, base = '', onProgress?: (done: number, total: number) => void, extra: { folder: string; name: string; text: string }[] = [], made: { folder: string; name: string; data: Uint8Array }[] = []) {
  const { zipSync, strToU8 } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  const links: string[] = [];
  let done = 0;
  for (const it of items) {
    const rel = base && it.folder.startsWith(base) ? it.folder.slice(base.length).replace(/^\//, '') : base ? '' : it.folder;
    const dir = rel ? rel.split('/').map(safeName).join('/') + '/' : '';
    const tr = transcriptOf(it);
    if (tr) files[`${dir}${safeName(it.name) || 'media'} transcript.txt`] = strToU8(inWords(tr));
    if (it.link) links.push(`${dir}${it.name}: ${it.link}`);
    else {
      const f = await itemFile(it).catch(() => null);
      if (!f) throw new CantDownload(`We couldn’t read “${it.name}”, so we didn’t download anything. Try again, or leave out that file.`);
      if (f) {
        const response = await fetch(f.url);
        if (!response.ok) throw new CantDownload(`We couldn’t read “${it.name}”, so we didn’t download anything. Try again, or leave out that file.`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        let p = dir + f.name;
        for (let k = 2; files[p]; k++) p = dir + f.name.replace(/(\.[a-z0-9]+)$/i, ` (${k})$1`);
        files[p] = bytes;
      }
    }
    onProgress?.(++done, items.length);
  }
  for (const x of extra) {
    const rel = base && x.folder.startsWith(base) ? x.folder.slice(base.length).replace(/^\//, '') : base ? '' : x.folder;
    const dir = rel ? rel.split('/').map(safeName).join('/') + '/' : '';
    let p = `${dir}${safeName(x.name) || 'Task'}.md`;
    for (let k = 2; files[p]; k++) p = `${dir}${safeName(x.name) || 'Task'} (${k}).md`;
    files[p] = strToU8(inWords(x.text));
  }
  for (const x of made) {
    const rel = base && x.folder.startsWith(base) ? x.folder.slice(base.length).replace(/^\//, '') : base ? '' : x.folder;
    const dir = rel ? rel.split('/').map(safeName).join('/') + '/' : '';
    let p = dir + x.name;
    for (let k = 2; files[p]; k++) p = dir + x.name.replace(/(\.[a-z0-9]+)$/i, ` (${k})$1`);
    files[p] = x.data;
  }
  if (!Object.keys(files).length && !links.length) return;
  if (links.length) files['Links.txt'] = strToU8(links.join('\n') + '\n');
  const zip = zipSync(files, { level: 0 });
  const url = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName(zipName) || 'Media'}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
