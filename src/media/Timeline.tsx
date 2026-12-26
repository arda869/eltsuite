import { keyHint } from '../lib/keys';
import { FoldTop } from '../components/FoldTop';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { isSubmenu, type DocumentMenuItem } from '../components/DocumentMenuBar';
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, ReactNode, WheelEvent } from 'react';

// What the Recording editor and video mode share under the bar: the transport, the ruler, the playhead, the
// track names at the left of each track, and the look of a clip. Each editor keeps its own work; these only draw.

const tipOf = (what: string, combo: string) => (keyHint(combo) ? `${what} (${keyHint(combo)})` : what);
export const HEAD_W = 168; // the track names on the left
const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

export const clock = (s: number) => {
  const t = Math.max(0, s);
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
};
export const short = (s: number) => {
  const t = Math.max(0, s);
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
};

const Line = ({ d, w = 1.8 }: { d: string[]; w?: number }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d.map((x) => <path key={x} d={x} />)}</svg>
);

export const PlayIcon = ({ size = 12 }: { size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z" fill="currentColor" /></svg>;
export const PlusIcon = () => <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>;

export type TransportProps = {
  head: number;
  total: number | null; // null while a recording grows past its end
  playing: boolean;
  // The words on the round button while it plays: Stop goes back to where it was, Pause stays.
  stopWord?: string;
  // The Recording editor moves 5 seconds with Shift and an arrow; video mode's keys move by other steps.
  nudgeKeys?: boolean;
  disabled?: boolean;
  onStart: () => void;
  onNudge: (seconds: number) => void;
  onPlay: () => void;
  record: { on: boolean; busy?: boolean; label: string; tip: string; note?: string; onClick: () => void };
  loop: { on: boolean; label: string; onClick: () => void };
  meter: number;
  // The microphone while a track waits to be recorded: its name and its own level, in place of the level of the sound.
  mic?: ReactNode;
  split: { disabled?: boolean; onClick: () => void };
  undo: { disabled: boolean; onClick: () => void };
  redo: { disabled: boolean; onClick: () => void };
  zoom: { label: string; canOut: boolean; onOut: () => void; onAll: () => void; onIn: () => void; /** The selected stretch, or the picked clip, fills the view (Z). */ fit: { off: boolean; tip?: string; onClick: () => void } };
};

export function Transport({ head, total, playing, stopWord = 'Stop', nudgeKeys = true, disabled, onStart, onNudge, onPlay, record, loop, meter, mic, split, undo, redo, zoom }: TransportProps) {
  return (
    <div className="daw-transport">
      <span className="daw-btns">
        <button type="button" className="daw-b" disabled={disabled} onClick={onStart} aria-label="To the start" data-tip="To the start (Home)">
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2.5v11M13 3 6 8l7 5z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" className="daw-b" disabled={disabled} onClick={() => onNudge(-5)} aria-label="Back 5 seconds" data-tip={nudgeKeys ? 'Back 5 s (Shift ←)' : 'Back 5 s'}>
          <svg width="16" height="14" viewBox="0 0 18 16" aria-hidden="true"><path d="M9 3 2 8l7 5zM16 3 9 8l7 5z" fill="currentColor" /></svg>
        </button>
        <button type="button" className={'daw-play' + (playing ? ' on' : '')} disabled={disabled} onClick={onPlay} aria-label={playing ? stopWord : 'Play'} data-tip={playing ? `${stopWord} (Space)` : 'Play (Space)'}>
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">{stopWord === 'Pause' ? <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" /> : <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />}</svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" /></svg>
          )}
        </button>
        <button type="button" className="daw-b" disabled={disabled} onClick={() => onNudge(5)} aria-label="Forward 5 seconds" data-tip={nudgeKeys ? 'Forward 5 s (Shift →)' : 'Forward 5 s'}>
          <svg width="16" height="14" viewBox="0 0 18 16" aria-hidden="true"><path d="M2 3l7 5-7 5zM9 3l7 5-7 5z" fill="currentColor" /></svg>
        </button>
        <button type="button" className={'daw-rec' + (record.on ? ' on' : '')} disabled={record.busy} onClick={record.onClick} aria-label={record.label} data-tip={record.tip}>
          <i />
        </button>
        <button type="button" className={'daw-b' + (loop.on ? ' on' : '')} onClick={loop.onClick} aria-pressed={loop.on} aria-label={loop.label} data-tip={`${loop.label} (L)`}>
          <Line d={['M17 2l3 3-3 3', 'M4 11V9a4 4 0 0 1 4-4h12', 'M7 22l-3-3 3-3', 'M20 13v2a4 4 0 0 1-4 4H4']} />
        </button>
      </span>
      <span className="daw-lcd" aria-live="off">
        <b>{clock(head)}</b>
        {total !== null && <span>/ {clock(total)}</span>}
        {record.note && <em className="rec">● {record.note}</em>}
      </span>
      {mic ?? <span className="daw-meter" aria-hidden="true" title="Level">
        <span style={{ width: `${Math.min(100, meter * 100)}%` }} className={meter > 0.97 ? 'hot' : ''} />
      </span>}
      <span style={{ flex: 1 }} />
      <span className="daw-btns">
        <button type="button" className="daw-b" disabled={split.disabled} onClick={split.onClick} aria-label="Split" data-tip={tipOf('Split at the playhead', 'Mod+B')}>
          <Line d={['M12 3v18', 'M5 8l-3 4 3 4M19 8l3 4-3 4']} />
        </button>
        <button type="button" className="daw-b" onClick={undo.onClick} disabled={undo.disabled} aria-label="Undo" data-tip={tipOf('Undo', 'Mod+Z')}>
          <Line d={['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11']} />
        </button>
        <button type="button" className="daw-b" onClick={redo.onClick} disabled={redo.disabled} aria-label="Redo" data-tip={tipOf('Redo', 'Mod+Shift+Z')}>
          <Line d={['m15 14 5-5-5-5', 'M20 9H9.5a5.5 5.5 0 0 0 0 11H13']} />
        </button>
      </span>
      <span className="daw-zoom">
        <button type="button" className="daw-b" onClick={zoom.onOut} disabled={!zoom.canOut} aria-label="Zoom out" data-tip="Zoom out (−)">
          −
        </button>
        <button type="button" className="daw-zoom-n" onClick={zoom.onAll} data-tip="Show it all">
          {zoom.label}
        </button>
        <button type="button" className="daw-b" onClick={zoom.onIn} aria-label="Zoom in" data-tip="Zoom in (+)">
          +
        </button>
        <button type="button" className="daw-b" aria-disabled={zoom.fit.off} onClick={() => zoom.fit.off || zoom.fit.onClick()} aria-label="Zoom to selection" data-tip={zoom.fit.off ? zoom.fit.tip ?? 'Select a stretch first' : 'Zoom to selection (Z)'}>
          <Line d={['M4 5v14', 'M20 5v14', 'M8 12h8', 'M10.5 9.5 8 12l2.5 2.5', 'M13.5 9.5 16 12l-2.5 2.5']} />
        </button>
      </span>
      <FoldTop />
    </div>
  );
}

// The times along the top. Only the part that shows is drawn.
// children: what sits on it, such as markers.
// add: what the + beside the word Tracks offers, the same list as the Add menu.
const asRows = (items: DocumentMenuItem[]): MenuItem[] => items.flatMap((i): MenuItem[] => (i === 'sep' ? [i] : isSubmenu(i) ? [] : [{ label: i.label, icon: i.icon, hint: i.hint, disabled: i.disabled, danger: i.danger, onClick: i.run }]));
export function Ruler({ label, add, pps, scroll, width, onPointerDown, children }: { children?: ReactNode; label: string; add?: DocumentMenuItem[]; pps: number; scroll: number; width: number; onPointerDown: (e: PointerEvent) => void }) {
  const step = STEPS.find((s) => s * pps >= 70) ?? 600;
  const ticks: number[] = [];
  for (let t = Math.floor(scroll / pps / step) * step; t <= (scroll + width) / pps + step; t += step) ticks.push(+t.toFixed(3));
  return (
    <div className="sx-row sx-ruler" onPointerDown={onPointerDown}>
      <span className="sx-head-cell">
        <span className="sx-tracks-l">{label}</span>
        {add && <button type="button" className="sx-addto" aria-label="Add" data-tip="Add" aria-haspopup="menu" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => openMenuAt(e.currentTarget, asRows(add))}><PlusIcon /></button>}
      </span>
      <span className="sx-lane">
        {ticks.map((t) => (
          <span key={t} className="sx-tick" style={{ left: t * pps }}>
            {step < 1 ? short(t) : `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`}
          </span>
        ))}
        {children}
      </span>
    </div>
  );
}

// Pressing on the ruler or an empty part of a track: a click goes there, and a drag chooses a stretch.
// at: the time under the pointer.
export function chooseStretch(e: PointerEvent, at: (clientX: number) => number, o: { onStretch: (a: number, b: number, to: number) => void; onEnd: (t: number) => void; onClick: (t: number) => void }) {
  const t0 = at(e.clientX), x0 = e.clientX;
  let moved = false;
  const move = (ev: globalThis.PointerEvent) => {
    if (!moved && Math.abs(ev.clientX - x0) < 4) return;
    moved = true;
    const t = at(ev.clientX);
    o.onStretch(Math.min(t0, t), Math.max(t0, t), t);
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    if (moved) o.onEnd(t0);
    else o.onClick(t0);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}
// The chosen stretch, through every track.
export const Stretch = ({ a, b, pps }: { a: number; b: number; pps: number }) => <span className="sx-sel" style={{ left: HEAD_W + a * pps, width: (b - a) * pps }} />;

export const Playhead = ({ at }: { at: number }) => <span className="sx-playhead" style={{ left: HEAD_W + at }} />;

type Switch = { on: boolean; onClick: () => void };
// The start of a track: its name (double-click to rename), then M, S and its volume. A picture track has an eye too.
export function TrackHead({ name, onPick, onRename, onMenu, mute, solo, eye, gain, tip, children }: {
  name: string;
  onPick: () => void;
  onRename: () => void;
  onMenu?: (e: MouseEvent) => void;
  mute?: Switch;
  solo?: Switch;
  eye?: Switch;
  gain?: { value: number; onChange: (v: number) => void };
  tip?: string;
  children?: ReactNode;
}) {
  const act = (e: MouseEvent, f: () => void) => (e.stopPropagation(), f());
  // Enter goes on to the track’s first clip.
  const toFirst = (e: KeyboardEvent) => {
    const clip = e.key === 'Enter' && e.currentTarget.closest('.sx-row')?.querySelector<HTMLElement>('.sx-clip');
    if (clip) e.preventDefault(), clip.focus();
  };
  return (
    <span className="sx-head-cell" onClick={onPick}>
      <button type="button" className="sx-tname" onFocus={(e) => e.currentTarget.matches(':focus-visible') && onPick()} onKeyDown={toFirst} onDoubleClick={(e) => act(e, onRename)} onContextMenu={onMenu && ((e) => (e.preventDefault(), e.stopPropagation(), onMenu(e)))} data-tip={tip}>{name}</button>
      <span className="sx-tbtns">
        {eye && (
          <button type="button" className={'sx-ms' + (eye.on ? ' on' : '')} onClick={(e) => act(e, eye.onClick)} aria-label={'Hide ' + name} aria-pressed={eye.on} data-tip={eye.on ? 'Show this track' : 'Hide this track'}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />{eye.on ? <path d="M4 4l16 16" /> : <circle cx="12" cy="12" r="2.6" />}</svg>
          </button>
        )}
        {mute && (
          <button type="button" className={'sx-ms' + (mute.on ? ' on' : '')} onClick={(e) => act(e, mute.onClick)} aria-label={'Mute ' + name} aria-pressed={mute.on} data-tip={mute.on ? 'Hear this track again (M)' : 'Mute this track (M)'}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12.5 19V5L7.5 9.5z" />{mute.on ? <path d="M16.5 9.5l5 5M21.5 9.5l-5 5" /> : <path d="M16 9a4.2 4.2 0 0 1 0 6M18.8 6.5a8 8 0 0 1 0 11" />}</svg>
          </button>
        )}
        {solo && (
          <button type="button" className={'sx-ms' + (solo.on ? ' on solo' : '')} onClick={(e) => act(e, solo.onClick)} aria-label={'Solo ' + name} aria-pressed={solo.on} data-tip={solo.on ? 'Hear every track (S)' : 'Hear only this track (S)'}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 15.5V13a8 8 0 0 1 16 0v2.5" /><rect x="3" y="14" width="4" height="6.5" rx="1.6" /><rect x="17" y="14" width="4" height="6.5" rx="1.6" /></svg>
          </button>
        )}
        {children}
      </span>
      {gain && <input className="sx-tvol" type="range" min={0} max={2} step={0.05} value={gain.value} onClick={(e) => e.stopPropagation()} onChange={(e) => gain.onChange(Number(e.target.value))} aria-label={`${name} volume`} />}
    </span>
  );
}

// A clip on its track: where it sits, its edges to trim, and what the editor draws in it.
export function ClipBox({ kind, state = '', style, onDown, onMenu, button, children }: {
  kind: string;
  state?: string;
  style: CSSProperties;
  onDown: (m: 'move' | 'l' | 'r') => (e: PointerEvent) => void;
  onMenu?: (e: MouseEvent) => void;
  // Clips can be reached with Tab, so they are buttons with a name. thing: which clip it is, for the keyboard;
  // onKeys: the keyboard has come to it.
  button: { label: string; onClick?: () => void; picked: boolean; thing?: { id: string; track: number; at: number }; onKeys?: () => void };
  children: ReactNode;
}) {
  const same = {
    className: `sx-clip ${kind}${state}`,
    style,
    onPointerDown: onDown('move'),
    onContextMenu: (e: MouseEvent) => (e.stopPropagation(), onMenu?.(e)),
  };
  const inside = (
    <>
      {children}
      <span className="sx-edge l" onPointerDown={onDown('l')} />
      <span className="sx-edge r" onPointerDown={onDown('r')} />
    </>
  );
  return <button type="button" {...same} data-thing={button.thing?.id} data-order={button.thing?.track} data-at={button.thing?.at} aria-label={button.label} aria-pressed={button.picked} onClick={button.onClick} onFocus={(e) => e.currentTarget.matches(':focus-visible') && button.onKeys?.()}>{inside}</button>;
}

// Ctrl and the wheel zoom the timeline around the pointer.
export const zoomWheel = (e: WheelEvent) => (e.ctrlKey || e.metaKey ? (e.deltaY < 0 ? 1.25 : 0.8) : 0);
