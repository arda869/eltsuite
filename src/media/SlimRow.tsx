import './player.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ScriptLine } from '../lib/archive';
import { fmtTime } from '../lib/sound';
import { FloatBy } from '../components/FloatBy';
import { canSetVolume, type Engine } from './engine';
import { CatchButton, type Catch } from './CaughtUi';

// The one player for sound: a row 44 px high. At rest Play, the name and the length; while it plays the wave takes the
// name’s place and the row stays the same height. Everything used now and then is behind •••. In a line of text it is
// only Play and the length. Phrasing elements only, so it is valid inside a paragraph.

const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round', viewBox: '0 0 24 24', width: 20, height: 20, 'aria-hidden': true } as const;
export const PlayIcon = ({ playing, size = 18 }: { playing: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    {playing ? <><rect x="6" y="5" width="4" height="14" rx="1.2" /><rect x="14" y="5" width="4" height="14" rx="1.2" /></> : <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />}
  </svg>
);
export const BackIcon = () => <svg {...line} viewBox="0 0 38 38" width={24} height={24} strokeWidth={2.6}><path d="M10.2 10.6a13 13 0 1 0 8.8-3.4h-7" /><path d="m15.6 3-4.4 4.2 4.4 4.2" /><text x="19" y="25" textAnchor="middle" fill="currentColor" stroke="none" fontSize="14" fontWeight="700" fontFamily="var(--sans)">5</text></svg>;
const AgainIcon = () => <svg {...line}><path d="M4 6h16v10H11l-4 4v-4H4z" /><path d="M9.2 11h6.2M9.2 11l2-2M9.2 11l2 2" /></svg>;
const ScriptIcon = () => <svg {...line}><path d="M5 6.5h14M5 11h14M5 15.5h8" /></svg>;
const MoreIcon = () => <svg {...line} strokeWidth={2.8}><path d="M5 12h.01M12 12h.01M19 12h.01" /></svg>;

export const spokenTime = (s: number) => { const n = Math.max(0, Math.round(s)), m = Math.floor(n / 60), x = n % 60; return [m && `${m} ${m === 1 ? 'minute' : 'minutes'}`, (x || !m) && `${x} ${x === 1 ? 'second' : 'seconds'}`].filter(Boolean).join(' '); };
/** The time that moves with the sound, written on the page by itself: the player is not drawn again for it. */
export function TimeNow({ e, from = 0, still }: { e: Engine; from?: number; still?: string }) {
  const at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (still !== undefined) return;
    let was = '';
    return e.on((t) => { const x = fmtTime(Math.max(0, t - from)); if (x !== was && at.current) at.current.textContent = was = x; });
  }, [e.on, from, still]);
  return <span ref={at} className="mp-now">{still ?? fmtTime(Math.max(0, e.now() - from))}</span>;
}

export const SLOWER = 0.85;
const RATES = [0.5, 0.75, 1.25, 1.5, 2];
export type RowTools = {
  /** All hear the same: no going back, no moving, no other speed. */ fixed?: boolean;
  lineStop?: { on: boolean; set: (on: boolean) => void };
  cast?: { names: string[]; muted: string[]; set: (muted: string[]) => void };
  script?: { open: boolean; toggle: () => void };
  /** The class screen: a larger Play. */ big?: { on: boolean; set: (on: boolean) => void };
  again?: () => void;
  /** Where it can’t go back: “I didn’t catch that”. */ caught?: Catch;
  lines?: ScriptLine[];
};

const Switch = ({ on, set, children, cls = '' }: { on: boolean; set: (on: boolean) => void; children: ReactNode; cls?: string }) => (
  <button type="button" role="switch" aria-checked={on} className={'mp-switch' + cls} onClick={() => set(!on)}><span>{children}</span><i aria-hidden="true" /></button>
);
export function MoreMenu({ e, tools, children }: { e: Engine; tools: RowTools; children?: ReactNode }) {
  const [open, setOpen] = useState(false), ref = useRef<HTMLSpanElement>(null), before = useRef(1);
  const { fixed, lineStop, cast } = tools;
  useEffect(() => {
    if (!open) return;
    const close = (ev: Event) => { if (!ref.current?.contains(ev.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  const changed = e.rate !== 1 || !!lineStop?.on || !!cast?.muted.length || (!!e.m?.stems && !e.vocalsOn);
  const silent = cast?.muted ?? [], any = !fixed || canSetVolume() || e.m?.stems || children;
  if (!any) return null;
  return (
    <span className="mp-more" ref={ref} onKeyDown={(ev) => { if (ev.key === 'Escape' && open) { ev.stopPropagation(); setOpen(false); ref.current?.querySelector('button')?.focus(); } }}>
      <button type="button" className={'mp-b mp-more-b' + (changed ? ' on' : '')} aria-haspopup="dialog" aria-expanded={open} aria-label="More" data-tip={open ? undefined : 'More'} onClick={() => setOpen((o) => !o)}><MoreIcon /></button>
      {open && (
        <FloatBy className="mp-menu" role="dialog" label="Speed, volume and more">
          {children}
          {!fixed && (
            <span className="mp-set" role="group" aria-label="Speed">
              <span className="mp-lab">Speed</span>
              <span className="mp-two">
                <button type="button" aria-pressed={e.rate === 1} onClick={() => e.setRate(1)}>Normal</button>
                <button type="button" aria-pressed={e.rate === SLOWER} onClick={() => e.setRate(SLOWER)}>A little slower</button>
              </span>
              <span className="mp-rates">{RATES.map((r) => <button key={r} type="button" aria-pressed={e.rate === r} onClick={() => e.setRate(r)}>{r}×</button>)}</span>
            </span>
          )}
          {canSetVolume() && (
            <span className="mp-set mp-volume">
              <span className="mp-lab">Volume</span>
              <button type="button" onClick={() => (e.volume > 0 ? ((before.current = e.volume), e.setVolume(0)) : e.setVolume(before.current || 1))}>{e.volume > 0 ? 'Mute' : 'Sound on'}</button>
              <input type="range" min={0} max={1} step={0.05} value={e.volume} onChange={(ev) => e.setVolume(Number(ev.target.value))} aria-label="Volume" aria-valuetext={`${Math.round(e.volume * 100)}%`} />
            </span>
          )}
          {tools.script && <Switch cls=" of-script" on={tools.script.open} set={tools.script.toggle}>Show the script</Switch>}
          {lineStop && !fixed && <Switch on={lineStop.on} set={lineStop.set}>Pause after each line</Switch>}
          {e.m?.stems && <Switch on={!e.vocalsOn} set={(on) => e.setVocalsOn?.(!on)}>Sing along, without the voice</Switch>}
          {tools.big && <Switch on={tools.big.on} set={tools.big.set}>Large Play button</Switch>}
          {cast && (
            <span className="mp-set" role="group" aria-label="Speakers">
              <span className="mp-lab">Speakers</span>
              <span className="mp-cast">{cast.names.map((w) => <button key={w} type="button" className="mp-spk" aria-pressed={!silent.includes(w)} aria-label={silent.includes(w) ? `${w} is silent` : `You can hear ${w}`} onClick={() => cast.set(silent.includes(w) ? silent.filter((x) => x !== w) : [...silent, w])}>{w}</button>)}</span>
              <span className="mp-why">Press a name to silence that speaker, so learners can say the lines.</span>
            </span>
          )}
        </FloatBy>
      )}
    </span>
  );
}

const Back = ({ e }: { e: Engine }) => <button type="button" className="mp-b mp-back" aria-label="Back 5 seconds" data-tip="Back 5 seconds" onClick={() => e.seek(Math.max(e.from, e.now() - 5))}><BackIcon /></button>;
const Again = ({ go }: { go: () => void }) => <button type="button" className="mp-b mp-again" aria-label="Say that again" data-tip="Say that again" onClick={go}><AgainIcon /></button>;
export const PlayButton = ({ e, name, locked }: { e: Engine; name: string; locked?: boolean }) => {
  const on = e.playing || !!e.starting;
  return (
    <button type="button" className={'mp-play' + (e.starting ? ' starting' : '')} onClick={() => (on ? e.pause() : e.play())} disabled={locked && !on} aria-busy={e.starting || undefined} aria-label={`${on ? 'Pause' : 'Play'} ${name}`}>
      <i><PlayIcon playing={on} /></i>
    </button>
  );
};

/** Arrow keys with the player in focus: back and on 5 seconds. A slider, a field or an open menu keeps its own. */
export const playerKeys = (e: Engine, still?: boolean) => (ev: React.KeyboardEvent) => {
  const step = ev.key === 'ArrowLeft' ? -5 : ev.key === 'ArrowRight' ? 5 : 0, on = ev.target as HTMLElement;
  if (!step || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.defaultPrevented || on.closest('input, textarea, select, [contenteditable=true], .mp-menu, .pp-card, .kl')) return;
  ev.preventDefault(); ev.stopPropagation(); // not the lesson’s own arrows
  const last = e.to ?? (e.duration || e.m?.duration || 0);
  if (!still && last) e.seek(Math.max(e.from, Math.min(last, e.now() + step)));
};

export function SlimRow({ e, name, tools, locked, started, wave, plays, left, extra, inline, inside, onPage }: {
  /** Its name is on the page above it. */ onPage?: boolean; e: Engine; name: string; tools: RowTools; locked?: boolean; started: boolean; wave: ReactNode; plays?: string; /** Beside the time: what a selected part can do. */ extra?: ReactNode; left?: ReactNode; inline?: boolean; /** In a line of text, the rest of the player is behind •••. */ inside?: ReactNode;
}) {
  const long = (e.to ?? (e.duration || e.m?.duration || 0)) - e.from, { fixed, again, script } = tools, box = useRef<HTMLSpanElement>(null);
  const carry = !started && !fixed && e.now() - e.from > 0.5 && e.now() < e.from + long - 0.5;
  // How much of it has been played, as a thin line under a player in a line of text.
  useEffect(() => { if (!inline) return; return e.on((t) => box.current?.style.setProperty('--at', long ? String(Math.min(1, Math.max(0, (t - e.from) / long))) : '0')); }, [e.on, inline, long, e.from]);
  if (inline) return (
    <span className="mp-row" ref={box}>
      <PlayButton e={e} name={name} locked={locked} />
      <span className="mp-time">{started ? <TimeNow e={e} from={e.from} /> : long ? fmtTime(long) : ''}</span>
      {started && tools.caught && <CatchButton {...tools.caught} />}
      <MoreMenu e={e} tools={tools}>
        <span className="mp-in">
          <b className="mp-title">{name}</b>
          <span className="mp-in-row"><span className="mp-mid">{wave}</span><span className="mp-time">{fmtTime(long)}</span>{!fixed && <Back e={e} />}{again && <Again go={again} />}</span>
        </span>
        {inside}
      </MoreMenu>
    </span>
  );
  return (
    <span className="mp-row" ref={box}>
      <PlayButton e={e} name={name} locked={locked} />
      <span className="mp-mid">
        <span className={'mp-title' + (started ? ' away' : '')}>{onPage ? 'Listen' : name}</span>
        {started && wave}
      </span>
      {plays && <span className="mp-plays">{plays}</span>}
      {left}
      <span className={'mp-time' + (carry ? ' is-carry' : '')}>{started ? <><TimeNow e={e} from={e.from} /><span className="mp-long"> / {fmtTime(long)}</span></> : carry ? `Carry on from ${fmtTime(e.now() - e.from)}` : long ? fmtTime(long) : ''}</span>
      {started && !fixed && <Back e={e} />}
      {started && again && <Again go={again} />}
      {started && tools.caught && <CatchButton {...tools.caught} />}
      {extra}
      {script && <button type="button" className={'mp-b mp-script-b' + (script.open ? ' on' : '')} aria-expanded={script.open} aria-label={script.open ? 'Hide the script' : 'Show the script'} data-tip={script.open ? 'Hide the script' : 'Show the script'} onClick={script.toggle}><ScriptIcon /></button>}
      <MoreMenu e={e} tools={tools} />
    </span>
  );
}
