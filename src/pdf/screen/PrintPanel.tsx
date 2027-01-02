import { useState } from 'react';
import { tell } from '../../lib/ask';
import { savePdf } from '../pdfExport';
import { printMade } from './copiesCore';
import { Ic, Panel, Switch, type IconName } from './ui';

// Print or download: the two copies first when there are answers, then this PDF as it is, and the other ways to put it on paper.
type Go = { label: string; run: () => void; disabled?: boolean };
type More = Go & { icon: IconName; say: string };
/** The answers in the whole PDF as it prints now. `some`: in the boxes, but the gaps made in its own words are empty. */
type Holds = 'none' | 'with' | 'without' | 'some';
const WHOLE: Record<Holds, string> = {
  none: 'The whole PDF, with everything you’ve added.',
  with: 'The whole PDF, with everything you’ve added and the answers.',
  without: 'The whole PDF, with everything you’ve added except the answers.',
  some: 'The whole PDF, with everything you’ve added and the answers in your boxes. The gaps you made in the text are empty.',
};
type Who = 'learner' | 'teacher';
const COPIES: { who: Who; name: string; say: string }[] = [
  { who: 'learner', name: 'Learner’s copy', say: 'Gaps are empty. Notes are left out.' },
  { who: 'teacher', name: 'Teacher’s copy', say: 'Answers in red, with your notes.' },
];
type Copies = { /** The PDF has been read, so a copy can be made. */ ready: boolean; one: (who: Who) => Promise<Uint8Array>; title: string; /** What goes in the learner's copy, and both side by side. */ more: () => void };

export function PrintPanel({ print, download, more, answers, holds, copies, onClose }: { print: Go; download: Go; more: More[]; /** There is an answer key to leave in or out. */ answers?: { on: boolean; set: (v: boolean) => void }; holds: Holds; copies?: Copies; onClose: () => void }) {
  const [making, setMaking] = useState(''), off = !copies?.ready || !!making;
  const make = async (who: Who) => { setMaking(who); try { return await copies!.one(who); } finally { setMaking(''); } };
  const save = (who: Who) => void make(who).then((b) => savePdf(b, `${copies!.title} (${who}’s copy)`)).catch((e) => { console.error('pdf copy', e); void tell('We couldn’t make the copy. Your PDF is safe. Try again.'); });
  return (
    <Panel icon="print" title="Print or download" onClose={onClose}>
      {copies && <>
        {COPIES.map((c) => (
          <section key={c.who} className="pds-copy" aria-label={c.name} aria-busy={making === c.who}>
            <h3>{c.name}</h3><p>{making === c.who ? 'Making the copy…' : c.say}</p>
            <span className="pds-two">
              <button type="button" className={'btn' + (c.who === 'learner' ? ' primary' : '')} aria-label={`Print the ${c.who}’s copy`} disabled={off} onClick={() => printMade(() => make(c.who))}><Ic n="print" size={16} /> Print</button>
              <button type="button" className="btn" aria-label={`Download the ${c.who}’s copy`} disabled={off} onClick={() => save(c.who)}><Ic n="download" size={16} /> Download</button>
            </span>
          </section>
        ))}
        <button type="button" className="btn link small" onClick={copies.more}>See both copies and choose their pages</button>
        <h3>The PDF as it is</h3>
      </>}
      <p className="pds-lead">{WHOLE[holds]}</p>
      <button type="button" className={'btn pds-big' + (copies ? '' : ' primary')} disabled={print.disabled} onClick={print.run}><Ic n="print" /> {print.label}</button>
      <button type="button" className="btn pds-big" disabled={download.disabled} onClick={download.run}><Ic n="download" /> {download.label}</button>
      {answers && <Switch label="With the answer key" hint="Shows on your screen too" on={answers.on} set={answers.set} />}
      {more.length > 0 && <><h3>Another way</h3><div className="pds-ways">{more.map((m) => <button key={m.label} type="button" className="pds-way" aria-label={m.label} aria-description={m.say} disabled={m.disabled} onClick={m.run}><Ic n={m.icon} /><span>{m.label}<small>{m.say}</small></span></button>)}</div></>}
    </Panel>
  );
}
