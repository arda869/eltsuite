import { unzipSync,strFromU8 } from 'fflate';
import { jpeg } from './smaller';
export type MaterialSource={name:string;text:string;images:string[];imageLabels?:string[];answerKeyImageStart?:number;warnings:string[]};
export const ACCEPT='.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.html,.htm,.png,.jpg,.jpeg,.webp';
// What is true of every file of a kind. Anything else in `warnings` is a problem with this one, which the teacher always sees.
export const HOW_WE_READ={
 picture:'The text and layout come from the picture. Check small print and answer keys carefully. Pictures can be drawn again, so compare them with the original before you teach.',
 pdf:'Only the PDF pages you choose are used. Pictures can be drawn again from the pages. Recordings and the exact layout aren’t copied.',
 word:'The text and pictures are read. Compare tables, text boxes, headers and footnotes with your original.',
 slides:'The text on each slide is read, and the pictures are included. Diagrams, notes, animations and recordings aren’t. If the layout is important, use a PDF.',
 sheet:'The numbers and text in the cells are read. The results of formulas may be out of date. Charts, drawings and styles aren’t copied.',
 web:'The text on the web page is read. Pictures from other sites, sounds, videos and scripts aren’t.',
};
export const isAboutReading=(w:string)=>Object.values(HOW_WE_READ).includes(w);
const MAX=20*1024*1024;
function checkText(text:string){if(text.length>30000)throw Error('These materials contain more than 30,000 characters. Choose fewer pages or paste the task you need.');return text;}
export function pageSelection(value:string,total:number){if(!value.trim()){if(total>6)throw Error(`This file has ${total} pages or slides. Choose up to six in the page range.`);return Array.from({length:total},(_,i)=>i+1);}const pages=new Set<number>();for(const part of value.split(',')){const m=/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part);if(!m)throw Error('Use page numbers such as 1–3 or 2, 4, 6 (type a hyphen for a range).');const a=Number(m[1]),b=Number(m[2]||m[1]);if(a<1||b<a||b>total||b-a>5)throw Error(`Choose up to six valid pages between 1 and ${total}.`);for(let n=a;n<=b;n++)pages.add(n);}if(pages.size>6)throw Error('Choose up to six pages at a time.');return [...pages].sort((a,b)=>a-b);}
function xml(bytes:Uint8Array){const d=new DOMParser().parseFromString(strFromU8(bytes),'application/xml');if(d.getElementsByTagName('parsererror').length)throw Error('We couldn’t read the document. Save a new copy or upload a PDF.');return d;}
function packageEntries(bytes:Uint8Array){let total=0;return unzipSync(bytes,{filter:f=>{if(!/\.(xml|rels)$|\.(png|jpe?g|webp)$/i.test(f.name))return false;total+=f.originalSize;if(f.originalSize>4*1024*1024||total>30*1024*1024)throw Error('This document is too large. Upload fewer pages as a PDF.');return true;}});}
export async function readMaterial(file:File,pages=''):Promise<MaterialSource>{
 if(file.size>MAX)throw Error('Upload a file up to 20 MB.');const ext=file.name.split('.').pop()?.toLowerCase(),out:MaterialSource={name:file.name.slice(0,200),text:'',images:[],warnings:[]};
 if(['png','jpg','jpeg','webp'].includes(ext||'')){out.images=[await jpeg(file)];out.imageLabels=['Uploaded worksheet image'];out.warnings.push(HOW_WE_READ.picture);return out;}
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(ext==='pdf'){
  const {openPdf}=await import('../pdf/pdfData');const pdf=await openPdf(bytes);try{for(const n of pageSelection(pages,pdf.numPages)){const page=await pdf.getPage(n),v=page.getViewport({scale:1}),viewport=page.getViewport({scale:Math.min(2,1536/Math.max(v.width,v.height))}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d')!,viewport}).promise;const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('We couldn’t read this page.')),'image/jpeg',.8));out.images.push(await jpeg(blob));(out.imageLabels??=[]).push('PDF page '+n);const tc=await page.getTextContent();out.text+=`\nPage ${n}\n`+tc.items.map(x=>'str'in x?x.str+('hasEOL'in x&&x.hasEOL?'\n':' '):'').join('');}out.warnings.push(HOW_WE_READ.pdf);}finally{await pdf.destroy();}
 }else if(['docx','pptx','xlsx'].includes(ext||'')){
  const zip=packageEntries(bytes),embedded:{path:string;label:string}[]=[],picturePositions=new Map<string,number>();
  const imageParts=(part:string,label:string)=>{
   const slash=part.lastIndexOf('/'),rels=part.slice(0,slash+1)+'_rels/'+part.slice(slash+1)+'.rels';if(!zip[rels])return;
   const links=new Map(Array.from(xml(zip[rels]).getElementsByTagNameNS('*','Relationship')).filter(r=>r.getAttribute('TargetMode')!=='External').map(r=>[r.getAttribute('Id'),r.getAttribute('Target')??'']));
   for(const image of Array.from(xml(zip[part]).getElementsByTagNameNS('*','blip'))){const target=links.get(image.getAttribute('r:embed'));if(!target||/^[a-z]+:|^\/\//i.test(target))continue;const path=new URL(target,'https://package.invalid/'+part).pathname.slice(1);if(zip[path]&&/\.(png|jpe?g|webp)$/i.test(path)){if(!embedded.some(p=>p.path===path))embedded.push({path,label:label+' · embedded picture '+(embedded.length+1)});picturePositions.set(part+':'+image.getAttribute('r:embed'),embedded.findIndex(p=>p.path===path)+1);}}
  };
  if(ext==='docx'){if(!zip['word/document.xml'])throw Error('We couldn’t read this Word document.');const d=xml(zip['word/document.xml']);imageParts('word/document.xml','Word document');out.text=Array.from(d.getElementsByTagName('w:p')).map(p=>Array.from(p.getElementsByTagName('w:t')).map(x=>x.textContent).join('')+Array.from(p.getElementsByTagNameNS('*','blip')).map(image=>{const n=picturePositions.get('word/document.xml:'+image.getAttribute('r:embed'));return n?' [Source preview '+n+': illustration]':'';}).join('')).join('\n');out.warnings.push(HOW_WE_READ.word);}
  if(ext==='pptx'){const slides=Object.keys(zip).filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a,b)=>Number(a.match(/slide(\d+)/)?.[1])-Number(b.match(/slide(\d+)/)?.[1]));if(!slides.length)throw Error('We couldn’t find any slides we can read.');const selected=pageSelection(pages,slides.length);selected.forEach(n=>imageParts(slides[n-1],'Slide '+n));out.text=selected.map(n=>`Slide ${n}\n`+embedded.map((e,i)=>e.label.startsWith('Slide '+n+' ·')?'[Source preview '+(i+1)+': illustration]\n':'').join('')+Array.from(xml(zip[slides[n-1]]).getElementsByTagName('a:p')).map(p=>Array.from(p.getElementsByTagName('a:t')).map(x=>x.textContent).join('')).join('\n')).join('\n\n');out.warnings.push(HOW_WE_READ.slides);}
  if(ext==='xlsx'){const shared=zip['xl/sharedStrings.xml']?Array.from(xml(zip['xl/sharedStrings.xml']).getElementsByTagName('si')).map(s=>s.textContent??''):[];const sheets=Object.keys(zip).filter(p=>/^xl\/worksheets\/sheet\d+\.xml$/.test(p)).sort();if(!sheets.length||sheets.length>6)throw Error('Use a workbook with one to six worksheets.');out.text=sheets.map((path,i)=>`Worksheet ${i+1}\n`+Array.from(xml(zip[path]).getElementsByTagName('row')).map(row=>Array.from(row.getElementsByTagName('c')).map(c=>{const v=c.getElementsByTagName('v')[0]?.textContent??'';return `${c.getAttribute('r')}: ${c.getAttribute('t')==='s'?(shared[Number(v)]??''):c.getAttribute('t')==='inlineStr'?c.textContent:v}`;}).join(' | ')).join('\n')).join('\n\n');out.warnings.push(HOW_WE_READ.sheet);}
  if(ext==='docx'&&!embedded.length)Object.keys(zip).filter(p=>/^word\/media\/.*\.(png|jpe?g|webp)$/i.test(p)).forEach(path=>embedded.push({path,label:'Word embedded picture '+(embedded.length+1)}));
  if(ext==='xlsx')Object.keys(zip).filter(p=>/^xl\/media\/.*\.(png|jpe?g|webp)$/i.test(p)).forEach(path=>embedded.push({path,label:'Workbook embedded picture '+(embedded.length+1)+' (check worksheet placement)'}));
  if(embedded.length>6)out.warnings.push('Only six of '+embedded.length+' pictures in this file can be read. If the tasks need more, use a PDF and choose the pages.');
  out.imageLabels=[];for(const {path,label}of embedded.slice(0,6)){try{out.images.push(await jpeg(new Blob([zip[path].slice()])));out.imageLabels.push(label);}catch{out.warnings.push('We couldn’t read one of the pictures.');}}

 }else if(['txt','md','csv','html','htm'].includes(ext||'')){out.text=new TextDecoder().decode(bytes);if(['html','htm'].includes(ext!)){const template=document.createElement('template');template.innerHTML=out.text;template.content.querySelectorAll('script,style,iframe,object').forEach(e=>e.remove());out.text=template.content.textContent||'';out.warnings.push(HOW_WE_READ.web);}}
 else throw Error('Use PDF, DOCX, PPTX, XLSX, TXT, Markdown, CSV, HTML, JPG, PNG or WebP. Save older Office files as PDF or a newer Office format. For audio or video, paste a transcript.');
 out.text=checkText(out.text);if(!out.text.trim()&&!out.images.length)throw Error('We couldn’t find any text to use. Upload a PDF or a clear photo.');if(out.images.reduce((n,x)=>n+x.length,0)>2666600)throw Error('The page previews are too large. Choose fewer pages.');return out;
}

// Local files on unavailable drives or denied folders must not lock the form.
export function readMaterialSafely(file:File,pages:string,signal:AbortSignal,timeoutMs=60000):Promise<MaterialSource>{
 return new Promise((resolve,reject)=>{
  let done=false;let timer:ReturnType<typeof setTimeout>|undefined;
  const finish=(error?:Error,value?:MaterialSource)=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',cancel);if(error)reject(error);else resolve(value!);};
  const cancel=()=>finish(new Error('You stopped reading the file. Choose a copy on your device or another file.'));
  signal.addEventListener('abort',cancel,{once:true});if(signal.aborted){cancel();return;}
  timer=setTimeout(()=>finish(new Error('This file is taking too long. Download it to your device and choose it again, or paste the text of the task.')),timeoutMs);
  void readMaterial(file,pages).then(value=>finish(undefined,value),error=>finish(error instanceof Error?error:new Error('We couldn’t read this file. Choose a copy on your device.')));
 });
}
