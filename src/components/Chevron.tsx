// The one chevron for menus and folds that open: drawn, never a ▾ ▴ ▸ character.
// It points down when closed and turns up when open (`open`). `side` points it right (a fold
// that opens sideways or downward from a row), turning down when open.
export function Chevron({ open = false, side = false, size = 12, className = '' }: { open?: boolean; side?: boolean; size?: number; className?: string }) {
  return (
    <svg
      className={'ui-chevron' + (side ? ' is-side' : '') + (open ? ' is-open' : '') + (className ? ' ' + className : '')}
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
