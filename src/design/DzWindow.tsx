import { useEffect, useRef, type ReactNode } from 'react';
import { WinHead } from '../components/Window';
import { AppGlyph, APP_MARKS } from '../components/AppGrid';
import { onBackdrop } from '../lib/ask';
import type { DPage, El } from './model';
import { drawPage, type Env } from './render';

// A Designer window: the shared ELT Suite window (`.scrim > .dialog`, WinHead) with Designer's icon.
// A click on the backdrop or Escape closes it, unless it is busy. The keyboard stays inside it while
// it is open, and goes back to where it was when it closes. What happened (made, or what went wrong)
// is said in `status`, beside the buttons, so it is in view however long the window is.
export const DESIGNER_COLOUR = '#6d5bd0';
const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]';
export function DzWindow({ id, title, sub, onClose, busy, className = '', actions, status, children }: { id: string; title: ReactNode; sub?: ReactNode; onClose: () => void; busy?: boolean; className?: string; actions: ReactNode; status?: ReactNode; children: ReactNode }) {
  const close = () => !busy && onClose();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // The first choice in the window (the one chosen, in a set of choices), not its Close button.
    const body = box.current?.querySelector('.dz-win-body');
    const first =
      body?.querySelector<HTMLElement>('input[type="radio"]:checked:not(:disabled)') ??
      body?.querySelector<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href]') ??
      box.current?.querySelector<HTMLElement>('.dialog-actions .btn.primary:not(:disabled)') ??
      box.current?.querySelector<HTMLElement>('.dialog-actions .btn:not(:disabled)');
    (first ?? box.current)?.focus();
    return () => {
      if (before?.isConnected) before.focus();
    };
  }, []);
  // When what had the keyboard goes away (a button that is no longer there), the window keeps it,
  // so the page's own shortcuts behind it stay quiet.
  useEffect(() => {
    if (box.current && !box.current.contains(document.activeElement)) box.current.focus();
  });
  const trap = (e: React.KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    const items = Array.from(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.getClientRects().length && el.tabIndex >= 0);
    const first = items[0];
    const last = items.at(-1);
    if (!first || !last) return e.preventDefault();
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) (e.preventDefault(), last.focus());
    else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
  };
  return (
    <div className="scrim dz-win-back" role="presentation" {...onBackdrop(close)}>
      <div ref={box} className={'dialog dz-win ' + className} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} onKeyDown={trap}>
        <WinHead id={id} kicker="Designer" title={title} sub={sub} icon={<AppGlyph glyph={APP_MARKS.design} size={22} />} color={DESIGNER_COLOUR} onClose={close} closeDisabled={busy} />
        <div className="dz-win-body">{children}</div>
        <div className="dialog-actions">{status ? <div className="dz-win-status">{status}</div> : null}{actions}</div>
      </div>
    </div>
  );
}

// A small picture of a page, drawn the same way as the page itself (render.ts), fitted into a box.
export function PagePreview({ page, els, env, max = 220, label, className = '' }: { page: DPage; els: El[]; env: Env; max?: number; label: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const s = Math.min(max / page.w, max / page.h);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const k = s * Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.max(1, Math.round(page.w * k));
    c.height = Math.max(1, Math.round(page.h * k));
    const g = c.getContext('2d');
    if (!g) return;
    g.clearRect(0, 0, c.width, c.height);
    drawPage(g, page, els, env, k);
  }, [page, els, env, s]);
  return <canvas ref={ref} className={'dz-preview ' + className} style={{ width: Math.round(page.w * s), height: Math.round(page.h * s) }} role="img" aria-label={label} />;
}
