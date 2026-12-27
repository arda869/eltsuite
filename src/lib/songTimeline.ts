import { songScriptLines } from './songScript';
import { toMono } from './sound';
import type { Project, Track } from './mix';
import type { SongStems } from './songs';

// A song on a recording's timeline: its vocals and its backing on tracks of their own, or one track when they were
// never separated, and its words along it. Nothing already there moves.
const track = (id: string, name: string, clip: Track['clips'][number], songRole?: Track['songRole']): Track => ({ id, name, kind: 'voice', clips: [clip], gain: 1, mute: false, solo: false, noise: 0, echo: 0, ...(songRole ? { songRole } : {}) });
/** One channel at the recording's own rate. */
function atRate(b: AudioBuffer, rate: number): Float32Array {
  const data = toMono(b);
  if (b.sampleRate === rate) return data;
  const out = new Float32Array(Math.round(data.length * rate / b.sampleRate));
  for (let i = 0; i < out.length; i++) { const pos = i * b.sampleRate / rate, j = Math.floor(pos), a = pos - j; out[i] = (data[j] || 0) * (1 - a) + (data[j + 1] || 0) * a; }
  return out;
}
export function songTimeline(project: Project, song: { buffer: AudioBuffer; title: string; lyrics: string; stems?: SongStems }, at: number, rate: number, id: () => string) {
  const sources: { id: string; name: string; samples: Float32Array }[] = [], tracks: Track[] = [];
  const add = (b: AudioBuffer, name: string, called: string, role?: Track['songRole']) => {
    const src = id(), samples = atRate(b, rate);
    sources.push({ id: src, name, samples });
    tracks.push(track(id(), called, { id: id(), src, a: 0, b: samples.length / rate, at, gain: 1, fx: '', fadeIn: 0, fadeOut: 0 }, role));
  };
  if (song.stems) {
    const plain = !project.tracks.some((t) => ['Vocals', 'Backing'].includes(t.name));
    for (const role of ['vocals', 'instrumental'] as const) { const part = role === 'vocals' ? 'Vocals' : 'Backing', name = `${song.title} · ${part}`; add(song.stems[role], name, plain ? part : name, role); }
  } else add(song.buffer, song.title, song.title);
  const lines = songScriptLines(song.lyrics, at, song.stems ? song.buffer.duration : sources[0].samples.length / rate).map((l) => ({ id: id(), ...l, track: tracks[0].id }));
  return { project: { ...project, tracks: [...project.tracks, ...tracks], lines: [...project.lines, ...lines] }, sources };
}
