import type { ScriptLine } from './archive';
import type { Marker } from './mix';

// The files a teacher can take out of a recording: the sound as WAV, and its words as text and as captions.

export function wavFile(x: Float32Array, rate: number): Blob {
  const head = new DataView(new ArrayBuffer(44)), bytes = x.length * 2;
  const word = (at: number, s: string) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); head.setUint32(4, 36 + bytes, true); word(8, 'WAVEfmt ');
  head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
  head.setUint32(24, rate, true); head.setUint32(28, rate * 2, true); head.setUint16(32, 2, true); head.setUint16(34, 16, true);
  word(36, 'data'); head.setUint32(40, bytes, true);
  const pcm = new Uint8Array(bytes);
  for (let i = 0; i < x.length; i++) {
    const v = Math.max(-1, Math.min(1, x[i])), n = Math.round(v < 0 ? v * 0x8000 : v * 0x7fff);
    pcm[i * 2] = n & 255;
    pcm[i * 2 + 1] = (n >> 8) & 255;
  }
  return new Blob([head.buffer as ArrayBuffer, pcm as unknown as BlobPart], { type: 'audio/wav' });
}

const length = (s: number) => { const t = Math.round(s); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
export function scriptFile(o: { title: string; place: string; seconds: number; lines: ScriptLine[] }): string {
  return [o.title, [o.place, length(o.seconds)].filter(Boolean).join(' · '), '', ...o.lines.map((l) => (l.who ? `${l.who}: ` : '') + l.text.trim())].join('\r\n') + '\r\n';
}

const ROW = 42;
// Words in rows of about 42 characters.
function rows(text: string): string[] {
  const out: string[] = [];
  for (const w of text.trim().split(/\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + 1 + w.length <= ROW) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
  }
  // Two rows of much the same length read better than a long one and a word.
  if (out.length === 2) {
    const all = `${out[0]} ${out[1]}`, mid = all.length / 2;
    const cuts = [...all.matchAll(/ /g)].map((m) => m.index!).filter((i) => i <= ROW && all.length - i - 1 <= ROW).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    if (cuts.length) return [all.slice(0, cuts[0]), all.slice(cuts[0] + 1)];
  }
  return out;
}
export type Caption = { a: number; b: number; who?: string; rows: string[] };
// One caption for each timed line and sound cue. A longer one becomes several that share its time by length.
// lead: words put before the first row (SRT names the speaker there), counted in the row.
export function captions(lines: ScriptLine[], total: number, lead: (who: string) => string = () => ''): Caption[] {
  const timed = lines.filter((l) => l.t !== null && l.text.trim()).sort((x, y) => (x.t as number) - (y.t as number));
  return timed.flatMap((l, i) => {
    const a = l.t as number, b = Math.max(a + 0.1, l.e ?? (timed[i + 1]?.t as number | undefined) ?? total);
    const all = rows((l.who ? lead(l.who) : '') + l.text);
    const parts: string[][] = [];
    for (let k = 0; k < all.length; k += 2) parts.push(all.slice(k, k + 2));
    const size = parts.map((p) => p.join(' ').length), whole = size.reduce((n, v) => n + v, 0);
    let from = a;
    return parts.map((p, k) => {
      const to = k === parts.length - 1 ? b : from + ((b - a) * size[k]) / whole;
      const c = { a: from, b: to, ...(l.who ? { who: l.who } : {}), rows: p };
      from = to;
      return c;
    });
  });
}
const stamp = (s: number, dot: string) => {
  const ms = Math.max(0, Math.round(s * 1000)), two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${dot}${String(ms % 1000).padStart(3, '0')}`;
};
const safe = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function vttFile(lines: ScriptLine[], total: number, points: Marker[] = []): string {
  const cues = captions(lines, total).map((c) => ({ t: c.a, text: `${stamp(c.a, '.')} --> ${stamp(c.b, '.')}\n${c.who ? `<v ${safe(c.who)}>` : ''}${c.rows.map(safe).join('\n')}` }));
  const notes = points.filter((m) => m.pause).map((m) => ({ t: m.t, text: `NOTE Pause point at ${stamp(m.t, '.')}: ${(m.ask?.trim() || m.name).replace(/\s+/g, ' ').replace(/-->/g, '→')}` }));
  return ['WEBVTT', ...[...notes, ...cues].sort((a, b) => a.t - b.t).map((x) => x.text)].join('\n\n') + '\n';
}
export function srtFile(lines: ScriptLine[], total: number): string {
  return captions(lines, total, (who) => `${who}: `).map((c, i) => `${i + 1}\r\n${stamp(c.a, ',')} --> ${stamp(c.b, ',')}\r\n${c.rows.join('\r\n')}\r\n`).join('\r\n');
}
export const fileName = (title: string) => (title.trim() || 'Recording').replace(/[\\/:*?"<>|]/g, '');

// An MP3 is made of whole frames with a little silence before the sound. A first frame that says how much is extra
// lets players leave it out, so the file is as long as the recording. Anything unexpected keeps the file as it is.
const KBPS1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], KBPS2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
export async function exactMp3(mp3: Blob, seconds: number): Promise<Blob> {
  const b = new Uint8Array(await mp3.arrayBuffer());
  let frames = 0, i = 0, size = 0, rate = 0, one = false, first = 0;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff || (b[i + 1] & 0xe6) !== 0xe2) return mp3;
    one = ((b[i + 1] >> 3) & 3) === 3;
    rate = [44100, 48000, 32000][(b[i + 2] >> 2) & 3] / (one ? 1 : 2);
    const kbps = (one ? KBPS1 : KBPS2)[b[i + 2] >> 4];
    if (!rate || !kbps) return mp3;
    size = Math.floor(((one ? 144000 : 72000) * kbps) / rate) + ((b[i + 2] >> 1) & 1);
    first ||= size;
    i += size;
    frames++;
  }
  const mono = b[3] >> 6 === 3, at = 4 + (one ? (mono ? 17 : 32) : mono ? 9 : 17), before = 576;
  const after = frames * (one ? 1152 : 576) - before - Math.round(seconds * rate);
  if (!frames || first < at + 41 || after < 0 || after > 4095) return mp3;
  const head = new Uint8Array(first), v = new DataView(head.buffer), say = (o: number, s: string) => [...s].forEach((c, k) => { head[o + k] = c.charCodeAt(0); });
  head.set(b.subarray(0, 4));
  head[2] &= ~2; // no padding byte
  head[1] |= 1; // no checksum
  const whole = head.subarray(0, first - ((b[2] >> 1) & 1));
  say(at, 'Info');
  v.setUint32(at + 4, 3); // frames and bytes follow
  v.setUint32(at + 8, frames);
  v.setUint32(at + 12, b.length + whole.length);
  say(at + 16, 'LAME3.100');
  head[at + 16 + 21] = before >> 4;
  head[at + 16 + 22] = ((before & 15) << 4) | (after >> 8);
  head[at + 16 + 23] = after & 255;
  return new Blob([whole, b], { type: 'audio/mpeg' });
}
