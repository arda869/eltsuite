import { atOnce, ifLetIn } from './atOnce';
import { copySoundStems, pieceIds, loadTeacherManifestStrict, setManifestScript } from './archive';
import { addDoc, collection, doc, getDoc, getDocs, orderBy, query, serverTimestamp, setDoc, writeBatch, type DocumentData } from 'firebase/firestore';
import { get, ref, set } from 'firebase/database';
import { db, rtdb } from './firebase';
import { ownDocuments } from './ownDocuments';
import { newId, notesRef, tasksCol } from './tasks';
import type { Ask } from '../beside/ask';
import { copiedDoc } from '../beside/docIn';
import { packActivityPictures, travels, unpackActivityPictures } from '../communicative/privatePictures';
import { forAnyone, partsFor, readTaskParts, versionsIn, writeTaskParts } from './taskParts';
import { mediaCol, mediaDoc, mediaGet } from './media';
import { pagesOf } from '../components/LessonBoard';
import type { Item } from './classes';
import { copyOfItem, withoutExam } from './itemKind';
import { loadPlan, placePlan } from './lessonPlanStore';

// A full copy of a lesson as one JSON file: the lesson settings, every task with its answer key
// and teacher notes, the board pages with their drawings, and any pictures or audio clips the
// lesson uses. It can be imported into any class, even in another account.

export type LessonBundle = {
  format: 'lessonlit-lesson';
  version: 1;
  exportedAt: string;
  item: DocumentData;
  tasks: { id: string; data: DocumentData; key: DocumentData; notes?: DocumentData }[];
  plan?: DocumentData; // the lesson plan
  boards: Record<string, Record<string, unknown>>;
  media: Record<string, DocumentData>; // pictures and short clips: { data, type, size }; sounds: a manifest and its parts
};
export type ClassBundle = { format: 'lessonlit-class'; version: 1; exportedAt: string; name: string; topics: { id: string; title: string }[]; lessons: LessonBundle[] };

const strip = (d: DocumentData) => {
  const out: DocumentData = {};
  for (const [k, v] of Object.entries(d)) if (v !== undefined && !['createdAt', 'updatedAt', 'teachingAt'].includes(k)) out[k] = v;
  return out;
};

// Finds the media ids a piece of JSON refers to: "media:<id>" strings, audioId fields and board image strokes.
export function mediaIds(value: unknown, into: Set<string>) {
  if (typeof value === 'string') {
    if (value.startsWith('media:')) into.add(value.slice(6));
    return;
  }
  if (Array.isArray(value)) return value.forEach((v) => mediaIds(v, into));
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if ((k === 'audioId' || k === 'media') && typeof v === 'string' && v) into.add(v);
      else mediaIds(v, into);
    }
  }
}

// Media a task uses, copied into another class (sounds with all their parts). Gives old id → new id.
export async function carryMedia(fromClass: string, toClass: string, values: unknown[]): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  if (fromClass === toClass) return map;
  const ids = new Set<string>();
  values.forEach((v) => mediaIds(v, ids));
  await atOnce([...ids], async (id) => {
    const m = await ifLetIn(mediaGet(fromClass, id));
    if (!m?.exists()) return;
    const d = (await loadTeacherManifestStrict(fromClass,id)) ?? m.data();
    const r = doc(mediaCol(toClass));
    const into = pieceIds(r.id, d);
    if (d.kind === 'audio' || d.kind === 'pdf') await atOnce(pieceIds(id, d), async (piece, k) => {
      const p = await ifLetIn(getDoc(mediaDoc(fromClass, piece)));
      if (p?.exists()) await setDoc(mediaDoc(toClass, into[k]), p.data());
    }, 4);
    const stems=d.stems?await copySoundStems({classId:fromClass,stems:d.stems},toClass):undefined;
    const {script,from:_from,...publicManifest}=d as typeof d&{from?:string};void _from; // where our server had it from stays behind
    await setDoc(r, {...publicManifest,...(stems?{stems}:{})});
    if(Array.isArray(script))await setManifestScript(toClass,r.id,script);
    map[id] = r.id;
  });
  return map;
}

export function remap(value: unknown, map: Record<string, string>): unknown {
  if (typeof value === 'string') return value.startsWith('media:') && map[value.slice(6)] ? 'media:' + map[value.slice(6)] : value;
  if (Array.isArray(value)) return value.map((v) => remap(v, map));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = (k === 'audioId' || k === 'media') && typeof v === 'string' && map[v] ? map[v] : remap(v, map);
    return out;
  }
  return value;
}

export async function lessonBundle(classId: string, itemId: string): Promise<LessonBundle> {
  const itemSnap = await getDoc(doc(db, 'classes', classId, 'items', itemId));
  if (!itemSnap.exists()) throw new Error('missing');
  const item = strip(itemSnap.data());
  const snap = await getDocs(query(tasksCol(classId, itemId), orderBy('order')));
  const media: LessonBundle['media'] = {};
  const tasks: LessonBundle['tasks'] = await atOnce(snap.docs, async (d) => {
    const [parts, n] = await Promise.all([readTaskParts(classId, itemId, d.id, strip(d.data())), getDoc(notesRef(classId, itemId, d.id))]);
    const { data, key } = await packActivityPictures(parts, classId, (id, picture) => { media[id] = picture; });
    return { id: d.id, data: forAnyone(data), key, ...(n.exists() ? { notes: strip(n.data()) } : {}) };
  }, 6);
  const boards: LessonBundle['boards'] = {};
  const pages = pagesOf({ id: itemId, ...item } as Item);
  item.boardPages = pages; // explicit, so the board ids can be mapped on import
  await atOnce(pages, async (p) => {
    const s = await get(ref(rtdb, `sessions/${classId}/board/${p.id}/strokes`)).catch(() => null);
    const v = s?.val();
    if (v) boards[p.id] = v;
  });
  const ids = new Set<string>();
  mediaIds(tasks, ids);
  mediaIds(boards, ids);
  // A song brings its two tracks, which are read after it.
  const more: string[] = [];
  const bring = async (id: string) => {
    if (travels(id)) return;
    const m = await getDoc(doc(db, 'classes', classId, 'media', id)).catch(() => null);
    if (!m?.exists()) return;
    const d = (await loadTeacherManifestStrict(classId,id)) ?? m.data();
    if (d.stems) more.push(d.stems.vocals, d.stems.instrumental);
    if (d.kind === 'audio' || d.kind === 'link') {
      media[id] = strip(d);
      await atOnce(pieceIds(id, d), async (piece) => {
        const p = await getDoc(doc(db, 'classes', classId, 'media', piece)).catch(() => null);
        if (p?.exists()) media[piece] = p.data();
      }, 4);
    } else media[id] = { data: m.data()?.data, type: m.data()?.type, size: d.size };
  };
  await atOnce([...ids], bring, 6);
  await atOnce(more.filter((id, i) => !ids.has(id) && more.indexOf(id) === i), bring, 6);
  const plan = await loadPlan(classId, itemId);
  return { format: 'lessonlit-lesson', version: 1, exportedAt: new Date().toISOString(), item, tasks, ...(plan ? { plan: strip(plan) } : {}), boards, media };
}

export async function classBundle(classId: string, name: string): Promise<ClassBundle> {
  const [items, topics] = await Promise.all([getDocs(collection(db, 'classes', classId, 'items')), getDocs(collection(db, 'classes', classId, 'topics')).catch(() => null)]);
  const lessons = await atOnce(items.docs.filter((d) => !['file', 'folder'].includes(d.data().tool)).sort((a, b) => (a.data().order ?? 0) - (b.data().order ?? 0)), (it) => lessonBundle(classId, it.id), 2);
  return { format: 'lessonlit-class', version: 1, exportedAt: new Date().toISOString(), name, topics: (topics?.docs ?? []).map((t) => ({ id: t.id, title: t.data().name ?? '' })), lessons };
}

export function parseBundle(text: string): LessonBundle | ClassBundle {
  const j = JSON.parse(text);
  if (j?.format === 'lessonlit-lesson' && Array.isArray(j.tasks)) return j as LessonBundle;
  if (j?.format === 'lessonlit-class' && Array.isArray(j.lessons)) return j as ClassBundle;
  throw new Error('This isn’t an ELT Suite copy file.');
}

// Imports a lesson bundle into a class as a new hidden lesson. Media and board drawings come with it.
export async function importBundle(classId: string, b: LessonBundle, opts: { topicId?: string | null; title?: string } = {}) {
  const items = await getDocs(collection(db, 'classes', classId, 'items'));
  const order = items.docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  // media first, so ids can be rewritten
  const mediaMap: Record<string, string> = {};
  const all = b.media ?? {};
  await atOnce(Object.entries(all), async ([id, m]) => {
    if (travels(id)) return; // an activity's picture, put back with its activity
    if (/_p\d+$/.test(id) && all[id.replace(/_p\d+$/, '')]) return; // a part of a sound, copied with it
    if (m.kind === 'audio' || m.kind === 'link') {
      const r = doc(collection(db, 'classes', classId, 'media'));
      const into = pieceIds(r.id, m);
      await atOnce(pieceIds(id, m), async (piece, k) => { if (all[piece]) await setDoc(doc(db, 'classes', classId, 'media', into[k]), all[piece]); }, 4);
      const {script,...publicManifest}=m;
      await setDoc(r, publicManifest);
      if(Array.isArray(script))await setManifestScript(classId,r.id,script);
      mediaMap[id] = r.id;
      return;
    }
    const r = await addDoc(collection(db, 'classes', classId, 'media'), { ...m, createdAt: serverTimestamp() });
    mediaMap[id] = r.id;
  }, 4);
  for(const [old,m] of Object.entries(all))if(m.stems&&mediaMap[old]){
    const vocals=mediaMap[m.stems.vocals],instrumental=mediaMap[m.stems.instrumental];
    if(!vocals||!instrumental)throw Error('The song’s separate tracks are missing from this lesson file.');
    await setDoc(doc(db,'classes',classId,'media',mediaMap[old]),{stems:{...m.stems,vocals,instrumental}},{merge:true});
  }
  const itemRef = doc(collection(db, 'classes', classId, 'items'));
  const pages = (b.item.boardPages as { id: string; title?: string }[] | undefined) ?? [];
  const boardMap: Record<string, string> = {};
  const newPages = pages.map((p) => {
    const id = 'p-' + itemRef.id + '-' + Math.random().toString(36).slice(2, 7);
    boardMap[p.id] = id;
    return { ...p, id };
  });
  const taskMap: Record<string, string> = {};
  const taskRefs = b.tasks.map((t) => {
    const r = doc(tasksCol(classId, itemRef.id));
    taskMap[t.id] = r.id;
    return r;
  });
  const contents = await ownDocuments(b.tasks.map((t) => t.data.content));
  const b0 = writeBatch(db);
  b0.set(itemRef, {
    ...copyOfItem(remap(b.item, mediaMap) as DocumentData),
    ...copiedDoc(b.item, contents[0]),
    ...(b.item.ask ? { ask: { ...(b.item.ask as Ask), id: newId(), closed: false } } : {}),
    title: opts.title ?? b.item.title ?? 'Imported lesson',
    topicId: opts.topicId ?? null,
    order,
    hidden: true,
    boardPages: newPages.map((p) => (p.title ? { id: p.id, title: p.title } : { id: p.id })),
    createdAt: serverTimestamp(),
  });
  await b0.commit();
  const linked = versionsIn(b.tasks.map((t, i) => ({ id: t.id, data: forAnyone(t.data.content ? { ...t.data, content: contents[i] } : t.data) })), taskMap, 'another class');
  await atOnce(b.tasks, async (t, i) => {
    const parts = await partsFor(classId, await unpackActivityPictures({ data: withoutExam(remap(linked[i], mediaMap) as DocumentData), key: remap(t.key, mediaMap) as DocumentData }, classId, (id) => all[id]));
    const data = parts.data;
    // References from other tasks find this one by its anchor, which stays the same in the copy.
    if (!data.anchor) data.anchor = t.id;
    const batch = writeBatch(db);
    writeTaskParts(batch, classId, itemRef.id, taskRefs[i].id, { data: { ...data, createdAt: serverTimestamp() }, key: parts.key }, t.notes ? { ...t.notes, updatedAt: serverTimestamp() } : undefined);
    await batch.commit();
  }, 6);
  // A document beside the lessons: this class may open it now too, as it was.
  if (b.item.tool === 'doc') await (await import('../beside/copies')).copiedToo(b.item as DocumentData, ['', ''], [classId, itemRef.id], contents[0]);
  await placePlan(b.plan, classId, itemRef.id, taskMap, 'other');
  await atOnce(Object.entries(b.boards ?? {}), async ([oldId, strokes]) => {
    const newId = boardMap[oldId];
    if (!newId) return;
    await set(ref(rtdb, `sessions/${classId}/board/${newId}/strokes`), remap(strokes, mediaMap)).catch(() => {});
  });
  return itemRef.id;
}

export function downloadJson(name: string, value: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name.replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.lessonlit.json';
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}
