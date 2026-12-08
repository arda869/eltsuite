import type { ReactNode } from 'react';
import { VideoDialog } from '../video/VideoDialog';
import { AiHeader } from './kit';
import './review-windows.css';

export function AIActionWindow({title,lede,header,children,onClose,onMinimise,minimised,closeDisabled=false}:{title:string;lede?:string;header?:ReactNode;children:ReactNode;onClose:()=>void;onMinimise:()=>void;minimised:boolean;closeDisabled?:boolean}) {
  return <VideoDialog portal minimised={minimised} name={title} onClose={()=>{if(!closeDisabled)onClose();}}><div className="lesson-tool-dialog ai-action-window"><AiHeader title={title} lede={lede} onClose={onClose} onMinimise={onMinimise} closeDisabled={closeDisabled}>{header}</AiHeader><div className="ai-action-body">{children}</div></div></VideoDialog>;
}
