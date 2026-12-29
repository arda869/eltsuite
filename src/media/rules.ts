import type { PausePoint } from '../lib/archive';
import { broadcast } from '../lib/liveAudio';
import type { Said } from '../lib/sentenceTimes';

// What happens while a recording plays, apart from the sound itself: it stops at pause points and after each line,
// keeps to a part, silences a speaker, and tells the class where the teacher is. It belongs to the sound and not to the
// player on the page, so it goes on when the learner scrolls away or opens another task.

/** What the rules need of the sound they are for. */
export type Played = { now: () => number; long: () => number; rate: () => number; pause: () => void; seek: (t: number) => void; duck: (quiet: boolean) => void };
export type Range = { a: number; b: number };

export class Rules {
  points: PausePoint[] = [];
  /** The pause point it has stopped at. */ open: PausePoint | null = null;
  said: Said[] = [];
  lineStop = false;
  /** Speakers who aren’t heard. */ muted: string[] = [];
  /** A part the teacher selected on the wave. */ range: Range | null = null;
  loop = false;
  /** Played from outside, up to here, once. */ until: number | null = null;
  /** The teacher’s own player: its name, while the class follows it. */ tells = '';
  /** Learners can mark what they didn’t catch, so they are told the moment also when only the teacher’s device plays. */ quietly = false;
  private passed = new Set<string>();
  private last: { t: number; at: number } | null = null;
  private nextLine: number | null = null;
  private quiet = false;
  private timer: ReturnType<typeof setInterval> | undefined;
  constructor(private s: Played, private changed: () => void) {}

  set(x: Partial<Pick<Rules, 'points' | 'said' | 'lineStop' | 'muted' | 'range' | 'loop' | 'tells' | 'quietly'>>) {
    const lines = x.said !== undefined || x.lineStop !== undefined;
    Object.assign(this, x);
    if (lines) this.nextLine = this.lineAfter();
    this.hush(this.s.now());
    this.changed();
  }
  /** Another recording is in its place, or it begins anew. */
  fresh() { this.passed.clear(); this.last = null; this.until = null; if (this.open) { this.open = null; this.changed(); } }

  started() {
    this.last = null;
    if (this.open) { this.open = null; this.changed(); }
    const t = this.s.now(), r = this.range;
    if (r && this.until === null && (t < r.a - 0.05 || t >= r.b - 0.05)) this.s.seek(r.a);
    this.nextLine = this.lineAfter();
    if (this.tells) { this.tell(true); clearInterval(this.timer); this.timer = setInterval(() => this.tell(true), 4000); }
  }
  stopped() { clearInterval(this.timer); this.last = null; if (this.tells) this.tell(false); }

  /** With every frame while it plays. True: it was stopped here, and there is nothing more to do. */
  tick(t: number): boolean {
    this.hush(t);
    if (this.until !== null && t >= this.until) { const b = this.until; this.until = null; this.stopAt(b); return true; }
    if (this.until !== null) return false; // one part, heard as it is
    const r = this.range;
    if (r && t >= r.b) { this.s.seek(r.a); if (!this.loop) this.s.pause(); return !this.loop; }
    if (this.lineStop && this.nextLine !== null && t >= this.nextLine - 0.05) {
      const at = this.nextLine;
      this.nextLine = null;
      if (t <= at + 0.5) { this.stopAt(at); return true; }
      this.nextLine = this.lineAfter(); // moved on by hand
    }
    const now = performance.now(), was = this.last ?? { t: t - 0.001, at: now };
    this.last = { t, at: now };
    // Moved by hand: what was jumped over doesn’t stop it.
    if (!this.points.length || t < was.t || t - was.t > ((now - was.at) / 1000) * this.s.rate() + 0.4) return false;
    const hit = this.points.find((p) => p.t > was.t && p.t <= t && !this.passed.has(p.id));
    if (!hit) return false;
    this.passed.add(hit.id);
    this.stopAt(hit.t);
    this.open = hit;
    this.changed();
    return true;
  }
  /** Moved while it is quiet: the right speaker is silent when it starts. */
  moved(t: number) { this.hush(t); this.nextLine = this.lineAfter(); this.until = null; }

  show(p: PausePoint) { this.passed.add(p.id); this.open = p; this.changed(); }
  close() { if (this.open) { this.open = null; this.changed(); } }
  /** The teacher stopped at a pause point: a learner whose sound was a moment behind sees the same card. */
  follow(t: number) { const p = this.points.find((x) => Math.abs(x.t - t) < 0.05); if (p) this.show(p); }

  /** Moved first: the class is told the exact place it stopped at. */
  private stopAt(t: number) { this.s.seek(t); this.s.pause(); }
  private lineAfter() { return this.lineStop ? this.said.find((x) => !x.inside && x.a > this.s.now() + 0.15)?.a ?? null : null; }
  private hush(t: number) {
    // One inside somebody else’s line isn’t taken out: the line would lose its words.
    const quiet = this.muted.length > 0 && this.said.some((x) => !x.inside && !!x.who && this.muted.includes(x.who) && t >= x.a - 0.02 && t < x.b);
    if (quiet !== this.quiet) this.s.duck((this.quiet = quiet));
  }
  private tell(playing: boolean) { broadcast({ k: 'media', media: this.tells, t: this.s.now(), playing }, this.quietly); }
}
