import { useLayoutEffect, type RefObject } from 'react';

// On a start page Search is in the middle of the bar. While Schwa's line is there it is shorter by as much as the
// line needs, and never shorter than this.
export const LEAST = 200;
export function useGiveWay(line: RefObject<HTMLElement>, words: string) {
  useLayoutEffect(() => {
    const search = line.current?.closest('header')?.querySelector<HTMLElement>('.bar-search');
    if (!search || !line.current) return;
    const fit = () => { const s = search.getBoundingClientRect(), over = s.right + 12 - (line.current?.getBoundingClientRect().left ?? Infinity); search.style.paddingRight = over > 0 ? `${Math.min(over, Math.max(0, s.width - LEAST))}px` : ''; };
    fit();
    window.addEventListener('resize', fit);
    return () => { window.removeEventListener('resize', fit); search.style.paddingRight = ''; };
  }, [line, words]);
}
