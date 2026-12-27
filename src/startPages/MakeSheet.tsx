import { PhoneSheet } from '../components/phone';
import { UiIcon } from '../components/UiIcon';
import type { MakeCard } from './MakeRow';
import './make-sheet.css';

// What + Make opens on a phone: blank first, then the ready ones, then all of them. The same cards as the row at the top
// of the page on a computer (MakeRow). It stays, and says so, while the file is being made; the file then opens.
export function MakeSheet({ title, cards, or, colour, onAll, busy, goes, onClose }: {
  title: string; cards: MakeCard[]; /** The line over the others. */ or: string; colour: string; onAll?: () => void; busy: string;
  /** This one opens something of its own, so the sheet goes. */ goes?: (c: MakeCard) => boolean; onClose: () => void;
}) {
  const pick = (c: MakeCard) => (e: { currentTarget: HTMLElement }) => { c.onPick(e.currentTarget); if (goes?.(c)) onClose(); };
  const [first, ...rest] = cards;
  return (
    <PhoneSheet title={title} onClose={onClose} className="mks" style={{ ['--app' as string]: colour }}>
      <button type="button" className="mks-first" disabled={!!busy} aria-haspopup={first.menu ? 'menu' : undefined} onClick={pick(first)}><UiIcon name="plus" size={22} /><span><b>{first.name}</b><small>{first.about}</small></span></button>
      {rest.length > 0 && <h3>{or}</h3>}
      <ul>{rest.map((c) => (
        <li key={c.id}><button type="button" className="mk-card" disabled={!!busy} aria-haspopup={c.menu ? 'menu' : undefined} onClick={pick(c)}><span className="mk-tile">{c.art}</span><b>{c.name}</b><span className="mk-about">{c.about}</span></button></li>
      ))}</ul>
      {onAll && <button type="button" className="btn mks-all" disabled={!!busy} onClick={() => { onClose(); onAll(); }}>All templates</button>}
      <p className="mks-busy" role="status">{busy}</p>
    </PhoneSheet>
  );
}
