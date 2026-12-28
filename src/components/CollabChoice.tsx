import type { CollabCopy } from '../lib/copy';

// When a copied task has a shared document: what the copy opens.
export function CollabChoice({ value, onChange }: { value: CollabCopy; onChange: (v: CollabCopy) => void }) {
  const opts: [CollabCopy, string, string][] = [
    ['copy', 'A copy of it', 'The copy includes everything written so far. The original stays as it is.'],
    ['empty', 'A new, empty one', 'Learners start again from the starting text.'],
    ['same', 'The same one', 'Use the same document. Changes show in both places.'],
  ];
  return (
    <fieldset className="cc">
      <legend>Shared documents in it</legend>
      {opts.map(([k, l, about]) => (
        <label key={k} className={'cc-opt' + (value === k ? ' on' : '')}>
          <input type="radio" name="collab-copy" checked={value === k} onChange={() => onChange(k)} />
          <span>
            <b>{l}</b>
            <span className="hint">{about}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
