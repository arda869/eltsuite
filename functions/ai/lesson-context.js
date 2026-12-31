// The lesson a teacher chose, read for the AI jobs that adapt material to it.
import { shownContent } from './import-question-core.js';
import { profileOf } from '../messaging/class-rules.js';
import { teachesNow } from '../learning/cover-rules.js';
const text=(v,n=1200)=>typeof v==='string'?v.slice(0,n):'';
export function teachingExcerpt(node,limit=7000) {
 const parts=[];let remaining=limit;
 const add=v=>{if(typeof v==='string'&&remaining>0){const s=v.slice(0,remaining);parts.push(s);remaining-=s.length;}};
 const visit=n=>{if(!n||remaining<=0)return;if(n.text)add(n.text);if(n.type==='gap')add('[gap]');if(n.attrs){for(const key of ['prompt','title','instructions','text','input','alt'])add(n.attrs[key]);if(Array.isArray(n.attrs.options))add(n.attrs.options.filter(x=>typeof x==='string').join(' / '));if(n.type==='tt')add(JSON.stringify(n.attrs.data??{}));}for(const c of n.content??[])visit(c);if(n.type==='paragraph')add('\n');};
 visit(node);return parts.join(' ');
}
// Keep image evidence separate from the prose excerpt. The context budget may
// shorten long dialogue text before a later picture in the same activity.
export function pictureEvidence(node) {
 const pictures=[];
 const visit=n=>{if(!n||pictures.length>=8)return;if(n.type==='picture'||n.type==='image'){
  const labels=Array.isArray(n.attrs?.tags)?n.attrs.tags.map(tag=>text(tag?.text,100).trim()).filter(Boolean).slice(0,8):[];
  pictures.push({description:text(n.attrs?.alt||n.attrs?.description,200)||'Picture present; no written description available.',...(labels.length?{labels}:{})});
 }for(const child of n.content??[])visit(child);};
 visit(node);return pictures;
}
export async function loadLessonSource(db,uid,source) {
 const {HttpsError}=await import('firebase-functions/v2/https');
 const cls=db.doc('classes/'+source.classId), c=await cls.get();
 if(!c.exists||!teachesNow({teacherId:c.get('teacherId'),coTeachers:c.get('coTeachers'),coverTeachers:c.get('coverTeachers')},uid))throw new HttpsError('permission-denied','You no longer teach this class. Open a lesson you can access.');
 const item=cls.collection('items').doc(source.itemId),i=await item.get();
 if(!i.exists)throw new HttpsError('not-found','We couldn’t find this lesson. It may have been deleted.');
 const snaps=source.taskId?[await item.collection('tasks').doc(source.taskId).get()]:(await item.collection('tasks').orderBy('order').limit(12).get()).docs;
 if(source.taskId&&!snaps[0].exists)throw new HttpsError('not-found','We couldn’t find this activity. It may have been deleted.');
 const tasks=[];for(const s of snaps){if(s.get('kind')==='section'||(!source.taskId&&s.get('family')&&s.get('family')!==s.id))continue;const body=s.get('restricted')?(await s.ref.collection('private').doc('body').get()).get('content'):s.get('content');tasks.push({title:text(s.get('title'),160),instructions:text(s.get('instructions')),material:teachingExcerpt(shownContent(body),source.taskId?7000:900),pictures:pictureEvidence(body)});}
 const title=text(i.get('title'),160),url='/class/'+source.classId+'/lesson/'+source.itemId+(source.taskId?'?task='+source.taskId:'');
 const context={title,kind:c.get('kind')??'language',level:c.get('level')??'',profile:c.get('kind')==='training'?c.get('trainingProfile')??{}:profileOf(c)??{},tasks,scope:source.taskId?'Selected activity only':'Up to twelve activity excerpts; the full course has not been read'};
 const sources=[{title:(source.taskId?tasks[0]?.title:title)||'Selected lesson',url}];
 return {context,sources};
}
