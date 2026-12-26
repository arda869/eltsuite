import type { ScriptLine } from '../lib/archive';
import { duration, end, type VideoProject } from './model';

// What Finish decides before it starts: the size, the format and how big the file will be.

export type VideoFormat = 'mp4' | 'webm';
export type CaptionChoice = 'script' | 'picture';
export type FinishChoices = { library: boolean; download: boolean; format: VideoFormat; width: number; height: number; smaller: boolean; captions: CaptionChoice; replace: boolean };

export const VIDEO_SIZES: [number, number, string][] = [
  [1920, 1080, 'Wide, full HD'],
  [1280, 720, 'Wide'],
  [720, 1280, 'Tall, for phones'],
  [720, 720, 'Square'],
];
export const sizeName = (w: number, h: number) => `${VIDEO_SIZES.find(([a, b]) => a === w && b === h)?.[2] ?? 'Your size'} · ${w} × ${h}`;
export const sameShape = (p: { width: number; height: number }, w: number, h: number) => Math.abs(p.width / p.height - w / h) < 0.01;

const SOUND_BITS = 128_000;
export const LIBRARY_LIMIT = 100 * 1024 * 1024;
// The longest video our servers turn into an MP4 (functions/video/convert.js has the same number, and how it was measured).
export const LONGEST_MP4 = 20 * 60;
// The picture's bit rate rises with its size. Smaller file is about a third of it, for sending.
export const pictureBits = (w: number, h: number, smaller = false) => Math.round((w * h >= 1920 * 1080 ? 8_000_000 : w * h > 720 * 720 ? 4_000_000 : 2_500_000) * (smaller ? 0.3 : 1));
export const sizeOf = (seconds: number, w: number, h: number, smaller = false) => Math.round((seconds * (pictureBits(w, h, smaller) + SOUND_BITS)) / 8);

// Where the last picture or video that shows ends.
export const pictureEnd = (p: VideoProject) => Math.max(0, ...p.tracks.filter((t) => t.kind === 'video' && !t.hidden).flatMap((t) => t.clips.map(end)));

// The caption clips as a script: each line at its time, from the tracks that show.
export const captionScript = (p: VideoProject): ScriptLine[] =>
  p.tracks
    .filter((t) => t.kind === 'caption' && !t.hidden)
    .flatMap((t) => t.clips)
    .filter((c) => c.text?.trim())
    .sort((a, b) => a.at - b.at)
    .map((c) => ({ t: Math.round(c.at * 100) / 100, e: Math.round(end(c) * 100) / 100, text: c.text!.trim().replace(/\s*\n\s*/g, ' ') }));

// “<title>, version B”, then C, D… for a copy of a copy.
export function nextVersion(title: string) {
  const m = /^(.*), version ([B-Y])$/.exec(title.trim());
  return m ? `${m[1]}, version ${String.fromCharCode(m[2].charCodeAt(0) + 1)}` : `${title.trim() || 'Video'}, version B`;
}

// Whether this browser can record an MP4 other players open: H.264 pictures with AAC sound, asked for by name
// (some browsers put other formats inside an .mp4).
const MP4 = ['video/mp4;codecs="avc1.640028,mp4a.40.2"', 'video/mp4;codecs="avc1.4d0028,mp4a.40.2"', 'video/mp4;codecs="avc1.42E01E,mp4a.40.2"'];
const WEBM = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
const can = (t: string) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t);
export const mp4Here = () => MP4.find(can);
export const recordAs = (format: VideoFormat) => (format === 'mp4' ? mp4Here() : undefined) ?? WEBM.find(can) ?? MP4.find(can);
// Too long, or too big to send, for our servers to turn into an MP4: it downloads as a WebM instead.
export const mp4Possible = (seconds: number, w: number, h: number, smaller: boolean) => !!mp4Here() || (seconds <= LONGEST_MP4 && sizeOf(seconds, w, h, smaller) <= LIBRARY_LIMIT);

export const minutes = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
export const lengthOf = (p: VideoProject) => duration(p);
