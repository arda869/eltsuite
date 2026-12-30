import { clipEnd, type Line, type Project, type Track } from './mix';
import type { ScriptLine } from './archive';
export function effectCaption(label: string) {
  const text = label.trim().replace(/^\((.*)\)$/, '$1');
  return `(${text === 'Phone ringing' ? 'phone rings' : text.toLowerCase()})`;
}
/** The script, each line with the line of the project it came from. A sound’s caption has none. */
export function scriptRows(p: Project): (ScriptLine & { id?: string })[] {
  const voices = p.tracks.filter(t => t.kind === 'voice');
  const solo = p.tracks.some(t => t.solo);
  const lines: (ScriptLine & { id?: string })[] = p.lines.filter(l => l.text.trim()).map(l => {
    const track = p.tracks.find(t => t.id === l.track);
    const who = track?.songRole === 'vocals' ? '' : track ? track.name.trim() : l.who || (voices.length > 1 ? voices[0]?.name : '');
    return { id: l.id, text: l.text.trim(), t: +l.a.toFixed(2), e: +l.b.toFixed(2), ...(who && !/^\([^)]*\)$/.test(l.text.trim()) ? { who } : {}) };
  });
  for (const t of p.tracks.filter(t => t.kind === 'sfx' && !t.mute && (!solo || t.solo))) {
    for (const c of t.clips) if (c.caption?.trim() && c.gain > 0 && t.gain > 0) lines.push({ text: effectCaption(c.caption), t: +c.at.toFixed(2), e: +clipEnd(c).toFixed(2) });
  }
  return lines.sort((a,b) => (a.t ?? 0) - (b.t ?? 0));
}
export const recordingScript = (p: Project): ScriptLine[] => scriptRows(p).map(({ id: _, ...l }) => l);
/** A script kept with a sound that has no tracks, as lines: the first speaker has the sound’s own track, and each other one a track. */
export function timedLines(script: ScriptLine[], voice: Track, length: number, id: () => string, track: (name: string) => Track): { lines: Line[]; tracks: Track[] } {
  const byName = new Map<string, string>(), tracks: Track[] = [];
  const lines = script.map((l, i) => {
    const name = l.who || voice.name;
    if (!byName.has(name)) {
      if (!byName.size) { voice.name = name; byName.set(name, voice.id); }
      else { const t = track(name); tracks.push(t); byName.set(name, t.id); }
    }
    const a = l.t ?? (length * i / Math.max(1, script.length));
    const b = l.e ?? script[i+1]?.t ?? length;
    return { id: id(), text: l.text, who: l.who, track: byName.get(name), a, b: Math.max(a + .05, b), ...(l.t === undefined ? { untimed: true } : {}) };
  });
  return { lines, tracks };
}
export function recordingEditorUrl(classId: string, mediaId: string, archiveId = '') {
  const query = new URLSearchParams({ class: classId, media: mediaId });
  return `/media/recording/${encodeURIComponent(archiveId || 'lesson')}?${query}`;
}
