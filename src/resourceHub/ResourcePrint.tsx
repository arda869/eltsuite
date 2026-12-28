import { useState } from 'react';
import { WinActions, Window } from '../components/Window';
import { PrintPreview } from '../components/PrintPreview';
import { PrintChoice, PrintTick } from '../components/PrintChoices';
import { DensityControl } from '../components/DensityControl';
import { saveBlob, type Density } from '../lib/worksheet';
import type { HubActivity, HubCollection } from './catalog';
import { makeResourceLessonPdf, packSheetHtml } from './ResourceLessonPdf';
import { learnersIn } from './resourceTasks';
import { recordResourceMetric } from './usageMetrics';
import './hub.css';

/** Printing an activity: the same window as a lesson's worksheet, with its pages beside the settings. */
export function ResourcePrint({ activity, collection, density: shown = 'cozy', onClose }: { activity: HubActivity; collection?: HubCollection; density?: Density; onClose: () => void }) {
  const sections = activity.editorSections ?? [];
  const learners = sections.filter((s) => s.audience === 'learner'), teachers = sections.filter((s) => s.audience === 'teacher');
  const [off, setOff] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState(false);
  const [copies, setCopies] = useState(1);
  const [mono, setMono] = useState(false);
  const [density, setDensity] = useState<Density>(shown);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  // Learner A and Learner B each have a sheet of their own, so they are chosen by learner. Otherwise, by page.
  const sheets = learnersIn(activity);
  const learnerIds = sheets.length
    ? sheets.every((name) => off.has(name)) ? [] : learners.filter((s) => !s.versionLabel || !off.has(s.versionLabel)).map((s) => s.id)
    : learners.filter((s) => !off.has(s.id)).map((s) => s.id);
  const teacherIds = notes ? teachers.map((s) => s.id) : [];
  const nothing = !learnerIds.length && !teacherIds.length;
  const colour = mono ? 'mono' as const : 'colour' as const;
  const flip = (id: string) => setOff((was) => { const next = new Set(was); if (!next.delete(id)) next.add(id); return next; });
  const make = async (print: boolean) => {
    if (nothing || busy) return;
    const w = print ? window.open('', '_blank') : null;
    if (print && !w) { setError('Your browser blocked the print window. Allow pop-ups for this site, or download the PDF and print that.'); return; }
    setError(''); setBusy(print ? 'Getting the pages ready…' : 'Making the PDF…');
    try {
      const bytes = await makeResourceLessonPdf({ activity, collection, learnerIds, teacherIds, copies, paper: 'a4', colour, density });
      const file = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      if (w) { const url = URL.createObjectURL(file); w.location.href = url; window.setTimeout(() => URL.revokeObjectURL(url), 120_000); }
      else saveBlob(activity.title + '.pdf', file);
      recordResourceMetric(activity.id, 'download');
    } catch (cause) { console.error('Resource Hub print failed', cause); w?.close(); setError('We couldn’t make the PDF just now. Try again.'); }
    finally { setBusy(''); }
  };
  return (
    <Window steady contained title="Worksheet" sub={activity.title} className="ws-dialog rh-print" bodyClassName="wn-split" onClose={onClose} closeDisabled={!!busy}>
      <div className="ws-set">
        <fieldset className="ws-group">
          <legend>Pages</legend>
          {sheets.length
            ? sheets.map((name) => <PrintTick key={name} label={name} on={!off.has(name)} onChange={() => flip(name)} />)
            : learners.map((s) => <PrintTick key={s.id} label={s.title} on={!off.has(s.id)} onChange={() => flip(s.id)} />)}
          {teachers.length > 0 && <PrintTick label="Teacher’s notes and answers" about="Once, after the learners’ pages." on={notes} onChange={() => setNotes((v) => !v)} />}
        </fieldset>
        <fieldset className="ws-group">
          <legend>Look</legend>
          <DensityControl value={density} onChange={setDensity} />
          <PrintChoice name="Colour" said="Print in colour or black and white" value={mono} set={setMono} all={[[false, 'Colour'], [true, 'Black and white']]} />
          <label className="ws-row"><span>Copies for learners</span><input className="hq-in rh-copies" type="number" min={1} max={30} value={copies} onChange={(e) => setCopies(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} /></label>
        </fieldset>
        {error && <span className="load-error" role="alert">{error}</span>}
      </div>
      <PrintPreview draw={() => packSheetHtml(activity, collection, { learnerIds, teacherIds, colour, density })} on={nothing ? '' : JSON.stringify([learnerIds, teacherIds, colour, density])} none="Tick a page and it will appear here." />
      <WinActions note={busy}>
        <button type="button" className="btn" disabled={nothing || !!busy} onClick={() => void make(false)}>Download PDF</button>
        <button type="button" className="btn primary" disabled={nothing || !!busy} onClick={() => void make(true)}>Print</button>
      </WinActions>
    </Window>
  );
}
