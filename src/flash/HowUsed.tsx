import { useState } from 'react';
import { Chevron } from '../components/Chevron';
import { DeckUseSettings, useInWords } from './DeckUseSettings';
import type { DeckUse } from './deck';

/** How learners practise a set, folded away under one line that says it: for the window that adds a set to a class.
 *  In a file of its own, so the lists of files don't bring the cards' player with them. */
export default function HowUsed({ use, onUse, disabled }: { use: DeckUse; onUse: (u: DeckUse) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="fsx-how">
      <button type="button" className="fsx-how-h" aria-expanded={open} disabled={disabled} onClick={(e) => { const at = e.currentTarget; setOpen(!open); if (!open) requestAnimationFrame(() => at.scrollIntoView({ block: 'start', behavior: 'smooth' })); }}><span>How learners practise{!open && <span>{useInWords(use)}</span>}</span><Chevron /></button>
      {open && <DeckUseSettings deck={null} use={use} onUse={onUse} />}
    </div>
  );
}
