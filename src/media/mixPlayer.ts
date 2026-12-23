// Plays a mix piece by piece: a long recording is never copied in one go, which would hold the page up, and a new
// mix takes over in the middle of the sound without starting again.
const PIECE = 10; // seconds
const AHEAD = 12;

export class MixPlayer {
  private pieces: { node: AudioBufferSourceNode; until: number }[] = [];
  private next = 0; // the first sample that isn’t lined up yet
  private timer = 0;
  private startedAt: number;
  constructor(private ctx: AudioContext, private out: AudioNode, private data: Float32Array, private rate: number, private from: number, private onEnd: () => void) {
    this.startedAt = ctx.currentTime + 0.01;
    this.next = Math.round(from * rate);
    this.fill();
    this.timer = window.setInterval(() => this.fill(), 1000);
  }
  // Where it is in the sound, in seconds.
  now() { return this.from + Math.max(0, this.ctx.currentTime - this.startedAt); }
  private when(sample: number) { return this.startedAt + sample / this.rate - this.from; }
  private fill() {
    while (this.next < this.data.length && this.when(this.next) < this.ctx.currentTime + AHEAD) {
      const part = this.data.subarray(this.next, this.next + Math.round(PIECE * this.rate));
      const b = this.ctx.createBuffer(1, part.length, this.rate);
      b.copyToChannel(part, 0);
      const node = this.ctx.createBufferSource();
      node.buffer = b;
      node.connect(this.out);
      node.start(this.when(this.next));
      const end = this.next + part.length;
      if (end >= this.data.length) node.onended = () => this.onEnd();
      this.next = end;
      this.pieces = [...this.pieces.filter((x) => x.until > this.ctx.currentTime), { node, until: this.when(end) }];
    }
  }
  private hush(at: number) {
    for (const x of this.pieces) { x.node.onended = null; try { x.node.stop(at); } catch { /* it has stopped */ } }
    this.pieces = [];
  }
  // The new mix, from where the sound is now.
  swap(data: Float32Array) {
    const at = Math.max(this.ctx.currentTime + 0.03, this.startedAt);
    const sample = Math.round((at - this.startedAt + this.from) * this.rate);
    this.hush(at);
    this.data = data;
    this.next = sample;
    if (sample >= data.length) return this.onEnd();
    this.fill();
  }
  stop() {
    window.clearInterval(this.timer);
    this.hush(0);
  }
}
