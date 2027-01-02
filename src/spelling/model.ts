export const VARIANTS={'en-GB':'British English','en-US':'American English','en-AU':'Australian English','en-CA':'Canadian English'} as const;
export type Spelling={variant?:keyof typeof VARIANTS;enabled?:boolean;autocorrect?:boolean};
export const spellingDefaults:Required<Spelling>={variant:'en-GB',enabled:true,autocorrect:true};
export function resolveSpelling(...layers:(Spelling|null|undefined)[]):Required<Spelling>{
 const out={...spellingDefaults};for(const layer of layers){if(!layer)continue;if(layer.variant&&layer.variant in VARIANTS)out.variant=layer.variant;if(typeof layer.enabled==='boolean')out.enabled=layer.enabled;if(typeof layer.autocorrect==='boolean')out.autocorrect=layer.autocorrect;}if(!out.enabled)out.autocorrect=false;return out;
}
// A word touching \uFFFC runs into a gap or a picture, so it may be only part of a word: it isn't checked.
export function words(text:string){return [...text.matchAll(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)].filter(m=>text[m.index!-1]!=='\uFFFC'&&text[m.index!+m[0].length]!=='\uFFFC').map(m=>({word:m[0],start:m.index!,end:m.index!+m[0].length}));}
