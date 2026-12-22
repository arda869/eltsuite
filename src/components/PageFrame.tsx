import type { CSSProperties, DragEvent, ReactNode } from 'react';

// The one frame for a page's content, under the top bar. Every kind has the same clear space at both sides
// (--page-gutter: 24 px, 16 px on tablets and phones); the frame scrolls and the bar above it stays.
// Put it straight inside `.shell`.
//   panel  a white panel with soft corners, for pages of lists and cards. It uses all the width.
//   plain  no panel, for pages that are made of panels already (Home, Classes, Super Admin). It uses all the width.
//   read   for reading and filling in (Settings): no panel, one column in the middle, 1080 px at most.
// Screens for working in (a lesson, a document, Teach live) don't use it: their panels reach the edges.
// My Files, the Resource Hub, Messages and Colleagues place their own panels with the same variables: see
// page-frame.css (loaded with the other global styles in main.tsx).
export function PageFrame({ as: As = 'main', kind = 'panel', label, className = '', style, children, ...drop }: {
  as?: 'main' | 'section' | 'div';
  kind?: 'panel' | 'plain' | 'read';
  label?: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
  onDragOver?: (e: DragEvent<HTMLElement>) => void;
  onDragLeave?: (e: DragEvent<HTMLElement>) => void;
  onDrop?: (e: DragEvent<HTMLElement>) => void;
}) {
  return <As className={`page-frame is-${kind} ${className}`.trim()} aria-label={label} style={style} {...drop}>{children}</As>;
}
