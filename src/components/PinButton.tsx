import './pin-button.css';

/** A learner's PIN, hidden until it is asked for: in Learners, and in Help them join while teaching. Only who edits the class has PINs to give it. */
export function PinButton({ name, pin, own, on, onPress }: { name: string; pin?: string; /** They chose their own: “PIN” or “password”. */ own?: string; on: boolean; onPress: () => void }) {
  const first = name.split(' ')[0];
  if (own) return <span className="lr-own" title={`Only ${first} knows this ${own}. If ${first} forgets it, give ${first} a new PIN.`}>Chose their own {own}</span>;
  return (
    <button type="button" className={'lr-pin' + (on ? ' on' : '')} aria-label={on ? `Hide ${first}’s PIN, ${(pin ?? '').split('').join(' ')}` : `Show ${first}’s PIN`} onClick={onPress}>
      {on ? <b>{pin ?? '—'}</b> : 'Show PIN'}
    </button>
  );
}
