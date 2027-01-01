import { useEffect, useRef, useState } from 'react';
import { onPhone } from '../lib/useMedia';
import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';

type Region = {x:number;y:number;w:number;h:number};
const full: Region = {x:0,y:0,w:1,h:1};
const clamp = (value:number) => Math.max(0,Math.min(1,value));

/** Crop locally before any source is sent for rebuilding. Percentage fields also work by keyboard. */
export function SourceRegionPicker({images,onUse,disabled=false}:{images:string[];onUse:(image:string,page:number)=>void;disabled?:boolean}) {
  const [page,setPage] = useState(0), [region,setRegion] = useState<Region>(full), [error,setError] = useState('');
  const image = useRef<HTMLImageElement>(null), start = useRef<{x:number;y:number}|null>(null);
  useEffect(() => {setPage(0);setRegion(full);setError('');},[images]);
  const point = (event:React.PointerEvent) => {const rect=image.current!.getBoundingClientRect();return {x:clamp((event.clientX-rect.left)/rect.width),y:clamp((event.clientY-rect.top)/rect.height)};};
  const crop = async () => {
    const source=image.current;if(!source)return;
    // Pressed while the picture is still coming in: it is waited for, so the press always does something.
    try {if(!source.complete||!source.naturalWidth)await source.decode();if(image.current!==source)return;const canvas=document.createElement('canvas');const x=Math.round(region.x*source.naturalWidth),y=Math.round(region.y*source.naturalHeight);canvas.width=Math.max(1,Math.min(source.naturalWidth-x,Math.round(region.w*source.naturalWidth)));canvas.height=Math.max(1,Math.min(source.naturalHeight-y,Math.round(region.h*source.naturalHeight)));canvas.getContext('2d')!.drawImage(source,x,y,canvas.width,canvas.height,0,0,canvas.width,canvas.height);onUse(canvas.toDataURL('image/jpeg',.94),page);setError('');}catch {setError('We couldn’t select that part. Try the whole page instead.');}
  };
  return <section className="mi-region" aria-label="Select the part you need"><div className="mi-region-bar"><strong>Select the part you need</strong>{images.length>1&&<NSelect aria-label="Source page" value={page} onChange={event=>{setPage(Number(event.target.value));setRegion(full);}}>{images.map((_,index)=><option key={index} value={index}>Page {index+1}</option>)}</NSelect>}</div><p className="hint">{onPhone()?'Draw a box round the task with your finger. Only that part is used.':'Drag over a task on the page. Only the part you select is used.'}</p><div className="mi-region-image" onPointerDown={event=>{if(disabled||!image.current)return;event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);start.current=point(event);setRegion({...start.current,w:0,h:0});}} onPointerMove={event=>{if(!start.current)return;const end=point(event);setRegion({x:Math.min(start.current.x,end.x),y:Math.min(start.current.y,end.y),w:Math.abs(end.x-start.current.x),h:Math.abs(end.y-start.current.y)});}} onPointerUp={()=>{start.current=null;}} onPointerCancel={()=>{start.current=null;}}><img ref={image} src={images[page]} alt={`Source page ${page+1}. Drag to select a task.`} draggable={false}/><span className="mi-region-selection" aria-hidden="true" style={{left:`${region.x*100}%`,top:`${region.y*100}%`,width:`${region.w*100}%`,height:`${region.h*100}%`}}/></div><details className="mi-region-edges"><summary className="has-chevron"><Chevron side />Choose the part without dragging</summary><div className="mi-region-fields">{(['x','y','w','h'] as const).map(key=><label key={key}>{({x:'Starts from the left',y:'Starts from the top',w:'How wide',h:'How tall'})[key]} (%)<input type="number" min={key==='w'||key==='h'?1:0} max={100} value={Math.round(region[key]*100)} disabled={disabled} onChange={event=>setRegion(current=>{const next={...current,[key]:clamp(Number(event.target.value)/100)};next.w=Math.min(next.w,1-next.x);next.h=Math.min(next.h,1-next.y);return next;})}/></label>)}</div></details><div className="mi-actions"><button type="button" className="btn" disabled={disabled} onClick={()=>setRegion(full)}>Whole page</button><button type="button" className="btn primary" disabled={disabled||region.w<.01||region.h<.01} onClick={()=>void crop()}>Use selected part</button></div>{error&&<p className="error" role="alert">{error}</p>}</section>;
}

export function SourceTextPicker({text,onUse,disabled=false}:{text:string;onUse:(text:string)=>void;disabled?:boolean}) {
  const ref=useRef<HTMLTextAreaElement>(null);const [selection,setSelection]=useState('');
  return <section className="mi-region"><strong>Select part of the source text</strong><p className="hint">{onPhone()?'Hold a word, then move the ends to choose the task.':'Select the task you need, then choose Use selected text. To use the whole source, don’t select anything.'}</p><textarea ref={ref} readOnly rows={7} aria-label="Source text" value={text} onSelect={()=>{const field=ref.current;if(field)setSelection(field.value.slice(field.selectionStart,field.selectionEnd));}}/><button type="button" className="btn" disabled={disabled||!selection.trim()} onClick={()=>onUse(selection)}>Use selected text</button></section>;
}
