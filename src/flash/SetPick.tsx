import type { SetChoice } from './deck';
import './modes.css';

/** The flashcard sets to choose from: the teacher's own, then the organisation's under its name. Wherever a set is chosen. */
export function SetPick({ sets, school, busy, busyText = 'Adding the set…', onPick }: { sets: SetChoice[]; school?: { name: string; files: { id: string }[] } | null; busy: string; busyText?: string; onPick: (id: string) => void }) {
  const ofSchool = new Set(school?.files.map((d) => d.id)), mine = sets.filter((s) => !ofSchool.has(s.id)), theirs = sets.filter((s) => ofSchool.has(s.id));
  const choice = (s: SetChoice) => (
    <li key={s.id}>
      <button type="button" className="deck-pick-b" disabled={!!busy} onClick={() => onPick(s.id)}>
        <span className="deck-mini" aria-hidden="true"><i /><i /><i /></span>
        <span>{s.title}</span>
        <span className="hint">{busy === s.id ? busyText : 'Add'}</span>
      </button>
    </li>
  );
  return (
    <ul className="deck-pick-l">
      {theirs.length > 0 && mine.length > 0 && <li className="deck-from">My Files</li>}
      {mine.map(choice)}
      {theirs.length > 0 && <li className="deck-from">{school!.name}</li>}
      {theirs.map(choice)}
    </ul>
  );
}
