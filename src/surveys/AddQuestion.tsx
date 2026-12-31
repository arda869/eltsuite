import { useRef, type KeyboardEvent } from 'react';
import type { SurveyQ } from '../../functions/surveys/model.js';
import { Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { KindArt } from './KindArt';
import { KINDS, newQuestion, type KindGroup } from './making';

// Add a question: every way to answer as a picture of itself, in the three groups they are in everywhere. One press adds it.

export const KIND_GROUPS: KindGroup[] = ['Choose', 'Rate', 'Write'];
export function AddQuestion({ tone, onPick, onSection, onClose }: { /** The survey's colour. */ tone: string; onPick: (q: SurveyQ) => void; /** Starts a section at the same place. */ onSection?: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], row = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step && !row) return;
    const all = [...box.current!.querySelectorAll<HTMLElement>('.adq-one')], i = all.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    if (step) return all[(i + step + all.length) % all.length].focus();
    // Up and down go to the nearest one in the next row.
    const at = all[i].getBoundingClientRect(), rows = all.map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => (row! > 0 ? r.top > at.top + 8 : r.top < at.top - 8)), next = row! > 0 ? Math.min(...rows.map(({ r }) => r.top)) : Math.max(...rows.map(({ r }) => r.top));
    rows.filter(({ r }) => Math.abs(r.top - next) < 8).sort((a, b) => Math.abs(a.r.left - at.left) - Math.abs(b.r.left - at.left))[0]?.el.focus();
  };
  return (
    <Window title="Add a question" sub="Choose how people answer. You can change it later." size="xl" className="adq-window" onClose={onClose} initial=".adq-one"
      note={onSection && <button type="button" className="btn" onClick={() => { onClose(); onSection(); }}><UiIcon name="section" size={16} /> Start a new section here</button>} actions={<button type="button" className="btn" onClick={onClose}>Cancel</button>}>
      <div className="adq" ref={box} onKeyDown={move} style={{ ['--svy' as string]: tone }}>
        {KIND_GROUPS.map((g) => (
          <section key={g} aria-label={g}><h3>{g}</h3>
            <div>{KINDS.filter((k) => k.group === g).map((k) => (
              <button key={k.k} type="button" className="adq-one" data-kind={k.k} aria-label={k.name} aria-describedby={`adq-${k.k}`} onClick={() => { onClose(); onPick(newQuestion(k.k)); }}><span className="ka-ground"><KindArt kind={k.k} /></span><b>{k.name}</b><small id={`adq-${k.k}`}>{k.about}</small></button>
            ))}</div></section>
        ))}
      </div>
    </Window>
  );
}
