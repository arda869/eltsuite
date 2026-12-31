import { newInteraction } from './interactionChoice';
import type { JSONContent } from '@tiptap/react';
import { doc, getDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { atOnce, named, steps } from './atOnce';
import { db } from './firebase';
import { carryMedia, remap } from './fullcopy';
import { mergeKey } from './questions';
import { versionsIn } from './taskParts';
import { newSharedDoc, removeSharedDoc, type SharedDoc } from './sharedDocs';
import { copyMediaToArchive, sharePlan, type Share, type SharedTask } from './sharing';
import { copyState } from '../collab/provider';
import { newId } from './tasks';
import { mediaDoc } from './media';
import { unpackActivityPictures } from '../communicative/privatePictures';
import { fileLesson, placePlan } from './lessonPlanStore';

async function ownDocuments(node: JSONContent): Promise<JSONContent> {
  if (node.type === 'collab' && node.attrs?.docKey) {
    const key = newId();
    await Promise.all([copyState(String(node.attrs.docKey),key),copyState(`${node.attrs.docKey}~t`,`${key}~t`)]);
    return {...node,attrs:{...node.attrs,docKey:key}};
  }
  return node.content ? {...node,content:await Promise.all(node.content.map(ownDocuments))} : node;
}

/** Whatever goes wrong while a new file is filled, the file goes: never one that seems whole and isn't. */
const orNoFile = async (id: string, fill: () => Promise<unknown>) => { try { await fill(); } catch (e) { await removeSharedDoc(id).catch(x => console.error(x)); throw e; } };
/** Reuse the existing private destinations, media copying and native answer-key representation. Gives the copy's address. */
export async function copySharedMaterial(share: Share, tasks: SharedTask[], owner: {uid:string;name:string}, at?: (part: number) => void): Promise<string> {
  if (share.kind === 'media') {await copyMediaToArchive(share,owner.uid);return '/archive';}
  if (share.kind === 'doc') {
    if (!share.src.docKey) throw new Error('We couldn’t open this document.');
    const id = await newSharedDoc(owner,'doc',share.title);
    const from = share.src.docKey;
    await orNoFile(id,async () => {
      const made = (await getDoc(doc(db,'sharedDocs',id))).data() as SharedDoc;
      await Promise.all([copyState(from,made.docKey),copyState(`${from}~t`,`${made.docKey}~t`)]);
    });
    return '/doc/' + id;
  }
  // The pictures of its activities are private again in their new home, not among its other media.
  tasks = await unpackActivityPictures(tasks,'user:' + owner.uid,async id => (await getDoc(mediaDoc('share:' + share.id,id)).catch(() => null))?.data());
  const media = await carryMedia('share:' + share.id,'user:' + owner.uid,tasks.map(task => [task.data,task.key]));
  const step = steps(tasks.length * 2 + 1,at);
  const prepared = await atOnce(tasks,async task => {
    const data = remap(task.data,media) as SharedTask['data'];
    const key = remap(task.key,media) as SharedTask['key'];
    const content = await ownDocuments(mergeKey(data.content ?? {type:'doc',content:[{type:'paragraph'}]},key));
    return step({task,data,content});
  });
  const id = await newSharedDoc(owner,'lesson',share.title);
  const ids: Record<string,string> = Object.fromEntries(tasks.map(task => [task.id,newId()]));
  const linked = versionsIn(prepared.map(({task,data}) => ({id:task.id,data})),ids,'file');
  await orNoFile(id,async () => {
  if (share.item?.type) await updateDoc(doc(db,'sharedDocs',id),{ltype:share.item.type});
  await atOnce(prepared,async ({task,content},i) => {
    const rowId = ids[task.id], data = linked[i];
    const allowed = ['hidden','locked','family','variant','variants','dist','kind','title','instructions','instrDoc','layout','colScroll','print','identity','fromHub'];
    const row = Object.fromEntries(allowed.filter(key => data[key] !== undefined).map(key => [key,data[key]]));
    const b = writeBatch(db);
    b.set(doc(db,'sharedDocs',id,'tasks',rowId),{...row,...newInteraction({...data,id:rowId,content}),order:task.order,content});
    if (task.notes) b.set(doc(db,'sharedDocs',id,'taskNotes',rowId),task.notes);
    step(await named(data.title,b.commit()));
  });
  if (share.kind === 'lesson') await placePlan(await sharePlan(share.id),...fileLesson(id),ids,'colleague');
  });
  return '/doc/' + id;
}
