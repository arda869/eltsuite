import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { inWords } from '../../functions/emoji/teaching.js';

/** A Word or PowerPoint file with our own emoji as their words: those programs would show an empty box. */
export async function officeWords(blob: Blob): Promise<Blob> {
  const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()));
  let some = false;
  for (const name of Object.keys(zip)) {
    if (!/\.xml$/.test(name)) continue;
    const was = strFromU8(zip[name]), now = inWords(was);
    if (now !== was) { zip[name] = strToU8(now); some = true; }
  }
  return some ? new Blob([zipSync(zip, { level: 6 })], { type: blob.type }) : blob;
}
