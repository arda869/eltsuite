import { partnerOf } from '../../functions/speaking/partners.js';
import { mergeAttributes, Node, type Editor } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newFeedback } from '../../functions/ai/feedback-choice.js';
import { newId } from '../lib/tasks';
import { registerElement } from './elementKinds';
import { SpeakingSettings, useSpeakingStart } from './SpeakingEditor';
import { withRest } from './AtRest';

function SpeakingView({ node, updateAttributes }: NodeViewProps) {
  return <NodeViewWrapper className="block-node speaking-node" contentEditable={false}><div className="el-panel"><SpeakingSettings attrs={node.attrs} update={updateAttributes} /></div></NodeViewWrapper>;
}
const Resting = withRest(SpeakingView, 'AI conversation', { ownPanel: true });
function SpeakingItem(p: NodeViewProps) { useSpeakingStart(p); return <Resting {...p} />; }
export const SpeakingBlock=Node.create({name:'speakingPractice',group:'block',atom:true,draggable:true,
  addAttributes:()=>({id:{default:''},contextSeeded:{default:false},contextApplied:{default:false},feedback:{default:null},feedbackMode:{default:'task'},focusOptions:{default:['Asking for clarification','Using the target vocabulary']},lessonId:{default:''},title:{default:'Make a plan together'},scenario:{default:'You and a friend are planning an afternoon out. Agree on where to go, when to meet, and what to bring.'},focus:{default:'Ask for clarification and check that you have understood your partner.'},learnerRole:{default:'A friend making plans'},partnerRole:{default:'A friend with a few different ideas'},level:{default:'B1'},seconds:{default:120},bubbles:{default:false},partner:{default:''}}),
  parseHTML:()=>[{tag:'div[data-speaking-practice]'}],renderHTML:({HTMLAttributes})=>['div',mergeAttributes(HTMLAttributes,{'data-speaking-practice':''})],addNodeView:()=>ReactNodeViewRenderer(SpeakingItem),
});
export const newSpeaking=(editor?:Editor)=>{
  // Take surrounding learner material, never private keys or teacher notes.
  const text=editor?.state.doc.textBetween(0,editor.state.doc.content.size,'\n','').trim().slice(0,1400)||'';
  // Who it is stays the same in every copy, which has an id of its own.
  const id=newId();
  return {type:'speakingPractice',attrs:{id,partner:partnerOf({id}),contextSeeded:true,feedback:newFeedback(),feedbackMode:'task',title:'AI conversation',scenario:text,focus:'Achieve the communicative goal in the activity. Respond to your partner and clarify meaning when needed.',learnerRole:'The learner taking part in this activity',partnerRole:'The other person in this activity'}};
};

// It shows as learners see it; its settings hold everything else.
registerElement('speakingPractice', { name: 'AI conversation', Panel: ({ node, update }) => <SpeakingSettings attrs={node.attrs} update={update} /> });
