import { Ic, Panel, Switch, type IconName } from './ui';

// Print or download: this PDF as it is, and the other ways to put it on paper.
type Go = { label: string; run: () => void; disabled?: boolean };
type More = Go & { icon: IconName; say: string };
export function PrintPanel({ print, download, more, answers, onClose }: { print: Go; download: Go; more: More[]; /** There are answers to leave in or out. */ answers?: { on: boolean; set: (v: boolean) => void }; onClose: () => void }) {
  return (
    <Panel icon="print" title="Print or download" onClose={onClose}>
      <p className="pds-lead">The whole PDF, with everything you’ve added to it.</p>
      <button type="button" className="btn primary pds-big" disabled={print.disabled} onClick={print.run}><Ic n="print" /> {print.label}</button>
      <button type="button" className="btn pds-big" disabled={download.disabled} onClick={download.run}><Ic n="download" /> {download.label}</button>
      {answers && <Switch label="With the answer key" hint="Shows on your screen too" on={answers.on} set={answers.set} />}
      {more.length > 0 && <><h3>Another way</h3><div className="pds-ways">{more.map((m) => <button key={m.label} type="button" className="pds-way" aria-label={m.label} aria-description={m.say} disabled={m.disabled} onClick={m.run}><Ic n={m.icon} /><span>{m.label}<small>{m.say}</small></span></button>)}</div></>}
    </Panel>
  );
}
