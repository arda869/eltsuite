import { useRef } from 'react';

// A bar or a list of tools is one stop for the Tab key; the arrows go along it. Home and End go to its ends.
export function useRoving(what: string) {
  const last = useRef<HTMLElement | null>(null), box = useRef<HTMLElement | null>(null);
  const all = () => [...(box.current?.querySelectorAll<HTMLElement>(what) ?? [])].filter((b) => !(b as HTMLButtonElement).disabled && b.offsetParent !== null);
  const stops = () => { const l = all(), one = last.current && l.includes(last.current) ? last.current : l.find((b) => b.matches('[aria-checked=true], [aria-pressed=true], [aria-current]')) ?? l[0]; box.current?.querySelectorAll<HTMLElement>(what).forEach((b) => { b.tabIndex = b === one ? 0 : -1; }); };
  return {
    // Looked at again each time the bar is drawn: which of its buttons can be pressed may have changed.
    ref: (el: HTMLElement | null) => { box.current = el; if (el) stops(); },
    onFocus: (e: React.FocusEvent) => { const b = (e.target as HTMLElement).closest<HTMLElement>(what); if (b) { last.current = b; stops(); } },
    onKeyDown: (e: React.KeyboardEvent) => {
      const on = (e.target as HTMLElement).closest<HTMLElement>(what), step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!on || e.ctrlKey || e.metaKey || e.altKey || (!step && e.key !== 'Home' && e.key !== 'End')) return;
      // Up and down go to the next one of the same kind, past what stands beside it.
      const kind = on.classList[0], l = all().filter((b) => (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || !kind || b.classList.contains(kind)), i = l.indexOf(on), to = e.key === 'Home' ? l[0] : e.key === 'End' ? l[l.length - 1] : l[(i + step! + l.length) % l.length];
      if (!to) return;
      e.preventDefault();
      to.focus();
    },
  };
}
