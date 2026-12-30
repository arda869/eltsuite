import { useState } from 'react';
import { PhoneSheet, SheetRow } from '../../components/phone';
import { Acts } from './parts';

/** A line of the script, and what can be done to it. */
export type LineDo = { text: string; track: string; voices: { id: string; name: string }[]; again?: () => void; write: (text: string, track: string) => void; out?: () => void };
export function LineSheet({ line, onClose }: { line: LineDo; onClose: () => void }) {
  const [at, setAt] = useState<'' | 'words' | 'who'>(''), [text, setText] = useState(line.text), back = () => setAt('');
  const go = (f: () => void) => () => { onClose(); f(); };
  if (at === 'words') return (
    <PhoneSheet title="Change the words" sub="This changes the script. The sound stays the same." onClose={onClose} back={back} className="pe-sheet">
      <label className="pe-field"><span>Words</span><textarea rows={4} data-autofocus value={text} onChange={(e) => setText(e.target.value)} /></label>
      <Acts><button type="button" className="btn primary" disabled={!text.trim()} onClick={go(() => line.write(text.trim().replace(/\s+/g, ' '), line.track))}>Save</button></Acts>
    </PhoneSheet>
  );
  if (at === 'who') return <PhoneSheet title="Change the speaker" onClose={onClose} back={back}>{line.voices.map((v) => <SheetRow key={v.id} label={v.name} end={v.id === line.track ? <span>Now</span> : undefined} onClick={go(() => line.write(line.text, v.id))} />)}</PhoneSheet>;
  return (
    <PhoneSheet title="This line" sub={line.text} onClose={onClose}>
      {line.again && <SheetRow icon="mic" label="Record this sentence again" onClick={go(line.again)} />}
      <SheetRow icon="edit" label="Change the words" hint="In the script only" onClick={() => setAt('words')} />
      {line.voices.length > 1 && <SheetRow icon="person" label="Change the speaker" onClick={() => setAt('who')} />}
      {line.out && <SheetRow icon="trash" danger label="Take this line out" hint="Its words and its sound" onClick={go(line.out)} />}
    </PhoneSheet>
  );
}
