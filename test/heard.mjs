// What a page really says aloud, for journeys: each time the AI voice's stand-in (test/mock/functions.ts) starts to be
// heard, window.__spoken gets [its words, which voice]. Every stand-in sound has a length of its own, so it is known
// by it. Nothing in ELT Suite may speak with the device's voice: a page that tries fails the journey.
export const HEARD = `(() => {
  window.__spoken = [];
  const heard = (seconds) => { const said = window.__saidBy?.[Math.round(seconds * 4000)]; if (said) window.__spoken.push([said.text, said.voice, said.accent]); };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer) heard(this.buffer.duration); return start.apply(this, a); };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { const src = this.src; this.addEventListener('playing', () => { if (this.src === src) heard(this.duration); }, { once: true }); return play.call(this); };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, get() { throw Error('The device’s own voice was used.'); } });
})();`;
