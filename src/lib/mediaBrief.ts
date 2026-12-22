import { paperPlacement, type PaperPlacement } from './paperPlacement';
// Assets still to be made. An AI author can mark a picture, a recording, a song or a sound effect that a
// task needs but that does not exist yet, with a full brief. Pasting the SuiteScript never makes
// anything or uses any AI allowance: the teacher sees a placeholder in the right spot, opens the brief,
// and chooses Generate or Upload instead. Briefs are teacher-only (splitKey keeps them out of what
// learners receive).
//
//   @make(kind: "image", style: "Suite Ink", size: "4:3", use: "print", alt: "…", scene: "…", absent: "…")
//   @make(kind: "recording", title: "…", voices: [{ role: "A", voice: "…", accent: "…" }], lines: [{ role: "A", say: "…", direction: "…" }])
//   @make(kind: "song", title: "…", genre: "…", tempo: "…", vocals: "…", seconds: 90, keep: ["…"], lyrics: [{ part: "Chorus", lines: ["…"] }], notes: "…")
//   @make(kind: "sound", sound: "doorbell", seconds: 2, plays: "…")

export type BriefKind = 'image' | 'recording' | 'song' | 'sound';
export const BRIEF_KINDS: BriefKind[] = ['image', 'recording', 'song', 'sound'];

export type ImageBrief = {
  kind: 'image'; style: string; size: string; use: 'screen' | 'print'; alt: string; scene: string; absent: string;
  /** Learner A/B versions: which side this picture is for, what stays the same and what only this side shows. */
  variant: string; same: string; only: string; placement?: PaperPlacement;
};
export type VoiceRole = { role: string; voice: string; accent: string; pace: string; about: string };
export type SpokenLine = { role: string; say: string; direction: string; pause: number };
export type RecordingBrief = { kind: 'recording'; title: string; voices: VoiceRole[]; lines: SpokenLine[]; pronunciation: string; effects: { sound: string; at: string }[] };
export type SongBrief = { kind: 'song'; title: string; audience: string; level: string; genre: string; tempo: string; vocals: string; seconds: number; keep: string[]; lyrics: { part: string; lines: string[] }[]; notes: string };
export type SoundBrief = { kind: 'sound'; sound: string; seconds: number; plays: string };
export type MediaBrief = ImageBrief | RecordingBrief | SongBrief | SoundBrief;

/** The picture styles a brief can name, and the art direction each one uses (functions/ai/picture-styles.js). */
export const IMAGE_STYLES: { key: string; name: string; about: string }[] = [
  { key: 'photo', name: 'Suite Photo', about: 'Natural photography, all ages' },
  { key: 'bright', name: 'Suite Bright', about: 'Colourful, clear shapes, young learners' },
  { key: 'storybook', name: 'Suite Storybook', about: 'Warm, gentle illustration, young learners' },
  { key: 'editorial', name: 'Suite Editorial', about: 'Restrained colour, teenagers and adults' },
  { key: 'ink', name: 'Suite Ink', about: 'Black outlines on white, print-friendly' },
];
export const styleKey = (name: string) => IMAGE_STYLES.find((s) => s.name.toLowerCase() === String(name ?? '').trim().toLowerCase() || s.key === String(name ?? '').trim().toLowerCase())?.key ?? '';
export const IMAGE_SIZES = ['1:1', '4:3', '3:4', '16:9', '3:2', '2:3'];

const str = (v: unknown, max = 2000) => String(v ?? '').slice(0, max);
const list = <T,>(v: unknown, max: number, f: (x: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.slice(0, max).map((x) => f((x && typeof x === 'object' ? x : { value: x }) as Record<string, unknown>)) : []);

/** A brief from SuiteScript or a saved node, with every field present and nothing unexpected kept. */
export function briefOf(raw: Record<string, unknown> | undefined): MediaBrief {
  const r = raw ?? {};
  const kind = BRIEF_KINDS.includes(r.kind as BriefKind) ? (r.kind as BriefKind) : 'image';
  if (kind === 'recording') return {
    kind, title: str(r.title, 160),
    voices: list(r.voices, 8, (v) => ({ role: str(v.role, 40), voice: str(v.voice, 200), accent: str(v.accent, 120), pace: str(v.pace, 120), about: str(v.about, 300) })),
    lines: list(r.lines, 120, (l) => ({ role: str(l.role, 40), say: str(l.say ?? l.value, 1200), direction: str(l.direction, 300), pause: Math.max(0, Math.min(10, Number(l.pause) || 0)) })),
    pronunciation: str(r.pronunciation, 1000),
    effects: list(r.effects, 12, (e) => ({ sound: str(e.sound, 80), at: str(e.at, 160) })),
  };
  if (kind === 'song') return {
    kind, title: str(r.title, 100),
    audience: ['Young learners', 'Teenagers', 'Adults'].includes(str(r.audience)) ? str(r.audience) : 'Adults',
    level: ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(str(r.level)) ? str(r.level) : 'A2',
    genre: str(r.genre, 120), tempo: str(r.tempo, 80), vocals: str(r.vocals, 200),
    seconds: Math.max(30, Math.min(240, Number(r.seconds) || 90)),
    keep: list(r.keep, 30, (k) => str(k.value ?? k, 120)).filter(Boolean),
    lyrics: list(r.lyrics, 20, (p) => ({ part: str(p.part, 40), lines: list(p.lines, 30, (l) => str(l.value, 200)) })),
    notes: str(r.notes, 1500),
  };
  if (kind === 'sound') return { kind, sound: str(r.sound, 80), seconds: Math.max(0.2, Math.min(30, Number(r.seconds) || 2)), plays: str(r.plays, 300) };
  return {
    kind: 'image', style: str(r.style, 40), size: IMAGE_SIZES.includes(str(r.size)) ? str(r.size) : '4:3', use: r.use === 'print' ? 'print' : 'screen',
    ...(r.placement == null ? {} : { placement: paperPlacement(r.placement) }),
    alt: str(r.alt, 300), scene: str(r.scene, 4000), absent: str(r.absent, 1000), variant: str(r.variant, 20), same: str(r.same, 1500), only: str(r.only, 1500),
  };
}

/** What a brief still needs before it can be generated (an empty list means it is ready). */
export function briefMissing(b: MediaBrief): string[] {
  const out: string[] = [];
  if (b.kind === 'image') {
    if (!styleKey(b.style)) out.push(`a style (${IMAGE_STYLES.map((s) => s.name).join(', ')})`);
    if (!b.scene.trim()) out.push('a description of the scene');
    if (!b.alt.trim()) out.push('alt text');
  }
  if (b.kind === 'recording') {
    if (!b.lines.some((l) => l.say.trim())) out.push('the words to be spoken');
    if (b.lines.some((l) => /\[(softly|whisper|laughs?|pause|sighs?)[^\]]*\]|\((softly|whispering|laughing)\)/i.test(l.say))) out.push('acting directions moved out of the spoken words and into direction');
  }
  if (b.kind === 'song' && !b.lyrics.some((p) => p.lines.some((l) => l.trim()))) out.push('the lyrics');
  if (b.kind === 'song' && !b.genre.trim()) out.push('a genre');
  if (b.kind === 'sound' && !sfxKey(b.sound)) out.push('a sound ELT Suite can make');
  return out;
}

/** A short name for the placeholder. */
export function briefLabel(b: MediaBrief): string {
  if (b.kind === 'image') return b.alt.trim() || 'Picture to make';
  if (b.kind === 'recording') return b.title.trim() || 'Recording to make';
  if (b.kind === 'song') return b.title.trim() || 'Song to make';
  return b.sound.trim() ? `Sound: ${b.sound}` : 'Sound effect to make';
}
export const KIND_NAME: Record<BriefKind, string> = { image: 'Picture', recording: 'Recording', song: 'Song', sound: 'Sound effect' };

// Sound effects ELT Suite can make (the same set as the Recording editor, src/lib/mix.ts).
export const SFX_KEYS = ['bell', 'chime', 'ding', 'beep', 'beeps', 'doorbell', 'knock', 'phone', 'typing', 'clock', 'page', 'cups', 'steps', 'applause', 'cafe', 'dog', 'birds', 'rain', 'wind', 'horn', 'traffic', 'siren', 'shutter'];
const SFX_WORDS: Record<string, string[]> = {
  bell: ['school bell', 'bell'], chime: ['chime'], ding: ['notification', 'ding', 'message alert'], beep: ['beep'], beeps: ['three beeps', 'beeps'], doorbell: ['doorbell', 'door bell'],
  knock: ['knock', 'knocking'], phone: ['phone ringing', 'phone', 'ringtone'], typing: ['typing', 'keyboard'], clock: ['clock', 'ticking'], page: ['page', 'turning a page'], cups: ['cups', 'spoons', 'kitchen'],
  steps: ['footsteps', 'steps', 'walking'], applause: ['applause', 'clapping'], cafe: ['cafe', 'café', 'chatter', 'restaurant'], dog: ['dog', 'barking'], birds: ['birds', 'birdsong'], rain: ['rain'], wind: ['wind'],
  horn: ['car horn', 'horn'], traffic: ['traffic', 'street'], siren: ['siren', 'ambulance', 'police'], shutter: ['camera', 'shutter', 'photo'],
};
export function sfxKey(sound: string): string {
  const s = String(sound ?? '').trim().toLowerCase();
  if (!s) return '';
  if (SFX_KEYS.includes(s)) return s;
  return Object.entries(SFX_WORDS).find(([, words]) => words.some((w) => s.includes(w)))?.[0] ?? '';
}

/** What generating uses from the teacher's daily AI allowance, in words. */
export function briefCost(b: MediaBrief): string {
  if (b.kind === 'image') return 'Uses 1 of your daily lesson images.';
  if (b.kind === 'recording') { const n = b.lines.filter((l) => l.say.trim()).length; return `Uses ${n} of your daily voice generations (one for each line).`; }
  if (b.kind === 'song') return 'Uses 1 of your daily songs.';
  return 'Uses no AI: ELT Suite makes this sound itself.';
}

/** The brief as a SuiteScript @make command (for copying a task back as SuiteScript). */
export function makeCommand(b: MediaBrief): string {
  const fields = Object.entries(b).filter(([, v]) => !(v === '' || (Array.isArray(v) && !v.length))).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
  return `@make(${fields.join(', ')})`;
}

/** The node a brief becomes in a task: an inline placeholder (pictures sit in the text; recordings
 *  take the whole line when they are alone in it). */
export const briefNode = (b: MediaBrief, id: string) => ({ type: 'mediaBrief', attrs: { id, brief: b } });
