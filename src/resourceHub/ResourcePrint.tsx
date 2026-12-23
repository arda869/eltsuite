import { useState } from 'react';
import { WinActions, Window } from '../components/Window';
import { Select } from '../components/Select';
import { PdfPreview } from '../components/PdfPreview';
import type { HubActivity, HubCollection } from './catalog';
import { makeResourceLessonPdf } from './ResourceLessonPdf';
import { DensityControl } from '../components/DensityControl';
import type { Density } from '../lib/worksheet';
import { recordResourceMetric } from './usageMetrics';

type Paper = 'a4' | 'letter';
type Colour = 'colour' | 'mono';
function RichPrint({ activity, collection, density: shown, onClose }: { activity: HubActivity; collection?: HubCollection; density: Density; onClose: () => void }) {
  const sections = activity.editorSections ?? [];
  const teacherSections = sections.filter(section => section.audience === 'teacher');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(sections.filter(section => section.audience === 'learner').map(section => section.id)));
  const [copies, setCopies] = useState(1);
  const paper: Paper = 'a4'; // every export is A4
  const [colour, setColour] = useState<Colour>('colour');
  const [density, setDensity] = useState<Density>(shown);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Uint8Array | null>(null);
  const learners = sections.filter(section => section.audience === 'learner' && selected.has(section.id));
  const includeTeacherGuide = teacherSections.some(section => selected.has(section.id));
  const teachers = includeTeacherGuide ? teacherSections : [];
  const toggleTeacherGuide = () => setSelected(current => {
    const next = new Set(current);
    teacherSections.forEach(section => includeTeacherGuide ? next.delete(section.id) : next.add(section.id));
    return next;
  });
  const generate = async (printNow = false) => {
    if (!selected.size || busy) return;
    const printWindow = printNow ? window.open('', '_blank') : null;
    if (printNow && !printWindow) { setError('Your browser blocked the print window. Allow pop-ups, or use Preview PDF and print from there.'); return; }
    setBusy(true); setError('');
    try {
      // Activities and lessons print in the Classes worksheet layout.
      const makePdf = makeResourceLessonPdf;
      const bytes = await makePdf({ activity, collection, learnerIds: learners.map(section => section.id), teacherIds: teachers.map(section => section.id), copies, paper, colour, density });
      if (printWindow) { const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); printWindow.location.href = url; recordResourceMetric(activity.id, 'download'); window.setTimeout(() => URL.revokeObjectURL(url), 120_000); }
      else setPreview(bytes);
    } catch (cause) { console.error('Resource Hub editor print failed', cause); printWindow?.close(); setError(cause instanceof Error ? cause.message : 'We couldn’t build the PDF. Try again.'); }
    finally { setBusy(false); }
  };
  return <><Window steady className="rh-dialog rh-print" size="xl" title="Download PDF" sub="Learner copies come first. Add the teacher’s notes to print them after the learner pages, with each task’s answers under it." onClose={onClose} closeDisabled={busy}>
      <div className="rh-print-body"><div className="rh-print-options"><h3>Sections to include</h3>{sections.filter(section => section.audience === 'learner').map(section => <label className="rh-print-check" key={section.id}><input type="checkbox" checked={selected.has(section.id)} onChange={() => setSelected(current => { const next = new Set(current); next.has(section.id) ? next.delete(section.id) : next.add(section.id); return next; })} /><span className="rh-text-part-icon" aria-hidden="true">≡</span><span><b>{section.title}{section.versionLabel ? ` · ${section.versionLabel}` : ''}</b><small>{section.versionGroup ? 'Named learner version · repeated per copy' : 'Learner section · repeated per copy'}</small></span></label>)}{teacherSections.length > 0 && <label className="rh-print-check"><input type="checkbox" checked={includeTeacherGuide} onChange={toggleTeacherGuide} /><span className="rh-text-part-icon teacher" aria-hidden="true">✳</span><span><b>Teacher’s notes and answers</b><small>Each task’s steps with its answers under them · printed once</small></span></label>}<div className="rh-print-controls"><label className="rh-field">Learner copies<input type="number" min={1} max={30} step={1} value={copies} onChange={event => setCopies(Math.max(1, Math.min(30, Number(event.target.value) || 1)))} /></label><div className="rh-field"><span>Colour</span><Select value={colour} options={[{ v: 'colour', label: 'Colour' }, { v: 'mono', label: 'Black and white' }]} onChange={setColour} label="Colour" /></div><div className="rh-field"><DensityControl value={density} onChange={setDensity} /></div></div></div><aside className="rh-pack-summary"><span className="rh-eyebrow">Your pack</span><h3>{learners.length} learner section{learners.length === 1 ? '' : 's'} × {copies}</h3><p>{includeTeacherGuide ? 'Teacher’s notes and answers once at the end' : 'Learner pages only'}</p><div className="rh-text-pack-list" role="region" aria-label="Selected section summary" tabIndex={0}>{learners.map(section => <div key={section.id}><span>≡</span><b>{section.title}{section.versionLabel ? ` · ${section.versionLabel}` : ''}</b><small>{section.versionGroup ? 'Learner version' : 'Learner'}</small></div>)}{includeTeacherGuide && <div><span>✳</span><b>Teacher’s notes and answers</b><small>Private teacher pages</small></div>}</div><p className="rh-muted">Named learner versions share a page with a cut line when they fit; longer versions get separate pages. The final page count appears in Preview PDF.</p></aside></div>
      <WinActions note={<span className="rh-form-error" role="alert">{error || (!selected.size ? 'Choose at least one section.' : '')}</span>}><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><button type="button" className="btn" onClick={() => void generate(false)} disabled={!selected.size || busy}>{busy ? 'Preparing…' : 'Preview PDF'}</button><button type="button" className="btn primary" onClick={() => void generate(true)} disabled={!selected.size || busy}>Open PDF to print ↗</button></WinActions>
  </Window>{preview && <PdfPreview bytes={preview} name={activity.title} onClose={() => setPreview(null)} onDownload={() => recordResourceMetric(activity.id, 'download')} />}</>;
}

/** Download PDF on an activity: the published lesson itself, through the same worksheet renderer as Print in Classes. */
export function ResourcePrint({ activity, collection, density = 'cozy', onClose }: { activity: HubActivity; collection?: HubCollection; density?: Density; onClose: () => void }) {
  return <RichPrint activity={activity} collection={collection} density={density} onClose={onClose} />;
}
