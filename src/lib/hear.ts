// Listening to a learner, for games against the computer. The browser turns speech into words itself; ELT Suite
// never gets the sound, keeps nothing, and pays nothing. Where the browser can do it on the device, it does; where
// it can't, some browsers send the sound to the company that makes them, so a learner is told first (TalkButton.tsx).
// Browsers without it (Firefox) and learners without a microphone play by tapping: `canHear()` says which.
//
//   const ear = listen({ onWords: words => … });   // from a press
//   ear.stop();                                     // the learner has finished speaking
//   const heard = await ear.result;                 // what was said, best first, or why there is nothing

export type Heard =
  | { kind: 'said'; said: string[] }
  | { kind: 'nothing' }   // listened, and heard no words
  | { kind: 'refused' }   // no permission for the microphone
  | { kind: 'noMic' }     // no microphone found
  | { kind: 'cannot' };   // this browser can't, or its service can't be reached

type Alternative = { transcript: string };
type Result = { isFinal: boolean; length: number; [n: number]: Alternative };
type Recogniser = {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number; processLocally?: boolean;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { results: { length: number; [n: number]: Result } }) => void) | null;
  onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null;
};
type RecogniserClass = { new (): Recogniser; available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string> };

const recogniser = (): RecogniserClass | undefined => {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecogniserClass; webkitSpeechRecognition?: RecogniserClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canHear = () => !!recogniser();

const LANG = 'en-GB', LONGEST = 12_000;
let onDevice: boolean | undefined;
/** Whether this browser can listen without sending the sound anywhere. Asked once. */
export async function hearsOnDevice(): Promise<boolean> {
  if (onDevice === undefined) { try { onDevice = (await recogniser()?.available?.({ langs: [LANG], processLocally: true })) === 'available'; } catch { onDevice = false; } }
  return onDevice;
}

const WHY: Record<string, Heard['kind']> = { 'not-allowed': 'refused', 'service-not-allowed': 'refused', 'audio-capture': 'noMic', 'no-speech': 'nothing', aborted: 'nothing' };

export function listen({ onWords }: { onWords?: (words: string) => void } = {}): { stop: () => void; cancel: () => void; result: Promise<Heard> } {
  const Class = recogniser();
  if (!Class) return { stop: () => {}, cancel: () => {}, result: Promise.resolve({ kind: 'cannot' }) };
  const ear = new Class();
  ear.lang = LANG; ear.interimResults = true; ear.continuous = false; ear.maxAlternatives = 5;
  if (onDevice) ear.processLocally = true;
  let over = false, said: string[] = [], why: Heard['kind'] | null = null, finish: (h: Heard) => void = () => {};
  const result = new Promise<Heard>(resolve => { finish = h => { if (over) return; over = true; window.clearTimeout(limit); resolve(h); }; });
  const end = () => finish(said.length ? { kind: 'said', said } : { kind: (why ?? 'nothing') as Exclude<Heard['kind'], 'said'> });
  const limit = window.setTimeout(() => { try { ear.stop(); } catch { /* it had stopped */ } window.setTimeout(end, 1500); }, LONGEST);
  ear.onresult = e => {
    const parts = Array.from({ length: e.results.length }, (_, n) => e.results[n]);
    const versions = Math.max(0, ...parts.map(p => p.length));
    said = [...new Set(Array.from({ length: versions }, (_, v) => parts.map(p => (p[v] ?? p[0]).transcript).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
    if (said[0]) onWords?.(said[0]);
  };
  ear.onerror = e => { why = WHY[e.error] ?? 'cannot'; if (why === 'refused' || why === 'noMic') said = []; };
  ear.onend = end;
  try { ear.start(); } catch { finish({ kind: 'cannot' }); }
  return {
    stop: () => { try { ear.stop(); } catch { end(); } window.setTimeout(end, 2500); },
    cancel: () => { said = []; why = 'nothing'; try { ear.abort(); } catch { /* it had stopped */ } end(); },
    result,
  };
}
