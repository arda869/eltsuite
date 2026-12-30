import { evenGain } from '../lib/loudness';
import type { Clip, Project, Track } from '../lib/mix';
import { reduceEcho } from '../lib/sound';
import { cleanNoise, type Mixer } from '../lib/soundJobs';
import { canEven } from '../lib/listening';

/** A project as it is heard, without an open editor: each track cleaned, each voice evened out. `raw` holds the sounds as
 *  recorded; the cleaned ones are added to `sounds`. */
export async function heardOf(p: Project, sounds: Record<string, Float32Array>, raw: Record<string, Float32Array>, rate: number, mixer: Mixer): Promise<{ project: Project; sources: Record<string, Float32Array> }> {
  const tracks: Track[] = [];
  for (const t of p.tracks) {
    const clips: Clip[] = [];
    for (const c of t.clips) {
      const key = `${c.src}~${t.noise}~${t.echo}`;
      if (!raw[c.src] || (!t.noise && !t.echo)) { clips.push(c); continue; }
      sounds[key] ??= reduceEcho(await cleanNoise(raw[c.src], rate, t.noise), rate, t.echo);
      clips.push({ ...c, src: key });
    }
    const as = { ...t, clips };
    tracks.push(t.even && canEven(t) ? { ...as, level: evenGain(await mixer.loudness(as, sounds)) } : as);
  }
  return { project: { ...p, tracks }, sources: sounds };
}
