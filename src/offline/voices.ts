import { keyOf, soundFor } from '../lib/aiVoice';
import type { InLesson } from '../lib/saysIn';
import { CantDownload, type holder } from './pack';

// The sounds of a downloaded file: a file can't ask for one, so every word, sentence and line its AI voice says is put
// in it as it is made, once each. A recording of the teacher's own stands in the place of the same words.

export async function voicesFor(list: InLesson[], embed: ReturnType<typeof holder>['embed'], space: string): Promise<{ voices: Record<string, string>; missing: string[] }> {
  const voices: Record<string, string> = {}, missing: string[] = [], once = new Map<string, InLesson>();
  for (const x of list) { const key = keyOf(x.what); if (key && (!once.has(key) || (x.own && !once.get(key)!.own))) once.set(key, x); }
  await Promise.all([...once].map(async ([key, { what, own }]) => {
    if (own) try { voices[key] = await embed('media:' + own, space); return; } catch (e) { if (e instanceof CantDownload) throw e; }
    const got = await soundFor(what);
    if ('bytes' in got) voices[key] = await embed('data:audio/mpeg;base64,' + base64(got.bytes), space);
    else missing.push(what.text ?? '');
  }));
  return { voices, missing };
}
function base64(bytes: Uint8Array) {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}
