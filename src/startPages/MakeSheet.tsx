import { useEffect, useRef } from 'react';
import { PhoneSheet } from '../components/phone';
import { UiIcon } from '../components/UiIcon';
import type { MakeCard } from './MakeRow';
import './make-sheet.css';

// What + Make opens on a phone: blank first, then the ready ones, then all of them. The same cards as the row at the top
// of the page on a computer (MakeRow). It stays, and says so, while the file is being made; the file then opens.
export function MakeSheet({ title, cards, ways, groups, at, or, colour, onAll, busy, goes, onClose }: {
  title: string; cards: MakeCard[]; /** Several ways to start from nothing, one row each, in place of the first card. */ ways?: MakeCard[]; /** Cards under a heading each, before the others. With these too there is no first card. */ groups?: { name: string; cards: MakeCard[] }[]; /** The card to begin at, further down. */ at?: string; /** The line over the others. */ or: string; colour: string; onAll?: () => void; busy: string;
  /** This one opens something of its own, so the sheet goes. */ goes?: (c: MakeCard) => boolean; onClose: () => void;
}) {
  const pick = (c: MakeCard) => (e: { currentTarget: HTMLElement }) => { c.onPick(e.currentTarget); if (goes?.(c)) onClose(); };
  const start = useRef<HTMLLIElement>(null);
  useEffect(() => { const t = window.setTimeout(() => start.current?.scrollIntoView({ block: 'center' }), 60); return () => window.clearTimeout(t); }, []);
  const none = !!(ways || groups), first = none ? null : cards[0], rest = none ? cards : cards.slice(1);
  return (
    <PhoneSheet title={title} onClose={onClose} className="mks" style={{ ['--app' as string]: colour }}>
      {first && <button type="button" className="mks-first" disabled={!!busy} aria-haspopup={first.menu ? 'menu' : undefined} onClick={pick(first)}><UiIcon name="plus" size={22} /><span><b>{first.name}</b><small>{first.about}</small></span></button>}
      {ways?.map((c) => <button key={c.id} type="button" className="mks-way" disabled={!!busy} onClick={pick(c)}>{c.art}<span><b>{c.name}</b><small>{c.about}</small></span></button>)}
      {[...(groups ?? []), { name: or, cards: rest }].filter((g) => g.cards.length).map((g) => (
        <section key={g.name} aria-label={g.name}><h3>{g.name}</h3>
          <ul>{g.cards.map((c) => (
            <li key={c.id} ref={c.id === at ? start : undefined}><button type="button" className="mk-card" disabled={!!busy} aria-haspopup={c.menu ? 'menu' : undefined} onClick={pick(c)}><span className="mk-tile">{c.art}</span><b>{c.name}</b>{c.under}<span className="mk-about">{c.about}</span></button></li>
          ))}</ul>
        </section>
      ))}
      {onAll && <button type="button" className="btn mks-all" disabled={!!busy} onClick={() => { onClose(); onAll(); }}>All templates</button>}
      <p className="mks-busy" role="status">{busy}</p>
    </PhoneSheet>
  );
}
