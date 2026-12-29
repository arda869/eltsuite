import { useEffect, useRef, useState } from 'react';
import { micLevel } from '../lib/callEngine';
import type { Preview } from './JoinPreview';
import './join-page.css';

// Before joining, under the picture: whether the microphone hears you, and a sound to check your speakers.

const BARS = [0.35, 0.6, 0.85, 1, 0.75, 0.5, 0.3];
export function SoundCheck({ p }: { p: Preview }) {
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    if (!p.mic) return void setLevel(0);
    const t = window.setInterval(() => {
      const now = micLevel();
      setLevel(now);
      if (now > 0.12) setHeard(true);
    }, 120);
    return () => window.clearInterval(t);
  }, [p.mic]);
  const says = p.s.micBlocked ? 'Your microphone is blocked' : !p.mic ? 'Your microphone is off' : heard ? 'Your microphone works' : 'Say something to check your microphone';
  return (
    <div className="jp-sound">
      <span className="jp-bars" aria-hidden="true">{BARS.map((most, i) => <i key={i} className={p.mic && level * 7 > i ? 'on' : ''} style={{ height: 6 + most * 12 }} />)}</span>
      <span className="jp-says" role="status">{says}</span>
      <TestSound />
    </div>
  );
}

function TestSound() {
  const [playing, setPlaying] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => () => void ctx.current?.close().catch(() => {}), []);
  const play = () => {
    const c = (ctx.current ??= new AudioContext()), from = c.currentTime + 0.05;
    void c.resume();
    // Three soft notes, going up.
    [523.25, 659.25, 783.99].forEach((hz, i) => {
      const o = c.createOscillator(), g = c.createGain(), at = from + i * 0.32;
      o.frequency.value = hz;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.22, at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      o.connect(g).connect(c.destination);
      o.start(at);
      o.stop(at + 0.55);
    });
    setPlaying(true);
    window.setTimeout(() => setPlaying(false), 1300);
  };
  return <button type="button" className="btn small-btn" onClick={play} disabled={playing}>{playing ? 'Playing…' : 'Play a test sound'}</button>;
}
