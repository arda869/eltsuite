// Reuse identical schema branches without changing any field or constraint.
// Keep this transport-only: stored contracts and validation stay unchanged.
// Names as short as they can be: a to z, then aa, ab… Hundreds of places refer to them.
const short=n=>(n>=26?short(Math.floor(n/26)-1):'')+String.fromCharCode(97+n%26);
export function compactSchema(schema) {
 const counts=new Map();
 const scan=node=>{if(!node||typeof node!=='object')return;if(typeof node.type==='string'&&JSON.stringify(node).length>30){const key=JSON.stringify(node);counts.set(key,(counts.get(key)??0)+1);}for(const value of Object.values(node))scan(value);};
 scan(schema);
 const defs={...schema.$defs}, names=new Map();let next=0;
 // Include frequently repeated short constraints, but only when references plus a definition are smaller than repeating the
 // complete schema. The most repeated get the shortest names.
 for(const [key,count] of [...counts].filter(([key,count])=>count>1&&(count-1)*key.length>count*30+15).sort((a,b)=>b[1]-a[1])){let name;do{name=short(next++);}while(Object.hasOwn(defs,name));names.set(key,name);}
 const made=new Set();
 const visit=(node,root=false)=>{
  if(!node||typeof node!=='object')return node;
  const key=JSON.stringify(node);
  if(!root&&typeof node.type==='string'&&names.has(key)){
   const name=names.get(key);
   if(!made.has(name)){made.add(name);defs[name]=visit(node,true);}
   return {$ref:`#/$defs/${name}`};
  }
  return Array.isArray(node)?node.map(x=>visit(x)):Object.fromEntries(Object.entries(node).filter(([k])=>!root||k!=='$defs').map(([k,v])=>[k,visit(v)]));
 };
 const result=visit(schema,true);
 for(const [name,value] of Object.entries(schema.$defs??{}))defs[name]=visit(value,true);
 if(Object.keys(defs).length)result.$defs=defs;
 return result;
}
