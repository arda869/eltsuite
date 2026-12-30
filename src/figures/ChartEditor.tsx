import { tapWords } from '../lib/tapWords';
import { FigureFrame } from './FigureFrame';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { Glyph } from '../components/CommandIcons';
import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { cellsIn, pasteInto, readNumber } from './cells';
import { CHART_PALETTE, drawFigure, type ChartFigure } from './figures';
import './figures.css';

function Field({name,value,onChange,placeholder}:{name:string;value:string;onChange:(s:string)=>void;placeholder?:string}){return <label className="dz-field"><span>{name}</span><input value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>;}
function NumberField({name,value,onChange}:{name:string;value?:number;onChange:(n:number|undefined)=>void}){return <label className="dz-field"><span>{name}</span><input type="number" value={value??''} onChange={e=>onChange(e.target.value===''?undefined:Number(e.target.value))}/></label>;}
function ChartValueInput({name,value,onChange,onUnread}:{name:string;value:number;onChange:(value:number)=>void;/** It isn’t a number: what was typed, and the figure that stays. */onUnread:(said:string,kept:number)=>void}){
  const [draft,setDraft]=useState<string|null>(null),before=useRef(value);
  return <input aria-label={name} type="text" inputMode="decimal" value={draft??String(value)} onFocus={()=>{before.current=value;setDraft(String(value));}}
    onChange={event=>{const next=event.target.value,n=readNumber(next);setDraft(next);if(n!==null)onChange(n);}}
    onBlur={()=>{
      if(draft!==null&&!draft.trim())onChange(0);
      else if(draft!==null&&draft!==String(value)&&readNumber(draft)===null){if(value!==before.current)onChange(before.current);onUnread(draft.trim(),before.current);}
      setDraft(null);
    }}/>;
}

export function ChartEditor({figure:f,page,onSave,onClose=()=>{}}:{figure:ChartFigure;/** On a page of its own (a chart kept as a file), not in a window over a lesson. */page?:boolean;onSave:(figure:ChartFigure)=>void;/** kept: closed with Done. */onClose?:(kept?:boolean)=>void}){
  // Every change goes into the task as it is made, as in the map's window. Undo and Redo take back or bring back one
  // change; what is typed in one go in the same place is one change.
  const was=useRef<{past:ChartFigure[];future:ChartFigure[];at:number;what:string}>({past:[],future:[],at:0,what:''});
  const patch=(v:Partial<ChartFigure>)=>{
    const h=was.current,what=Object.keys(v).join()+(document.activeElement?.getAttribute('aria-label')??''),now=Date.now();
    if(what!==h.what||now-h.at>900)h.past=[...h.past.slice(-49),f];
    h.future=[];h.at=now;h.what=what;
    onSave({...f,...v});
  };
  const travel=(to:'undo'|'redo')=>{
    const h=was.current,from=to==='undo'?h.past:h.future,next=from.at(-1);
    if(!next)return;
    if(to==='undo'){h.past=from.slice(0,-1);h.future=[...h.future,f];}else{h.future=from.slice(0,-1);h.past=[...h.past,f];}
    h.at=0;onSave(next);
  };
  const cell=(row:number,col:number,v:number)=>{const series=f.series.map((s,i)=>i===col?{...s,values:f.categories.map((_,r)=>r===row?v:s.values[r]||0)}:s);patch({series});};
  // A figure we couldn’t read stays as it was, and this says so until something else changes.
  const [unread,setUnread]=useState('');
  const paste=(e:ClipboardEvent,row:number,col:number)=>{
    const cells=cellsIn(e.clipboardData.getData('text/plain'));
    if(!cells)return;
    e.preventDefault();
    const box=e.target as HTMLElement;box.blur();requestAnimationFrame(()=>box.focus());
    const got=pasteInto(f,cells,row,col,i=>CHART_PALETTE[i%CHART_PALETTE.length]);
    patch({categories:got.categories,series:got.series});
    const [one,...more]=got.unread;
    setUnread(!one?'':more.length?`We couldn’t read ${got.unread.length} of the cells as numbers, such as “${one}”, so those figures stay as they were.`:`We couldn’t read “${one}” as a number, so that figure stays as it was.`);
  };
  const renameSeries=(i:number,name:string)=>patch({series:f.series.map((s,j)=>i===j?{...s,name}:s)});
  const preview=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{const g=preview.current?.getContext('2d');if(g)drawFigure(g,f,800,560);},[f]);
  return <FigureFrame page={page} title="Edit chart" className="dz-chart-window" bodyClassName="dz-figure-work" onClose={()=>onClose()}
    headActions={<>
      <button type="button" className="win-btn" aria-label="Undo" data-tip="Undo" disabled={!was.current.past.length} onClick={()=>travel('undo')}><Glyph icon="undo"/></button>
      <button type="button" className="win-btn" aria-label="Redo" data-tip="Redo" disabled={!was.current.future.length} onClick={()=>travel('redo')}><Glyph icon="redo"/></button>
    </>}
    actions={<button type="button" className="btn primary" onClick={()=>onClose(true)}>Done</button>}>
    <div className="dz-figure-controls">
      <div className="dz-figure-formrow"><Field name="Title" value={f.title} onChange={title=>patch({title})}/><label className="dz-field"><span>Type</span><NSelect value={f.chart} onChange={ev=>patch({chart:ev.target.value as ChartFigure['chart']})}><option value="bars">Bar chart</option><option value="lines">Line graph</option><option value="pie">Pie chart</option><option value="table">Table</option></NSelect></label></div>
      {f.chart==='bars'&&<label className="dz-figure-check"><input type="checkbox" checked={!!f.horizontal} onChange={ev=>patch({horizontal:ev.target.checked})}/> Horizontal bars</label>}
      <h3>Data</h3><p className="dz-figure-help">{tapWords('Click a name or a number to change it, or paste cells from a spreadsheet.')}{f.chart==='pie'&&' Each set of numbers makes one pie chart.'}</p>
      <div className="dz-figure-data-wrap"><table className="dz-figure-data"><thead><tr><th>Group</th>{f.series.map((s,j)=><th key={j}><input aria-label={`Set ${j+1} name`} value={s.name} onPaste={e=>paste(e,-1,j)} onChange={ev=>renameSeries(j,ev.target.value)}/></th>)}<th/></tr></thead><tbody>{f.categories.map((c,i)=><tr key={i}><td><input aria-label={`Group ${i+1}`} value={c} onPaste={e=>paste(e,i,-1)} onChange={ev=>patch({categories:f.categories.map((x,r)=>r===i?ev.target.value:x)})}/></td>{f.series.map((s,j)=><td key={j} onPaste={e=>paste(e,i,j)}><ChartValueInput name={`${c}, ${s.name}`} value={s.values[i]??0} onChange={value=>{setUnread('');cell(i,j,value);}} onUnread={(said,kept)=>setUnread(`We couldn’t read “${said}” as a number, so it’s still ${kept}. Write it like 1200 or 1.5.`)}/></td>)}<td><button type="button" onClick={()=>patch({categories:f.categories.filter((_,r)=>r!==i),series:f.series.map(s=>({...s,values:s.values.filter((_,r)=>r!==i)}))})} aria-label={`Remove ${c}`}><UiIcon name="close" size={14}/></button></td></tr>)}</tbody></table></div>
      {unread&&<p className="dz-figure-help" role="alert">{unread}</p>}
      <div className="dz-figure-actions"><button type="button" onClick={()=>patch({categories:[...f.categories,`Group ${f.categories.length+1}`],series:f.series.map(s=>({...s,values:[...s.values,0]}))})}>+ Group</button><button type="button" onClick={()=>patch({series:[...f.series,{name:`Set ${f.series.length+1}`,values:f.categories.map(()=>0),color:CHART_PALETTE[f.series.length%CHART_PALETTE.length]}]})}>+ Set of numbers</button></div>
      <h3>{f.chart==='pie'?'Slice colours':f.chart==='table'?'Sets of numbers':'Colours'}</h3>
      {f.chart==='pie'&&f.categories.map((category,i)=><label key={i} className="dz-figure-series"><input type="color" aria-label={`${category} slice colour`} value={f.palette?.[i]||CHART_PALETTE[i%CHART_PALETTE.length]} onChange={ev=>patch({palette:f.categories.map((_,j)=>j===i?ev.target.value:f.palette?.[j]||CHART_PALETTE[j%CHART_PALETTE.length])})}/><span>{category}</span></label>)}
      {f.series.map((s,i)=><div key={i} className="dz-figure-series">{f.chart!=='pie'&&f.chart!=='table'&&<input type="color" aria-label={`${s.name} colour`} value={s.color} onChange={ev=>patch({series:f.series.map((x,j)=>j===i?{...x,color:ev.target.value}:x)})}/>}<span>{s.name}</span>{f.chart==='lines'&&<label><input type="checkbox" checked={!!s.dashed} onChange={ev=>patch({series:f.series.map((x,j)=>j===i?{...x,dashed:ev.target.checked}:x)})}/> Dashed</label>}<button type="button" disabled={f.series.length===1} onClick={()=>patch({series:f.series.filter((_,j)=>i!==j)})} aria-label={`Remove ${s.name}`}><UiIcon name="close" size={14}/></button></div>)}
      {f.chart!=='pie'&&f.chart!=='table'&&<><h3>Axes</h3><div className="dz-figure-formrow"><NumberField name="Minimum" value={f.min} onChange={min=>patch({min})}/><NumberField name="Maximum" value={f.max} onChange={max=>patch({max})}/><NumberField name="A line every" value={f.step} onChange={step=>patch({step})}/></div><div className="dz-figure-formrow"><Field name="Horizontal axis" value={f.xLabel||''} onChange={xLabel=>patch({xLabel})}/><Field name="Vertical axis" value={f.yLabel||''} onChange={yLabel=>patch({yLabel})}/></div><label className="dz-figure-check"><input type="checkbox" checked={!!f.showValues} onChange={ev=>patch({showValues:ev.target.checked})}/> Show values on chart</label></>}
      <div className="dz-figure-formrow"><Field name="Unit or suffix" value={f.unit||''} onChange={unit=>patch({unit})} placeholder="%, £m, millions…"/><Field name="Footnote" value={f.footnote||''} onChange={footnote=>patch({footnote})}/></div>
    </div><div className="dz-figure-live"><p>Your chart</p><canvas ref={preview} width={800} height={560}/></div>
  </FigureFrame>;
}

