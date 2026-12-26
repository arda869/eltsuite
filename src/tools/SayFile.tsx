import { useState } from 'react';
import { SayActivity } from '../pronunciation/SayActivity';
import { BackBand, BackWords, BackWork } from '../pronunciation/SayBackView';
import { SayForm } from '../pronunciation/SayForm';
import { chosenWords } from '../../functions/pronunciation/areas.js';
import { practiceOf, type SayAttrs, type SayBack } from '../pronunciation/model';
import { sayIn } from './model';
import type { HalfProps } from './TalkFile';
import { NameField } from './TalkFile';
import { TwoHalves } from './TwoHalves';

// Pronunciation: the words, what learners record and what they get back.

/** An example of what comes back, for this choice. */
const sample = (a: SayAttrs): SayBack => {
  const all = chosenWords(practiceOf(a)), word = all.at(-1) ?? 'leave', ok = all.length > 1 ? all.slice(0, -1) : [];
  return { file: '', at: 0, clear: ok.length ? `“${ok[0]}” was easy to understand.` : 'Your sentence was easy to follow.', work: [{ text: `Say “${word}” again, a little slower. Listen to the example first.`, words: [word] }], ...(a.feedback.kind === 'mark' && all.length ? { words: all.map((w) => ({ word: w, ok: w !== word })) } : {}) };
};

export default function SayFile({ d, title, tool, canEdit, onChange, onTitle, onRename }: HalfProps) {
  const a = { ...sayIn(tool), id: '', title }, [back, setBack] = useState(false), space = 'doc:' + d.id;
  const set = (p: Partial<SayAttrs>) => { const { id: _i, ...rest } = { ...sayIn(tool), ...p }; onChange({ ...tool, say: rest }); if (p.feedback) setBack(true); };
  const b = sample(a);
  return (
    <TwoHalves title="What they practise" form={canEdit ? <SayForm value={a} space={space} name={<NameField {...{ title, onTitle, onRename }} />} onChange={set} /> : null} modes={['They practise', 'They get back']} back={back} setBack={setBack}>
      {back ? <section className="sy" aria-label="What they get back"><h3 className="sy-title">{title}</h3><BackBand a={a} back={b} /><BackWords back={b} /><BackWork a={a} back={b} /><p className="sy-note">An example. Your learners read what you send them.</p></section>
        : <SayActivity teacher attrs={a} classId="" space={space} />}
    </TwoHalves>
  );
}
