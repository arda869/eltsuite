import { NOISE_GAIN, plainWords, ROOM, roomSound, turnPlan } from './ways.js';

const RATE = 24000;
const planOf = (seconds, lines, way, keep) => turnPlan(lines.map((line, i) => ({ who: line.speaker, text: line.text, seconds: seconds[i], ...(line.begins ? { begins: line.begins } : {}) })), way, keep);
const startsOf = (seconds, plan) => {
  const starts = [];
  let end = 0;
  seconds.forEach((length, i) => { const at = Math.max(starts[i - 1] ?? 0, Math.round((end + plan[i].gap) * RATE) / RATE); starts.push(at); end = Math.max(end, at + length); });
  return starts;
};
/** Where each turn of a listening starts, in seconds. lines: { speaker, text, begins? }. */
export const turnStarts = (seconds, lines, way, keep) => startsOf(seconds, planOf(seconds, lines, way, keep));
/** How loud each take is, and how long its end fades: a listener's noise is quieter, and whoever is cut off drops away. */
function shapesOf(plan) {
  let host = 0;
  const shapes = plan.map((t) => ({ gain: t.how === 'over' ? NOISE_GAIN : 1, fade: 0 }));
  plan.forEach((t, i) => { if (t.how === 'over') return; if (t.fade) shapes[host].fade = t.fade; host = i; });
  return shapes;
}
/** The takes put together (16-bit, 24 kHz): people may talk over each other, and Fast and messy has a quiet room. */
export function mixTurns(takes, starts, way, shapes = []) {
  const length = Math.round((Math.max(0, ...takes.map((take, i) => starts[i] + take.length / 2 / RATE)) + 0.25) * RATE);
  const sum = new Float32Array(length);
  takes.forEach((take, i) => {
    const from = Math.round(starts[i] * RATE), n = take.length / 2, gain = shapes[i]?.gain ?? 1, fade = Math.min(n, Math.round((shapes[i]?.fade ?? 0) * RATE));
    // The same fade as Media Editor's (mix.ts).
    for (let k = 0; k < n; k++) sum[from + k] += take.readInt16LE(k * 2) * gain * (n - 1 - k < fade ? ((n - 1 - k) / fade) ** 2 : 1);
  });
  if (way === 'messy') { const room = roomSound(RATE); for (let n = 0; n < length; n++) sum[n] += room[n % room.length] * 32768; }
  const pcm = Buffer.alloc(length * 2);
  for (let n = 0; n < length; n++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sum[n]))), n * 2);
  return pcm;
}
/** The lesson's listening. If people can't be put over each other, they take turns with no room sound, and plain says so. */
export function putTogether(takes, lines, way, mix = mixTurns, keep = []) {
  const seconds = takes.map((take) => take.length / 48000);
  const as = (how) => { const plan = planOf(seconds, lines, how, keep), starts = startsOf(seconds, plan), shapes = shapesOf(plan); return { pcm: mix(takes, starts, how, shapes), starts, shapes }; };
  if (way !== 'messy') return { ...as(way), plain: false };
  try { return { ...as(way), plain: false }; }
  catch (error) { console.warn('The voices could not overlap', error); return { ...as('natural'), plain: true }; }
}
/** The same listening as Media Editor keeps one: a track for each voice, the room, and each line's own sound. */
export function tracksOf({ lines, durations, starts, voices, way, classId, mediaId, shapes = [], keep = [] }) {
  const names = [...new Set(lines.map((line) => line.speaker || 'Speaker 1'))], who = (line) => names.indexOf(line.speaker || 'Speaker 1');
  const track = (id, name, kind, clips, more) => ({ id, name, kind, clips, gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...more });
  const clip = (id, src, at, b, fadeIn = 0, fadeOut = 0) => ({ id, src, a: 0, b, at, gain: 1, fx: '', fadeIn, fadeOut });
  const end = Math.max(...starts.map((at, i) => at + durations[i])), room = [];
  for (let at = 0; at < end - 0.05; at += 12) room.push(clip(`room${room.length}`, ROOM, at, Math.min(12, end - at), at ? 0 : 0.3, end - at <= 12 ? Math.min(0.5, (end - at) / 2) : 0));
  return {
    v: 1,
    project: {
      tracks: [...names.map((name, n) => track(`voice${n}`, name, 'voice', lines.flatMap((line, i) => (who(line) === n ? [{ ...clip(`clip${i}`, `take${i}`, starts[i], durations[i], 0, shapes[i]?.fade ?? 0), gain: shapes[i]?.gain ?? 1 }] : [])))), ...(way === 'messy' ? [track('room', 'Room sound', 'sfx', room, { room: true })] : [])],
      lines: lines.map((line, i) => ({ id: `line${i}`, text: line.text, who: names[who(line)], track: `voice${who(line)}`, a: starts[i], b: starts[i] + durations[i], ai: { src: `take${i}`, voice: voices[i], accent: '', direction: '', way, words: plainWords(line.text), said: line.text, ...(line.begins ? { begins: line.begins } : {}) } })),
      gain: 1, loud: false, ...(keep.length ? { keep } : {}),
    },
    sources: lines.map((line, i) => ({ id: `take${i}`, name: `${names[who(line)]} · ${line.text.slice(0, 50)}`, classId, mediaId: `${mediaId}_t${i}`, len: durations[i], delay: 0 })),
  };
}
