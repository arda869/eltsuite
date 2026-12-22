import type { ReactNode } from 'react';

// A button in a bar of text tools: the same one in a lesson, in Collab and in the small bars over a card
// or a note. `label` is its plain name, for screen readers; `tip` adds the shortcut or what to do first.
export function ToolButton({ label, tip = label, on, disabled, className = '', onClick, children }: { label: string; tip?: string; on?: boolean; disabled?: boolean; className?: string; onClick: (e: React.MouseEvent<HTMLButtonElement>) => void; children: ReactNode }) {
  return (
    <button type="button" className={'tool' + (on ? ' on' : '') + (className ? ' ' + className : '')} aria-label={label} data-tip={tip} aria-pressed={on} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      {children}
    </button>
  );
}
