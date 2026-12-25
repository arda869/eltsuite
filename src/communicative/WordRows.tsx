import { useEffect, useState } from 'react';
import { PRow, PRows } from '../editor/ElementPanel';

const kept = (rows: string[]) => rows.map(r => r.trim()).filter(Boolean);

/** A short list of words on a card (answers, words not to say): a box a row, so nobody types a code between them.
 * A new row waits here, empty, until it has a word; only rows with words are saved. */
export function WordRows({ label, add, name, words, most = 24, placeholder, set }: { label: string; /** “Add an answer”. */ add: string; /** What one row is: “answer”. */ name: string; words: string[]; most?: number; placeholder?: string; set: (words: string[]) => void }) {
  const [rows, setRows] = useState(words), now = JSON.stringify(words);
  // Follow changes made elsewhere: undo, or the words typed on the activity itself.
  useEffect(() => { setRows(was => (JSON.stringify(kept(was)) === now ? was : JSON.parse(now) as string[])); }, [now]);
  const put = (next: string[]) => { setRows(next); if (JSON.stringify(kept(next)) !== now) set(kept(next)); };
  const shown = rows.length ? rows : [''];
  return (
    <PRows label={label} add={add} full={shown.length >= most} onAdd={() => put([...shown, ''])}>
      {shown.map((v, i) => (
        <PRow key={i} name={name} onRemove={shown.length > 1 || v ? () => put(shown.filter((_, k) => k !== i)) : undefined}>
          <input aria-label={`${name[0].toUpperCase()}${name.slice(1)} ${i + 1}`} value={v} placeholder={i ? '' : placeholder} onChange={e => put(shown.map((x, k) => (k === i ? e.target.value : x)))} />
        </PRow>
      ))}
    </PRows>
  );
}
