import { emojiHtml } from '../emoji/pictures';
import { useEffect, useState } from 'react';
import { Loader } from '../components/Loader';
import { PdfPreview } from '../components/PdfPreview';
import { PrintChoice, PrintTick } from '../components/PrintChoices';
import { PrintPreview } from '../components/PrintPreview';
import { WinActions, Window } from '../components/Window';
import { coverMarkup } from '../components/Covers';
import { pdfName, worksheetPdf } from '../lib/pdfMake';
import { saveBlob } from '../lib/worksheet';
import { planHtml, type PlanLook } from './planHtml';
import { usePlanPage, type PlanLesson } from './usePlanPage';
import './lessonPlan.css';

const kept = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* the choice is a convenience */ } };

/** Print the lesson plan, or keep it as a PDF or Word file: the settings on the left, its pages on the right. The
 *  choices of look are the same ones, remembered in the same place, as for a worksheet (WorksheetDialog). */
export function LessonPlanDialog({ lesson, onEdit, onClose }: { lesson: PlanLesson; /** Opens the plan to write in; left out where it is already open. */ onEdit?: () => void; onClose: () => void }) {
  const { page, state } = usePlanPage(lesson);
  const [mono, setMono] = useState(() => kept('print-colour') === 'mono');
  const [size, setSize] = useState<PlanLook['size']>(() => { const v = kept('ll.wsSize'); return v === 'large' || v === 'xl' ? v : 'standard'; });
  const [clear, setClear] = useState(() => kept('ll.wsClear') === '1');
  const [comments, setComments] = useState(false);
  const [cover, setCover] = useState('');
  const [busy, setBusy] = useState(''), [failed, setFailed] = useState('');
  const [preview, setPreview] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  useEffect(() => { coverMarkup(lesson.cls?.cover, lesson.media).then(setCover, () => setCover('')); }, [lesson.cls?.cover, lesson.media]);

  const look: PlanLook = { accent: lesson.accent, cover, origin: location.origin, mono, size, clear, comments };
  const html = () => emojiHtml(planHtml(page, look));
  const print = () => {
    const w = window.open('', '_blank');
    if (!w) return setFailed('Your browser blocked the print window. Allow pop-ups for this site.');
    setFailed('');
    (w as unknown as { __autoPrint: boolean }).__autoPrint = true;
    w.document.write(html());
    w.document.close();
    w.focus();
  };
  const make = async (what: string, run: () => Promise<void>) => {
    setFailed('');
    setBusy(`Making the ${what}…`);
    try { await run(); } catch (e) { console.error(e); setFailed(`We couldn’t make the ${what} just now. Try again.`); }
    setBusy('');
  };
  const name = pdfName(lesson.title, page.facts.klass, 'Lesson plan');
  const ready = state === 'ready';
  return (
    <>
      <Window steady title="Lesson plan" className="ws-dialog" bodyClassName={ready ? 'wn-split' : ''} contained onClose={onClose}>
        {state === 'failed' ? <span className="load-error">We couldn’t load the lesson plan. Check your connection, then open this again.</span> : !ready ? <Loader label="Getting the plan ready" /> : <>
          <div className="ws-set">
            <fieldset className="ws-group">
              <legend>Look</legend>
              <PrintChoice name="Colour" said="Print in colour or black and white" value={mono} set={(v) => { setMono(v); keep('print-colour', v ? 'mono' : 'colour'); }} all={[[false, 'Colour'], [true, 'Black and white']]} />
              <PrintChoice name="Text size" said="Text size" value={size} set={(v) => { setSize(v); keep('ll.wsSize', v); }} all={[['standard', 'Standard'], ['large', 'Large'], ['xl', 'Extra large']]} />
              <PrintTick label="Clearer font" about="Easier to read with dyslexia." on={clear} onChange={() => { setClear(!clear); keep('ll.wsClear', clear ? '0' : '1'); }} />
            </fieldset>
            <fieldset className="ws-group">
              <legend>Include</legend>
              <PrintTick label="Tutor’s comments" about="An empty column in the procedure, to write in." on={comments} onChange={() => setComments((v) => !v)} />
            </fieldset>
            <span className="hint">Parts with nothing written aren’t printed.</span>
            {onEdit && <button type="button" className="btn small-btn lplan-edit" onClick={onEdit}>Edit the plan</button>}
            {failed && <span className="load-error" role="alert">{failed}</span>}
          </div>
          <PrintPreview draw={() => Promise.resolve(html())} on={JSON.stringify([page, mono, size, clear, comments, cover.length])} />
          <WinActions note={busy}>
            <button type="button" className="btn" disabled={!!busy} onClick={() => void make('Word file', async () => saveBlob(`${name.replace(/ · /g, ' - ')}.docx`, await (await import('./planDocx')).planDocx(page, look)))}>Word file (.docx)</button>
            <button type="button" className="btn" disabled={!!busy} onClick={() => void make('PDF', async () => setPreview({ bytes: await worksheetPdf(html()), name }))}>PDF</button>
            <button type="button" className="btn primary" disabled={!!busy} onClick={print}>Print</button>
          </WinActions>
        </>}
      </Window>
      {preview && <PdfPreview bytes={preview.bytes} name={preview.name} onClose={() => setPreview(null)} />}
    </>
  );
}
