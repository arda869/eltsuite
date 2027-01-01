// Stand-ins for the Cantonese app's server (functions/cantonese). Nothing is sent anywhere: the phrases are from the small
// list here, the voice is made up (test/cantonese/voice.mjs), and what is “heard” is what the made-up speaker was told to say.
// sessionStorage.mockCantonese: 'down' answers nothing, 'deaf' can't listen.
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../src/lib/firebase';
import { wavOf } from '../../functions/pronunciation/measure.js';
import { compareHeard, heardChars } from '../../functions/cantonese/heard.js';
import { withSounds } from '../../functions/cantonese/sounds.js';
import { readingsOf } from '../../functions/cantonese/readings.js';
import { hasHan, isHan } from '../../functions/cantonese/jyutping.js';
import { say } from '../cantonese/voice.mjs';

type Line = [text: string, jyutping: string, english: string, note?: string, better?: { text: string; jyutping: string; english: string; why: string }];
export const LINES: Line[] = [
  ['唔該', 'm4 goi1', 'Thank you / Excuse me', 'For a service or a small favour. For a present, people say 多謝.'],
  ['我想要杯凍檸茶', 'ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', 'I’d like an iced lemon tea', '', { text: '唔該，凍檸茶', jyutping: 'm4 goi1 dung3 ning2 caa4', english: 'An iced lemon tea, please', why: 'Shorter, and how most people order.' }],
  ['你食咗飯未呀？', 'nei5 sik6 zo2 faan6 mei6 aa3', 'Have you eaten yet? (a friendly hello)', 'Said to people you know, around a mealtime.'],
  ['洗手間喺邊度呀？', 'sai2 sau2 gaan1 hai2 bin1 dou6 aa3', 'Where’s the toilet?'],
  ['今日好熱呀', 'gam1 jat6 hou2 jit6 aa3', 'It’s really hot today'],
  ['聽日見', 'ting1 jat6 gin3', 'See you tomorrow'],
  ['幾多錢呀？', 'gei2 do1 cin2 aa3', 'How much is it?'],
  ['你今日食咗飯未呀？', 'nei5 gam1 jat6 sik6 zo2 faan6 mei6 aa3', 'Have you eaten today?'],
  ['我聽唔明', 'ngo5 teng1 m4 ming4', 'I don’t understand (what you said)'],
];
const uid = async () => (await import('./auth')).getAuth().currentUser!.uid;
const at = (u: string, kind: string, id: string) => doc(db as never, 'cantonese', u, kind, id);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const url = (x: Float32Array, rate: number) => { const b: Uint8Array = wavOf(x, rate); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return 'data:audio/wav;base64,' + btoa(s); };
const sure = (v: unknown) => JSON.parse(JSON.stringify(v));

/** What the made-up speaker says into the microphone next. other: { 2: '東' } said as another word; missing: [3] left out. */
type Speech = { jyutping: string; text: string; how?: object; other?: Record<number, string>; missing?: number[] };
let next: Speech | null = null, heardLast: { start: number; end: number }[] = [];
(window as any).__cantoneseSays = (s: Speech) => {
  next = s;
  const { samples, rate, spans } = say(s.jyutping, { middle: 112, pace: 0.29, seed: 11, lead: 0.5, ...s.how });
  heardLast = spans;
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext(), buffer = ctx.createBuffer(1, samples.length, rate), from = ctx.createBufferSource(), to = ctx.createMediaStreamDestination();
    buffer.copyToChannel(samples, 0); from.buffer = buffer; from.connect(to); await ctx.resume(); from.start(ctx.currentTime + 0.25);
    return to.stream;
  };
  return samples.length / rate;
};

export async function answer(name: string, d: any): Promise<unknown> {
  const u = await uid(), fault = sessionStorage.getItem('mockCantonese');
  ((window as any).__cantonese ??= []).push({ name, ...d, ...(d?.audio ? { audio: d.audio.length } : {}) });
  if (fault === 'down') throw Error('internal');
  await wait(60);
  if (name === 'cantoneseFill') {
    for (const id of d.phrases) {
      const p = (await getDoc(at(u, 'phrases', id))).data() as any, typed = (p.typed || p.text).trim(), l = LINES.find(([t, , e]) => t.replace(/[？，]/g, '') === typed.replace(/[？?，,]/g, '') || e.toLowerCase().startsWith(typed.toLowerCase().replace(/[.?!]$/, '')));
      if (!l) { await updateDoc(at(u, 'phrases', id), { state: 'failed', problem: 'We couldn’t fill this in. Check the spelling, then try again.' }); continue; }
      await updateDoc(at(u, 'phrases', id), sure({ text: p.own?.text ? p.text : hasHan(typed) ? typed : l[0], jyutping: p.own?.jyutping ? p.jyutping : l[1], english: p.own?.english ? p.english : l[2], note: l[3] ?? '', better: l[4] ?? null, state: 'ready', problem: '' }));
    }
    return { done: d.phrases, failed: [] };
  }
  if (name === 'cantoneseSpeak') {
    if (d.phrases) { const sounds: Record<string, string> = {}; for (const id of d.phrases) sounds[id] = ((await answer(name, { phrase: id, voice: d.voice })) as any).sound; return { sounds, made: d.phrases.length, failed: [] }; }
    const p = (await getDoc(at(u, 'phrases', d.phrase))).data() as any, voice = d.voice || 'google:yue-HK-made-up', id = `${d.phrase}~${voice}`;
    const made = say(p.jyutping, { middle: voice.includes('low') ? 118 : 205, throat: 1.12, pace: 0.25, rate: 24000 });
    await setDoc(at(u, 'sounds', id), { phrase: d.phrase, voice, text: p.text, jyutping: p.jyutping, audio: url(made.samples, 24000), seconds: made.samples.length / 24000, spans: made.spans, read: 'jyutping', made: Date.now() });
    return { sound: id, made: true };
  }
  if (name === 'cantoneseVoices') return { voices: [{ id: 'google:yue-HK-made-up', name: 'Mei', service: 'Google', about: 'A woman, clear and calm' }, { id: 'google:yue-HK-made-up-low', name: 'Lok', service: 'Google', about: 'A man, lower' }], problems: [] };
  if (name === 'cantoneseHear') {
    if (fault === 'deaf') throw Error('We couldn’t reach the speech service. Try again in a minute.');
    await wait(350);
    const p = (await getDoc(at(u, 'phrases', d.phrase))).data() as any, chars = [...(next?.text ?? p.text)].filter(isHan);
    const words = chars.flatMap((c, i) => (next?.missing?.includes(i) ? [] : [{ text: next?.other?.[i] ?? c, start: (heardLast[i]?.start ?? 0) + 0.25, end: (heardLast[i]?.end ?? 0) + 0.25 }]));
    // Two made-up listeners who agree, and a third that marks the same syllables low: the real code decides what that means.
    const one = compareHeard({ text: p.text, jyutping: p.jyutping }, heardChars(words as never, readingsOf)).map((h) => { const { start: _s, end: _e, ...rest } = h; return rest; });
    return { text: words.map((w) => w.text).join(''), heard: withSounds([one, one] as never, one.map((h, i) => ({ i, score: h.state === 'other' ? 20 : 92 }))), second: null };
  }
  throw Error('There is no stand-in for ' + name);
}
/** The phrases already there, for a test: window.__cantoneseSeed(['唔該', …], { learn, tags }). */
(window as any).__cantoneseSeed = async (texts: string[] = LINES.map((l) => l[0]), more: object = {}) => {
  const u = await uid(), now = Date.now(), ids: string[] = [];
  for (const [i, t] of texts.entries()) { const l = LINES.find((x) => x[0] === t)!, id = 'p' + LINES.indexOf(l); ids.push(id); await setDoc(at(u, 'phrases', id), sure({ text: l[0], jyutping: l[1], english: l[2], note: l[3] ?? '', typed: l[0], better: null, tags: [], learn: false, own: {}, state: 'ready', problem: '', row: null, made: now - i, changed: now, ...more })); }
  return ids;
};
