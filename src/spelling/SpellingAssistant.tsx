import { tapWords } from '../lib/tapWords';
import {useEffect,useRef,useState} from 'react';
import {useLocation} from 'react-router-dom';
import {doc,onSnapshot} from 'firebase/firestore';
import {useAuth} from '../lib/auth';
import {db} from '../lib/firebase';
import {checkWords} from './dictionary';
import {resolveSpelling,typoBefore,words,VARIANTS,type Spelling} from './model';
import {setSpellingFinder,type SpellingOffer} from './offer';
import {fixPlace,type FixPlace} from './fixPlaces';
import {isKept,keepWord,keptFor} from './keptWords';
import './spelling.css';
type Field=HTMLInputElement|HTMLTextAreaElement|HTMLElement;
type Issue={word:string;start:number;end:number;suggestions:string[]};
const originalSpellcheck=new WeakMap<HTMLElement,string|null>();
const plain=(el:Field):el is HTMLInputElement|HTMLTextAreaElement=>el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement;
function textNodes(el:HTMLElement){const out:Text[]=[];const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n:Node|null;while((n=w.nextNode())){if(!n.parentElement?.closest('[contenteditable="false"]'))out.push(n as Text);}return out;}
// What stands between two pieces of text on one line: a line break or a linking or pause mark ends the word (\n); a gap,
// a picture or anything else leaves a word cut short, which words() leaves alone (\uFFFC); a colleague's cursor is nothing.
const ATOM='br,.pr-pl,[contenteditable="false"]';
function between(el:HTMLElement,a:Text,b:Text){let out='';const w=document.createTreeWalker(el,NodeFilter.SHOW_ELEMENT);w.currentNode=a;let n:Node|null;while((n=w.nextNode())&&!(n.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_PRECEDING)){const x=n as HTMLElement;if(x.matches(ATOM)&&!x.closest('.ProseMirror-widget')&&!x.matches('.ProseMirror-trailingBreak')&&!x.parentElement?.closest('[contenteditable="false"]')){if(x.matches('br,.pr-pl'))return '\n';out='\uFFFC';}}return out;}
function layout(el:HTMLElement){let text='',previous:Element|null=null,before:Text|null=null;const rows:{node:Text;start:number;end:number}[]=[];for(const node of textNodes(el)){const block=node.parentElement?.closest('p,h1,h2,h3,h4,h5,h6,li,td,th,pre,blockquote')??el;if(text&&block!==previous)text+='\n';else if(before)text+=between(el,before,node);before=node;const start=text.length;text+=node.data;rows.push({node,start,end:text.length});previous=block;}return {text,rows};}
const textOf=(el:Field)=>plain(el)?el.value:layout(el).text;
type Rows=ReturnType<typeof layout>['rows'];
function rangeAt(el:HTMLElement,start:number,end:number,rows:Rows=layout(el).rows){const r=document.createRange();const first=rows.find(x=>start>=x.start&&start<x.end)||rows.find(x=>start===x.end),last=rows.find(x=>end>=x.start&&end<=x.end);if(!first||!last)return null;r.setStart(first.node,start-first.start);r.setEnd(last.node,end-last.start);return r;}
function caret(el:Field){if(plain(el))return el.selectionStart===el.selectionEnd?el.selectionStart:null;const s=window.getSelection();if(!s?.isCollapsed||!s.anchorNode||!el.contains(s.anchorNode))return null;const row=layout(el).rows.find(x=>x.node===s.anchorNode);return row?row.start+s.anchorOffset:null;}
function replace(el:Field,start:number,end:number,value:string){el.focus();if(plain(el))el.setSelectionRange(start,end);else{const range=rangeAt(el,start,end);if(!range)return false;const sel=window.getSelection();sel?.removeAllRanges();sel?.addRange(range);}return document.execCommand('insertText',false,value);}
function fieldFrom(target:EventTarget|null):Field|null{if(!(target instanceof HTMLElement)||target.closest('[data-spelling-ui]'))return null;if(target instanceof HTMLInputElement)return ['text','search'].includes(target.type)&&!target.readOnly&&!target.disabled?target:null;if(target instanceof HTMLTextAreaElement)return !target.readOnly&&!target.disabled?target:null;const el=target.closest<HTMLElement>('[contenteditable="true"]');return el&&!target.closest('[contenteditable="false"]')?el:null;}
// A teacher can keep words as written (a mistake to work on): they are never corrected or underlined. Nor is anything
// put right in a sentence that starts with *, which marks a wrong one, or in crossed-out words.
const keptAt=(el:Field,start:number,rows:Rows)=>!plain(el)&&!!rangeAt(el,start,start+1,rows)?.startContainer.parentElement?.closest('[data-as-written]');
const leave=(el:Field,start:number)=>{if(plain(el))return false;const at=rangeAt(el,start,start+1)?.startContainer.parentElement;if(at?.closest('[data-as-written],s,del,code'))return true;const line=textOf(el).slice(0,start).split('\n').pop()??'';return /^\s*[*✗✘]/.test(line.split(/(?<=[.!?…])\s+/).pop()??'');};
// Only a change is written: the browser works out the look of a whole document again each time these are set.
const put=(el:Field,name:string,value:string)=>{if(el.getAttribute(name)!==value)el.setAttribute(name,value);};
export function SpellingAssistant(){
 const {user,profile}=useAuth();const location=useLocation();const classId=/^\/class\/([^/]+)/.exec(location.pathname)?.[1]||(profile?.role==='learner'?profile.classId:'');const [classSettings,setClassSettings]=useState<Spelling>({});const [account,setAccount]=useState<Spelling>({}),[active,setActive]=useState<Field|null>(null),[issues,setIssues]=useState<Issue[]>([]),[open,setOpen]=useState(false),[notice,setNotice]=useState(''),[variant,setVariant]=useState<Spelling['variant']>('en-GB');
 const prefs=useRef(account),target=useRef<Field|null>(null),snapshot=useRef(''),generation=useRef(0),timer=useRef(0),last=useRef<{el:Field;before:string;after:string;start:number;original:string;replacement:string}|null>(null);
 useEffect(()=>{keptFor(user?.uid??'');if(!user){setAccount({});return;}return onSnapshot(doc(db,'users',user.uid),s=>setAccount(s.get('spelling')??{}));},[user?.uid]);prefs.current=account;
 // Typos are put right by one fixer (fixTyping.ts), fetched when somebody first goes to write. `place` says where it works;
 // an answer a learner writes keeps the short list below and the class's own settings, so nobody's work is done for them.
 const teacher=profile?.role==='teacher',isTeacher=useRef(teacher);isTeacher.current=teacher;const places=useRef(new WeakMap<HTMLElement,{at:number;place:FixPlace}>());
 const placeOf=(el:HTMLElement)=>{const had=places.current.get(el),now=performance.now();if(had&&now-had.at<1500)return had.place;const place=fixPlace(el,isTeacher.current);places.current.set(el,{at:now,place});return place;};
 useEffect(()=>{setClassSettings({});if(!user||!classId)return;return onSnapshot(doc(db,'classes',classId),s=>setClassSettings(s.get('spelling')??{}),()=>setClassSettings({}));},[user?.uid,classId]);
 useEffect(()=>{
  function settings(el:Field){let layers:Spelling[]=[];try{layers=JSON.parse(el.closest('[data-spelling]')?.getAttribute('data-spelling')||'[]');}catch{}const base=resolveSpelling(prefs.current,classSettings,...layers);if(el.closest('[data-spelling-editor="true"]'))return {...base,enabled:true,autocorrect:false};if(el.closest('[data-spelling-question-override="true"]'))return {...base,enabled:!base.enabled,autocorrect:base.enabled?false:base.autocorrect};return base;}
  function permitted(el:Field){if(!originalSpellcheck.has(el))originalSpellcheck.set(el,el.getAttribute('spellcheck'));const explicit=!!el.closest('[data-spelling-editor="true"],[data-spelling-question-override="true"]');return (explicit||originalSpellcheck.get(el)!=='false')&&!el.closest('[data-spelling-disabled="true"]')&&settings(el).enabled;}
  // The English to fix typos in here, or null. A teacher's own switch decides for what they write, the class's as well for a learner's message.
  function english(el:HTMLElement){if(!user||placeOf(el)!=='on')return null;const f=el as Field;if(!permitted(f))return null;const base=settings(f),on=isTeacher.current?resolveSpelling(prefs.current).autocorrect:base.autocorrect;return on?base.variant:null;}
  let over=false,stop:(()=>void)|null=null,asked=false;const ready=(el:HTMLElement)=>{if(asked||!english(el))return;asked=true;void import('./fixTyping').then(m=>{if(!over)stop=m.startFixing({english});}).catch(()=>{asked=false;});};
  // A phone's own correction is left to do its work; two of them never fight, because the fixer leaves a word the phone has changed.
  const quiet=(el:Field)=>{if(placeOf(el)==='on'&&matchMedia('(pointer: coarse)').matches)return;put(el,'autocorrect','off');};
  function clear(){generation.current++;setIssues([]);setOpen(false);setActive(null);target.current=null;}
  async function review(el:Field){const ticket=++generation.current;const allowed=permitted(el);put(el,'spellcheck',String(allowed));quiet(el);if(!el.isConnected||!allowed){clear();return;}const config=settings(el);put(el,'lang',config.variant);setVariant(config.variant);setActive(el);target.current=el;const text=textOf(el);snapshot.current=text;try{const candidates=words(text.slice(0,12000)).slice(0,1000).filter(w=>w.word.length>=2&&!isKept(w.word));const wrong=new Map((await checkWords(config.variant,[...new Set(candidates.map(w=>w.word))])).map(x=>[x.word,x.suggestions]));if(ticket!==generation.current||target.current!==el)return;const bad:Issue[]=[],rows=plain(el)||!wrong.size?[]:layout(el).rows;for(const w of candidates){const suggestions=wrong.get(w.word);if(!suggestions||keptAt(el,w.start,rows))continue;bad.push({...w,suggestions});if(bad.length===12)break;}setIssues(was=>was.length||bad.length?bad:was);setNotice('');}catch{if(ticket===generation.current)setNotice('We can’t check spelling right now. You can keep writing.');}}
  const schedule=(el:Field)=>{clearTimeout(timer.current);const allowed=permitted(el);put(el,'spellcheck',String(allowed));quiet(el);put(el,'lang',settings(el).variant);if(!allowed){clear();return;}timer.current=window.setTimeout(()=>void review(el),500);};
  const focus=(ev:FocusEvent)=>{const el=fieldFrom(ev.target);if(el){setOpen(false);schedule(el);ready(el);}else if(!(ev.target instanceof HTMLElement&&ev.target.closest('[data-spelling-ui],.ctx-menu')))clear();};
  const input=(ev:Event)=>{const el=fieldFrom(ev.target);if(el){if(last.current&&textOf(el)!==last.current.after)last.current=null;clearTimeout(timer.current);timer.current=window.setTimeout(()=>void review(el),500);}};
  const key=(ev:KeyboardEvent)=>{const el=fieldFrom(ev.target);if(!el||ev.isComposing)return;if(placeOf(el)!=='as was')return;const config=settings(el);if(!permitted(el))return;
   const previous=last.current;
   if(previous?.el===el&&textOf(el)===previous.after&&(ev.key==='Backspace'||((ev.metaKey||ev.ctrlKey)&&!ev.shiftKey&&ev.key.toLowerCase()==='z'))){ev.preventDefault();last.current=null;replace(el,previous.start,previous.start+previous.replacement.length,previous.original);schedule(el);return;}
   if(ev.key!==' '||ev.ctrlKey||ev.metaKey||ev.altKey||!config.autocorrect)return;const at=caret(el);if(at===null)return;const before=textOf(el),typo=typoBefore(before.slice(0,at));if(!typo)return;const {word,fixed}=typo,start=at-word.length;if(leave(el,start))return;ev.preventDefault();if(replace(el,start,at,fixed+' ')){last.current={el,before,after:textOf(el),start,original:word,replacement:fixed+' '};setNotice('Corrected '+word+' → '+fixed+'. Backspace to undo.');schedule(el);}
  };
  document.addEventListener('focusin',focus);document.addEventListener('input',input);document.addEventListener('keydown',key,true);const focused=fieldFrom(document.activeElement);if(focused){schedule(focused);ready(focused);}
  return()=>{over=true;stop?.();generation.current++;clearTimeout(timer.current);document.removeEventListener('focusin',focus);document.removeEventListener('input',input);document.removeEventListener('keydown',key,true);};
 },[account,classSettings,user?.uid,teacher]);
 // Spelling errors are underlined in red. Inputs and textareas use the browser's own red underline
 // (spellcheck is on for them); rich text uses a highlight, so nothing is added to the document.
 useEffect(()=>{const reg=(globalThis as {CSS?:{highlights?:Map<string,unknown>}}).CSS?.highlights;const H=(globalThis as {Highlight?:new(...r:Range[])=>unknown}).Highlight;if(!reg||!H)return;if(!active||plain(active)||!issues.length){reg.delete('elt-spelling');return;}const rows=layout(active).rows,ranges=issues.map(i=>rangeAt(active,i.start,i.end,rows)).filter((r):r is Range=>!!r);reg.set('elt-spelling',new H(...ranges));return()=>{reg.delete('elt-spelling');};},[active,issues]);
 // Right-click a word: its suggestions are the first rows of the menu that opens (see offer.tsx).
 useEffect(()=>{
  const offsetAt=(el:Field,ev:MouseEvent)=>{if(plain(el))return el.selectionStart;const d=document as Document&{caretRangeFromPoint?:(x:number,y:number)=>Range|null;caretPositionFromPoint?:(x:number,y:number)=>{offsetNode:Node;offset:number}|null};const pos=d.caretPositionFromPoint?.(ev.clientX,ev.clientY);const node=pos?.offsetNode??d.caretRangeFromPoint?.(ev.clientX,ev.clientY)?.startContainer,offset=pos?.offset??d.caretRangeFromPoint?.(ev.clientX,ev.clientY)?.startOffset??0;const row=layout(el as HTMLElement).rows.find(x=>x.node===node);return row?row.start+offset:null;};
  setSpellingFinder((ev:MouseEvent):SpellingOffer|null=>{const el=fieldFrom(ev.target);if(!el||el.getAttribute('spellcheck')!=='true')return null;const at=offsetAt(el,ev);if(at===null)return null;const text=textOf(el);const found=words(text).find(w=>at>=w.start&&at<=w.end);if(!found||isKept(found.word))return null;const issue=issues.find(i=>i.start===found.start&&i.end===found.end&&i.word===found.word&&target.current===el);if(!issue)return null;
   return {word:issue.word,suggestions:issue.suggestions,english:VARIANTS[variant??'en-GB'],range:plain(el)?null:rangeAt(el,issue.start,issue.end),
    replace:word=>{if(textOf(el)===text&&replace(el,issue.start,issue.end,word))setIssues(rows=>rows.filter(r=>r.start!==issue.start));},
    ignore:()=>{keepWord(issue.word);setIssues(rows=>rows.filter(r=>r.word.toLowerCase()!==issue.word.toLowerCase()));}};});
  return()=>setSpellingFinder(null);
 },[issues,variant]);
 const apply=(issue:Issue,word:string)=>{if(!active||textOf(active)!==snapshot.current){setNotice(tapWords('The text has changed. Click the field again for new suggestions.'));return;}if(replace(active,issue.start,issue.end,word)){setIssues([]);setOpen(false);}};
 void apply;void open;void setOpen;
 return <>{notice&&active&&<p className="spelling-toast" data-spelling-ui="true" role="status">{notice}</p>}</>;
}
