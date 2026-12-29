import { useRef, type KeyboardEvent } from 'react';
import { IconTile } from './AppGrid';
import type { IconName } from './suiteIcons';
import { Window } from './Window';

// One question before something is made, answered with one press: a recording or a video, a conversation or words and
// sentences. Arrow keys move between the choices, Enter picks and Escape closes. (.nm in styles.css)

export type Choice<K extends string> = { k: K; name: string; about: string; icon: IconName; /** On a line of its own under the others. */ row?: boolean };

export function ChoiceWindow<K extends string>({ title, sub, colour, choices, onPick, onClose }: { title: string; sub?: string; colour: string; choices: Choice<K>[]; onPick: (k: K) => void; onClose: () => void }) {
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
    <Window title={title} sub={sub} onClose={onClose} initial=".nm-choice" actions={<button type="button" className="btn" onClick={onClose}>Cancel</button>}>
      <div className="nm" ref={box} onKeyDown={move} style={{ ['--app-c' as string]: colour }}>
        {choices.map((c) => (
          <button key={c.k} type="button" className={'nm-choice' + (c.row ? ' is-row' : '')} onClick={() => onPick(c.k)}>
            <IconTile className="nm-tile" icon={c.icon} colour={colour} size={c.row ? 36 : 48} />
            <span className="nm-words"><strong>{c.name}</strong><span>{c.about}</span></span>
          </button>
        ))}
      </div>
    </Window>
  );
}
