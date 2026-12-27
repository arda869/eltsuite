import { useCallback, useEffect, useState } from 'react';

// Drag handles between the side panes and the task. Widths are remembered on this device.
const LIMITS = { left: [160, 460], right: [220, 620] } as const;

type Widths = { left: number; right: number };
const USUAL: Widths = { left: 220, right: 260 };

/** Only a width the person has set is remembered; any other is the usual one for the screen they are on. */
export function usePaneWidths(usual: Widths = USUAL, /** People keeps its own: a list of people needs more room than a list of tasks. */ KEY = 'll.paneWidths') {
  const [own, setOwn] = useState<Partial<Widths>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Widths>;
      // The usual widths used to be saved as if they had been set.
      return Object.fromEntries(Object.entries(saved).filter(([side, px]) => px !== USUAL[side as keyof Widths]));
    } catch {
      return {};
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(own));
    } catch {
      /* private window */
    }
  }, [own, KEY]);
  const w: Widths = { ...usual, ...own };
  const set = useCallback((side: 'left' | 'right', px: number) => setOwn((cur) => ({ ...cur, [side]: Math.round(Math.min(LIMITS[side][1], Math.max(LIMITS[side][0], px))) })), []);
  const reset = useCallback((side: 'left' | 'right') => setOwn(({ [side]: _, ...rest }) => rest), []);
  return { widths: w, set, reset, style: { ['--lw' as string]: `${w.left}px`, ['--rw' as string]: `${w.right}px` } };
}

export function PaneResizer({ side, width, onWidth, onReset, label }: { /** What it resizes, where it isn't a list of tasks. */ label?: string; side: 'left' | 'right'; width: number; onWidth: (px: number) => void; onReset: () => void }) {
  const [drag, setDrag] = useState(false);
  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    const x0 = e.clientX;
    const w0 = width;
    setDrag(true);
    const move = (ev: PointerEvent) => onWidth(side === 'left' ? w0 + (ev.clientX - x0) : w0 - (ev.clientX - x0));
    const up = () => {
      setDrag(false);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('resizing');
    };
    document.body.classList.add('resizing');
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <div
      className={'pane-resizer ' + side + (drag ? ' on' : '')}
      role="separator"
      aria-orientation="vertical"
      aria-label={label ?? (side === 'left' ? 'Resize the task list' : 'Resize the side panel')}
      aria-valuenow={Math.round(width)}
      aria-valuemin={0}
      aria-valuemax={2000}
      tabIndex={0}
      data-tip="Drag to resize · double-click to reset"
      onPointerDown={start}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') onWidth(width + (side === 'left' ? -20 : 20));
        if (e.key === 'ArrowRight') onWidth(width + (side === 'left' ? 20 : -20));
      }}
    />
  );
}
