import type { ReactNode } from 'react';

// The notebook's own small icons, drawn in the same line as the rest of the app's (UiIcon.tsx).
const P: Record<string, ReactNode> = {
  laser: <><circle cx="15.5" cy="8.5" r="3" fill="currentColor" /><path d="M4 20l6.5-6.5M15.5 2.5v1M21.5 8.5h-1M19.700 4.300l-.7.7M19.700 12.700l-.7-.7" /></>,
  type: <><path d="M9 4.5c1.5 0 3 .7 3 2v11c0 1.3 1.5 2 3 2M15 4.5c-1.5 0-3 .7-3 2M9 19.5c1.5 0 3-.7 3-2" /><path d="M10 12h4" /></>,
  lasso: <><path d="M12 4.5c4.7 0 8 2.3 8 5.3s-3.3 5.3-8 5.3-8-2.3-8-5.3 3.3-5.3 8-5.3z" strokeDasharray="3.2 2.6" /><path d="M8.5 14.5c-1.6.5-1.9 2.2-.7 2.9 1.3.8 2.2-1.2.8-2.7M8 17.5c.2 1.3-.4 2.3-1.7 2.7" /></>,
  line: <path d="M5 19 19 5" />,
  arrow: <><path d="M5 19 19 5" /><path d="M11 5h8v8" /></>,
  rect: <rect x="4" y="6" width="16" height="12" rx="1.5" />,
  ellipse: <ellipse cx="12" cy="12" rx="8" ry="6" />,
  note: <><path d="M4.5 7.5h15v11h-15z" /><path d="M4.5 7.5v-2h15v2" /><path d="M8 11.5h8M8 14.5h5" /></>,
  subpage: <><path d="M6 4.5v9a2 2 0 0 0 2 2h3" /><path d="M13 11.5h6v8h-6z" /></>,
  plain: <rect x="5" y="4" width="14" height="16" rx="1.5" />,
  ruled: <><rect x="5" y="4" width="14" height="16" rx="1.5" /><path d="M5 8.5h14M5 12h14M5 15.5h14" /></>,
  squared: <><rect x="5" y="4" width="14" height="16" rx="1.5" /><path d="M5 8h14M5 12h14M5 16h14M8.5 4v16M12 4v16M15.5 4v16" /></>,
  important: <path d="m12 4.5 2.3 4.9 5.2.7-3.8 3.7.9 5.3-4.6-2.6-4.6 2.6.9-5.3-3.8-3.7 5.2-.7z" />,
  question: <><circle cx="12" cy="12" r="8" /><path d="M9.8 9.6a2.3 2.3 0 1 1 3.3 2.1c-.8.4-1.1.9-1.1 1.7M12 16v.1" /></>,
  homework: <><path d="m4 11 8-6.5L20 11" /><path d="M6.5 9.5v9h11v-9" /><path d="M10.5 18.5v-4.5h3v4.5" /></>,
  word: <><path d="M5 5.5h9.5a4 4 0 0 1 4 4v9H8.5a3.5 3.5 0 0 1-3.5-3.5z" /><path d="m8.7 14.5 2.3-6 2.3 6M9.5 12.6h3" /></>,
};
export function NbIcon({ name, size = 18, fill }: { name: string; size?: number; fill?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ?? 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>;
}
