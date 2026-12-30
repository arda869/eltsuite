import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MediaPlayer,type ScriptMode} from '../src/media/Player';
import '../src/styles.css';
import {doc,setDoc} from './mock/firestore';
// The first line is said for most of the recording, so a slow computer still sees it.
const lines=[{t:0,e:2.9,who:'A',text:'Could you help me?'},{t:3,e:3.8,who:'B',text:'Of course.'}];
const bytes=new Uint8Array(192044),view=new DataView(bytes.buffer);const str=(at:number,s:string)=>[...s].forEach((c,i)=>bytes[at+i]=c.charCodeAt(0));str(0,'RIFF');view.setUint32(4,192036,true);str(8,'WAVEfmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,192000,true);
const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
await setDoc(doc({},'classes','script-fixture','media','spoken'),{kind:'link',url,duration:4,size:0,title:'Two speakers',public:true});
await setDoc(doc({},'classes','script-fixture','media','empty'),{kind:'link',url,duration:4,size:0,title:'No transcript',public:true});
await setDoc(doc({},'classes','script-fixture','mediaScripts','spoken'),{script:lines,aiGenerated:false});
await setDoc(doc({},'classes','script-fixture','mediaScripts','empty'),{script:[],aiGenerated:false});
function Fixture(){const [inline,setInline]=useState(false),[role,setRole]=useState('teaching'),[mode,setMode]=useState<ScriptMode>('button'),[media,setMedia]=useState('spoken');return <main style={{padding:30,maxWidth:900}}><h1>Actual audio player · synthetic recording</h1><label>Player layout<select aria-label="Player layout" value={String(inline)} onChange={e=>setInline(e.target.value==='true')}><option value="false">Block</option><option value="true">Inline</option></select></label><label>View<select aria-label="View" value={role} onChange={e=>setRole(e.target.value)}><option>teaching</option><option>editing</option><option>learner</option></select></label><label>Script setting<select aria-label="Script setting" value={mode} onChange={e=>setMode(e.target.value as ScriptMode)}>{['button','karaoke','after','none'].map(m=><option key={m}>{m}</option>)}</select></label><label>Recording<select aria-label="Recording" value={media} onChange={e=>setMedia(e.target.value)}><option value="spoken">With transcript</option><option value="empty">No transcript</option></select></label><MediaPlayer classId="script-fixture" mediaId={media} itemId="fixture-item" taskId="fixture-task" inline={inline} scriptMode={mode} teacher={role==='editing'} teaching={role==='teaching'}/></main>}
createRoot(document.getElementById('root')!).render(<Fixture/>);
