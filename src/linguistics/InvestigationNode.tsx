import {Node,mergeAttributes} from '@tiptap/core';
import {NodeViewWrapper,ReactNodeViewRenderer,type NodeViewProps} from '@tiptap/react';
import {useState} from 'react';
import {InlineInvestigation} from './InlineInvestigation';
import {api,FAMILIES,type Embed} from './model';
import { deleteWithUndo } from '../editor/deleteWithUndo';
import { registerElement } from '../editor/elementKinds';

// The six language investigation elements (Corpus Explorer, Discourse Analysis, Language
// Awareness, Pragmatics Lab, Learner Development, Research to Classroom) can no longer be added.
// Saved ones still show what they shared, read-only, and can be turned into ordinary text.

const para=(text:string,bold=false)=>({type:'paragraph',content:text?[{type:'text',text,...(bold?{marks:[{type:'bold'}]}:{})}]:[]});

/** The shared investigation as ordinary paragraphs: title, prompt, analysis and examples. */
export function investigationAsText(e:Embed){
  const out:ReturnType<typeof para>[]=[];
  if(e.title)out.push(para(e.title,true));
  if(e.prompt)out.push(para(e.prompt));
  const labels=Object.fromEntries(FAMILIES.find(f=>f.id===e.data.type)?.fields||[]);
  for(const [k,v] of Object.entries(e.data.fields||{}))if(String(v||'').trim())out.push(para(`${labels[k]||k}: ${String(v).trim()}`));
  for(const ev of e.data.evidence||[])if(ev.text?.trim())out.push(para(`“${ev.text.trim()}”${ev.source?.trim()?' — '+ev.source.trim():''}`));
  return out.length?out:[para('')];
}

function View({node,deleteNode,editor,getPos}:NodeViewProps){
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const toText=async()=>{
    setBusy(true);setError('');
    try{
      const e=await api<Embed>('openEmbed',{id:node.attrs.embedId});
      const pos=typeof getPos==='function'?getPos():undefined;
      if(typeof pos!=='number')return;
      editor.chain().focus().insertContentAt({from:pos,to:pos+node.nodeSize},investigationAsText(e)).run();
    }catch{setError('We couldn’t open this investigation just now. Check your connection and try again.');}
    finally{setBusy(false);}
  };
  const editable=editor.isEditable;
  return <NodeViewWrapper contentEditable={false} className="ling-retired">
    {node.attrs.embedId?<InlineInvestigation embedId={node.attrs.embedId} retired/>:<p className="ling-state">This language investigation was never chosen.{editable?' You can remove it.':''}</p>}
    {editable&&<div className="ling-actions">
      {node.attrs.embedId&&<button type="button" className="btn" disabled={busy} onClick={()=>void toText()}>{busy?'One moment…':'Turn into text'}</button>}
      <button type="button" className="btn" onClick={() => deleteWithUndo(deleteNode, editor)}>Delete</button>
    </div>}
    {error&&<p role="alert">{error}</p>}
  </NodeViewWrapper>;
}
export const InvestigationNode=Node.create({name:'investigation',group:'block',atom:true,draggable:true,addAttributes:()=>({id:{default:''},embedId:{default:''},family:{default:''},schemaVersion:{default:1}}),parseHTML:()=>[{tag:'div[data-investigation]'}],renderHTML:({HTMLAttributes})=>['div',mergeAttributes(HTMLAttributes,{'data-investigation':''})],addNodeView:()=>ReactNodeViewRenderer(View)});

registerElement('investigation', { name: 'Language investigation' });
