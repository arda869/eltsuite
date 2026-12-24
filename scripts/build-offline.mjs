import {build} from 'vite';
import react from '@vitejs/plugin-react';
// A downloaded lesson plays its minigames in their plain version: the 3D engine and its pictures would add
// far more to every download than they are worth there. The player shows the plain version when it can't load them.
const plainGames={name:'plain-minigames',enforce:'pre',resolveId(id,from){
  if(id==='./fish3d/open'&&/src\/communicative\//.test(from||''))return '\0mini-engine'; // Go fish has its plain table there
  if(!/src\/minigames\//.test(from||''))return null;
  return id==='./three/engine'?'\0mini-engine':id==='./worlds'?'\0mini-worlds':null;
},load(id){return id==='\0mini-engine'?"const no=()=>{throw new Error('Not in a downloaded lesson.');};export const startEngine=no,openTable=no;":id==='\0mini-worlds'?'export const WORLDS={};export const pictureOf=()=>undefined;export const worldOf=()=>undefined;':null;}};
await build({configFile:false,publicDir:false,plugins:[plainGames,react()],define:{'process.env.NODE_ENV':JSON.stringify('production'),__BUILD__:JSON.stringify('offline')},build:{outDir:'public/offline-player',emptyOutDir:true,lib:{entry:'src/offline/player.tsx',name:'ELTOffline',formats:['iife'],fileName:()=> 'player.js'},rollupOptions:{output:{inlineDynamicImports:true}},chunkSizeWarningLimit:10000}});
