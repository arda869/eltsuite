import { applyFx, dipDb, dipGains, dipSpan, finishMix, mixLength, speechDips, trackGain, type Clip, type Dip, type Project, type Track, type VoiceFx } from './mix';
import { LoudnessMeter } from './loudness';

// The same sound as mixdown, kept up to date: an edit works out only the part it changes. It keeps the sum of
// every clip; an edit empties the stretches that changed and adds the clips there again, in the same order, so
// nothing drifts however many edits there are. The volume and the loudness of the whole come last, over the sum.

type Part = { id: string; src: string; a: number; n: number; o: number; fi: number; fo: number; gain: number; fx: VoiceFx; from: Float32Array; db?: number };
type Range = [number, number];

export class LiveMix {
  private sources = new Map<string, Float32Array>();
  private parts: Part[] = [];
  private sum = new Float32Array(0);
  private dips: Dip[] = [];
  // Clips with a voice effect, worked out once and kept while they are used (and a little after, for Undo).
  private rendered = new Map<string, { y: Float32Array; at: number }>();
  private turn = 0;
  constructor(private rate: number, share?: LiveMix) {
    if (share) (this.sources = share.sources), (this.rendered = share.rendered);
  }

  setSource(id: string, data: Float32Array) { this.sources.set(id, data); }
  has(id: string) { return this.sources.has(id); }

  // A clip with its fades and its voice effect, before its volume.
  render(c: Clip): Float32Array {
    const src = this.sources.get(c.src);
    if (!src) return new Float32Array(0);
    const key = [c.src, c.a, c.b, c.fx, c.fadeIn, c.fadeOut].join('|');
    let hit = this.rendered.get(key);
    if (!hit) {
      const p = this.part(c, 1, src);
      const y = new Float32Array(p.n);
      this.add(p, y, 0, p.n, 0);
      this.rendered.set(key, (hit = { y: applyFx(y, this.rate, c.fx), at: this.turn }));
    }
    hit.at = this.turn;
    return hit.y;
  }

  private part(c: Clip, gain: number, src: Float32Array): Part {
    const a = Math.max(0, Math.round(c.a * this.rate));
    const n = Math.max(0, Math.min(src.length, Math.round(c.b * this.rate)) - a);
    return { id: c.id, src: c.src, a, n, o: Math.round(c.at * this.rate), fi: Math.min(n, Math.round(Math.max(0.004, c.fadeIn) * this.rate)), fo: Math.min(n, Math.round(Math.max(0.004, c.fadeOut) * this.rate)), gain, fx: '', from: src };
  }

  private add(p: Part, out: Float32Array, from: number, to: number, o = p.o) {
    const { from: x, a, n, fi, fo, gain } = p;
    const s = Math.max(0, from - o), e = Math.min(n, to - o);
    if (p.db && e > s) {
      // Quieter under speech: the clip a piece at a time, each with its volume over time.
      const whole = { ...p, db: 0 };
      for (let i = s; i < e; i += 1 << 16) {
        const m = Math.min(e - i, 1 << 16), y = new Float32Array(m), g = dipGains(this.dips, p.db, this.rate, p.o + i, m);
        this.add(whole, y, 0, m, -i);
        for (let k = 0; k < m; k++) out[o + i + k] += y[k] * g[k];
      }
      return;
    }
    if (p.fx) { for (let i = s; i < e; i++) out[o + i] += x[i] * gain; return; }
    const tail = n - fo;
    const slope = (i: number) => (i < fi ? (i / fi) ** 2 : 1) * (i >= tail ? ((n - 1 - i) / fo) ** 2 : 1);
    const m0 = Math.max(s, Math.min(e, fi)), m1 = Math.max(m0, Math.min(e, tail));
    for (let i = s; i < m0; i++) out[o + i] += x[a + i] * slope(i) * gain;
    for (let i = m0; i < m1; i++) out[o + i] += x[a + i] * gain;
    for (let i = m1; i < e; i++) out[o + i] += x[a + i] * slope(i) * gain;
  }

  // The stretches where two versions of a clip don’t sound the same.
  private static changed(x: Part, y: Part): Range[] {
    const whole = (p: Part): Range => [p.o, p.o + p.n];
    if (x.from !== y.from || x.gain !== y.gain || (x.db ?? 0) !== (y.db ?? 0) || x.fx !== y.fx || x.o - x.a !== y.o - y.a) return [whole(x), whole(y)];
    const out: Range[] = [];
    if (x.o !== y.o || x.fi !== y.fi) out.push([Math.min(x.o, y.o), Math.max(x.o + x.fi, y.o + y.fi)]);
    const ex = x.o + x.n, ey = y.o + y.n;
    if (ex !== ey || x.fo !== y.fo) out.push([Math.min(ex - x.fo, ey - y.fo), Math.max(ex, ey)]);
    return out;
  }

  // How loud one track sounds by itself, before its own volume: a few seconds at a time, so a long one takes no room.
  loudness(t: Track): number | null {
    const meter = new LoudnessMeter(this.rate), parts: Part[] = [];
    for (const c of t.clips) {
      const src = this.sources.get(c.src);
      if (!src || c.src === 'silence') continue;
      if (!c.fx) { parts.push(this.part(c, c.gain, src)); continue; }
      const y = this.render(c);
      parts.push({ id: c.id, src: c.src, a: 0, n: y.length, o: Math.round(c.at * this.rate), fi: 0, fo: 0, gain: c.gain, fx: c.fx, from: y });
    }
    const end = parts.reduce((m, x) => Math.max(m, x.o + x.n), 0), N = this.rate * 5;
    for (let s = 0; s < end; s += N) {
      const y = new Float32Array(Math.min(N, end - s));
      for (const x of parts) if (x.o < s + y.length && x.o + x.n > s) this.add(x, y, 0, y.length, x.o - s);
      meter.push(y);
    }
    return meter.value();
  }

  mix(p: Project): Float32Array {
    this.turn++;
    const solo = p.tracks.some((t) => t.solo);
    const parts: Part[] = [];
    const dips = speechDips(p), dipped: Range[] = [];
    const same = new Set(dips.map(String)), had = new Set(this.dips.map(String));
    for (const d of [...this.dips.filter((x) => !same.has(String(x))), ...dips.filter((x) => !had.has(String(x)))]) dipped.push(dipSpan(d).map((t) => Math.round(t * this.rate)) as Range);
    this.dips = dips;
    for (const t of p.tracks) {
      if (t.mute || (solo && !t.solo)) continue;
      const db = dips.length ? dipDb(t) : 0;
      for (const c of t.clips) {
        const src = this.sources.get(c.src);
        if (!src) continue;
        const gain = c.gain * trackGain(t);
        if (!c.fx) { parts.push({ ...this.part(c, gain, src), db }); continue; }
        const y = this.render(c);
        parts.push({ id: c.id, src: c.src, a: 0, n: y.length, o: Math.round(c.at * this.rate), fi: 0, fo: 0, gain, fx: c.fx, from: y, db });
      }
    }
    const before = new Map<string, Part[]>();
    for (const x of this.parts) before.set(x.id, [...(before.get(x.id) ?? []), x]);
    const dirty: Range[] = [];
    for (const y of parts) {
      const x = before.get(y.id)?.shift();
      if (x) {
        dirty.push(...LiveMix.changed(x, y));
        // The speech over this music moved: only where its volume is different now.
        if (y.db) for (const [s, e] of dipped) if (s <= y.o + y.n && e >= y.o) dirty.push([Math.max(s - 1, y.o), Math.min(e + 1, y.o + y.n)]);
      }
      else dirty.push([y.o, y.o + y.n]);
    }
    for (const left of before.values()) for (const x of left) dirty.push([x.o, x.o + x.n]);
    this.parts = parts;

    const end = parts.reduce((m, x) => Math.max(m, x.o + x.n), 0);
    const need = Math.max(end, mixLength(p, this.rate));
    if (need > this.sum.length) {
      const more = new Float32Array(need + this.rate * 30);
      more.set(this.sum);
      this.sum = more;
    }
    const joined: Range[] = [];
    for (const [s, e] of dirty.map(([s, e]): Range => [Math.max(0, s), Math.min(this.sum.length, e)]).filter(([s, e]) => e > s).sort((x, y) => x[0] - y[0])) {
      const last = joined[joined.length - 1];
      if (last && s <= last[1]) last[1] = Math.max(last[1], e);
      else joined.push([s, e]);
    }
    for (const [s, e] of joined) {
      this.sum.fill(0, s, e);
      for (const x of parts) if (x.o < e && x.o + x.n > s) this.add(x, this.sum, s, e);
    }
    for (const [k, v] of this.rendered) if (this.turn - v.at > 6) this.rendered.delete(k);
    return finishMix(this.sum, p, this.rate);
  }
}
