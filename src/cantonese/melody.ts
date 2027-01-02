import { HOP, lineUp, pitchOf, soundOf, type Track } from './pitch';
import { partsOf } from '../../functions/cantonese/jyutping.js';

// The melody of a phrase, syllable by syllable, inside the whole phrase: the voice's and the owner's, each against its own
// range, and what can be said about each tone. Free of browser code (test/cantonese/melody.test.mjs).
//
// A tone is only high or low next to the tones around it, so a syllable is never judged alone: the rest of the phrase says
// where this speaker's middle is. What the voice does at the same place counts as right too, because tones move in connected
// speech. Where the pitch can't be heard, the recordings don't line up, or two tones are as likely, the answer is “not sure”.

export type Span = { start: number; end: number };
/** What to do about a tone that sounded like another one: it was too high or too low, or it should rise, fall or stay level. */
export type Sign = 'high' | 'low' | 'rise' | 'fall' | 'level';
/** verdict: 'clear', 'like' (it sounded more like tone `as`, when one tone is clearly the nearest) or 'unsure'. start and end: where it was said in the recording, in seconds. */
export type ToneResult = { syllable: string; tone: number; verdict: 'clear' | 'like' | 'unsure'; as?: number; sign?: Sign; /** It started too high or too low. */ begin?: 'high' | 'low'; /** How far it was from the tone, in semitones. */ by?: number; start: number; end: number };
/** One syllable of a melody: semitones from the speaker's middle at even steps through it, null where there is no pitch. */
export type Line = (number | null)[];
export type Range = { mid: number; wide: number };
/** A whole recording to draw: a height every HOP seconds, in semitones from the speaker's middle, null where there is no pitch. */
export type Drawn = { spans: Span[]; curve: (number | null)[] };
/** stops: after which syllables there was a silence that the voice doesn't have. */
export type Melody = { mine: Drawn; voice: Drawn; tones: ToneResult[]; stops: number[]; range: Range | null; /** Whether each syllable is where the line-up put it: speech to text, if it gave times, agrees. */ found: boolean[] };

/** The six tones as people in Hong Kong say them, in semitones from the middle of a voice with an ordinary range: where each
 *  begins, its halfway point and where it ends. */
export const SHAPES: Record<number, [number, number, number]> = { 1: [4.6, 4.8, 4.8], 2: [-2.4, -1, 3.2], 3: [0.9, 0.7, 0.6], 4: [-3.6, -5.2, -6.4], 5: [-2.8, -2.3, 0], 6: [-1.6, -1.9, -2.1] };
export const STEPS = 9;
export const shapeAt = (tone: number, t: number) => { const [a, b, c] = SHAPES[tone]; return t < 0.5 ? a + (b - a) * t * 2 : b + (c - b) * (t - 0.5) * 2; };
const middleOf = (tone: number) => (SHAPES[tone][0] + SHAPES[tone][1] + SHAPES[tone][2]) / 3;
const semis = (hz: number) => 12 * Math.log2(hz / 100);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };
const heardIn = (l: Line) => l.filter((x): x is number => x !== null);

/** Where the speaking is, in frames: what stands well above the room. */
function speaking(t: Track): [number, number] {
  const sorted = [...t.loud].sort((a, b) => a - b), top = sorted[Math.floor(sorted.length * 0.97)] ?? -120, floor = sorted[Math.floor(sorted.length * 0.05)] ?? -120;
  const line = Math.max(top - 30, Math.min(floor + 8, top - 12)), on = [...t.loud].map((v) => v > line);
  return [Math.max(0, on.indexOf(true)), Math.max(0, on.lastIndexOf(true))];
}

type Said = { line: Line; rough: number; frames: number };
/** The pitch through one syllable, without the slide from the one before. */
function saidIn(t: Track, at: Span, short = false): Said {
  const a = Math.max(0, Math.round(at.start / HOP)), b = Math.min(t.hz.length, Math.max(a + 1, Math.round(at.end / HOP))), got: [number, number][] = [];
  let rough = 0, sound = 0;
  for (let f = a; f < b; f++) { if (t.hz[f]) got.push([f, semis(t.hz[f])]); else if (t.rough[f]) rough++; if (t.hz[f] || t.rough[f]) sound++; }
  // The closed mouth at the end of -p, -t and -k is no creak.
  if (short && got.length) for (let f = got.at(-1)![0] + 1; f < b; f++) if (t.rough[f]) { rough--; sound--; }
  const share = sound ? rough / sound : 0;
  if (got.length < 4) return { line: new Array(STEPS).fill(null), rough: share, frames: got.length };
  const edge = got.length > 10 ? Math.round(got.length * 0.14) : 0, kept = got.slice(edge, got.length - Math.round(edge / 2)), first = kept[0][0], last = kept.at(-1)![0];
  const line = Array.from({ length: STEPS }, (_, i) => {
    const want = first + ((last - first) * i) / (STEPS - 1), near = kept.filter(([f]) => Math.abs(f - want) <= Math.max(2, (last - first) / STEPS));
    return near.length ? median(near.map(([, v]) => v)) : null;
  });
  return { line, rough: share, frames: got.length };
}
/** Each syllable's own steady part. Where one syllable ends is never known to the frame, and a voice slides to the next tone in a
 *  few hundredths of a second, much faster than any tone moves by itself. What comes after such a slide at the end of a syllable
 *  belongs to the next one, and what comes before one at its beginning to the one before. */
const SLIDE = 1.2, ACROSS = 3;
export function steadyIn(t: Track, spans: Span[]): Span[] {
  const raw = [...t.hz].map((hz) => (hz ? semis(hz) : null)), c = raw.map((v, f) => (v === null ? null : median(heardIn(raw.slice(Math.max(0, f - 2), f + 3)))));
  /** Whether the pitch is somewhere else a moment later (or, with -1, was a moment before), also across a short silence. */
  const slides = (f: number, way: 1 | -1, usual: number) => { if (c[f] === null || c[f] === undefined) return false; for (let k = ACROSS; k <= 8; k++) { const v = c[f + k * way]; if (v === undefined) return false; if (v !== null) return Math.abs(v - c[f]!) > SLIDE + usual; } return false; };
  return spans.map((s, i) => {
    let a = Math.round(s.start / HOP), b = Math.min(c.length, Math.round(s.end / HOP)); const most = Math.min(12, Math.floor((b - a) * 0.35));
    // A tone that rises or falls moves too: only what is much faster than the syllable itself is a slide.
    const moves: number[] = []; for (let f = a; f + ACROSS < b; f++) { const u = c[f], v = c[f + ACROSS]; if (u !== null && v !== null) moves.push(Math.abs(v - u)); }
    const usual = moves.sort((x, y) => x - y)[Math.floor(moves.length * 0.65)] * 1.4 || 0;
    if (i < spans.length - 1) for (let f = b - most; f < b; f++) if (slides(f, 1, usual)) { b = f + 1; break; }
    if (i) for (let f = a + most; f >= a; f--) if (slides(f, -1, usual)) { a = f; break; }
    return { start: Math.max(s.start, a * HOP), end: Math.min(s.end, b * HOP) };
  });
}
/** Syllables that end in -p, -t or -k. */
const cut = (syllable: string) => /[ptk][1-6]$/.test(syllable);
const meanOf = (l: Line) => { const v = heardIn(l); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null; };

/** Where a speaker's middle is and how far the voice goes, from the phrase itself: what fits most of its tones.
 *  wants: where the voice says each of them, which is nearer to the truth than the plain shapes. `without`: that syllable is left out, so a wrong tone doesn't move the line it is measured by. */
function rangeOf(said: Said[], tones: number[], without = -1, own?: Range, wants?: (number | null)[]) {
  const want = (i: number) => { const w = wants?.[i], plain = middleOf(tones[i]); return w === null || w === undefined ? plain : Math.max(plain - 2, Math.min(plain + 2, w)); };
  const rows = said.flatMap((s, i) => { const m = meanOf(s.line); return m === null || i === without || !tones[i] ? [] : [{ m, w: want(i) }]; });
  let wide = own?.wide ?? 1;
  const spread = rows.length ? Math.max(...rows.map((r) => r.w)) - Math.min(...rows.map((r) => r.w)) : 0;
  if (rows.length >= 3 && spread > 3.5) {
    // The width and the middle that the most syllables lie near. One that is far out costs no more than one that is a little out,
    // so two wrong tones in a phrase don't stretch it. A usual width is a little likelier.
    let least = Infinity;
    for (let w = 0.5; w < 1.71; w += 0.05) for (const r of rows) {
      const mid = r.m - r.w * w, cost = rows.reduce((sum, x) => sum + Math.min(2, Math.abs(x.m - mid - x.w * w)), 0) + 1.2 * Math.abs(Math.log(w / (own?.wide ?? 1)));
      if (cost < least) { least = cost; wide = w; }
    }
  }
  // The middle that most of the syllables agree on. One wrong tone in a short phrase must not make the right ones look wrong.
  const agree = (list: typeof rows) => { const mids = list.map((r) => r.m - r.w * wide), best = mids.map((a) => mids.filter((b) => Math.abs(a - b) < 2)).sort((a, b) => b.length - a.length)[0]; return best && best.length * 2 > mids.length ? median(best) : null; };
  let here = rows.length ? agree(rows) : null;
  if (here === null && rows.length) {
    // The others don't agree: with this syllable among them, they may.
    const left = without < 0 ? null : said[without], m = left ? meanOf(left.line) : null;
    here = (m !== null && tones[without] ? agree([...rows, { m, w: want(without) }]) : null) ?? median(rows.map((r) => r.m - r.w * wide));
  }
  // With very little to go by, the middle of the speaker's other recordings helps.
  const mid = here === null ? own?.mid ?? null : rows.length < 3 && own ? (here * rows.length + own.mid * (3 - rows.length)) / 3 : here;
  return { mid, wide, from: rows.length + (own ? 2 : 0) };
}

/** How far a line is from a shape. Whether it goes up or down counts as well as how high it is. */
function distance(line: Line, want: (t: number) => number, short = false) {
  let s = 0, n = 0, slope = 0;
  line.forEach((v, i) => { if (v !== null) { s += (v - want(i / (STEPS - 1))) ** 2; n++; } });
  const a = heardIn(line.slice(0, 3)), b = heardIn(line.slice(-3));
  if (a.length && b.length) slope = median(b) - median(a) - (want(1) - want(0));
  // A syllable that is cut short (-p, -t, -k) has hardly time to go anywhere: its height says more.
  const way = short ? 0.1 : 0.3;
  return n ? Math.sqrt((s / n) * (1 - way) + slope * slope * way) : Infinity;
}

/** Splits speech into `n` syllables where nothing says where they are: at its quietest and most changing moments. */
export function splitUp(x: Float32Array, rate: number, n: number): Span[] {
  const t = pitchOf(x, rate), [a, b] = speaking(t), s = soundOf(x, rate), size = (b - a + 1) / n;
  if (n < 2 || size < 5) return Array.from({ length: n }, (_, i) => ({ start: (a + size * i) * HOP, end: (a + size * (i + 1)) * HOP }));
  let top = -120;
  for (const v of t.loud) top = Math.max(top, v);
  const change = (f: number) => { const p = s[Math.max(0, f - 2)], q = s[Math.min(s.length - 1, f + 2)]; let d = 0; if (p && q) for (let i = 0; i < p.length / 2; i++) d += (p[i] - q[i]) ** 2; return Math.sqrt(d); };
  const good = Array.from({ length: b + 2 }, (_, f) => (f < a ? 0 : Math.min(12, (top - (t.loud[f] ?? top)) / 2) + change(f) * 0.8));
  const best = Array.from({ length: n + 1 }, () => new Array<number>(b + 2).fill(-Infinity)), from = Array.from({ length: n + 1 }, () => new Array<number>(b + 2).fill(0));
  best[0][a] = 0;
  for (let k = 1; k <= n; k++) for (let f = a + k * 4; f <= b + 1; f++) for (let p = Math.max(a, f - Math.round(size * 2.4)); p <= f - 4; p++) {
    if (best[k - 1][p] === -Infinity) continue;
    const v = best[k - 1][p] + (k < n ? good[f] : 0) - 7 * Math.log((f - p) / size) ** 2;
    if (v > best[k][f]) { best[k][f] = v; from[k][f] = p; }
  }
  const cuts = [b + 1];
  for (let k = n, f = b + 1; k > 0; k--) { f = from[k][f]; cuts.unshift(f); }
  return cuts.slice(1).map((c, i) => ({ start: cuts[i] * HOP, end: c * HOP }));
}

/** A pitch to draw: without the single wild moments every pitch tracker has, and in gaps where the voice has none. */
export function drawn(t: Track, r: { mid: number | null; wide: number }, steady: Span[]): (number | null)[] {
  const own = new Uint8Array(t.hz.length); for (const s of steady) own.fill(1, Math.round(s.start / HOP), Math.round(s.end / HOP));
  const raw = [...t.hz].map((hz, f) => (hz && own[f] && r.mid !== null ? (semis(hz) - r.mid) / r.wide : null)), calm: (number | null)[] = raw.map((v, i) => {
    if (v === null) return null;
    const near = heardIn(raw.slice(Math.max(0, i - 3), i + 4)), mid = median(near);
    return near.length < 4 || Math.abs(mid) > 11 ? null : mid;
  });
  const out = calm.map((v, i) => { if (v === null) return null; const near = heardIn(calm.slice(Math.max(0, i - 1), i + 2)); return near.reduce((s, x) => s + x, 0) / near.length; });
  // A scrap of pitch, or a jump no voice makes, isn't drawn as part of the line.
  for (let i = 0; i < out.length;) {
    if (out[i] === null) { i++; continue; }
    let j = i + 1;
    while (j < out.length && out[j] !== null && Math.abs(out[j]! - out[j - 1]!) < 2.2) j++;
    if (j - i < 5) out.fill(null, i, j);
    else if (j < out.length && out[j] !== null) out[j - 1] = null;
    i = j;
  }
  return out;
}
/** One recording of a phrase, to draw: where its syllables are and its melody. */
export function drawVoice(x: Float32Array, rate: number, syllables: string[], given?: Span[]): Drawn {
  const spans = given?.length === syllables.length ? given : splitUp(x, rate, syllables.length), t = pitchOf(x, rate), steady = steadyIn(t, spans);
  return { spans, curve: drawn(t, rangeOf(steady.map((s) => saidIn(t, s)), syllables.map((s) => partsOf(s)?.tone ?? 0)), steady) };
}

/** Where the middle of a voice is in a whole phrase, and how far it goes: what a part of that phrase is measured against. */
export function rangeIn(x: Float32Array, rate: number, syllables: string[], spans: Span[]): Range | undefined {
  const t = pitchOf(x, rate), r = rangeOf(steadyIn(t, spans).map((s, i) => saidIn(t, s, cut(syllables[i]))), syllables.map((s) => partsOf(s)?.tone ?? 0));
  return r.mid === null ? undefined : { mid: r.mid, wide: r.wide };
}

/** What was different: first whether it goes the right way, then how high it is. */
function signOf(line: Line, tone: number): Sign {
  const a = heardIn(line.slice(0, 3)), b = heardIn(line.slice(-3)), slope = a.length && b.length ? median(b) - median(a) : 0, up = shapeAt(tone, 1) - shapeAt(tone, 0), off = (meanOf(line) ?? 0) - middleOf(tone);
  if (up > 2 && slope < up * 0.45) return 'rise';
  if (up < -2 && (slope > 1 || (slope > -0.8 && off < 4))) return 'fall';
  if (Math.abs(up) < 1 && Math.abs(slope) > 2.6 && Math.abs(off) < 3) return 'level';
  return off > 0 ? 'high' : 'low';
}

function beginOf(line: Line, tone: number): { begin?: 'high' | 'low' } {
  const a = heardIn(line.slice(0, 3)), off = a.length ? median(a) - shapeAt(tone, 0.12) : 0;
  return Math.abs(off) > 2 ? { begin: off > 0 ? 'high' : 'low' } : {};
}

/** voiceSpans: when each syllable is said in the voice's sound, if the service gave it. mineSpans: the same for the recording,
 *  from speech to text (null where it heard nothing). own: this speaker's middle and width from earlier recordings. */
type Given = { voice: Float32Array; mine: Float32Array; rate: number; syllables: string[]; voiceSpans?: Span[]; mineSpans?: (Span | null)[]; own?: Range; /** Only a part of a phrase: where the voice's middle is in the whole of it. With so little to measure by, less is claimed. */ partOf?: Range };

/** How near to the voice's line, in semitones, counts as lying on it. */
const ON_LINE = 1.25;
/** Two recordings of one phrase, side by side. */
export function melodyOf({ voice, mine, rate, syllables, voiceSpans, mineSpans, own, partOf }: Given): Melody {
  const n = syllables.length, tones = syllables.map((s) => partsOf(s)?.tone ?? 0), known = voiceSpans?.length === n, spans = known ? voiceSpans! : splitUp(voice, rate, n);
  const tv = pitchOf(voice, rate), tm = pitchOf(mine, rate), [va, vb] = speaking(tv), [ma, mb] = speaking(tm);
  // Lined up by what is said, then checked against the times speech to text gave.
  const map = lineUp(soundOf(voice, rate).slice(va, vb + 1), soundOf(mine, rate).slice(ma, mb + 1));
  const there = (sec: number) => { const f = Math.min(map.length - 1, Math.max(0, sec / HOP - va)), i = Math.floor(f), here = map[i] ?? 0; return (here + ((map[i + 1] ?? here) - here) * (f - i) + ma) * HOP; };
  const found = spans.map((s) => ({ start: there(s.start), end: Math.max(there(s.end), there(s.start) + 0.03) }));
  if (n) { found[0].start = Math.min(found[0].start, ma * HOP + 0.02); found[n - 1].end = Math.max(found[n - 1].end, (mb + 1) * HOP); }
  const astray = found.map((s, i) => {
    const heard = mineSpans?.[i];
    return !!heard && Math.min(s.end, heard.end) - Math.max(s.start, heard.start) < 0.25 * Math.min(s.end - s.start, heard.end - heard.start);
  });
  const ownV = steadyIn(tv, spans), ownM = steadyIn(tm, found), sv = ownV.map((s, i) => saidIn(tv, s, cut(syllables[i]))), sm = ownM.map((s, i) => saidIn(tm, s, cut(syllables[i]))), rv = partOf ? { ...partOf, from: n } : rangeOf(sv, tones);
  const set = (s: Said, r: { mid: number | null; wide: number }): Line => s.line.map((v) => (v === null || r.mid === null ? null : (v - r.mid) / r.wide));
  const lv = sv.map((s) => set(s, rv)), wants = lv.map(meanOf), rm = rangeOf(sm, tones, -1, own, wants);

  const measured = new Set<number>(), results = syllables.map((syllable, i): ToneResult => {
    const tone = tones[i], base = { syllable, tone, start: found[i].start, end: found[i].end }, unsure: ToneResult = { ...base, verdict: 'unsure' }, me = sm[i];
    if (!tone || astray[i]) return unsure;
    const r = rangeOf(sm, tones, i, own, wants);
    // The lowest tone often creaks, and a creak has no steady pitch. At the bottom that is how tone 4 sounds; anywhere else we can't tell.
    if (me.rough > 0.45 || me.frames < 5) {
      if (r.mid === null) return unsure;
      const low = meanOf(me.line);
      return tone === 4 && me.rough > 0.3 && (low === null || (low - r.mid) / r.wide < -2.5) ? { ...base, verdict: 'clear' } : unsure;
    }
    if (r.mid === null || r.from < 2) return unsure;
    measured.add(i);
    const line = set(me, r), model = lv[i], lean = meanOf(model);
    // What the voice does here beyond the plain shape: a phrase sinks towards its end, and a tone leans on the one beside it.
    const short = cut(syllable);
    const drift = lean === null ? 0 : Math.max(-1.6, Math.min(1.6, lean - middleOf(tone)));
    const at = (k: number) => Math.min(distance(line, (t) => shapeAt(k, t) + drift * 0.7, short), distance(line, (t) => shapeAt(k, t), short) + 0.25);
    const asVoice = heardIn(model).length >= 5 && distance(model, (t) => shapeAt(tone, t)) < 3.2 ? distance(line, (t) => model[Math.round(t * (STEPS - 1))] ?? shapeAt(tone, t), short) : Infinity;
    const expected = Math.min(at(tone), asVoice), others = [1, 2, 3, 4, 5, 6].filter((k) => k !== tone).map((k) => ({ k, d: at(k) })).sort((a, b) => a.d - b.d), other = others[0];
    // Below the bottom of the voice is still the lowest tone: nobody hears it as anything else.
    if (tone === 4 && meanOf(line)! < -4 && (line.at(-1) ?? 0) <= (line[0] ?? 0) + 0.5) return { ...base, verdict: 'clear' };
    // Less is claimed when the syllables' places were only guessed, and with little else in the phrase to measure against.
    const careful = (known ? 0 : 0.35) + (r.from < 4 ? 0.4 : 0) + (partOf ? 0.3 : 0);
    if (expected <= 2.1 && expected <= other.d + 0.45) return { ...base, verdict: 'clear' };
    if (other.d + 1.15 + careful < expected && other.d < 2.4) return { ...base, verdict: 'like', ...(others[1].d - other.d > 0.4 ? { as: other.k } : {}), sign: signOf(line, tone), by: expected, ...beginOf(line, tone) };
    return expected < 1.5 ? { ...base, verdict: 'clear' } : unsure;
  });

  // The recording is drawn against the tones that came through: a wrong one would stretch the whole line.
  const fairNow = () => { const good = rangeOf(sm, tones.map((t, i) => (results[i].verdict === 'like' ? 0 : t)), -1, own, wants); return good.mid === null ? rm : good; };
  // The picture and the words never disagree: where the line that is drawn lies on the voice's, the tone came through. Left out
  // of its own measure, a right tone can look wrong beside one that is far out. It can change the line, so it is done twice.
  let fair = fairNow();
  for (let go = 0; go < 2; go++) {
    results.forEach((t, i) => { if (t.verdict !== 'clear' && measured.has(i) && heardIn(lv[i]).length >= 5 && distance(set(sm[i], fair), (x) => lv[i][Math.round(x * (STEPS - 1))] ?? shapeAt(t.tone, x), cut(t.syllable)) < ON_LINE) results[i] = { syllable: t.syllable, tone: t.tone, start: t.start, end: t.end, verdict: 'clear' }; });
    fair = fairNow();
  }

  // A stop is silence between two syllables where the voice runs on. Running syllables together is how people speak: nothing is said about it.
  const quiet = (t: Track, a: number, b: number) => {
    let run = 0, most = 0, top = -120;
    for (const v of t.loud) top = Math.max(top, v);
    for (let f = Math.max(0, Math.round(a / HOP)); f <= Math.min(t.loud.length - 1, Math.round(b / HOP)); f++) { run = t.loud[f] < top - 26 ? run + 1 : 0; most = Math.max(most, run); }
    return most * HOP;
  };
  const middle = (s: Span) => (s.start + s.end) / 2, stops = spans.slice(0, -1).flatMap((s, i) => (quiet(tm, middle(found[i]), middle(found[i + 1])) > quiet(tv, middle(s), middle(spans[i + 1])) + 0.16 ? [i] : []));
  return { mine: { spans: found, curve: drawn(tm, fair, ownM) }, voice: { spans, curve: drawn(tv, rv, ownV) }, tones: results, stops, found: astray.map((x) => !x), range: fair.mid === null || fair.from < 3 ? null : { mid: fair.mid, wide: fair.wide } };
}
