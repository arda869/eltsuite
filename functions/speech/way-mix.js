import { roomSound, turnGaps } from './ways.js';

const RATE = 24000;
/** Where each turn of a listening starts, in seconds. lines: { speaker, text }. */
export function turnStarts(seconds, lines, way) {
  const gaps = turnGaps(lines.map((line, i) => ({ who: line.speaker, text: line.text, seconds: seconds[i] })), way), starts = [];
  let end = 0;
  seconds.forEach((length, i) => { const at = Math.max(starts[i - 1] ?? 0, Math.round((end + gaps[i]) * RATE) / RATE); starts.push(at); end = at + length; });
  return starts;
}
/** The takes put together (16-bit, 24 kHz): people may talk over each other, and Fast and messy has a quiet room. */
export function mixTurns(takes, starts, way) {
  const length = Math.round((Math.max(0, ...takes.map((take, i) => starts[i] + take.length / 2 / RATE)) + 0.25) * RATE);
  const sum = new Float32Array(length);
  takes.forEach((take, i) => { const from = Math.round(starts[i] * RATE); for (let n = 0; n < take.length / 2; n++) sum[from + n] += take.readInt16LE(n * 2); });
  if (way === 'messy') { const room = roomSound(RATE); for (let n = 0; n < length; n++) sum[n] += room[n % room.length] * 32768; }
  const pcm = Buffer.alloc(length * 2);
  for (let n = 0; n < length; n++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sum[n]))), n * 2);
  return pcm;
}
