import { useLayoutEffect, useState } from 'react';

// Ruled and squared pages. Their lines are ROW apart, a row of writing is as tall (notebook.css), and a note is
// put where its first row stands on a line. That happens when somebody places or moves it, or gives the page
// its lines, never when somebody looks at it.
export const ROW = 28;
export const FIRST = 108; // the first line, under a title of one row and the date
const BASE = 27; // from the top of a note to the foot of its first row, less a hair of space above the line
const AT = (FIRST - BASE) % ROW;

const keep = (y: number) => { let n = y; while (n < 4) n += ROW; return n; };
/** Where a note goes for its words to stand on a line: the nearest place, or the next one down. */
export const onRow = (y: number, down = false) => keep(AT + ROW * (down ? Math.ceil : Math.round)((y - AT) / ROW));
/** The note whose first row is the one clicked in. */
export const rowAt = (y: number) => keep(FIRST + ROW * Math.ceil((y - FIRST) / ROW) - BASE);
/** The first line that is clear of the title and the date. */
export const firstLine = (headEnd: number) => FIRST + ROW * Math.max(0, Math.ceil((headEnd + 8 - FIRST) / ROW));

/** A table or a player isn't a whole number of rows tall. This is the space under each that makes it one, as css. */
export function useWholeRows(host: HTMLElement | null, id: string, on: boolean) {
  const [css, setCss] = useState('');
  useLayoutEffect(() => {
    const text = host?.querySelector<HTMLElement>('.cnb-text');
    if (!on || !text) return setCss('');
    const size = new ResizeObserver(() => read());
    const read = () => {
      let out = '';
      [...text.children].forEach((el, i) => {
        if (el.matches('p, h1, h2, h3, ul, ol')) return;
        size.observe(el);
        const over = (el as HTMLElement).offsetHeight % ROW;
        out += `[data-note="${id}"] .cnb-text.cnb-text.cnb-text > :nth-child(${i + 1}){margin-block:0 ${over ? ROW - over : 0}px}`;
      });
      setCss(out);
    };
    const kids = new MutationObserver(read);
    kids.observe(text, { childList: true });
    read();
    return () => { size.disconnect(); kids.disconnect(); };
  }, [host, id, on]);
  return css;
}
