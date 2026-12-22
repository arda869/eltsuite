import type { CSSProperties, DragEvent, ReactNode } from 'react';

// The one frame for a page's content, under the top bar: a panel with soft corners and clear space at
// both sides (--page-gutter: 24 px, 16 px on tablets and phones). What is inside uses all of its width;
// there is no maximum. The panel scrolls, the bar above it stays. Put it straight inside `.shell`.
// Pages made of several panels (My Files) use the same variable for their edges: see page-frame.css
// (loaded with the other global styles in main.tsx).
export function PageFrame({ as: As = 'main', label, className = '', style, children, ...drop }: {
  as?: 'main' | 'section';
  label?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  onDragOver?: (e: DragEvent<HTMLElement>) => void;
  onDragLeave?: (e: DragEvent<HTMLElement>) => void;
  onDrop?: (e: DragEvent<HTMLElement>) => void;
}) {
  return <As className={('page-frame ' + className).trim()} aria-label={label} style={style} {...drop}>{children}</As>;
}
