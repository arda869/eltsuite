import type { SongBrief } from './songs';
import type { SpeechTake } from './speech';
import type { SpeechInsertion } from './speechTimeline';
import { spokenText } from './performanceText';
import { DEFAULT_WAY, type Way } from './listeningWays';
import { turnPlan, type Begins } from '../../functions/speech/ways.js';

// The logic behind “Make a listening” and “Make a song” (src/media/make/): no page and no server here, so it is tested
// on its own (test/speech/make-sound.test.mjs).
//
// A voice that was paid for is kept under what it was made from: its line, its words, how they are said, who says
// them and how people speak. Changing any of those only means the line has no voice for now. Changing it back finds
// the same voice again, free. Nothing is ever thrown away by a change.

export const STEPS = ['Topic', 'Words', 'Listen'] as const;
export type Step = 0 | 1 | 2;
export const MOST_LINES = 40, MOST_PEOPLE = 8, MOST_LETTERS = 1200;

export type Person = { id: string; name: string; voice: string; accent: string; /** The teacher typed this name, so a new script keeps it. */ named?: boolean };
export type SpokenLine = { id: string; speaker: string; text: string; direction: string; /** None: as long as this way of speaking has it. */ gap?: number; /** How a Fast and messy line starts. */ begins?: Begins };
export type Script = { title: string; people: Person[]; lines: SpokenLine[] };
export type Cast = { way: Way; people: Person[] };
export type Voice = { id: string; label: string };
export type Takes = ReadonlyMap<string, SpeechTake>;

const letter = (i: number) => String.fromCharCode(65 + i);
export const newPerson = (i: number, id: string, voices: Voice[] = []): Person => ({ id, name: `Speaker ${letter(i)}`, voice: voices.length ? voices[i % voices.length].id : i % 2 ? 'cedar' : 'marin', accent: '' });
export const startPeople = (n: number): Person[] => Array.from({ length: n }, (_, i) => newPerson(i, letter(i).toLowerCase()));

// ------------------------------------------------------------------ which lines have a voice

/** What a line's voice was made from. */
export const voiceKey = (l: SpokenLine, p: Pick<Person, 'voice' | 'accent'>, way: Way) => JSON.stringify([l.id, way, l.text, l.direction, p.voice, p.accent]);
const whoOf = (l: SpokenLine, people: Person[]) => people.find((p) => p.id === l.speaker) ?? people[0];
export const keyOf = (l: SpokenLine, c: Cast) => voiceKey(l, whoOf(l, c.people), c.way);
export const written = (lines: SpokenLine[]) => lines.filter((l) => l.text.trim());
/** The lines that need a voice now, in order. */
export const toMake = (lines: SpokenLine[], c: Cast, takes: Takes) => written(lines).filter((l) => !takes.has(keyOf(l, c)));
export const allReady = (lines: SpokenLine[], c: Cast, takes: Takes) => written(lines).length > 0 && !toMake(lines, c, takes).length;

/** What a change to how people speak, or to a voice, would cost: how many lines had a voice before it and have none after it. */
export const lostVoices = (lines: SpokenLine[], before: Cast, after: Cast, takes: Takes) => written(lines).filter((l) => takes.has(keyOf(l, before)) && !takes.has(keyOf(l, after))).length;
/** The state to offer going back to. The first change after the voices were good sets it, more changes keep it, and it goes once nothing would be won back. */
export function castToGoBack(lines: SpokenLine[], kept: Cast | undefined, before: Cast, after: Cast, takes: Takes): Cast | undefined {
  const from = kept ?? before;
  return lostVoices(lines, from, after, takes) ? { way: from.way, people: from.people.map((p) => ({ ...p })) } : undefined;
}
/** The voices of an earlier cast, with the names people have now. */
export const backTo = (now: Person[], kept: Cast): Cast => ({ way: kept.way, people: now.map((p) => { const was = kept.people.find((x) => x.id === p.id); return was ? { ...p, voice: was.voice, accent: was.accent } : p; }) });

// ------------------------------------------------------------------ the words

/** One line each, “Alex: Hello”. A line with no name goes to the next person. A message when it can't be used. */
export function readScript(text: string, people: Person[], voices: Voice[], id: () => string): { people: Person[]; lines: SpokenLine[] } | string {
  const rows = text.split('\n').map((t) => t.trim()).filter(Boolean);
  if (!rows.length) return 'Write or paste your script first, one line each.';
  if (rows.length > MOST_LINES) return `You have ${rows.length} lines. Use up to ${MOST_LINES}.`;
  const cast = people.map((p) => ({ ...p })), named = new Set<string>();
  const lines = rows.map((row, i): SpokenLine => {
    const m = /^([^:\n]{1,40}):\s*(.+)$/.exec(row);
    let who = cast[i % people.length];
    if (m) {
      const name = m[1].trim();
      let p = cast.find((x) => x.name.toLowerCase() === name.toLowerCase());
      // The people there were are only stand-ins until a script names them.
      if (!p && (p = cast.find((x) => !x.named && !named.has(x.id) && /^Speaker [A-H]$/.test(x.name)))) p.name = name;
      if (!p) { p = { ...newPerson(cast.length, id(), voices), name }; cast.push(p); }
      p.named = true;
      named.add(p.id);
      who = p;
    }
    return { id: id(), speaker: who.id, text: m ? m[2] : row, direction: '' };
  });
  const used = new Set(lines.map((l) => l.speaker)), left = cast.filter((p) => used.has(p.id));
  if (left.length > MOST_PEOPLE) return `You have ${left.length} people. Use up to ${MOST_PEOPLE}.`;
  if (lines.some((l) => l.text.length > MOST_LETTERS)) return 'One line is too long. Use up to 1,200 characters in a line.';
  return { people: left, lines };
}

export type Drafted = { lines: { speaker: string; text: string; direction: string; begins?: Begins }[]; title?: string; people?: { id: string; name: string; voice?: string }[] };
/** A drafted script on the page: directions in brackets, the names it gave, and a voice that suits each person. */
export function fromDraft(d: Drafted, asked: Person[], about: (voice: string) => string, voices: Voice[], id: () => string): Omit<Script, 'title'> {
  const used = new Set(asked.filter((p) => p.named).map((p) => p.voice));
  const people = asked.map((p) => {
    const given = d.people?.find((x) => x.id === p.id), name = !p.named && given?.name?.trim() ? given.name.trim().slice(0, 40) : p.name;
    if (p.named || !given?.voice || !['higher', 'lower'].includes(given.voice)) return { ...p, name };
    const fits = voices.filter((v) => about(v.id).includes(given.voice!)), own = fits.find((v) => v.id === p.voice && !used.has(v.id));
    const voice = (own ?? fits.find((v) => !used.has(v.id)) ?? fits[0])?.id ?? p.voice;
    used.add(voice);
    return { ...p, name, voice };
  });
  return { people, lines: d.lines.map((l) => ({ id: id(), speaker: l.speaker, text: (l.direction ? `(${l.direction}) ` : '') + l.text, direction: '', ...(l.begins ? { begins: l.begins } : {}) })) };
}

/** Enter: what is after the cursor goes to the next person's line. */
export function splitLine(lines: SpokenLine[], people: Person[], at: string, from: number, to: number, id: string): SpokenLine[] {
  const i = lines.findIndex((l) => l.id === at), l = lines[i];
  if (!l || lines.length >= MOST_LINES) return lines;
  const next = people[(people.findIndex((p) => p.id === l.speaker) + 1) % people.length];
  return [...lines.slice(0, i), { ...l, text: l.text.slice(0, from) }, { id, speaker: next.id, text: l.text.slice(to), direction: '' }, ...lines.slice(i + 1)];
}
export function moveLine(lines: SpokenLine[], id: string, by: number): SpokenLine[] {
  const i = lines.findIndex((l) => l.id === id), to = i + by;
  if (i < 0 || to < 0 || to >= lines.length) return lines;
  const next = [...lines];
  next.splice(to, 0, next.splice(i, 1)[0]);
  return next;
}
/** The first words of a topic, for a name when nothing better was given. */
export const nameFrom = (text: string, otherwise: string) => {
  const line = text.trim().split(/\r?\n/)[0].replace(/[.…]+$/, '');
  if (line.length <= 60) return line || otherwise;
  return line.slice(0, 60).replace(/\s+\S*$/, '') + '…';
};

// ------------------------------------------------------------------ putting it together

/** The pause before each line: the one chosen for it, or this way's own. */
export function planOf(lines: SpokenLine[], c: Cast, takes: Takes) {
  return turnPlan(lines.map((l) => { const t = takes.get(keyOf(l, c)); return { who: l.speaker, text: spokenText(l.text), seconds: t && t.samples.length / t.rate, ...(l.begins ? { begins: l.begins } : {}) }; }), c.way)
    .map((t, i) => (lines[i].gap === undefined ? t : { gap: lines[i].gap!, how: 'after' as Begins, fade: 0 }));
}
/** What goes on the timeline: each line with its voice, its pause and how it was made. */
export function rowsOf(lines: SpokenLine[], c: Cast, takes: Takes): SpeechInsertion[] {
  const said = written(lines), plan = planOf(said, c, takes);
  return said.map((l, i) => {
    const p = whoOf(l, c.people);
    return { speakerId: l.speaker, speaker: p.name.trim(), text: spokenText(l.text) || l.text, gap: plan[i].gap, take: takes.get(keyOf(l, c))!,
      ai: { voice: p.voice, accent: p.accent, direction: l.direction, words: l.text, way: c.way, ...(c.way === 'messy' && l.begins ? { begins: plan[i].how === 'after' ? 'after' as Begins : l.begins } : {}) } };
  });
}
/** Which sound this is, to know whether this very one has been heard, mixed or saved. */
export const soundKey = (lines: SpokenLine[], c: Cast) => JSON.stringify([c.people.map((p) => p.name), written(lines).map((l) => [keyOf(l, c), l.gap, l.begins])]);

// ------------------------------------------------------------------ songs

export const MUSIC_STYLES = [
  { name: 'Acoustic', hint: 'Warm, gentle and easy to hear.', value: 'Acoustic: warm guitar, gentle rhythm and clear vocals' },
  { name: 'Children’s song', hint: 'A short, happy tune with lots of repeating and actions.', value: 'Children’s song: a short, happy tune, simple repeated lines, claps and actions' },
  { name: 'Pop', hint: 'Bright melodies and an easy chorus.', value: 'Pop: bright melody and a memorable chorus' },
  { name: 'Chant', hint: 'Simple phrases with plenty of rhythm.', value: 'Rhythmic classroom chant: clear words and repeated patterns' },
  { name: 'Rap', hint: 'Spoken rhythm and word play.', value: 'Clean classroom rap: clear, manageable rhythmic speech' },
  { name: 'Folk', hint: 'A simple tune that tells a story.', value: 'Folk: a simple, singable melody and acoustic instruments' },
  { name: 'Dance', hint: 'An upbeat beat for movement.', value: 'Dance pop: upbeat rhythm, clear vocals and space for movement' },
];
export const OWN_STYLE = 'Custom: ';
export const styleName = (value: string) => MUSIC_STYLES.find((s) => s.value === value)?.name ?? 'Your own style';
export const styleReady = (value: string) => !!value.trim() && value.trim() !== OWN_STYLE.trim();
export const SONG_LENGTHS = [30, 60, 90, 120, 180];
export const lengthName = (s: number) => (s === 30 ? '30 seconds' : s === 60 ? '1 minute' : `${s / 60} minutes`);
export const startBrief: SongBrief = { title: '', audience: 'Adults', level: 'B1', style: MUSIC_STYLES[0].value, language: 'English', delivery: 'Solo singer', duration: 60, focus: '', prompt: '', lyrics: '', lesson: null };
/** What a song is made from: another press with the same of these is another version, not the same one. */
export const songKey = (b: SongBrief) => JSON.stringify([b.audience, b.level, b.style, b.delivery, b.duration, b.lyrics]);

export const newCast = (): Cast => ({ way: DEFAULT_WAY, people: startPeople(2) });
