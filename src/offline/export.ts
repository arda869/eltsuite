import {isActivityPicture,resolveActivityPicture} from '../communicative/privatePictures';
import {collection,doc,getDoc,getDocs,orderBy,query} from 'firebase/firestore';
import {auth,db} from '../lib/firebase';
import {TEXT_SCALE,type TextSize} from '../lib/auth';
import {gatherLesson} from '../lib/transfer';
import {audioUrl} from '../lib/media';
import {loadManifest,loadTeacherManifestStrict,soundUrl} from '../lib/archive';
import type {SharedDoc} from '../lib/sharedDocs';
import type {ClassLesson} from '../lib/classFiles';
import type {JSONContent} from '@tiptap/react';
import type {ExportTask} from '../lib/textformat';
import {offlineHtml} from './html';
import readingCss from '../editor/reading-styles.css?raw';
import {lessonStyleOf,lessonFonts} from '../lib/lessonStyle';
import {offlineLearnerScript,offlineMediaModes} from './scriptPolicy';

const dataUrl=(blob:Blob)=>new Promise<string>((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Could not package media.'));r.readAsDataURL(blob);});
export async function makeOfflineFile(source:{doc?:SharedDoc;lesson?:ClassLesson}){
 const warnings=new Set<string>(),cache=new Map<string,Promise<string>>();let total=0;
 let mediaModes=new Map<string,string>();
 async function embed(url:string,space:string):Promise<string>{
  if(!url)return '';if(url.startsWith('data:'))return url;
  const k=space+'|'+url;if(cache.has(k))return cache.get(k)!;
  const promise=(async()=>{const resolved=isActivityPicture(url)?await resolveActivityPicture(space,url):url.startsWith('media:')?await audioUrl(space,url.slice(6)):url;
   const response=await fetch(resolved,{signal:AbortSignal.timeout(60000)});if(!response.ok)throw Error('A media file could not be downloaded. Check its access and try again.');
   const blob=await response.blob();total+=blob.size;if(total>200*1024*1024)throw Error('This download has more than 200 MB of media. Split the lesson into smaller lessons first.');return dataUrl(blob);})();cache.set(k,promise);return promise;
 }
 const online=new Set(['collab','upload','speakingPractice','investigation','survey','bankLink','pdfBlock','board','drawBoard']);
 async function node(n:JSONContent,space:string):Promise<JSONContent>{
  if(online.has(n.type||'')){const warning=`${n.type}: open the original lesson online to use this activity.`;warnings.add(warning);return {type:'paragraph',content:[{type:'text',text:warning}]};}
  const out={...n,attrs:n.attrs?{...n.attrs}:undefined};const a=out.attrs;
  if(n.type==='classroomGame'){warnings.add('Games are played online.');return {type:'paragraph',content:[{type:'text',text:'A game: open the lesson online to play it.'}]};}
  if(['media','inlineMedia'].includes(n.type||'')&&a?.media){const mediaSpace=String(a.space||space);const id=String(a.media);const m=await loadManifest(mediaSpace,id);if(!m)throw Error('A recording could not be loaded.');if(m.kind==='link'&&/youtu(?:be|\.be)|vimeo/i.test(m.url||'')){const warning=`${m.title||'Video'} requires internet (${m.url}).`;warnings.add(warning);return {type:'paragraph',content:[{type:'text',text:warning}]};}const mode=mediaModes.get(`${mediaSpace}/${id}`)||'none';if(mode==='after')warnings.add('After listening scripts are available in the online lesson. The offline recording still plays.');const script=offlineLearnerScript(mode,mode==='karaoke'||mode==='button'?(await loadTeacherManifestStrict(mediaSpace,id))?.script||[]:[]);return {type:'offlineMedia',attrs:{src:await embed(m.kind==='link'?m.url||'':await soundUrl(mediaSpace,id,m),mediaSpace),video:!!m.video,title:m.title||a.title||'Recording',script,scriptMode:mode==='after'?'none':mode,inline:n.type==='inlineMedia',mute:a.mute||[],...(m.pauses?.length?{pauses:m.pauses}:{})}};}
  // Also resolve image URLs nested inside question packs, diagrams and storyboards.
  async function assets(value:any,key=''):Promise<any>{if(typeof value==='string'&&['src','image','url'].includes(key)&&/^(https?:|blob:|media:|private-activity:|activity-picture:|comparison-picture:)/.test(value))return embed(value,space);if(Array.isArray(value))return Promise.all(value.map(v=>assets(v,key)));if(value&&typeof value==='object'){const entries=await Promise.all(Object.entries(value).map(async([k,v])=>[k,await assets(v,k)]));return Object.fromEntries(entries);}return value;}
  // A flashcard set keeps its pictures and recordings by field, some as web addresses. One that can't be
  // fetched is left out, so the rest of the lesson still downloads.
  if(n.type==='flashDeck'&&a?.deck?.cards)a.deck={...a.deck,cards:await Promise.all(a.deck.cards.map(async(c:any)=>({...c,f:Object.fromEntries(await Promise.all(Object.entries(c.f||{}).map(async([k,v])=>{
   if(typeof v!=='string'||!/^(https?:|media:)\S+$/.test(v)||!['image','audio'].includes(a.deck.cfg?.fields?.find((x:any)=>x.id===k)?.type))return [k,v];
   try{const data=await embed(v,space);if(!/^data:(image|audio|video)\//.test(data))throw Error('Not a picture or a recording.');return [k,data];}catch{warnings.add('Some flashcard pictures or recordings could not be downloaded.');return [k,null];}
  })))})))};
  if(a)out.attrs=await assets(a);
  if(n.content)out.content=await Promise.all(n.content.map(c=>node(c,space)));
  return out;
 }
 let title='',payload:any,appearance:Record<string,unknown>={};
 if(source.doc?.kind==='game')throw Error('Games are played online, so they can’t be downloaded.');
 {
  let tasks:ExportTask[],space:string;
  if(source.lesson){const result=await gatherLesson(source.lesson.classId,source.lesson.itemId);title=result.title;tasks=result.tasks;space=source.lesson.classId;const cls=(await getDoc(doc(db,'classes',space))).data();appearance={lessonStyle:lessonStyleOf(cls),themeColor:cls?.themeColor};}
  else if(source.doc?.kind==='lesson'){title=source.doc.title;space='doc:'+source.doc.id;tasks=(await getDocs(query(collection(db,'sharedDocs',source.doc.id,'tasks'),orderBy('order')))).docs.map(d=>d.data() as ExportTask);}
  else throw Error('Choose one lesson.');
  const visibleTasks=tasks.filter(t=>!t.hidden);
  mediaModes=offlineMediaModes(visibleTasks,space);
  payload={tasks:await Promise.all(visibleTasks.map(async t=>({title:t.title,kind:t.kind,instructions:t.instructions||'',layout:t.layout,content:await node(t.content||{type:'doc'},space),...(t.instrDoc?{instrDoc:await node(t.instrDoc,space)}:{})})))};
 }
 if(auth.currentUser){const profile=(await getDoc(doc(db,'users',auth.currentUser.uid))).data();appearance={...appearance,textScale:TEXT_SCALE[(profile?.textSize||'M') as TextSize]||1,reading:profile?.reading||{}};}
 const [js,css]=await Promise.all(['player.js','style.css'].map(async file=>{const r=await fetch('/offline-player/'+file);if(!r.ok)throw Error('The offline player is not available yet. Please refresh and try again.');const text=await r.text();if(text.trimStart().startsWith('<!'))throw Error('The offline player is not available in this build.');return text;}));
 // Embed fonts as well as media: downloaded files cannot rely on the website.
 const baseFonts=lessonFonts()+"\n@font-face{font-family:Karla;src:url('/fonts/Karla.ttf');font-weight:100 900;font-display:block}@font-face{font-family:Fraunces;src:url('/fonts/Fraunces.ttf');font-weight:100 900;font-display:block}";
 // The reading texts' headline fonts, only for a lesson that has one of them.
 const fontCss=baseFonts+(/"textBoxPart"|"style":"(?:feature|cutting|review|postcard)"/.test(JSON.stringify(payload))?'\n'+(readingCss.match(/@font-face\s*\{[^}]*\}/g)??[]).join('\n'):'');
 let embeddedFonts=fontCss;
 for(const match of [...fontCss.matchAll(/url\('([^']+)'\)/g)]) embeddedFonts=embeddedFonts.replace(match[0],"url('"+await embed(match[1],'')+"')");
 const html=offlineHtml(title,{title,...payload,...appearance,displayTheme:document.documentElement.dataset.theme==='dark'?'dark':'light',warnings:[...warnings]},js,css.replace(/@font-face\s*\{[^}]*\}/g,'')+'\n'+embeddedFonts);
 return {name:title.replace(/[\\/:*?"<>|]/g,' ').slice(0,100)+'.html',html,warnings:[...warnings]};
}
export function saveOfflineFile(file:{name:string;html:string}){const url=URL.createObjectURL(new Blob([file.html],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
