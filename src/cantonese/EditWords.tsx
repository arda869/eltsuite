import { useRef, useState, type ReactNode } from 'react';
import { hasHan, isJyutping } from '../../functions/cantonese/jyutping.js';
import { usualWords } from './Notes';

/** Cantonese, its Jyutping and what it means, corrected by hand. An unusual reading is asked about once, and kept if it is meant. */
export type ThreeWords = { text: string; jyutping: string; english: string };
export function EditWords({ start, whole = false, children, more, onDone, onSave }: { start: ThreeWords; /** All three are needed. */ whole?: boolean; /** What else can be changed here. */ children?: ReactNode; /** Beside Save and Cancel. */ more?: ReactNode; onDone: () => void; onSave: (to: ThreeWords) => Promise<void> }) {
  const [to, setTo] = useState(start), [says, setSays] = useState(''), [odd, setOdd] = useState<{ said: string; char: string; usual: string[] }[]>([]), warned = useRef('');
  const save = async () => {
    if (to.jyutping.trim() && !isJyutping(to.jyutping)) return setSays('Check the Jyutping. Each syllable ends in its tone, from 1 to 6, as in “m4 goi1”.');
    if (whole && (!hasHan(to.text) || !to.jyutping.trim() || !to.english.trim())) return setSays('Fill in the Cantonese, its Jyutping and what it means.');
    // A reading that isn't the usual one is often a slip. It is kept if it is meant.
    const what = to.text + to.jyutping, checked = to.jyutping.trim() && what !== start.text + start.jyutping && what !== warned.current ? await usualWords().then((m) => m.checkJyutping(to.text, to.jyutping)).catch(() => null) : null;
    if (whole && checked && !checked.jyutping) return setSays('Check the Jyutping. It needs one syllable for each character.');
    if (checked?.odd.length) { warned.current = what; setSays(''); return setOdd(checked.odd); }
    try { await onSave(to); onDone(); } catch (e) { console.error(e); setSays('We couldn’t save that just now. Check your connection and try again. Your work is still here.'); }
  };
  const field = (k: keyof ThreeWords, label: string, lang?: string) => <label><span>{label}</span><input value={to[k]} lang={lang} autoCapitalize="off" autoCorrect="off" spellCheck={k === 'english'} onChange={(e) => { setTo({ ...to, [k]: e.target.value }); setOdd([]); setSays(''); }} /></label>;
  return (
    <form className="cy-edit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {field('text', 'Cantonese', 'yue-Hant-HK')}{field('jyutping', 'Jyutping')}{field('english', 'English')}
      {children}
      <p className="cy-note">What you write here stays as you wrote it.</p>
      {says && <p className="cy-says is-off" role="alert">{says}</p>}
      {odd.length > 0 && <div className="cy-odd" role="alert">{odd.slice(0, 3).map((o) => <p key={o.char + o.said}><b>{o.said}</b> is an unusual way to read <span lang="yue-Hant-HK">{o.char}</span>. People usually say <b>{o.usual.slice(0, 3).join(' or ')}</b>.</p>)}<p>If you mean it, save it as it is.</p></div>}
      <div><button type="submit" className="btn primary">{odd.length ? 'Save as it is' : 'Save'}</button><button type="button" className="btn" onClick={onDone}>Cancel</button>{more}</div>
    </form>
  );
}
