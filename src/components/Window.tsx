import type { ReactNode } from 'react';

// The one header every ELT Suite window uses: the app's icon on its colour, a small kicker saying
// where the window comes from, the title, any window buttons (minimise, pop out) and Close.
// Styles: `.win-*` in windows.css.
export function WinHead({ id, title, kicker, icon, color, sub, onClose, closeDisabled, children }: {
  id: string;
  title: ReactNode;
  kicker?: ReactNode;
  icon?: ReactNode;
  color?: string;
  sub?: ReactNode;
  onClose?: () => void;
  closeDisabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className="win-head">
      {icon && <span className="win-icon" style={color ? { ['--app' as string]: color } : undefined} aria-hidden="true">{icon}</span>}
      <span className="win-titles">
        {kicker && <span className="win-kicker">{kicker}</span>}
        <h2 id={id}>{title}</h2>
        {sub && <span className="win-sub">{sub}</span>}
      </span>
      <span className="win-acts">
        {children}
        {onClose && <button type="button" className="win-x" onClick={onClose} disabled={closeDisabled} aria-label="Close"><WinCloseIcon /></button>}
      </span>
    </header>
  );
}

export function WinCloseIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>;
}

export function WinMinimiseIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12" /></svg>;
}

export function WinPopOutIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-8 8M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></svg>;
}
