import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AiButton } from '../components/AiMark';
import { AiSteps } from '../components/AiSteps';
import { AiLive } from '../ai/live/AiLive';
import { useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { CoverArt } from '../components/Covers';
import { Chevron } from '../components/Chevron';
import { openMenuAt } from '../components/ContextMenu';
import { Loader } from '../components/Loader';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { Chart, type Accent } from '../editor/Ipa';
import { NotesEditor, NotesView } from '../editor/NotesEditor';
import { newId } from '../lib/tasks';
import {
  aimOf, anyGap, fillEmpty, FOCUS, gapsOf, hasWords, itemWritten, minutesOf, newItem, PATTERNS, rowMinutes, rowName, runningClock,
  SIDES, stageMinutes, timeLine, totalMinutes, wantsLanguage, wayOf, type Fact, type LanguageItem, type LessonPlan, type PlanDraft, type PlanRow, type PlanStage, type Problem,
} from '../lib/lessonPlan';
import { draftPlan } from './planAi';
import { usePlanPage, type PlanLesson } from './usePlanPage';
import './lessonPlan.css';

// View › Lesson plan: the lesson as the plan a teacher hands in for an observed lesson, written straight on the
// page. It is the lesson itself, not a copy (lib/lessonPlan.ts): each stage's Procedure is its task's teacher's
// notes, and its name, interaction and materials come from the task.

/** Words on the page that grow with what is written. */
function Words({ value, onChange, label, placeholder, ro, className = '', onBlur }: { value: string; onChange: (v: string) => void; label: string; placeholder?: string; ro?: boolean; className?: string; onBlur?: () => void }) {
  const el = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    if (!el.current || CSS.supports('field-sizing', 'content')) return;
    el.current.style.height = 'auto';
    el.current.style.height = `${el.current.scrollHeight}px`;
  };
  useLayoutEffect(fit, [value]);
  if (ro) return <p className={'lplan-read ' + className}>{value || <span className="lplan-none">Nothing here</span>}</p>;
  return <textarea ref={el} rows={1} className={'lplan-in ' + className} aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="lplan-field"><div className="lplan-label"><h3>{label}</h3>{hint && <span>{hint}</span>}</div><div className="lplan-value">{children}</div></div>;
}

const FACTS: { k: Fact; label: string; ph: string }[] = [
  { k: 'teacher', label: 'Teacher', ph: 'Your name' },
  { k: 'date', label: 'Date', ph: 'Add the date' },
  { k: 'start', label: 'Start', ph: '09:30' },
  { k: 'length', label: 'Length, in minutes', ph: '60' },
  { k: 'klass', label: 'Class', ph: 'Add the class' },
  { k: 'level', label: 'Level', ph: 'Add the level' },
  { k: 'learners', label: 'Learners', ph: 'How many' },
];

/** Problems beside their solutions. The last row is always empty, so there is somewhere to write the next one. */
function Problems({ list, onChange, ro }: { list: Problem[]; onChange: (list: Problem[]) => void; ro: boolean }) {
  const rows = ro ? list.filter(hasWords) : [...list, { p: '', s: '' }];
  const set = (i: number, patch: Partial<Problem>) => {
    const next = rows.map((r, n) => (n === i ? { ...r, ...patch } : r));
    while (next.length && !hasWords(next.at(-1))) next.pop();
    onChange(next);
  };
  const tidy = () => window.setTimeout(() => { if (list.some((r) => !hasWords(r)) && !document.activeElement?.closest('.lplan-problems')) onChange(list.filter(hasWords)); }, 0);
  if (ro && !rows.length) return <p className="lplan-read"><span className="lplan-none">Nothing here</span></p>;
  return (
    <table className="lplan-table lplan-problems">
      <thead><tr><th scope="col">Problem</th><th scope="col">Solution</th></tr></thead>
      <tbody>{rows.map((r, i) => <tr key={i}>
        <td data-label="Problem"><Words ro={ro} label={`Problem ${i + 1}`} value={r.p} placeholder={i ? 'Another problem' : 'What might go wrong, and for whom'} onChange={(p) => set(i, { p })} onBlur={tidy} /></td>
        <td data-label="Solution"><Words ro={ro} label={`Solution ${i + 1}`} value={r.s} placeholder={i ? '' : 'What you’ll do about it'} onChange={(s) => set(i, { s })} onBlur={tidy} /></td>
      </tr>)}</tbody>
    </table>
  );
}

const SIDE_IDEAS: Record<string, string> = {
  meaning: 'What it means here, in words your learners know',
  form: 'subject + have/has + past participle',
  pron: '/aɪv ˈbiːn/ – weak have, stress on the main verb',
  use: 'Spoken or written, formal or neutral',
};
/** The sound chart, for a pronunciation field: a symbol goes where the cursor was. */
function Sounds({ onPick }: { onPick: (symbol: string) => void }) {
  const [open, setOpen] = useState(false), [accent, setAccent] = useState<Accent>('RP');
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setOpen(false); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);
  return (
    <span className="lplan-sounds" ref={box}>
      <button type="button" className="btn link small" aria-expanded={open} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((v) => !v)}>Symbols <Chevron open={open} /></button>
      {open && <span className="lplan-chart">
        <span className="seg small-seg" role="radiogroup" aria-label="Accent">{(['RP', 'GA'] as const).map((a) => <button key={a} type="button" role="radio" aria-checked={accent === a} className={accent === a ? 'on' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => setAccent(a)}>{a === 'RP' ? 'British (RP)' : 'American (GA)'}</button>)}</span>
        <Chart accent={accent} onPick={onPick} />
      </span>}
    </span>
  );
}

function Language({ item, no, ro, onChange, onRemove }: { item: LanguageItem; no: number; ro: boolean; onChange: (i: LanguageItem) => void; onRemove?: () => void }) {
  const box = useRef<HTMLElement>(null);
  const set = (patch: Partial<LanguageItem>) => onChange({ ...item, ...patch });
  const problem = (k: (typeof SIDES)[number]['k'], patch: Partial<Problem>) => set({ problems: { ...item.problems, [k]: { ...{ p: '', s: '' }, ...item.problems[k], ...patch } } });
  const sound = (symbol: string) => {
    const el = box.current?.querySelector<HTMLTextAreaElement>('textarea.is-pron');
    const from = el?.selectionStart ?? item.pron.length, to = el?.selectionEnd ?? from;
    set({ pron: item.pron.slice(0, from) + symbol + item.pron.slice(to) });
    window.setTimeout(() => { el?.focus(); el?.setSelectionRange(from + symbol.length, from + symbol.length); }, 0);
  };
  return (
    <section className="lplan-lang" ref={box} aria-label={item.target || `Language ${no}`}>
      <div className="lplan-lang-head">
        <Words ro={ro} className="is-target" label="Language" value={item.target} placeholder="The language, for example: present perfect for experience" onChange={(target) => set({ target })} />
        {onRemove && !ro && <button type="button" className="icon-btn" aria-label={`Remove ${item.target || 'this language'}`} data-tip="Remove this language" onClick={onRemove}><UiIcon name="trash" size={16} /></button>}
      </div>
      <div className="lplan-marker"><span>Marker sentence</span><Words ro={ro} className="is-marker" label="Marker sentence" value={item.sentence} placeholder="The sentence you’ll teach it from" onChange={(sentence) => set({ sentence })} /></div>
      <table className="lplan-table lplan-sides">
        <thead><tr><th scope="col">Analysis</th><th scope="col">Problem</th><th scope="col">Solution</th></tr></thead>
        <tbody>{SIDES.map(({ k, label }) => <tr key={k}>
          <td>
            <span className="lplan-side"><b>{label}</b>{k === 'pron' && !ro && <Sounds onPick={sound} />}</span>
            <Words ro={ro} className={`is-${k}`} label={label} value={item[k]} placeholder={SIDE_IDEAS[k]} onChange={(v) => set({ [k]: v })} />
            {k === 'meaning' && <div className="lplan-ccq"><span>Concept-checking questions, with answers</span><Words ro={ro} label="Concept-checking questions, with answers" value={item.ccqs} placeholder={'Did she go? Yes.\nDo we know when? No.'} onChange={(ccqs) => set({ ccqs })} /></div>}
          </td>
          <td data-label="Problem"><Words ro={ro} label={`${label}: problem`} value={item.problems[k]?.p ?? ''} placeholder="What learners may find hard" onChange={(p) => problem(k, { p })} /></td>
          <td data-label="Solution"><Words ro={ro} label={`${label}: solution`} value={item.problems[k]?.s ?? ''} placeholder="How you’ll help" onChange={(s) => problem(k, { s })} /></td>
        </tr>)}</tbody>
      </table>
    </section>
  );
}

export function LessonPlanView({ lesson, canEdit, ai, aiOff, selected, onOpenTask, onBack, onPrint }: {
  lesson: PlanLesson;
  canEdit: boolean;
  /** AI is on for this teacher (the same switch as every other AI button). */
  ai: boolean;
  aiOff?: string;
  selected: string;
  onOpenTask: (id: string) => void;
  onBack: () => void;
  onPrint: () => void;
}) {
  const { page, state, saving, change, flush, notes, aimIdea } = usePlanPage(lesson);
  const { plan, stages, facts, known } = page;
  const ro = !canEdit;
  const live = useLiveAi(), [draft, setDraft] = useState<PlanDraft | null>(null), filling = live.showing || !!draft;
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const latest = useRef(page);
  latest.current = page;
  const blank = useRef(newItem('l' + newId()));

  // A task chosen in the list on the left: its stage comes into view. Not on opening, which starts at the top.
  const sheet = useRef<HTMLDivElement>(null), was = useRef(selected);
  useEffect(() => {
    if (was.current === selected) return;
    was.current = selected;
    sheet.current?.querySelector(`[data-row="${CSS.escape(selected)}"], [data-stage="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [selected]);

  const clock = useMemo(() => runningClock(plan, stages, facts.start), [plan, stages, facts.start]);
  const rows = stages.flatMap((s) => s.rows);
  const time = timeLine(totalMinutes(plan, stages), minutesOf(facts.length), rows.filter((r) => !rowMinutes(plan, r)).length);
  const gaps = gapsOf(plan, stages);

  const setItem = (item: LanguageItem) => change({ language: plan.language.some((x) => x.id === item.id) ? plan.language.map((x) => (x.id === item.id ? item : x)) : [...plan.language, item] });
  const addItem = () => change({ language: [...plan.language, newItem('l' + newId())] });
  const removeItem = (id: string) => {
    const before = plan.language, gone = before.find((x) => x.id === id);
    change({ language: before.filter((x) => x.id !== id) });
    if (gone && itemWritten(gone)) showUndo(gone.target ? `Removed “${gone.target}” from the plan.` : 'Removed the language from the plan.', () => change({ language: before }));
  };
  const items = plan.language.length ? plan.language : wantsLanguage(plan) && !ro ? [blank.current] : [];

  const setWay = (el: HTMLElement, row: PlanRow) => {
    const now = wayOf(plan, row), own = !!plan.stages[row.id]?.interaction?.length;
    openMenuAt(el, [
      ...PATTERNS.map(({ v, what }) => ({ label: what, hint: v, checked: now.includes(v), onClick: () => {
        const next = PATTERNS.map((p) => p.v).filter((x) => (x === v ? !now.includes(v) : now.includes(x)));
        change({ stages: { [row.id]: { interaction: next.length ? next : null } } });
      } })),
      ...(own ? ['sep' as const, { label: 'As the task is set', onClick: () => change({ stages: { [row.id]: { interaction: null } } }) }] : []),
    ]);
  };

  const fill = async () => {
    setSaid(null);
    try { setDraft(await draftPlan(live, lesson, latest.current)); }
    catch (e) {
      if (wasStopped(e)) return;
      console.error(e);
      const why = e instanceof Error && e.message && !/^internal$/i.test(e.message) ? e.message : 'We couldn’t fill in the plan just now. Try again.';
      setSaid({ text: why, bad: true });
    }
  };
  // The suggestions go into the empty places once the teacher has seen them written, or asked for the result.
  const put = (draft: PlanDraft) => {
    const before = latest.current.plan, after = fillEmpty(before, draft, latest.current.stages, () => 'l' + newId());
    const fresh = (Object.keys(after) as (keyof LessonPlan)[]).filter((k) => k !== 'stages' && JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    const staged = Object.keys(after.stages).filter((id) => JSON.stringify(after.stages[id]) !== JSON.stringify(before.stages[id]));
    if (!fresh.length && !staged.length) { setSaid({ text: 'AI had nothing to add this time. Your plan hasn’t changed.' }); return; }
    change({ ...Object.fromEntries(fresh.map((k) => [k, after[k]])), ...(staged.length ? { stages: Object.fromEntries(staged.map((id) => [id, after.stages[id]])) } : {}) });
    setSaid({ text: 'Check these before you teach. AI can be wrong.' });
    showUndo('AI filled in what was missing from the plan.', () => {
      change({ ...Object.fromEntries(fresh.map((k) => [k, before[k]])), ...(staged.length ? { stages: Object.fromEntries(staged.map((id) => [id, { aim: before.stages[id]?.aim ?? '', minutes: before.stages[id]?.minutes ?? null }])) } : {}) });
      setSaid(null);
    });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (draft && !live.showing) { setDraft(null); put(draft); } }, [draft, live.showing]);

  const failed = saving === 'error' || notes.failed;
  const bar = <div className="sh-left-bar lplan-bar">
    <span className="sh-left-bar-l"><button type="button" className="btn small-btn" onClick={onBack}>Back to the task</button></span>
    <span className="lplan-bar-r">
      {failed && <span className="load-error" role="alert">We couldn’t save that just now. Your words are still here. <button type="button" className="btn small-btn" onClick={() => void Promise.all([flush(), notes.flush()])}>Try again</button></span>}
      {!failed && said && !said.bad && <span className="hint" role="status">{said.text}</span>}
      {!ro && !!stages.length && state === 'ready' && <AiButton type="button" className="btn small-btn" credits={1} working={filling} disabled={!ai || filling || !anyGap(gaps)} data-tip={!ai ? aiOff ?? 'AI needs to be switched on for your account.' : !anyGap(gaps) ? 'There’s nothing left to fill in.' : 'Suggests aims, times, problems and language for the empty places. What you wrote stays.'} onClick={() => void fill()}>{filling ? 'Filling in what’s missing…' : 'Fill in what’s missing with AI'}</AiButton>}
      <button type="button" className="btn small-btn" disabled={state !== 'ready'} onClick={() => void Promise.all([flush(), notes.flush()]).then(onPrint)}><UiIcon name="print" size={15} /> Print…</button>
    </span>
  </div>;

  if (state === 'failed') return <section className="lplan" aria-label="Lesson plan">{bar}<div className="lplan-desk"><p className="load-error" role="alert">We couldn’t open the lesson plan. Check your connection, then open it again.</p></div></section>;
  if (state === 'loading') return <section className="lplan" aria-label="Lesson plan">{bar}<div className="lplan-desk"><Loader label="Opening the lesson plan" /></div></section>;

  const interaction = (row: PlanRow) => {
    const way = wayOf(plan, row), words = way.map((v) => PATTERNS.find((p) => p.v === v)!.what).join(', ');
    if (ro) return <span className="lplan-way" title={words}>{way.join(', ')}</span>;
    return <button type="button" className="lplan-way" aria-haspopup="menu" aria-label={`Interaction: ${words}`} data-tip={words} onClick={(e) => setWay(e.currentTarget, row)}>{way.join(', ')}</button>;
  };
  const minutes = (row: PlanRow) => <>
    {clock[row.id] && <span className="lplan-clock">{clock[row.id]}</span>}
    <label className="lplan-min">
      {ro ? <span>{rowMinutes(plan, row) ?? '–'}</span> : <input inputMode="numeric" maxLength={3} size={3} aria-label={`Minutes for ${row.title}`} placeholder="–" value={rowMinutes(plan, row) ?? ''} onChange={(e) => change({ stages: { [row.id]: { minutes: minutesOf(e.target.value.replace(/\D/g, '')) } } })} />}
      <span aria-hidden="true">min</span>
    </label>
  </>;
  const procedure = (stage: PlanStage, row: PlanRow) => {
    const note = notes.notes[row.id] ?? { text: '', doc: null }, name = rowName(stage, row);
    return <>
      {name && <button type="button" className="lplan-task" onClick={() => onOpenTask(row.id)}><b>{row.no}</b> {name}{row.hidden && <span className="hint"> · hidden from learners</span>}</button>}
      {ro ? (note.text.trim() ? <NotesView doc={note.doc} text={note.text} /> : <p className="lplan-read lplan-start">{row.instruction}</p>)
        : <NotesEditor label={`Procedure for ${row.title}. These are the task’s teacher’s notes`} className="lplan-notes" doc={note.doc} text={note.text} onChange={(doc, text) => notes.change(row.id, doc, text)} placeholder={row.instruction || 'What you’ll do and say in this stage'} />}
    </>;
  };

  return (
    <section className="lplan" aria-label="Lesson plan">
      {bar}
      {(filling || said?.bad) && <div className="lplan-ai">{filling
        ? <AiLive live={live} {...suiteWork.lessonPlan} className="is-small" stoppable />
        : <AiSteps state="error" title="This didn’t finish" error={said!.text} onRetry={() => void fill()} />}</div>}
      <div className="lplan-desk">
        <div className="lplan-sheet" ref={sheet}>
          <header className="lplan-band">
            <div className="lplan-band-l"><span className="lplan-kick">Lesson plan</span><h1>{lesson.title}</h1></div>
            <div className="lplan-band-r"><CoverArt cover={lesson.cls?.cover} classId={lesson.media} /></div>
          </header>

          <dl className="lplan-facts">{FACTS.map(({ k, label, ph }) => <div key={k} data-fact={k}><dt>{label}</dt><dd>{ro ? facts[k] || '–' : <input aria-label={label} value={plan.facts[k] ?? facts[k]} placeholder={known[k] || ph} inputMode={k === 'length' || k === 'learners' ? 'numeric' : undefined} onFocus={(e) => e.target.select()} onChange={(e) => change({ facts: { [k]: e.target.value === known[k] ? '' : e.target.value } })} />}</dd></div>)}</dl>

          <section className="lplan-part" aria-label="Aims">
            <Field label="Focus">
              <span className="lplan-focus" role="group" aria-label="Focus of the lesson">{(ro ? plan.focus : FOCUS).map((f) => <button key={f} type="button" disabled={ro} aria-pressed={plan.focus.includes(f)} onClick={() => change({ focus: FOCUS.filter((x) => (x === f ? !plan.focus.includes(f) : plan.focus.includes(x))) })}>{f}</button>)}</span>
            </Field>
            <Field label="Main aim">
              <p className="lplan-lead">By the end of the lesson, learners will be better able to…</p>
              <Words ro={ro} label="Main aim" value={plan.aim} placeholder={aimIdea || 'ask and answer about things they have done, using the present perfect'} onChange={(aim) => change({ aim })} />
            </Field>
            <Field label="Subsidiary aims"><Words ro={ro} label="Subsidiary aims" value={plan.subaims} placeholder="What else learners will practise" onChange={(subaims) => change({ subaims })} /></Field>
            <Field label="Personal aim"><Words ro={ro} label="Personal aim" value={plan.personal} placeholder="What you’re working on in your own teaching" onChange={(personal) => change({ personal })} /></Field>
            <Field label="Materials">
              {page.materials.length > 0 && <ul className="lplan-mats" aria-label="From this lesson">{page.materials.map((m) => <li key={m}>{m}</li>)}</ul>}
              {(!ro || plan.materials || !page.materials.length) && <Words ro={ro} label="Other materials" value={plan.materials} placeholder={page.materials.length ? 'Anything else you’ll bring' : 'What you’ll bring or open'} onChange={(materials) => change({ materials })} />}
            </Field>
            <Field label="Class profile"><Words ro={ro} label="Class profile" value={plan.profile} placeholder="Who they are, what they’re good at and what they need" onChange={(profile) => change({ profile })} /></Field>
            <Field label="Assumptions"><Words ro={ro} label="Assumptions" value={plan.assumptions} placeholder="What learners already know or can do" onChange={(assumptions) => change({ assumptions })} /></Field>
            <Field label="Anticipated problems"><Problems ro={ro} list={plan.problems} onChange={(problems) => change({ problems })} /></Field>
          </section>

          {(items.length > 0 || !ro) && <section className="lplan-part" aria-label="Language analysis">
            <h2>Language analysis</h2>
            {items.map((x, i) => <Language key={x.id} item={x} no={i + 1} ro={ro} onChange={setItem} onRemove={plan.language.some((y) => y.id === x.id) ? () => removeItem(x.id) : undefined} />)}
            {!ro && <p className="lplan-more">{!items.length && <span className="hint">For a lesson that teaches grammar, words, functions or sounds.</span>}<button type="button" className="btn small-btn" onClick={addItem}>{items.length ? 'Add more language' : 'Add a language analysis'}</button></p>}
          </section>}

          <section className="lplan-part" aria-label="Procedure">
            <h2>Procedure</h2>
            {!stages.length ? <p className="lplan-empty">No stages yet. Add tasks to the lesson and each one appears here as a stage.</p> : <>
              <table className="lplan-table lplan-steps">
                <thead><tr><th scope="col" className="c-time">Time</th><th scope="col" className="c-stage">Stage</th><th scope="col" className="c-aim">Stage aim</th><th scope="col">Procedure</th><th scope="col" className="c-way">Interaction</th></tr></thead>
                {stages.map((s) => {
                  const many = s.rows.length > 1, total = stageMinutes(plan, s);
                  return <tbody key={s.id} data-stage={s.id}>{s.rows.map((r, i) => <tr key={r.id} data-row={r.id} className={r.id === selected ? 'on' : ''}>
                    <td className="c-time">{minutes(r)}</td>
                    {i === 0 && <td className="c-stage" rowSpan={s.rows.length}>
                      {s.section ? <b className="lplan-stage">{s.name}</b> : <button type="button" className="lplan-stage" data-tip="Open this task" onClick={() => onOpenTask(r.id)}>{s.name}</button>}
                      {many && total > 0 && <span className="hint">{total} min</span>}
                    </td>}
                    {i === 0 && <td className="c-aim" data-label="Stage aim" rowSpan={s.rows.length}><Words ro={ro} label={`Aim of ${s.name}`} value={aimOf(plan, s)} placeholder="Why this stage is here" onChange={(aim) => change({ stages: { [s.id]: { aim } } })} /></td>}
                    <td className="c-steps">{procedure(s, r)}</td>
                    <td className="c-way" data-label="Interaction">{interaction(r)}</td>
                  </tr>)}</tbody>;
                })}
              </table>
              <div className="lplan-foot">
                <span className={'lplan-total' + (time.off ? ' off' : '')} role="status">{time.text}</span>
                <span className="lplan-key">{PATTERNS.map((p) => <span key={p.v}><b>{p.v}</b> {p.what.toLowerCase()}</span>)}</span>
              </div>
            </>}
          </section>
        </div>
      </div>
    </section>
  );
}
