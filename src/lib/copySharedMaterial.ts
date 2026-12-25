import type { JSONContent } from '@tiptap/react';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { carryMedia, remap } from './fullcopy';
import { mergeKey } from './questions';
import { versionsIn } from './taskParts';
import { newSharedDoc, type SharedDoc } from './sharedDocs';
import { copyMediaToArchive, sharePlan, type Share, type SharedTask } from './sharing';
import { copyState } from '../collab/provider';
import { newId } from './tasks';
import { mediaDoc } from './media';
import { unpackActivityPictures } from '../communicative/privatePictures';
import { fileLesson, placePlan } from './lessonPlanStore';

async function ownDocuments(node: JSONContent): Promise<JSONContent> {
  if (node.type === 'collab' && node.attrs?.docKey) {
    const key = newId();
    await copyState(String(node.attrs.docKey),key);
    await copyState(`${node.attrs.docKey}~t`,`${key}~t`);
    return {...node,attrs:{...node.attrs,docKey:key}};
  }
  return node.content ? {...node,content:await Promise.all(node.content.map(ownDocuments))} : node;
}

/** Reuse the existing private destinations, media copying and native answer-key representation. */
export async function copySharedMaterial(share: Share, tasks: SharedTask[], owner: {uid:string;name:string}, _destination: 'files' = 'files'): Promise<string> {
  if (share.kind === 'media') {await copyMediaToArchive(share,owner.uid);return '/archive';}
  if (share.kind === 'doc') {
    if (!share.src.docKey) throw new Error('This document is unavailable.');
    const id = await newSharedDoc(owner,'doc',share.title);
    const made = (await getDoc(doc(db,'sharedDocs',id))).data() as SharedDoc;
    await copyState(share.src.docKey,made.docKey);
    await copyState(`${share.src.docKey}~t`,`${made.docKey}~t`);
    return '/doc/' + id;
  }
  // The pictures of its activities are private again in their new home, not among its other media.
  tasks = await unpackActivityPictures(tasks,'user:' + owner.uid,async id => (await getDoc(mediaDoc('share:' + share.id,id)).catch(() => null))?.data());
  const media = await carryMedia('share:' + share.id,'user:' + owner.uid,tasks.map(task => [task.data,task.key]));
  const prepared = await Promise.all(tasks.map(async task => {
    const data = remap(task.data,media) as SharedTask['data'];
    const key = remap(task.key,media) as SharedTask['key'];
    const content = await ownDocuments(mergeKey(data.content ?? {type:'doc',content:[{type:'paragraph'}]},key));
    return {task,data,content};
  }));
  const id = await newSharedDoc(owner,'lesson',share.title);
  if (share.item?.type) await updateDoc(doc(db,'sharedDocs',id),{ltype:share.item.type});
  const ids: Record<string,string> = Object.fromEntries(tasks.map(task => [task.id,newId()]));
  const linked = versionsIn(prepared.map(({task,data}) => ({id:task.id,data})),ids,'file');
  for (const [i,{task,content}] of prepared.entries()) {
    const rowId = ids[task.id], data = linked[i];
    const allowed = ['hidden','locked','family','variant','variants','dist','kind','title','instructions','instrDoc','layout','colScroll','print','identity','fromHub','interaction'];
    const row = Object.fromEntries(allowed.filter(key => data[key] !== undefined).map(key => [key,data[key]]));
    await setDoc(doc(db,'sharedDocs',id,'tasks',rowId),{...row,order:task.order,content});
    if (task.notes) await setDoc(doc(db,'sharedDocs',id,'taskNotes',rowId),task.notes);
  }
  if (share.kind === 'lesson') await placePlan(await sharePlan(share.id),...fileLesson(id),ids,'colleague');
  return '/doc/' + id;
}
