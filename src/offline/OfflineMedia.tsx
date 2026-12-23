import {createContext,useContext,useId,useMemo} from 'react';
import {MediaPlayer,type ScriptMode} from '../media/Player';
import type {Manifest,PausePoint,ScriptLine} from '../lib/archive';
export const OfflineTaskActive = createContext(true);
// Use the presenting player and karaoke renderer with an embedded, local manifest.
export function OfflineMedia({src,video,title,script=[],scriptMode='karaoke',inline=false,mute=[],pauses}:{pauses?:PausePoint[];src:string;video?:boolean;title?:string;script?:ScriptLine[];scriptMode?:ScriptMode;inline?:boolean;mute?:string[]}){
 const id=useId(),active=useContext(OfflineTaskActive);
 const manifest=useMemo<Manifest>(()=>({kind:'link',url:src,size:0,video,title,script,pauses}),[src,video,title,script,pauses]);
 return <MediaPlayer classId="" mediaId={id} manifest={manifest} title={title} scriptMode={scriptMode} teaching active={active} inline={inline} mute={mute} pauses={{}}/>;
}
