import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import react from '@vitejs/plugin-react';

// Builds the player that goes inside every downloaded lesson. It is the real lesson page, so it takes what
// it needs from the same files; what a downloaded lesson can never use is left out, because every byte here
// is in every file a teacher downloads.
//
//   · Parts of the app that load when they are asked for (the editor, PDFs, Word, video, AI): only the ones
//     a lesson shows are kept.
//   · The 3D pictures of the games, which have a plain version that shows when they can't be drawn. The file
//     brings the start picture of each game in the lesson (gamePictures in export.ts).
//   · Firebase: the file never uses the network, so nothing can be signed in, read or saved.
const NEEDED=/\/src\/(minigames\/(MiniPlayer|WornWords)|communicative\/FishTable|communicative\/ActivityTyping|communicative\/gridgame\/GridTable|offline\/.*)\.tsx?$/;
const PICTURES_3D=[[/\/src\/minigames\//,'./three/engine'],[/\/src\/communicative\/FishTable/,'./fish3d/open'],[/\/src\/communicative\/gridgame\//,'./three/open']];
// Places where a teacher writes, chooses or prints: a lesson being shown never opens one.
const WRITING=/\/src\/(collab\/(CollabTask|CollabDoc)|editor\/(TaskEditor|SuiteScriptSourceEditor|InsertGallery)|communicative\/(ActivityEditor|CardEditor)|media\/MediaDialog|figures\/MapEditor|pdf\/(Art|PdfFile)|components\/PdfPreview|lib\/worksheet(Html)?)\.tsx?$/;
const LEFT_OUT='\0left-out',FIREBASE='\0no-firebase',WORLDS='\0mini-worlds',EDITORS='\0no-editors';
const leftOut=new Set();
const slim={name:'offline-lesson',enforce:'pre',
  async resolveId(id,from='',how){
    if(/^(firebase|@firebase)\//.test(id))return FIREBASE;
    if(id==='./worlds'&&/\/src\/minigames\//.test(from))return WORLDS;
    if([LEFT_OUT,FIREBASE,WORLDS,EDITORS].includes(id))return id;
    if(!/^\.{1,2}\//.test(id))return null;
    const found=await this.resolve(id,from,{...how,skipSelf:true});
    return found&&WRITING.test(found.id)?EDITORS:found;
  },
  async resolveDynamicImport(id,from){
    if(typeof id!=='string')return null;
    if(PICTURES_3D.some(([where,what])=>where.test(from)&&id===what))return LEFT_OUT;
    const found=await this.resolve(id,from);
    if(!found)return null;
    if(NEEDED.test(found.id.split('?')[0]))return found;
    leftOut.add(`${from.replace(/.*\/src\//,'')} → ${id}`);
    return LEFT_OUT;
  },
  load(id){
    // Nothing by any name: whoever asks for a part of it goes on without, as when it can't be fetched.
    if(id===LEFT_OUT)return 'export default function LeftOut(){return null}';
    if(id===WORLDS)return 'export const WORLDS={};export const pictureOf=(game,look)=>globalThis.__eltGames?.[game+":"+look]||undefined;export const worldOf=()=>undefined;';
    if(id===EDITORS)return {syntheticNamedExports:true,moduleSideEffects:false,code:"const none=()=>null;export default new Proxy({},{get:(_,name)=>typeof name==='string'&&name!=='default'&&name!=='__esModule'?none:undefined});"};
    // Any name can be imported from it. Listening gives back a way to stop, anything asked for is refused, and the
    // rest is an empty thing with nothing in it: the lesson's own parts already cope with being offline.
    if(id===FIREBASE)return {syntheticNamedExports:true,moduleSideEffects:false,code:`
      const refuse=function(){return Promise.reject(new Error('Not in a downloaded lesson.'))};
      const asks=/^(get(Doc|Docs|DocFromServer|DocFromCache|DocsFromServer|DocsFromCache|CountFromServer|DownloadURL|Bytes|Blob|Metadata|IdToken|RedirectResult)|set(Doc|Persistence)?|set(WithPriority)?|update(Doc|Metadata|Profile|Email|Password)?|add(Doc)|delete(Doc|Object|User)|remove|run(Transaction)|transaction|upload\\w*|sign(In|Out)\\w*|send\\w*|link\\w*|reauth\\w*|fetch\\w*|list(All)?|wait\\w*|enable\\w*|disable\\w*|terminate|clear\\w*|get)$/;
      const quiet=function(p){p.catch(function(){});return p};
      const empty=function(){return Object.assign(Object.create(null),{currentUser:null,commit:refuse,set:function(){return this},update:function(){return this},delete:function(){return this},addScope:function(){},setCustomParameters:function(){},toDate:function(){return new Date(0)},toMillis:function(){return 0},key:null})};
      const made={};
      export default new Proxy({},{get(_,name){
        if(typeof name!=='string'||name==='default'||name==='__esModule')return undefined;
        return made[name]||(made[name]=/^on[A-Z]/.test(name)&&name!=='onDisconnect'?function(){return function(){}}
          :name==='httpsCallable'?function(){return function(){return quiet(refuse())}}
          :asks.test(name)?function(){return quiet(refuse())}
          :/^[A-Z]/.test(name)?class{constructor(){Object.assign(this,empty())}static now(){return{toMillis:Date.now,toDate:()=>new Date()}}static fromMillis(n){return{toMillis:()=>n,toDate:()=>new Date(n)}}}
          :function(){return empty()});
      }});`};
    return null;
  }};
export const offlineBuild={configFile:false,publicDir:false,root:fileURLToPath(new URL('..',import.meta.url)),plugins:[slim,react()],define:{'process.env.NODE_ENV':JSON.stringify('production'),__BUILD__:JSON.stringify('offline')},build:{outDir:'public/offline-player',emptyOutDir:true,lib:{entry:'src/offline/player.tsx',name:'ELTOffline',formats:['iife'],fileName:()=>'player.js'},rollupOptions:{output:{inlineDynamicImports:true}},chunkSizeWarningLimit:10000}};
await build(offlineBuild);
if(process.env.OFFLINE_LEFT_OUT)writeFileSync(process.env.OFFLINE_LEFT_OUT,[...leftOut].sort().join('\n'));
