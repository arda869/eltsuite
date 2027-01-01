import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { pairUp, partsOf, splitOf, syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { lessMotion } from '../lib/motion';
import { HOP } from './pitch';
import { shapeAt, type Sign } from './melody';
import { coloursOf, line, open, ribbon, stave, wave, xOf, yOf, SIDE, type Column } from './draw';
import { partTurns, verdictOf, type Live, type Said, type Verdict } from './say';
import { SIGN_WORDS, soundSign, soundWords } from './words';
import type { Player, Sound, Turn } from './sound';
import { ToneMark, TONE_WORDS } from './ToneMark';
import './cantonese.css';

// The sound picture: a phrase as it sounds, one column for each syllable, as wide as the syllable lasts. From the top: the
// melody on faint lines for high, middle and low, how loud it is, the tone's own shape, the character and the Jyutping.
// The same picture is used wherever a phrase is heard or said. While something plays, only the canvas and the lit column
// change, from the sound's own clock: React draws nothing again.

/** One syllable, with what is written round its character that has no syllable of its own (marks, a word in English). */
type Cell = { syllable: string; tone: number; char: string; before: string; after: string };
export function cellsOf(text: string, jyutping: string): { cells: Cell[]; fits: boolean } {
  const said = syllablesOf(jyutping), { pieces, fits } = pairUp(text, jyutping);
  const cells: Cell[] = said.map((syllable) => ({ syllable, tone: partsOf(syllable)?.tone ?? 0, char: '', before: '', after: '' }));
  let at = -1, lead = '';
  if (fits) for (const p of pieces) { if (p.han) { at = p.at!; cells[at].char = p.text; cells[at].before = lead; lead = ''; } else if (at < 0) lead += p.text; else cells[at].after += p.text; }
  return { cells, fits };
}

type Row = { from: number; to: number; cols: Column[]; width: number };
/** Columns as wide as their syllables last, never too narrow to read, on as many lines as they need. */
function rowsOf(cells: Cell[], sound: Sound | null, room: number, least: number): Row[] {
  const spans = sound?.spans.length === cells.length ? sound.spans : null, n = cells.length;
  const time = cells.map((_, i) => (spans ? { from: spans[i].start, to: Math.max(spans[i].start + 0.05, i < n - 1 ? spans[i + 1].start : spans[i].end) } : { from: i, to: i + 1 }));
  const mean = time.reduce((s, t) => s + t.to - t.from, 0) / Math.max(1, n), usual = least * 1.28, natural = time.map((t) => Math.max(least, Math.min(usual * 1.7, ((t.to - t.from) / mean) * usual)));
  const all = natural.reduce((s, w) => s + w, 0), count = Math.ceil(all / (room * 1.12)), rows: Row[] = [], share = all / count;
  let now: number[] = [], w = 0;
  const close = () => { if (!now.length) return; const grow = Math.min(count > 1 ? room / w : 1.3, room / w, 1.45); let left = 0; const cols = now.map((i) => { const c = { left, width: natural[i] * grow, ...time[i] }; left += c.width; return c; }); rows.push({ from: now[0], to: now.at(-1)!, cols, width: left }); now = []; w = 0; };
  natural.forEach((x, i) => {
    // A line ends where the phrase has a mark, if that is near enough.
    const mark = now.length > 1 && /[，。？！、,?!]/.test(cells[i - 1].after) && w > share * 0.55;
    // A little over is fine: the columns of a line make room for each other.
    if (now.length && (w + x > room * 1.2 || (rows.length < count - 1 && (mark || w + x / 2 > share)))) close();
    now.push(i); w += x;
  });
  close();
  return rows;
}

const ARROW: Record<Sign, string> = { high: 'M12 5v13M6.5 12.5 12 18l5.5-5.5', low: 'M12 19V6M6.5 11.5 12 6l5.5 5.5', rise: 'M6 17 17 7M9.5 6.5H17.5V14.5', fall: 'M6 7 17 17M9.5 17.5H17.5V9.5', level: 'M5 12h13M13 6.5 18.5 12 13 17.5' };
/** Two signs under a syllable, never mixed: its sounds and its tone. A tick where it came through, a few words where it
 *  didn't, and a quiet dot where we can't tell. */
function Signs({ syllable, v }: { syllable: string; v: Verdict }) {
  const ok = <UiIcon name="check" size={16} />, dot = <i />;
  if (v.missing) return <span className="cy-signs" aria-hidden="true"><span className="cy-sign is-off is-two">Not heard</span></span>;
  return (
    <span className="cy-signs" aria-hidden="true">
      <span className={'cy-sign is-' + v.sound.kind}>{v.sound.kind === 'clear' ? ok : v.sound.kind === 'unsure' ? dot : soundSign(syllable, v.sound)}</span>
      <span className={'cy-sign is-' + v.tone.kind}>{v.tone.kind === 'clear' ? ok : v.tone.kind === 'unsure' ? dot : <><svg viewBox="0 0 24 24" width="13" height="13"><path d={ARROW[v.tone.sign!]} /></svg>{SIGN_WORDS[v.tone.sign!]}</>}</span>
    </span>
  );
}
/** A syllable in Jyutping, its tone raised. What was different is marked: a part of the letters, or the tone. */
export function Jyut({ syllable, v }: { syllable: string; v?: Verdict | null }) {
  const w = splitOf(syllable), off = v && !v.missing && v.sound.kind === 'off' ? v.sound.part ?? 'all' : null;
  if (!w) return <span className="cy-jyut">{syllable}</span>;
  return <span className="cy-jyut">{(['start', 'vowel', 'end'] as const).map((k) => (w[k] ? <span key={k} className={off === k || off === 'all' ? 'is-off' : undefined}>{w[k]}</span> : null))}<sup className={v?.tone.kind === 'off' ? 'is-off' : undefined}>{w.tone}</sup></span>;
}
/** What a screen reader says of it. */
const spoken = (syllable: string, v: Verdict) => (v.missing ? 'Not heard.' : `Sound: ${v.sound.kind === 'clear' ? 'matches' : v.sound.kind === 'unsure' ? 'we couldn’t tell' : soundWords(syllable, v.sound).replace(/\.$/, '')}. Tone: ${v.tone.kind === 'clear' ? 'matches' : v.tone.kind === 'unsure' ? 'we couldn’t tell' : SIGN_WORDS[v.tone.sign!].toLowerCase()}.`);

export type PictureProps = {
  text: string; jyutping: string; /** The characters are being learned: they lead. If not, the Jyutping does. */ learn: boolean;
  voice: Sound | null; said?: Said | null; live?: RefObject<Live | null>; recording?: boolean;
  player: Player; /** A syllable was pressed, or several to hear over and over: what to play. */ onPart: (turns: Turn[], loop: boolean, i: number) => void; picked?: number | null;
  /** Smaller, for a card. */ small?: boolean; /** The words stay hidden: only what can be heard shows. */ blind?: boolean;
};

export function SoundPicture({ text, jyutping, learn, voice, said = null, live, recording = false, player, onPart, picked = null, small = false, blind = false }: PictureProps) {
  const box = useRef<HTMLDivElement>(null), [room, setRoom] = useState(0), { cells, fits } = useMemo(() => cellsOf(text, jyutping), [text, jyutping]);
  useLayoutEffect(() => {
    const el = box.current!, see = () => { const c = getComputedStyle(el); setRoom(el.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight)); };
    see();
    const eye = new ResizeObserver(see); eye.observe(el);
    return () => eye.disconnect();
  }, []);
  const least = blind ? 34 : (learn ? 54 : 62) + (room > 620 ? 18 : 0), rows = useMemo(() => (room ? rowsOf(cells, voice, room, least) : []), [cells, voice, room, least]);
  const both = !!said || recording, wide = room > 620, high = small ? 72 : blind ? 96 : wide ? 168 : rows.length > 2 ? 72 : rows.length > 1 ? 86 : 128, low = (wide ? 56 : 40) + (both ? 4 : 0), top = wide ? 14 : 12, gap = wide ? 10 : 4, tall = top + high + gap + low + (wide ? 8 : 5);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]), cellRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // ------------------------------------------------------------ drawing
  const mineAt = useMemo(() => said?.melody.mine.spans.map((s, i, a) => ({ from: s.start, to: Math.max(s.start + 0.03, i < a.length - 1 ? Math.min(a[i + 1].start, s.end + 0.12) : s.end) })) ?? null, [said]);
  useEffect(() => {
    if (!box.current || !rows.length) return;
    const el = box.current, still = lessMotion(el), { playing } = player, whole = playing && playing.from < 0.3 && !playing.loop;
    let colours = coloursOf(el), frame = 0, litAt = -1;
    const light = (i: number) => { if (i === litAt) return; cellRefs.current[litAt]?.removeAttribute('data-lit'); cellRefs.current[i]?.setAttribute('data-lit', ''); litAt = i; };
    const paint = () => {
      const now = player.now(), lives = recording ? live?.current : null;
      if (now) { const spans = now.who === 'me' ? mineAt : rows.flatMap((r) => r.cols); light(spans?.findIndex((s) => now.t >= s.from && now.t < s.to) ?? -1); } else light(-1);
      rows.forEach((r, k) => {
        const canvas = canvases.current[k];
        if (!canvas) return;
        const c = open(canvas, r.width, tall), me = mineAt && said ? r.cols.map((q, i) => ({ left: q.left, width: q.width, ...mineAt[r.from + i] })) : null, middle = top + high + gap + low / 2, place = { top, height: high };
        stave(c, colours, r.width, top, high);
        if (!voice) {
          // No sound yet: the tones as books draw them.
          c.save(); c.strokeStyle = colours.low; c.globalAlpha = 0.28; c.lineWidth = 12; c.lineCap = 'round';
          r.cols.forEach((q, i) => { const t = cells[r.from + i].tone; if (!t) return; c.beginPath(); for (let s = 0; s <= 1; s += 0.1) { const x = q.left + q.width * (0.24 + 0.52 * s), y = yOf(shapeAt(t, s), top, high); if (s) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); });
          c.restore(); return;
        }
        const head = now && !still && whole !== false ? now : null, here = (cols: Column[], t: number) => (t < cols[0].from ? -Infinity : t >= cols.at(-1)!.to ? Infinity : xOf(cols, t));
        const playsMe = now?.who === 'me', vx = head?.who === 'voice' ? here(r.cols, head.t) : Infinity, mx = head?.who === 'me' && me ? here(me, head.t) : Infinity, compare = !!me || !!lives || recording;
        ribbon(c, colours, voice, r.cols, { ...place, wide: compare ? 17 : small ? 12 : 15, pale: compare ? (playsMe ? 0.24 : 0.4) : 0.2, full: compare ? (now?.who === 'voice' ? 1 : 0.44) : 1, upTo: playsMe || recording ? -Infinity : vx });
        wave(c, now?.who === 'voice' || !compare ? colours.low : colours.wave, voice.loud, r.cols, { middle, height: compare ? low : low, way: compare ? -1 : 0, upTo: vx });
        if (me && said) { line(c, colours, said.melody.mine, me, { ...place, lit: now && !playsMe ? 0.4 : 1 }); wave(c, colours.ink, said.sound.loud, me, { middle, height: low, way: 1, pale: 0.25, upTo: mx }); }
        // Where the recording stops and the voice runs on: two short strokes on the line.
        if (me && said && !said.checking) for (const i of said.melody.stops) { const q = r.cols[i - r.from]; if (!q) continue; const near = said.melody.mine.curve.slice(0, Math.ceil(me[i - r.from].to / HOP)).filter((v) => v !== null).at(-1) ?? 0, x = Math.min(r.width - 5, q.left + q.width), y = yOf(near, top, high); c.save(); c.lineCap = 'round'; for (const [col, w] of [[colours.paper, 7], [colours.ink, 2]] as const) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const d of [-3, 3]) { c.moveTo(x + d, y - 9); c.lineTo(x + d, y + 9); } c.stroke(); } c.restore(); }
        if (lives?.points.length) drawLive(c, lives, r, rows, voice, colours, place, middle, low);
        const cols = now?.who === 'me' ? me : r.cols, x = now && cols && now.t >= cols[0].from && now.t < cols.at(-1)!.to ? xOf(cols, now.t) : null;
        if (x !== null && now && !still) {
          const curve = now.who === 'me' ? said!.melody.mine.curve : voice.curve, v = curve[Math.round(now.t / HOP)] ?? curve[Math.round(now.t / HOP) - 2];
          if (v !== null && v !== undefined) { c.beginPath(); c.arc(x, yOf(v, top, high), 7, 0, 7); c.fillStyle = colours.paper; c.fill(); c.beginPath(); c.arc(x, yOf(v, top, high), 4.2, 0, 7); c.fillStyle = now.who === 'me' ? colours.ink : colours.low; c.fill(); }
        }
      });
    };
    const loop = () => { paint(); frame = requestAnimationFrame(loop); };
    if (playing || recording) loop(); else paint();
    const look = new MutationObserver(() => { colours = coloursOf(el); paint(); });
    look.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    return () => { cancelAnimationFrame(frame); look.disconnect(); light(-1); };
  }, [rows, cells, voice, said, mineAt, recording, live, player, player.playing, tall, top, high, low, gap, small]);

  // ------------------------------------------------------------ pressing
  const from = useRef<{ i: number; to: number } | null>(null), [chosen, setChosen] = useState<[number, number] | null>(null);
  useEffect(() => { if (!player.playing && !from.current) setChosen(null); }, [player.playing]);
  const at = (e: PointerEvent) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-i]'); return el && box.current?.contains(el) ? Number(el.dataset.i) : null; };
  const playPart = (a: number, b: number) => {
    // After saying it, a press gives the voice and then the same part of the recording.
    const turns = partTurns(voice, said, a, b);
    if (turns.length) onPart(turns, a !== b, a);
  };
  const press = (i: number) => { setChosen([i, i]); playPart(i, i); };
  const names = cells.map((c, i) => { const v = said && !said.checking ? verdictOf(said, i) : null; return `${c.syllable}${c.char ? `, ${c.char}` : ''}, tone ${c.tone}, ${TONE_WORDS[c.tone] ?? ''}${v ? `. ${spoken(c.syllable, v)}` : ''}`; });

  return (
    <div ref={box} className={'cy-pic' + (learn ? '' : ' by-sound') + (small ? ' is-small' : '') + (blind ? ' is-blind' : '')} role="group" aria-label="How the phrase sounds, syllable by syllable. Press a syllable to hear it.">
      {!fits && !blind && text && <p className="cy-whole" lang="yue-Hant-HK">{text}</p>}
      {rows.map((r, k) => (
        <div key={k} className="cy-row" style={{ width: r.width }}
          onPointerDown={(e) => { const i = at(e); if (i === null || e.button) return; from.current = { i, to: i }; setChosen([i, i]); }}
          onPointerMove={(e) => { const f = from.current, i = f && at(e); if (!f || i === null || i === f.to) return; f.to = i; setChosen([Math.min(f.i, i), Math.max(f.i, i)]); }}
          onPointerUp={() => { const f = from.current; from.current = null; if (!f) return; if (f.i === f.to) press(f.i); else playPart(Math.min(f.i, f.to), Math.max(f.i, f.to)); }}
          onPointerCancel={() => { from.current = null; setChosen(null); }}>
          <canvas ref={(el) => { canvases.current[k] = el; }} className="cy-canvas" style={{ width: r.width + SIDE * 2, height: tall }} aria-hidden="true" />
          {r.cols.map((q, j) => {
            const i = r.from + j, c = cells[i], v = said && !said.checking ? verdictOf(said, i) : null, on = chosen && i >= chosen[0] && i <= chosen[1];
            return (
              <button key={i} ref={(el) => { cellRefs.current[i] = el; }} type="button" data-i={i} className={'cy-cell' + (on ? ' is-chosen' : '') + (picked === i && said ? ' is-picked' : '')} style={{ width: q.width, paddingTop: tall }} aria-label={blind ? `Syllable ${i + 1}` : names[i]} onClick={(e) => { if (!e.detail) press(i); }}>
                <ToneMark tone={c.tone} size={small ? 24 : 30} />
                {!blind && <>
                  {c.char && <span className="cy-char" lang="yue-Hant-HK">{c.before && <i className="cy-by is-before">{c.before}</i>}{c.char}{c.after.trim() && <i className="cy-by">{c.after.trim()}</i>}</span>}
                  <Jyut syllable={c.syllable} v={v} />
                </>}
                {said && !blind && (v ? <Signs syllable={c.syllable} v={v} /> : <span className="cy-signs is-wait" aria-hidden="true"><span className="cy-sign"><i /></span><span className="cy-sign"><i /></span></span>)}
                {said?.melody.stops.includes(i) && v && <span className={'cy-stop' + (j === r.cols.length - 1 ? ' is-last' : '')} style={{ top: top + high + gap + low / 2 }} title="You stopped here. The voice runs on.">Pause</span>}
              </button>
            );
          })}
          {!small && <span className="cy-levels" aria-hidden="true">{([['High', 4.7], ['Middle', 0.7], ['Low', -5]] as const).map(([w, v]) => <i key={w} style={{ top: yOf(v, top, high) }}>{w}</i>)}{said && !blind && !said.checking && <b><i>Sound</i><i>Tone</i></b>}</span>}
        </div>
      ))}
    </div>
  );
}

/** The owner's voice as it comes, over the voice's melody: in real time from the first sound, and closer together once it runs longer. */
function drawLive(c: CanvasRenderingContext2D, lives: Live, r: Row, rows: Row[], voice: Sound, colours: ReturnType<typeof coloursOf>, place: { top: number; height: number }, middle: number, low: number) {
  const first = rows[0].cols[0].from, long = rows.at(-1)!.cols.at(-1)!.to - first, gone = lives.points.at(-1)!.t, pace = Math.min(1, long / gone);
  const heights = lives.points.filter((p) => p.hz).map((p) => 12 * Math.log2(p.hz / 100)).sort((a, b) => a - b), model = voice.curve.filter((v): v is number => v !== null).sort((a, b) => a - b);
  // Where this voice's middle is, from what has been said so far: it settles after a syllable or two.
  const mid = (heights[heights.length >> 1] ?? 0) - (model[model.length >> 1] ?? 0), n = Math.ceil((first + long) / HOP), curve: (number | null)[] = new Array(n).fill(null), loud = new Float32Array(n);
  const top = Math.max(-34, ...lives.points.map((p) => p.loud)), height = (hz: number) => { const v = 12 * Math.log2(hz / 100) - mid; return Math.abs(v) < 11 ? v : null; };
  lives.points.forEach((p, k) => {
    const last = lives.points[k - 1], f = Math.min(n - 1, Math.round((first + p.t * pace) / HOP)), g0 = last ? Math.round((first + last.t * pace) / HOP) : f, a = last?.hz ? height(last.hz) : null, b = p.hz ? height(p.hz) : null, joined = a !== null && b !== null && Math.abs(a - b) < 2.5 && f - g0 < 14;
    for (let g = Math.max(0, g0 + 1); g <= f; g++) { curve[g] = b === null ? null : joined ? a + ((b - a) * (g - g0)) / Math.max(1, f - g0) : b; loud[g] = 10 ** ((p.loud - top) / 28); }
  });
  const end = first + gone * pace;
  line(c, colours, { curve }, r.cols, place);
  wave(c, colours.ink, loud, r.cols.filter((q) => q.from < end), { middle, height: low, way: 1, pale: 0, upTo: end >= r.cols.at(-1)!.to ? Infinity : end < r.cols[0].from ? -Infinity : xOf(r.cols, end) });
}
