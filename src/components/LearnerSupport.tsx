import { radioKeys } from '../lib/radioKeys';
import { tell } from '../lib/ask';
import { saveSupport, supportWords, useMySupport, useSupport, type Support } from '../lib/support';
import type { ClassDoc } from '../lib/classes';
import type { Learner } from '../lib/learners';
import { Window } from './Window';
import { PhoneSheet, SheetRow } from './phone/PhoneSheet';

// What helps one learner, set by the teachers of their class on the learner's page (support.ts): a window on a computer,
// a sheet on a phone. There is nowhere to write why.

const SIZES = [[undefined, 'Normal'], ['L', 'Large'], ['XL', 'Extra large']] as const;
const EXTRA = [[undefined, 'None'], [25, '25%'], [50, '50%'], [100, '100%']] as const;
const WHY = 'Set what helps. You don’t need to say why.';

export function LearnerSupport({ c, learner, phone = false, back, onClose }: { c: ClassDoc; learner: Learner; phone?: boolean; back?: () => void; onClose: () => void }) {
  const { is, failed } = useSupport(c.id, learner.id), s = is ?? {}, first = learner.displayName.split(' ')[0];
  const set = (more: Support) => { void saveSupport(c.id, learner.id, { ...s, ...more }).catch(() => tell('We couldn’t save that just now. Check your connection and try again.')); };
  const rows: { k: 'font' | 'script' | 'simple'; name: string; hint: string; on: boolean; turn: () => void }[] = [
    { k: 'font', name: 'Clearer font', hint: 'Letters that are easier to tell apart', on: !!s.font, turn: () => set({ font: s.font ? undefined : 'clear' }) },
    { k: 'script', name: 'Script with sound and video', hint: 'Also when it’s hidden for the class. In a test, only if the test allows it', on: !!s.script, turn: () => set({ script: s.script ? undefined : true }) },
    { k: 'simple', name: 'Simple look for minigames', hint: `On ${first}’s own screen only`, on: !!s.simple, turn: () => set({ simple: s.simple ? undefined : true }) },
  ];
  const one = <V,>(label: string, all: readonly (readonly [V, string])[], now: V, choose: (v: V) => void) => <span className="seg small-seg" role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
    {all.map(([v, name]) => <button key={name} type="button" role="radio" aria-checked={now === v} tabIndex={now === v ? 0 : -1} className={now === v ? 'on' : ''} onClick={() => choose(v)}>{name}</button>)}
  </span>;
  const sizes = one<Support['size']>('Text size', SIZES, s.size, (size) => set({ size })), more = one<Support['extra']>('Extra time', EXTRA, s.extra, (extra) => set({ extra }));
  const about = 'In tests they start from now on, and in minigames they play alone. A test can have its own amount';
  const own = `${first} can still choose a different font and text size in their own settings. Only you, the class’s other teachers and ${first} can see this.`;
  const wait = <p className="hint" role={failed ? 'alert' : 'status'}>{failed ? 'We couldn’t load this. Check your connection, close this and open it again.' : 'One moment…'}</p>;
  if (phone) return <PhoneSheet title={`Support for ${first}`} sub={WHY} onClose={onClose} back={back} className="lsup">
    {!is ? wait : <>
      <SheetRow label={rows[0].name} hint={rows[0].hint} checked={rows[0].on} onClick={rows[0].turn} />
      <div className="lsup-size"><b>Text size</b>{sizes}</div>
      {rows.slice(1).map((r) => <SheetRow key={r.k} label={r.name} hint={r.hint} checked={r.on} onClick={r.turn} />)}
      <div className="lsup-size"><b>Extra time</b><small className="hint">{about}</small>{more}</div>
      <p className="hint">{own}</p>
    </>}
  </PhoneSheet>;
  const row = (r: (typeof rows)[number]) => <div key={r.k} className="set-row">
    <span className="set-row-t"><b>{r.name}</b><span className="hint">{r.hint}</span></span>
    <span className="set-row-c"><button type="button" role="switch" aria-checked={r.on} aria-label={r.name} className={'set-toggle' + (r.on ? ' on' : '')} onClick={r.turn} /></span>
  </div>;
  return <Window title={`Support for ${first}`} sub={WHY} onClose={onClose}>
    {!is ? wait : <div className="lsup">
      {row(rows[0])}
      <div className="set-row"><span className="set-row-t"><b>Text size</b></span><span className="set-row-c">{sizes}</span></div>
      {rows.slice(1).map(row)}
      <div className="set-row"><span className="set-row-t"><b>Extra time</b><span className="hint">{about}</span></span><span className="set-row-c">{more}</span></div>
      <p className="hint">{own}</p>
    </div>}
  </Window>;
}

/** What a learner's teacher turned on for them, in the learner's own reading settings. */
export function MySupportNote() {
  const on = supportWords(useMySupport());
  if (!on.length) return null;
  return <div className="lsup-mine">
    <b>Your teacher turned these on for you</b>
    <ul>{on.map((x) => <li key={x}>{x}</li>)}</ul>
    <span className="hint">You can change the font and the text size. Only you and your teachers can see this.</span>
  </div>;
}
