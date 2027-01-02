export const VARIANTS={'en-GB':'British English','en-US':'American English','en-AU':'Australian English','en-CA':'Canadian English'} as const;
export type Spelling={variant?:keyof typeof VARIANTS;enabled?:boolean;autocorrect?:boolean};
export const spellingDefaults:Required<Spelling>={variant:'en-GB',enabled:true,autocorrect:true};
export function resolveSpelling(...layers:(Spelling|null|undefined)[]):Required<Spelling>{
 const out={...spellingDefaults};for(const layer of layers){if(!layer)continue;if(layer.variant&&layer.variant in VARIANTS)out.variant=layer.variant;if(typeof layer.enabled==='boolean')out.enabled=layer.enabled;if(typeof layer.autocorrect==='boolean')out.autocorrect=layer.autocorrect;}if(!out.enabled)out.autocorrect=false;return out;
}
// A word is whole in every alphabet (Kadıköy, Łódź). One in another script than English, or in phonemic letters, isn't English
// spelling. One touching \uFFFC runs into a gap or a picture, so it may be only part of a word. None of those are checked.
const WORD=/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu,LATIN=/^[\p{Script=Latin}'’]+$/u,PHONEMIC=/[\u0250-\u02ff\u0300-\u036fðŋæ]/;
const english=(w:string)=>{const c=w.normalize('NFC');return LATIN.test(c)&&!PHONEMIC.test(c);};
export function words(text:string){return [...text.matchAll(WORD)].filter(m=>text[m.index!-1]!=='\uFFFC'&&text[m.index!+m[0].length]!=='\uFFFC'&&!PHONEMIC.test((text[m.index!-1]??'')+(text[m.index!+m[0].length]??''))&&english(m[0])).map(m=>({word:m[0],start:m.index!,end:m.index!+m[0].length}));}
