import type { ReactNode } from 'react';
import { AiMark } from '../components/AiMark';
import { AssistWindow } from '../components/Window';
import './review-windows.css';

/** An AI window on the shared layout (board 08): what to change on the left, the draft on the
 * right, the cost and the main buttons in the footer. Nothing changes until the teacher applies. */
export function AIActionWindow({title,lede,header,ask,see,seeLabel,note,actions,onClose,onMinimise,minimised,closeDisabled=false,kicker='With AI',className=''}:{title:string;lede?:string;header?:ReactNode;ask:ReactNode;see:ReactNode;seeLabel?:ReactNode;note?:ReactNode;actions?:ReactNode;onClose:()=>void;onMinimise:()=>void;minimised:boolean;closeDisabled?:boolean;kicker?:string;className?:string}) {
  return <AssistWindow kicker={<span className="ai-action-kicker"><AiMark size={14}/>{kicker}</span>} title={title} label={title} sub={lede} onClose={onClose} closeDisabled={closeDisabled} onMinimise={onMinimise} minimised={minimised} outsideCloses={false}
    className={'lesson-tool-dialog ai-action-window '+className} ask={<>{header}{ask}</>} see={see} seeLabel={seeLabel} note={note} actions={actions}/>;
}
