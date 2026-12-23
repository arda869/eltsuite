import { useRef, type KeyboardEvent } from 'react';
import { IconTile } from '../components/AppGrid';
import { APP_COLOURS, type IconName } from '../components/suiteIcons';
import { Window } from '../components/Window';

// + New in Media Editor asks one thing: a recording or a video? Recording together sits under them, as it
// makes a recording too. Arrow keys move between the three, Enter picks and Escape closes.
export type NewKind = 'recording' | 'video' | 'together';

const CHOICES: { k: NewKind; name: string; about: string; icon: IconName }[] = [
  { k: 'recording', name: 'A recording', about: 'Sound with a script, for listening and speaking. Learners can read along and loop a line.', icon: 'audio' },
  { k: 'video', name: 'A video', about: 'Pictures, video, sound and captions. Finish it as a video for your lessons, or download it.', icon: 'video' },
  { k: 'together', name: 'Record together', about: 'Invite colleagues to a call. Each of you records your own voice.', icon: 'colleagues' },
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
            <IconTile className="nm-tile" icon={c.icon} colour={APP_COLOURS.media} size={c.k === 'together' ? 36 : 48} />
            <span className="nm-words"><strong>{c.name}</strong><span>{c.about}</span></span>
          </button>
        ))}
      </div>
    </Window>
  );
}
