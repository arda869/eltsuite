declare const __BUILD__: string;

/** The number of this build, the same as in /version.json. It is written in the page (vite.config.ts) and never in the code:
 *  in the code it gave every file a new name with each release, and a phone on paid data fetched them all again. */
export const BUILD_ID = typeof __BUILD__ === 'undefined' ? '' : __BUILD__ === 'page' ? document.querySelector<HTMLMetaElement>('meta[name="elt-build"]')?.content ?? '' : __BUILD__;
