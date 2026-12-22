import { canPrint, modeOfItem } from '../lib/lessonMode';
import { versionLetter } from '../lib/identity';
import { useEffect, useMemo, useState } from 'react';
import { gatherLesson } from '../lib/transfer';
import type { ExportTask } from '../lib/textformat';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { flattenWithSections, lessonDocx, saveBlob, type Density, type Paper, type WsItem } from '../lib/worksheet';
import { densityOf, saveDensity } from '../lib/density';
import { DensityControl } from './DensityControl';
import { sheetPictures, sheetSounds } from '../lib/sheetMedia';
import { hasLessonCode, makeLessonCode } from '../lib/lessonCode';
import { lessonStyleOf } from '../lib/lessonStyle';
import { allVersionsHtml, worksheetHtml, worksheetsOf } from '../lib/worksheetHtml';
import { teacherWords } from '../communicative/paperKinds';
import { theme } from '../lib/themes';
import { coverMarkup } from './Covers';
import { Loader } from './Loader';
import type { ClassDoc, Item } from '../lib/classes';
import { PdfPreview } from './PdfPreview';
import { pdfName, worksheetPdf } from '../lib/pdfMake';


// A learner's own copy (Class settings → Printing): their tasks and versions, their answers,
// and the answer key only when the class allows it (firestore.rules checks this too).
export type LearnerCopy = { load: () => Promise<{ title: string; tasks: ExportTask[] }>; key: boolean };

// Print a lesson as a worksheet (PDF through the browser's print dialog) or download it as a Word file.
export function WorksheetDialog({ classId, itemId, letter: startLetter = 'A', learner, onClose }: { classId: string; itemId: string; letter?: string; learner?: LearnerCopy; onClose: () => void }) {
  const [lesson, setLesson] = useState<{ title: string; tasks: ExportTask[] } | null>(null);
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const [header, setHeader] = useState(true);
  const [key, setKey] = useState(!learner);
  // A learner chooses whether their own answers are written in.
  const [mine, setMine] = useState(false);
  const [notes, setNotes] = useState(false);
  const [qr, setQrState] = useState(() => {
    try {
      return localStorage.getItem('ll.qr') !== 'off';
    } catch {
      return true;
    }
  });
  const setQr = (v: boolean) => {
    setQrState(v);
    try {
      localStorage.setItem('ll.qr', v ? 'on' : 'off');
    } catch {
      /* fine */
    }
  };
  const [busy, setBusy] = useState('');
  const [exportError, setExportError] = useState('');
  const paper: Paper = 'A4'; // every export is A4
  // Asked on every print screen: colour, or black and white drawn for photocopiers.
  const [mono, setMonoState] = useState(() => { try { return localStorage.getItem('print-colour') === 'mono'; } catch { return false; } });
  const setMono = (v: boolean) => { setMonoState(v); try { localStorage.setItem('print-colour', v ? 'mono' : 'colour'); } catch { /* the choice is a convenience */ } };
  const [cls, setCls] = useState<ClassDoc | null>(null);
  const [item, setItem] = useState<Item | null>(null);
  // Density, one choice for the lesson (also in the Paper view, and it sets the lesson on screen too): Cozy is one column, Dense two
  // columns placed closer together. A learner prints the lesson as their teacher set it.
  const [density, setDensityState] = useState<Density>('cozy');
  const setDensity = (d: Density) => {
    setDensityState(d);
    saveDensity(classId, itemId, d).catch(() => setExportError('We couldn’t save the density just now. It’s used for this print, so try again later to keep it.'));
  };
  const dense = density === 'dense';
  const columns = dense ? (2 as const) : (1 as const);
  const [marks, setMarks] = useState(true);
  // Text size and a clearer (dyslexia-friendly) font for the print and Word file, remembered here.
  const keep = (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  };
  const [size, setSizeState] = useState<'standard' | 'large' | 'xl'>(() => {
    try {
      const v = localStorage.getItem('ll.wsSize');
      return v === 'large' || v === 'xl' ? v : 'standard';
    } catch {
      return 'standard';
    }
  });
  const setSize = (v: 'standard' | 'large' | 'xl') => (setSizeState(v), keep('ll.wsSize', v));
  const [clear, setClearState] = useState(() => {
    try {
      return localStorage.getItem('ll.wsClear') === '1';
    } catch {
      return false;
    }
  });
  const setClear = (v: boolean) => (setClearState(v), keep('ll.wsClear', v ? '1' : '0'));
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setLoadError('');
    (learner ? learner.load() : gatherLesson(classId, itemId))
      .then(setLesson)
      .catch((e) => {
        console.error(e);
        setLoadError(
          learner ? 'We couldn’t get the lesson ready to print. Check your connection and try again.'
          : (e as { code?: string }).code === 'permission-denied'
            ? 'We couldn’t read the tasks. If a “view as a learner” tab is open, close it and try again.'
            : 'We couldn’t load the tasks. Check your connection and try again.',
        );
      });
  }, [classId, itemId, attempt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Pictures and sound: a class's own, or for a lesson file its owner's.
  const [media, setMedia] = useState(classId.startsWith('file:') ? '' : classId);
  useEffect(() => {
    // A lesson file has no class: its own style, and the lesson type it becomes in a class.
    if (classId.startsWith('file:')) {
      getDoc(doc(db, 'sharedDocs', classId.slice(5))).then((d) => d.exists() && (setMedia('user:' + String(d.get('owner') ?? '')), setDensityState(densityOf(d.data())), setCls({ id: classId, lessonStyle: d.get('lessonStyle') } as unknown as ClassDoc), setItem({ id: d.id, title: String(d.get('title') ?? ''), type: d.get('ltype') ?? 'lesson', mode: d.get('mode') } as Item)), () => {});
      return;
    }
    getDoc(doc(db, 'classes', classId)).then((d) => d.exists() && setCls({ id: d.id, ...(d.data() as Omit<ClassDoc, 'id'>) }), () => {});
    getDoc(doc(db, 'classes', classId, 'items', itemId)).then((d) => d.exists() && (setItem({ id: d.id, ...(d.data() as Omit<Item, 'id'>) }), setDensityState(densityOf(d.data()))), () => {});
  }, [classId, itemId]);
  const isExam = item?.type === 'exam' && !learner;
  const withKey = key && (!learner || learner.key);
  const look = () => ({ lessonStyle: lessonStyleOf(cls), mono, header, key: withKey, notes: notes && !learner, qr, lesson: !off.has('lesson'), ...(off.size ? { sheets: sheetRows.filter((r) => !off.has(r.id)).flatMap((r) => r.keys) } : {}), paper, columns, density, size, clear, exam: isExam, marks: isExam && marks, accent: theme(cls?.themeColor).accent, className: cls?.name ?? '', level: cls?.level ?? '', learner: !!learner });
  const visible = (lesson?.tasks ?? []).map((t, i) => ({ t, i })).filter(({ t }) => t.kind !== 'section' && !t.hidden && t.print?.show !== 'screen');
  // Learner versions, one lesson for everyone: each task prints once, and its versions are worksheets after
  // the lesson (2A, 2B). Or a lesson for each version: Worksheet A holds every activity's A version, Worksheet B its B
  // version, and so on. An activity with no versions, or without that letter, prints its A version.
  // A learner's tasks are already their own versions.
  const isVar = (t: { family?: string | null; id?: string }) => !learner && !!t.family && t.family !== t.id;
  const letters = [...new Set((lesson?.tasks ?? []).filter(isVar).map((t) => versionLetter(t.variant)).filter(Boolean).concat('A'))].sort();
  const versioned = (lesson?.tasks ?? []).some(isVar) && letters.length > 1;
  const TOGETHER = 'one';
  const [letter, setLetter] = useState(startLetter === 'A' ? TOGETHER : startLetter);
  const idsFor = (L: string) => new Set(visible.filter(({ t }) => isVar(t) ? versionLetter(t.variant) === L : L === 'A' || !visible.some(({ t: v }) => isVar(v) && v.family === t.id && versionLetter(v.variant) === L)).map((x) => x.i));
  // All versions: one file with Worksheet A, B, C… one after another, each from a new page. The
  // tasks ticked below count for every version: an activity ticked in one version is in them all.
  const ALL = 'all';
  const all = versioned && letter === ALL, together = versioned && letter === TOGETHER;
  const ids = picked ?? (together ? new Set(visible.filter(({ t }) => !isVar(t) || versionLetter(t.variant)).map((x) => x.i)) : versioned ? idsFor(all ? 'A' : letter) : new Set(visible.filter(({t}) => !isVar(t)).map((x) => x.i)));
  const wsTitle = lesson ? (all ? `${lesson.title} · All versions` : versioned && !together ? `${lesson.title} · Worksheet ${letter}` : lesson.title) : '';
  // A learner prints their answers only when they choose to.
  const source = () => (learner && !mine ? lesson!.tasks.map((t) => ({ ...t, mine: null })) : lesson!.tasks);
  const chosen = () => flattenWithSections(source(), ids, lessonStyleOf(cls));
  const familyOf = (t: ExportTask) => (isVar(t) ? t.family! : t.id ?? '');
  const versionsNow = () => {
    const families = new Set(visible.filter(({ i }) => ids.has(i)).map(({ t }) => familyOf(t)));
    return letters
      .map((L) => ({ letter: L, items: flattenWithSections(source(), new Set([...idsFor(L)].filter((i) => families.has(familyOf(lesson!.tasks[i])))), lessonStyleOf(cls)) }))
      .filter((v) => v.items.some((x) => x.kind === 'task'));
  };
  // In All versions the list has one line for each activity, with the letters it comes in: a tick counts
  // for every version, so no version is left looking unticked.
  const rowsOf = (fam: string) => visible.filter(({ t }) => familyOf(t) === fam);
  const activities = all ? visible.filter(({ t }, n) => visible.findIndex(({ t: o }) => familyOf(o) === familyOf(t)) === n).map(({ t }) => {
    const fam = familyOf(t), rows = rowsOf(fam);
    const ls = [...new Set(rows.map(({ t: r }) => (isVar(r) ? versionLetter(r.variant) : 'A')).filter(Boolean))].sort();
    return { fam, title: (rows.find(({ t: r }) => !isVar(r)) ?? rows[0]).t.title, letters: ls.length > 1 ? ls.join(', ').replace(/, ([^,]*)$/, ' and $1') : '', on: rows.some(({ i }) => ids.has(i)) };
  }) : [];
  const toggleActivity = (fam: string) => setPicked((p) => {
    const n = new Set(p ?? ids), mine = rowsOf(fam).map((x) => x.i);
    if (mine.some((i) => n.has(i))) mine.forEach((i) => n.delete(i)); else mine.forEach((i) => n.add(i));
    return n;
  });

  // What to print: the lesson's pages and each of its worksheets (a board game, cards, Learner A and B), so one
  // can be printed again on its own. Their numbers stay the same. With All versions, a tick counts for each.
  const [off, setOff] = useState<Set<string>>(new Set());
  const { sheetRows, words } = useMemo(() => {
    const rows: { id: string; no: number; title: string; letters: string[]; keys: string[] }[] = [];
    if (!lesson) return { sheetRows: rows, words: false };
    const parts = all ? versionsNow().map((v) => v.items) : [chosen()];
    for (const w of parts.flatMap((items) => worksheetsOf(items))) {
      const row = rows.find((r) => r.no === w.no);
      if (row) row.keys.push(w.key);
      else rows.push({ id: String(w.no), no: w.no, title: w.title, letters: w.letters, keys: [w.key] });
    }
    return { sheetRows: rows, words: parts.flat().some((x) => x.kind === 'task' && x.task.activities?.some(teacherWords)) };
  }, [lesson, letter, [...ids].join(), mine, cls]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (id: string) => setOff((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const nothing = !ids.size || (off.has('lesson') && sheetRows.every((r) => off.has(r.id)) && !withKey && !notes);

  const [cover, setCover] = useState('');
  useEffect(() => {
    if (cls) coverMarkup(cls.cover, media).then(setCover, () => setCover(''));
  }, [cls, media]);
  const pictures = (items: WsItem[]) => sheetPictures(media, items);
  const sounds = (items: WsItem[]) => sheetSounds(media, items);
  // The lesson's one QR code. Without it the pages still print: each task says Listening 1, Video 1.
  const lessonCode = async (items: WsItem[]) => {
    if (!qr || !hasMedia || !hasLessonCode(media)) return null;
    try {
      return await makeLessonCode({ classId: media, itemId, title: lesson!.title, accent: theme(cls?.themeColor).accent, items });
    } catch (e) {
      console.error(e);
      setExportError('We couldn’t make the QR code just now, so these pages don’t have one. Check your connection and try again.');
      return null;
    }
  };
  const hasMedia = !!lesson && /"type":"(media|inlineMedia)"/.test(JSON.stringify(lesson.tasks));
  // The pages to print or make a PDF of: this worksheet, or every version of it one after another.
  const sheetHtml = async () => {
    if (all) {
      const versions = versionsNow();
      const every = versions.flatMap((v) => v.items);
      const [media, snd, code] = await Promise.all([pictures(every), sounds(every), lessonCode(every)]);
      return allVersionsHtml(lesson!.title, versions, { ...look(), cover, origin: location.origin, media, sounds: snd, code });
    }
    const tasks = chosen();
    const [media, snd, code] = await Promise.all([pictures(tasks), sounds(tasks), lessonCode(tasks)]);
    return worksheetHtml(wsTitle, tasks, { ...look(), cover, origin: location.origin, media, sounds: snd, code });
  };
  const print = async () => {
    // Open the window straight away (inside the click), then fill it once the pictures are read.
    const w = window.open('', '_blank');
    if (!w) return setBusy('Your browser blocked the print window. Allow pop-ups for this site.');
    setExportError('');
    const html = await sheetHtml();
    (w as unknown as { __autoPrint: boolean }).__autoPrint = true; // the page prints itself once it is laid out
    w.document.write(html);
    w.document.close();
    w.focus();
  };
  // A real PDF, opened in the viewer, to save in Files or download.
  const [preview, setPreview] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const makePdf = async () => {
    setExportError('');
    setBusy('Making the PDF…');
    try {
      const bytes = await worksheetPdf(await sheetHtml(), paper);
      setPreview({ bytes, name: pdfName(wsTitle, cls?.name, isExam ? 'Exam' : 'Worksheet', learner && mine && 'with my answers', withKey && (learner ? 'with the answer key' : 'with answers')) });
      setBusy('');
    } catch (e) {
      console.error(e);
      setExportError('We couldn’t make the PDF. ' + (e as Error).message);
      setBusy('');
    }
  };
  const docx = async () => {
    setExportError('');
    setBusy('Making the Word file…');
    try {
      const items = chosen();
      saveBlob(`${wsTitle.replace(/[^\w\- ]+/g, '').trim() || 'Worksheet'}.docx`, await lessonDocx(wsTitle, items, { ...look(), media: await pictures(items), sounds: await sounds(items), code: await lessonCode(items) }));
      setBusy('');
    } catch (e) {
      setExportError('We couldn’t make the Word file. ' + (e as Error).message);
      setBusy('');
    }
  };
  return (
    <div className="scrim" onClick={onClose}>
      <div className="dialog ws-dialog" role="dialog" aria-label="Worksheet" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ margin: 0 }}>Worksheet</h2>
        {loadError ? (
          <>
            <span className="load-error">{loadError}</span>
            <span style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={onClose}>
                Close
              </button>
              <button type="button" className="btn primary" onClick={() => setAttempt((a) => a + 1)}>
                Try again
              </button>
            </span>
          </>
        ) : !lesson ? (
          <Loader label="Getting the tasks ready" />
        ) : (
          <>
            {learner ? (
              <span className="hint">Print this lesson on paper. Choose the tasks, and if you want your answers on it.</span>
            ) : (
              <span className="hint">Laid out like a coursebook page: your sections as headings, each task as a numbered exercise (its instruction is the heading), and no exercise split across pages. Hidden tasks are left out.</span>
            )}
            {visible.length === 0 && <span className="load-error">{learner ? 'There’s nothing in this lesson to print yet.' : lesson.tasks.some((t) => t.kind !== 'section') ? 'Every task here is hidden from learners, so there’s nothing to print. Show a task first.' : 'This lesson has no tasks yet.'}</span>}
            {learner && (
              <div className="field" style={{ gap: 6 }}>
                <span>Your answers</span>
                <span className="seg small-seg" role="radiogroup" aria-label="Your answers" style={{ width: '100%' }}>
                  {([false, true] as const).map((v) => (
                    <button key={String(v)} type="button" role="radio" aria-checked={mine === v} className={mine === v ? 'on' : ''} onClick={() => setMine(v)}>
                      {v ? 'With my answers' : 'Without my answers'}
                    </button>
                  ))}
                </span>
              </div>
            )}
            {versioned && (
              <div className="field" style={{ gap: 6 }}>
                <span>Worksheet</span>
                <span className="seg small-seg" role="radiogroup" aria-label="Which worksheet">
                  <button type="button" role="radio" aria-checked={together} className={together ? 'on' : ''} onClick={() => (setLetter(TOGETHER), setPicked(null), setOff(new Set()))}>
                    One lesson
                  </button>
                  {letters.map((L) => (
                    <button key={L} type="button" role="radio" aria-checked={letter === L} className={letter === L ? 'on' : ''} onClick={() => (setLetter(L), setPicked(null), setOff(new Set()))}>
                      Worksheet {L}
                    </button>
                  ))}
                  <button type="button" role="radio" aria-checked={all} className={all ? 'on' : ''} onClick={() => (setLetter(ALL), setPicked(null), setOff(new Set()))}>
                    All versions
                  </button>
                </span>
                <span className="hint">
                  {together
                    ? 'Each task prints once. Its versions follow the lesson as worksheets: Learner A and Learner B, half a page each when they fit.'
                    : all
                    ? `One file with Worksheets ${letters.join(', ').replace(/, ([^,]*)$/, ' and $1')}. Each version starts on a new page, with its letter${withKey ? ' and its own answer key' : ''}. Word makes one worksheet at a time.`
                    : `Worksheet ${letter} has every activity’s ${letter} version. Activities without one print their A version.`}
                </span>
              </div>
            )}
            <div className="field" style={{ gap: 6 }}>
              <span>Tasks</span>{!versioned && visible.some(({t}) => isVar(t)) && <span className="hint">The main version is selected by default. Select the version your learners need. Selecting several prints each as a separate activity.</span>}
              <div className="aud-pick ws-tasks">
                {all && activities.map((a) => (
                  <label key={a.fam} className="pop-check">
                    <input type="checkbox" checked={a.on} onChange={() => toggleActivity(a.fam)} />
                    {a.title}{a.letters ? ' · ' + a.letters : ''}
                  </label>
                ))}
                {!all && visible.map(({ t, i }) => (
                  <label key={i} className="pop-check">
                    <input type="checkbox" checked={ids.has(i)} onChange={() => setPicked((p) => { const n = new Set(p ?? ids); if (n.has(i)) n.delete(i); else n.add(i); return n; })} />
                    {t.title}{t.variant ? ' · ' + t.variant : ''}
                  </label>
                ))}
              </div>
            </div>
            {sheetRows.length > 0 && (
              <div className="field" style={{ gap: 6 }}>
                <span>What to print</span>
                <div className="aud-pick ws-what">
                  <label className="pop-check">
                    <input type="checkbox" checked={!off.has('lesson')} onChange={() => flip('lesson')} />
                    The lesson’s pages
                  </label>
                  {sheetRows.map((r) => (
                    <label key={r.id} className="pop-check">
                      <input type="checkbox" checked={!off.has(r.id)} onChange={() => flip(r.id)} />
                      Worksheet {r.no} · {r.title}{r.letters.length ? ` · ${r.letters.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : ''}
                    </label>
                  ))}
                </div>
                {!learner && <span className="hint">Worksheets come after the lesson, each on its own page. How to play prints with the teacher’s notes.{words && !notes ? ' The words to call or explain print with the teacher’s notes. Tick them below.' : ''} The Word file has no activities. Use PDF for those.</span>}
              </div>
            )}
            {!learner && <DensityControl value={density} onChange={setDensity} />}
            <div className="ws-opts">
            <div className="field" style={{ gap: 6 }}>
              <span>Colour</span>
              <span className="seg small-seg" role="radiogroup" aria-label="Print in colour or black and white" style={{ width: '100%' }}>
                {([false, true] as const).map((v) => (
                  <button key={String(v)} type="button" role="radio" aria-checked={mono === v} className={mono === v ? 'on' : ''} onClick={() => setMono(v)}>
                    {v ? 'Black and white' : 'Colour'}
                  </button>
                ))}
              </span>
            </div>
            <div className="field" style={{ gap: 6 }}>
              <span>Text size</span>
              <span className="seg small-seg" role="radiogroup" aria-label="Text size" style={{ width: '100%' }}>
                {(['standard', 'large', 'xl'] as const).map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={size === v} className={size === v ? 'on' : ''} onClick={() => setSize(v)}>
                    {{ standard: 'Standard', large: 'Large', xl: 'Extra large' }[v]}
                  </button>
                ))}
              </span>
            </div>
            </div>
            <label className="pop-check">
              <input type="checkbox" checked={clear} onChange={() => setClear(!clear)} />
              Clearer font (dyslexia-friendly): a plain, open typeface with a little more space between letters and lines
            </label>
            <label className="pop-check">
              <input type="checkbox" checked={header} onChange={() => setHeader((v) => !v)} />
              Name box in the header
            </label>
            {isExam && (
              <label className="pop-check">
                <input type="checkbox" checked={marks} onChange={() => setMarks((v) => !v)} />
                Mark boxes for each exercise, section totals and a total
              </label>
            )}
            {(!learner || learner.key) && (
              <label className="pop-check">
                <input type="checkbox" checked={key} onChange={() => setKey((v) => !v)} />
                Answer key on a separate page
              </label>
            )}
            {!learner && (
              <label className="pop-check">
                <input type="checkbox" checked={notes} onChange={() => setNotes((v) => !v)} />
                Teacher’s notes with each exercise in the answer key (numbered separately, after the worksheet)
              </label>
            )}
            {hasMedia && !hasLessonCode(media) && <span className="hint">This lesson is in My Files, so its sounds and videos have no QR code. Add it to a class to print one.</span>}
            {hasMedia && hasLessonCode(media) && (
              <label className="pop-check">
                <input type="checkbox" checked={qr} onChange={() => setQr(!qr)} />
                {learner ? 'One QR code for the lesson’s sounds and videos, so you can play them on a phone' : 'One QR code for the lesson’s sounds and videos, so learners can play them on a phone'}
              </label>
            )}
            {busy && <span className="hint">{busy}</span>}
            {exportError && <span className="load-error" role="alert">{exportError}</span>}
            <span style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={onClose}>
                Close
              </button>
              {!learner && (
                <button type="button" className="btn" disabled={!ids.size || !!busy || all || off.has('lesson')} onClick={docx} data-tip={all ? 'Word makes one worksheet at a time. Choose a worksheet above.' : undefined}>
                  Word file (.docx)
                </button>
              )}
              {/* An online lesson has a PDF to send, and nothing to print (lib/lessonMode). */}
              {(learner || canPrint(modeOfItem(item))) && (
                <button type="button" className="btn" disabled={nothing || !!busy} onClick={print}>
                  Print
                </button>
              )}
              <button type="button" className="btn primary" disabled={nothing || !!busy} onClick={() => void makePdf()}>
                PDF
              </button>
            </span>
          </>
        )}
      </div>
      {preview && <PdfPreview bytes={preview.bytes} name={preview.name} onClose={() => setPreview(null)} />}
    </div>
  );
}

