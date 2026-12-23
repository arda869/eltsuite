import { useEffect, type ReactNode } from 'react';

// Everything saves on its own, so nothing says “Saving…” or “Saved”. Words show only when something needs you
// (`children`: no connection, or it couldn't be saved), and the browser asks before the window closes while
// anything is still on its way.
export type SaveStatus = 'saved' | 'pending' | 'problem';
export function SaveState({ status, children, className = '' }: { status: SaveStatus; children?: ReactNode; className?: string }) {
  useCloseGuard(status !== 'saved');
  return <span className={'save-state ' + status + (className ? ' ' + className : '')} data-state={status} role="status">{status === 'problem' ? children : null}</span>;
}
export function useCloseGuard(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);
}
