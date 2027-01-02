// Stand-ins for the Cantonese app's server (functions/cantonese). Nothing is sent anywhere: the phrases are from the small
// list here, the voice is made up (test/cantonese/voice.mjs), and what is “heard” is what the made-up speaker was told to say.
// sessionStorage.mockCantonese: 'down' answers nothing, 'deaf' can't listen.
import { collection, doc, getDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../../src/lib/firebase';
import { wavOf } from '../../functions/pronunciation/measure.js';
import { compareHeard, heardChars } from '../../functions/cantonese/heard.js';
import { withSounds } from '../../functions/cantonese/sounds.js';
import { readingsOf } from '../../functions/cantonese/readings.js';
import { hasHan, isHan } from '../../functions/cantonese/jyutping.js';
import { checkReplies, keyOf, withReplies } from '../../functions/cantonese/replies-core.js';
import { otherVoice } from '../../functions/cantonese/voice-choice.js';
import { say } from '../cantonese/voice.mjs';

type Line = [text: string, jyutping: string, english: string, note?: string, better?: { text: string; jyutping: string; english: string; why: string }];
export const LINES: Line[] = [
  ['唔該', 'm4 goi1', 'Thank you / Excuse me', 'For a service or a small favour, and to get past somebody. For a present, people say 多謝 (do1 ze6).'],
  ['我想要杯凍檸茶', 'ngo5 soeng2 jiu3 bui1 dung3 ning2 caa4', 'I’d like an iced lemon tea', '', { text: '唔該，凍檸茶', jyutping: 'm4 goi1 dung3 ning2 caa4', english: 'An iced lemon tea, please', why: 'Shorter, and how most people order.' }],
  ['你食咗飯未呀？', 'nei5 sik6 zo2 faan6 mei6 aa3', 'Have you eaten yet? (a friendly hello)', 'Said to people you know, around a mealtime.'],
  ['洗手間喺邊度呀？', 'sai2 sau2 gaan1 hai2 bin1 dou6 aa3', 'Where’s the toilet?'],
  ['今日好熱呀', 'gam1 jat6 hou2 jit6 aa3', 'It’s really hot today'],
  ['聽日見', 'ting1 jat6 gin3', 'See you tomorrow'],
  ['幾多錢呀？', 'gei2 do1 cin2 aa3', 'How much is it?'],
  ['我哋聽日去邊度食飯呀？', 'ngo5 dei6 ting1 jat6 heoi3 bin1 dou6 sik6 faan6 aa3', 'Where shall we eat tomorrow?'],
  ['早晨', 'zou2 san4', 'Good morning'],
  ['唔使客氣', 'm4 sai2 haak3 hei3', 'You’re welcome', 'After thanks. Shorter, with friends: 唔使 (m4 sai2).'],
  ['對唔住', 'deoi3 m4 zyu6', 'Sorry', 'A real apology. To get past somebody or to get attention, people say 唔好意思 (m4 hou2 ji3 si1).'],
  ['埋單', 'maai4 daan1', 'The bill, please', 'To the waiter, often with 唔該 (m4 goi1) first.'],
  ['等一陣', 'dang2 jat1 zan6', 'Wait a moment', 'On its own it can sound short. 唔該等等 (m4 goi1 dang2 dang2) is softer.'],
  ['冇問題', 'mou5 man6 tai4', 'No problem', 'When somebody asks for something: sure, that’s fine. After thanks, people say 唔使客氣 (m4 sai2 haak3 hei3).'],
  ['好好食', 'hou2 hou2 sik6', 'It’s delicious'],
  ['我哋走啦', 'ngo5 dei6 zau2 laa1', 'Let’s go (said to friends)'],
  ['我聽唔明', 'ngo5 teng1 m4 ming4', 'I don’t understand (what you said)'],
];
/** What people say back, as AI might answer. back: a phrase above, by its characters, or a short turn. */
type Answer = [text: string, jyutping: string, english: string, when?: string, back?: string | [string, string, string]];
export const ANSWERS: Record<string, Answer[]> = {
  唔該: [['唔使', 'm4 sai2', 'That’s all right']],
  '我想要杯凍檸茶': [['要唔要少甜呀？', 'jiu3 m4 jiu3 siu2 tim4 aa3', 'Would you like it less sweet?', 'The waiter, before writing it down.', ['少甜，唔該', 'siu2 tim4 m4 goi1', 'Less sweet, please']], ['仲要唔要嘢食呀？', 'zung6 jiu3 m4 jiu3 je5 sik6 aa3', 'Anything to eat as well?', '', ['唔使喇，唔該', 'm4 sai2 laa3 m4 goi1', 'No, thank you']]],
  '你食咗飯未呀？': [['食咗喇，你呢？', 'sik6 zo2 laa3 nei5 ne1', 'Yes, I have. And you?', '', ['我都食咗', 'ngo5 dou1 sik6 zo2', 'So have I']], ['未呀', 'mei6 aa3', 'Not yet', 'Somebody who may like to eat with you.']],
  '洗手間喺邊度呀？': [['喺嗰邊', 'hai2 go2 bin1', 'It’s over there', '', '唔該'], ['直行轉左', 'zik6 haang4 zyun3 zo2', 'Straight on, then left', '', '唔該']],
  '今日好熱呀': [['係呀，好熱', 'hai6 aa3 hou2 jit6', 'Yes, it is']],
  '聽日見': [['好呀，聽日見', 'hou2 aa1 ting1 jat6 gin3', 'OK, see you tomorrow']],
  '幾多錢呀？': [['二十八蚊', 'ji6 sap6 baat3 man1', 'Twenty-eight dollars', 'In a shop or at a stall.', ['好，唔該', 'hou2 m4 goi1', 'OK, thank you']]],
  '我哋聽日去邊度食飯呀？': [['飲茶好唔好呀？', 'jam2 caa4 hou2 m4 hou2 aa3', 'How about dim sum?', '', ['好呀', 'hou2 aa1', 'Good idea']], ['你想食咩呀？', 'nei5 soeng2 sik6 me1 aa3', 'What would you like to eat?']],
  早晨: [['早晨', 'zou2 san4', 'Good morning']],
  對唔住: [['唔緊要', 'm4 gan2 jiu3', 'It doesn’t matter']],
  好好食: [['食多啲啦', 'sik6 do1 di1 laa1', 'Have some more', 'The person who cooked it.']],
  冇問題: [['唔該晒', 'm4 goi1 saai3', 'Thanks a lot', '', '唔使客氣']],
};
/** Checked and kept by the real code, as on the server. */
function answersTo(p: any, phrases: any[]) {
  const back = (b?: Answer[4]) => (typeof b === 'string' ? { k: phrases.findIndex((x) => x.text === b), text: '', jyutping: '', english: '' } : { k: -1, text: b?.[0] ?? '', jyutping: b?.[1] ?? '', english: b?.[2] ?? '' });
  const { replies, issues } = checkReplies(p, { replies: (ANSWERS[p.text] ?? []).map(([text, jyutping, english, when = '', b]) => ({ text, jyutping, english, when, back: back(b) })) }, phrases);
  if (issues.length) throw Error(issues.join('; '));
  return { replies: withReplies(p, replies), repliesFor: keyOf(p) };
}
const uid = async () => (await import('./auth')).getAuth().currentUser!.uid;
const at = (u: string, kind: string, id: string) => doc(db as never, 'cantonese', u, kind, id);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const VOICES = [{ id: 'google:yue-HK-made-up', name: 'Mei', service: 'Google', about: 'Woman, clear and calm' }, { id: 'google:yue-HK-made-up-low', name: 'Lok', service: 'Google', about: 'Man, lower' }];
const url = (x: Float32Array, rate: number) => { const b: Uint8Array = wavOf(x, rate); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return 'data:audio/wav;base64,' + btoa(s); };
const sure = (v: unknown) => JSON.parse(JSON.stringify(v));

/** What the made-up speaker says into the microphone next. other: { 2: '東' } said as another word; missing: [3] left out. */
type Speech = { jyutping: string; text: string; how?: object; other?: Record<number, string>; missing?: number[] };
let next: Speech | null = null, heardLast: { start: number; end: number }[] = [];
const speakNext = (s: Speech) => {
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
(window as any).__cantoneseSays = speakNext;

export async function answer(name: string, d: any): Promise<unknown> {
  const u = await uid(), fault = sessionStorage.getItem('mockCantonese');
  ((window as any).__cantonese ??= []).push({ name, ...d, ...(d?.audio ? { audio: d.audio.length } : {}) });
  if (fault === 'down') throw Error('internal');
  await wait(60);
  if (name === 'cantoneseFill') {
    for (const id of d.phrases) {
      const p = (await getDoc(at(u, 'phrases', id))).data() as any, typed = (p.typed || p.text).trim(), l = LINES.find(([t, , e]) => t.replace(/[？，]/g, '') === typed.replace(/[？?，,]/g, '') || e.toLowerCase().startsWith(typed.toLowerCase().replace(/[.?!]$/, '')));
      if (!l) { await updateDoc(at(u, 'phrases', id), { state: 'failed', problem: 'We couldn’t fill this in. Check the spelling, then try again.' }); continue; }
      await updateDoc(at(u, 'phrases', id), sure({ text: p.own?.text ? p.text : hasHan(typed) ? typed : l[0], jyutping: p.own?.jyutping ? p.jyutping : l[1], english: p.own?.english ? p.english : l[2], ...(p.own?.note ? {} : { note: l[3] ?? '' }), better: l[4] ?? null, state: 'ready', problem: '' }));
    }
    return { done: d.phrases, failed: [] };
  }
  if (name === 'cantoneseReplies') {
    await wait(300);
    const all = (await getDocs(collection(db as never, 'cantonese', u, 'phrases'))).docs.map((x) => ({ ...(x.data() as any), id: x.id })).filter((p) => !p.hidden && p.text);
    for (const p of all.filter((x) => d.phrases.includes(x.id))) await updateDoc(at(u, 'phrases', p.id), sure(answersTo(p, all)));
    return { done: d.phrases, failed: [] };
  }
  if (name === 'cantoneseSpeak') {
    await wait(Number(sessionStorage.getItem('mockVoiceWait')) || 0); // a voice that takes its time
    if (d.second) { const home = doc(db as never, 'cantonese', u), s = ((await getDoc(home)).data() ?? {}) as any, main = s.voice ?? VOICES[0].id; d = { ...d, second: false, voice: s.voice2 && s.voice2 !== main ? s.voice2 : otherVoice(VOICES, main) }; await setDoc(home, { voice2: d.voice }, { merge: true }); return { ...((await answer(name, d)) as object), voice: d.voice }; }
    if (d.phrases) { const sounds: Record<string, string> = {}; for (const id of d.phrases) sounds[id] = ((await answer(name, { phrase: id, voice: d.voice })) as any).sound; return { sounds, made: d.phrases.length, failed: [] }; }
    const p = d.number ?? d.other ?? (await getDoc(at(u, 'phrases', d.phrase))).data() as any, voice = d.voice || 'google:yue-HK-made-up', id = `${d.number ? 'number-' + d.number.jyutping.replace(/ /g, '') : d.phrase}~${voice}${d.other ? '~' + d.other.jyutping.replace(/ /g, '') : ''}`;
    // A voice that doesn't say where its syllables are, until its sound is listened to (sessionStorage.mockTimes: 'later', or 'lost' when that finds nothing).
    const times = sessionStorage.getItem('mockTimes'), made = say(p.jyutping, { middle: voice.includes('low') ? 118 : 205, throat: 1.12, pace: 0.25, rate: 24000 });
    if (d.timing) { await wait(400); await updateDoc(at(u, 'sounds', id), sure({ spans: times === 'lost' ? null : made.spans, joined: [], timed: Date.now() })); return { sound: id, timed: times !== 'lost' }; }
    await setDoc(at(u, 'sounds', id), { phrase: d.number ? '' : d.phrase, voice, text: p.text, jyutping: p.jyutping, audio: url(made.samples, 24000), seconds: made.samples.length / 24000, spans: times ? null : made.spans, read: 'jyutping', made: Date.now() });
    return { sound: id, made: true };
  }
  if (name === 'cantoneseVoices') return { voices: VOICES, problems: [] };
  if (name === 'cantoneseHear') {
    if (fault === 'deaf') throw Error('We couldn’t reach the speech service. Try again in a minute.');
    await wait(350);
    const p = d.other ?? (await getDoc(at(u, 'phrases', d.phrase))).data() as any, chars = [...(next?.text ?? p.text)].filter(isHan);
    const words = chars.flatMap((c, i) => (next?.missing?.includes(i) ? [] : [{ text: next?.other?.[i] ?? c, ...(heardLast[i] ? { start: heardLast[i].start + 0.25, end: heardLast[i].end + 0.25 } : {}) }]));
    // Two made-up listeners who agree, and a third that marks the same syllables low: the real code decides what that means.
    const one = compareHeard({ text: p.text, jyutping: p.jyutping }, heardChars(words as never, readingsOf)).map((h) => { const { start: _s, end: _e, ...rest } = h; return rest; });
    return { text: words.map((w) => w.text).join(''), heard: withSounds([one, one] as never, one.map((h, i) => ({ i, score: h.state === 'other' ? 20 : 92 }))), second: null };
  }
  // A made-up sheet of three rows. functions/cantonese/sheet.js itself is checked with a made-up Google (test/cantonese/sheet.test.mjs).
  if (name === 'cantoneseSheet') {
    const home = doc(db as never, 'cantonese', u), sheet = ((await getDoc(home)).data() as any)?.sheet, only = fault === 'viewer', rows: [string, string, string][] = [['飲茶', 'jam2 caa4', 'have dim sum / drink tea'], ['落雨喇', 'lok6 jyu5 laa3', 'It’s raining now'], ['唔該', 'm4 goi1', 'Thank you']];
    const bring = async () => { let added = 0; for (const [i, r] of rows.entries()) { const all = LINES.findIndex((l) => l[0] === r[0]), ref = at(u, 'phrases', all >= 0 ? 'p' + all : 's' + i), had = (await getDoc(ref)).exists(); if (!had) { added++; await setDoc(ref, sure({ text: r[0], jyutping: r[1], english: r[2], note: '', typed: r[0], better: null, tags: [], learn: false, own: { text: 'sheet', jyutping: 'sheet', english: 'sheet' }, state: 'ready', problem: '', row: { n: i + 2, gone: false, added: false }, made: Date.now() - i, changed: Date.now() })); } } await setDoc(home, { sheet: { readAt: Date.now() } }, { merge: true }); return { added, changed: 0, gone: 0, filling: [], odd: [{ n: 9, what: 'jyutping' }] }; };
    if (d.do === 'account') return { email: 'cantonese@example.iam.gserviceaccount.com' };
    if (d.do === 'look') { if (!/docs\.google\.com/.test(d.link)) throw Error('This doesn’t look like a link to a Google sheet. Open the sheet and copy its address.'); return { id: 'made-up', tab: 0, title: 'My Cantonese', tabTitle: 'Phrases', tabs: [{ id: 0, title: 'Phrases' }, { id: 1, title: 'Notes' }], columns: { cantonese: 0, jyutping: 1, english: 2 }, head: ['Cantonese', 'Jyutping', 'English'], sample: rows, rows: 3, editor: !only }; }
    if (d.do === 'link') { await setDoc(home, { sheet: { id: 'made-up', tab: 0, title: 'My Cantonese', tabTitle: 'Phrases', columns: d.columns, editor: !only, progress: true, problem: '' } }, { merge: true }); return bring(); }
    if (d.do === 'read') return bring();
    if (d.do === 'write') { if (!sheet?.progress) return { written: 0, rows: 0, wroteAt: 0 }; await setDoc(home, { sheet: { wroteAt: Date.now() } }, { merge: true }); return { written: 1, rows: 3, wroteAt: Date.now() }; }
    if (d.do === 'unlink') { await setDoc(home, { sheet: null }, { merge: true }); return {}; }
  }
  throw Error('There is no stand-in for ' + name);
}
/** The phrases already there, for a test: window.__cantoneseSeed(['唔該', …], { learn, tags }). */
(window as any).__cantoneseSeed = async (texts: string[] = LINES.map((l) => l[0]), more: object = {}) => {
  const u = await uid(), now = Date.now(), ids: string[] = [];
  for (const [i, t] of texts.entries()) { const l = LINES.find((x) => x[0] === t)!, id = 'p' + LINES.indexOf(l); ids.push(id); await setDoc(at(u, 'phrases', id), sure({ text: l[0], jyutping: l[1], english: l[2], note: l[3] ?? '', typed: l[0], better: null, tags: [], learn: false, own: {}, state: 'ready', problem: '', row: null, made: now - i, changed: now, ...more })); }
  return ids;
};

/** The owner's own account, signed in, with every phrase above and three weeks of practice. Nothing here is a real person's:
 *  the practice is made up, always the same, through the app's own spacing. `speaker`: a made-up learner speaks into the
 *  microphone, mostly well and with a slip now and then. localStorage.cantoneseMic = 'real' turns the real microphone on. */
export async function seedOwner() {
  const { OWNER_EMAIL: OWNER } = await import('../../src/lib/phonAudio');
  const { mockSignInTeacher } = await import('./auth'), { persist, load } = await import('./store') as any;
  localStorage.clear(); sessionStorage.clear(); mockSignInTeacher('Owner');
  const all = load('mockauth', {}); all.teacher1.email = OWNER; persist('mockauth', all); sessionStorage.setItem('mockuid', 'teacher1');
  await setDoc(doc(db as never, 'users', 'teacher1'), { role: 'teacher', displayName: 'Owner', email: OWNER });
  const { applyAttempt } = await import('../../src/flash/evidence'), { levelOf } = await import('../../functions/cantonese/levels.js');
  let n = 7; const chance = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const DAY = 864e5, now = Date.now(), tagged: Record<string, string[]> = { 我想要杯凍檸茶: ['food'], 你食咗飯未呀: ['food', 'friends'], 埋單: ['food'], 好好食: ['food'], 我哋聽日去邊度食飯呀: ['food', 'friends'], 我哋走啦: ['friends'], 聽日見: ['friends'], '洗手間喺邊度呀': ['out and about'], 幾多錢呀: ['out and about'] }, learn = new Set(['唔該', '早晨', '埋單', '洗手間喺邊度呀']);
  const study: Record<'speak' | 'read', Record<string, any>> = { speak: {}, read: {} }, bare = (t: string) => t.replace(/[？，]/g, '');
  for (const [i, l] of LINES.entries()) await setDoc(at('teacher1', 'phrases', 'p' + i), sure({ text: l[0], jyutping: l[1], english: l[2], note: l[3] ?? '', typed: l[0], better: l[4] ?? null, tags: tagged[bare(l[0])] ?? [], learn: learn.has(bare(l[0])), own: {}, state: 'ready', problem: '', row: null, made: now - 22 * DAY + i * 36e5, changed: now }));
  // What people say back is there for the phrases met first. The rest is asked for when they are opened or practised.
  const every = LINES.map((l, i) => ({ id: 'p' + i, text: l[0], jyutping: l[1], english: l[2] })); for (const p of every.slice(0, 7)) await updateDoc(at('teacher1', 'phrases', p.id), sure(answersTo(p, every)));
  const SIGNS = { 1: 'low', 2: 'rise', 3: 'high', 4: 'fall', 5: 'rise', 6: 'high' } as Record<number, string>;
  for (let d = 21; d >= 1; d--) {
    if (chance() < 0.28) continue; // a day without
    const start = new Date(now - d * DAY); start.setHours(chance() < 0.5 ? 8 : 19, Math.floor(chance() * 50), 0, 0);
    let t = start.getTime(), spent = 0; const session = 'demo' + d, met = Math.min(LINES.length - 3, 3 + Math.floor((22 - d) * 0.75));
    const put = async (e: any) => { await setDoc(at('teacher1', 'events', `e${d}-${t}`), sure({ at: t, zone: 'Europe/London', session, hard: [], result: '', logged: '', ...e })); t += (e.seconds + 2) * 1000; spent += e.seconds; };
    for (let i = 0; i < met; i++) {
      const id = 'p' + i, l = LINES[i], was = study.speak[id], about = { phrase: id, text: l[0], jyutping: l[1], english: l[2].replace(/ \(.*/, '').split(' / ')[0] };
      if (was && was.due > t) continue;
      if (was?.seen && chance() < 0.25) continue;
      const hardOne = i % 5 === 3, good = chance() < (hardOne ? 0.45 : 0.86), did = ['flashcard-understand', 'choice', 'flashcard-say'][(was?.seen ?? 0) % 3], a = { id: `demo${d}-${i}`, card: id, mode: 'learn', kind: 'self' as const, dir: 'back' as const, help: 'none' as const, out: good ? ('good' as const) : ('again' as const) };
      study.speak[id] = applyAttempt(was, a, t);
      if (did === 'flashcard-say') {
        const said = l[1].split(' '), off = said.findIndex((x, k) => !good && /[124]$/.test(x) && k > 0);
        await put({ ...about, did: 'said', unsure: [], level: levelOf(was), seconds: 9 + Math.floor(chance() * 8), result: off < 0 ? 'clear' : 'some parts unclear', hard: off < 0 ? [] : [{ i: off, syllable: said[off], what: 'tone', tone: +said[off].slice(-1), sign: SIGNS[+said[off].slice(-1)] }] });
      }
      await put({ ...about, did, result: did === 'choice' ? (good ? 'right' : 'wrong') : good ? 'got it' : 'again', level: levelOf(study.speak[id]), seconds: 8 + Math.floor(chance() * 16) });
      if (learn.has(bare(l[0])) && (!study.read[id] || study.read[id].due <= t)) { study.read[id] = applyAttempt(study.read[id], { ...a, id: a.id + 'r', out: chance() < 0.75 ? 'good' : 'again' }, t); await put({ ...about, did: 'flashcard-read', read: true, result: study.read[id].box ? 'got it' : 'again', level: levelOf(study.read[id]), seconds: 6 + Math.floor(chance() * 8) }); }
    }
    if (spent) await put({ did: 'session', phrase: '', text: '', jyutping: '', english: '', seconds: spent });
  }
  await setDoc(at('teacher1', 'study', 'speak'), sure({ cards: study.speak })); await setDoc(at('teacher1', 'study', 'read'), sure({ cards: study.read }));
  localStorage.setItem('cantoneseMic', 'made-up');
}
// In the demo the made-up learner says whichever phrase is asked for: the log knows which.
if (localStorage.getItem('cantoneseMic') === 'made-up') {
  let times = 0;
  const open = () => { for (const k of Object.keys(localStorage).filter((x) => x.startsWith('cantonese-log::'))) { const e = JSON.parse(localStorage.getItem(k)!).open?.filter((x: any) => x.did === 'said').at(-1); if (e) return e; } return null; };
  const again = async () => {
    const e = open(); if (!e) throw Error('nothing to say');
    const said = e.jyutping.split(' '), turn = times++, k = (turn * 2 + 1) % said.length, other = +said[k].slice(-1) === 1 ? 3 : +said[k].slice(-1) === 2 ? 4 : 1;
    speakNext({ jyutping: e.jyutping, text: e.text, how: { noise: 0.004, seed: 11 + turn, ...(turn % 3 === 2 ? {} : { tones: said.map((_: string, i: number) => (i === k ? other : undefined)) }), ...(turn % 2 ? { gaps: { [Math.max(0, k - 1)]: 0.2 } } : {}) }, ...(turn % 3 === 1 && e.text.includes('食') ? { other: { [[...e.text].filter(isHan).indexOf('食')]: '事' } } : {}) });
    const speak = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = again as never;
    return speak.call(navigator.mediaDevices, { audio: true });
  };
  if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = again as never;
}
