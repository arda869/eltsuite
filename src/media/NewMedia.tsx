import { useRef, type KeyboardEvent } from 'react';
import { APP_MARKS, AppGlyph } from '../components/AppGrid';
import { Window } from '../components/Window';

// + New in Media Editor asks one thing: a recording or a video? Recording together sits under them, as it
// makes a recording too. Arrow keys move between the three, Enter picks and Escape closes.
export type NewKind = 'recording' | 'video' | 'together';

const CHOICES: { k: NewKind; name: string; about: string; glyph: string }[] = [
  { k: 'recording', name: 'A recording', about: 'Sound with a script, for listening and speaking. Learners can read along and loop a line.', glyph: APP_MARKS.recordings },
  { k: 'video', name: 'A video', about: 'Pictures, video, sound and captions. Finish it as a video for your lessons, or download it.', glyph: APP_MARKS.video },
  { k: 'together', name: 'Record together', about: 'Invite colleagues to a call. Each of you records your own voice.', glyph: APP_MARKS.colleagues },
];

export function NewMedia({ onPick, onClose }: { onPick: (k: NewKind) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    const all = Array.from(box.current?.querySelectorAll('button') ?? []);
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    all[(at + step + all.length) % all.length]?.focus();
  };
  return (
    <Window
      title="A recording or a video?"
      sub="Both save to My Files, and either can go in any lesson."
      onClose={onClose}
      initial=".nm-choice"
      note="Saves to My Files"
      actions={<button type="button" className="btn" onClick={onClose}>Cancel</button>}
    >
      <div className="nm" ref={box} onKeyDown={move}>
        {CHOICES.map((c) => (
          <button key={c.k} type="button" className={'nm-choice' + (c.k === 'together' ? ' is-row' : '')} onClick={() => onPick(c.k)}>
            <span className="nm-tile" aria-hidden="true"><AppGlyph glyph={c.glyph} size={c.k === 'together' ? 18 : 24} strokeWidth={1.6} /></span>
            <span className="nm-words"><strong>{c.name}</strong><span>{c.about}</span></span>
          </button>
        ))}
      </div>
    </Window>
  );
}
