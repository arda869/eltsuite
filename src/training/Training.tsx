import { TT_KINDS, CRITERIA, OBSERVED, RATINGS, DEVELOPMENT_FORMS, type TTKind, type TTFormDef } from './formDefinitions';
export { TT_KINDS, CRITERIA, type TTField, type TTKind, type TTFormDef } from './formDefinitions';
import { NSelect } from '../components/Select';
import { isMarkedForm } from '../lib/formMarks';
import { asksTrainee, fieldsOf, formQuestions, OBSERVER_FILLS, questionOfField, trainerQuestions, type FormAttrs } from './whoFills';
import { PHint, PSection, PSeg } from '../editor/ElementPanel';
import { FRAMEWORKS, withStages } from './frameworks';
import { tr } from '../lib/terms';
import { mergeAttributes, Node, type Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import { NodeSelection } from '@tiptap/pm/state';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { createContext, useContext, useEffect, useRef, useState, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import type { JSONContent } from '@tiptap/react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newId } from '../lib/tasks';
import { registerElement, type ElementProps } from '../editor/elementKinds';
import { RichAttrField } from '../editor/RichAttrField';
import { withRichWords } from '../editor/richWords';
import { AttrWords } from '../communicative/richText';

// Teacher training: a language analysis, a lesson plan and an observation form. The trainer
// fills one in as a model, or leaves it for trainees to complete (their answers come back like
// any other task).

type Data = Record<string, string>;
export type Fields = { fields: Data };

export const INTERACTION = ['T–Ss', 'S–S', 'Ss–Ss', 'S', 'Ss–T', 'Groups'];

// ------------------------------------------------------------------ the forms

// The trainer's own words keep their marks (bold, colour, stress…): in the lesson editor each field is the
// card editor, keyed data.<field> in the element's richWords, and the model trainees read shows them.
// A trainee completing a form writes plain words, as before.
type TTRich = { attrs: Record<string, unknown>; set?: (k: string, words: string, richWords: Record<string, JSONContent> | null) => void };
const RichForm = createContext<TTRich | null>(null);

// Who may write in a field here (whoFills.ts): 'open' to write in, 'read' as words, 'closed' for a trainer's question
// with no answer to show yet. With no trainer's questions every field is as the whole form is.
type Side = 'open' | 'read' | 'closed';
const Sides = createContext<{ of: (k: string) => Side; says: string } | null>(null);
const useSide = (ro?: boolean) => { const sides = useContext(Sides); return (k?: string): Side => (sides && k ? sides.of(k) : ro ? 'read' : 'open'); };
const THEIRS = 'Your trainer fills in this part';
/** In place of a box, a table or a list the trainer has not filled in. */
const Closed = ({ label }: { label?: string }) => { const says = useContext(Sides)?.says ?? THEIRS; return <input className="tt-in tt-closed" aria-label={label} value="" placeholder={says} disabled readOnly />; };
/** Beside a tick box or a rating, which say nothing by themselves. */
const ClosedHint = () => <span className="hint">{useContext(Sides)?.says ?? THEIRS}</span>;

function Area({ k, v, set, ph, ro: all, label }: { k?: string; v: string; set: (v: string) => void; ph?: string; rows?: number; ro?: boolean; label?:string }) {
  const rich = useContext(RichForm);
  const side = useSide(all)(k), ro = side === 'read';
  if (side === 'closed') return <Closed label={label || ph} />;
  // A trainee's own answer is plain: the trainer's marks show only on the trainer's words.
  if (ro) return <span className="tt-ro">{v ? (rich && k && (rich.attrs.data as Data | undefined)?.[k] === v ? <AttrWords attrs={rich.attrs} field={`data.${k}`} text={v} /> : v) : <span className="hint">—</span>}</span>;
  if (rich?.set && k) { const put = rich.set; return <RichAttrField lines className="tt-in" attrs={rich.attrs} field={`data.${k}`} update={() => {}} text={v} set={(words, richWords) => put(k, words, richWords)} label={label || ph || 'Field'} placeholder={ph} />; }
  // Grows with what is written, so a long stage never needs dragging open.
  const fit = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  };
  return <textarea aria-label={label||ph} ref={fit} className="tt-in" rows={1} value={v} placeholder={ph} onChange={(e) => (set(e.target.value), fit(e.target))} onKeyDown={(e) => e.stopPropagation()} />;
}

export function Analysis({ v, set, ro }: { v: Data; set: (k: string, x: string) => void; ro?: boolean }) {
  const side = useSide(ro), read = side('problems') === 'read';
  const ccqs = (v.ccqs ?? '').split('\n');
  const probs = (v.problems ?? '').split('\n').filter((x, i, a) => x.trim() || i === a.length - 1 || read);
  return (
    <div className="tt-grid analysis">
      <label className="tt-f wide">
        <span>Target language</span>
        <Area label="Target language" v={v.target ?? ''} k="target" set={(x) => set('target', x)} ph="I’ve been to Paris (present perfect for experience)" rows={1} ro={ro} />
      </label>
      <label className="tt-f wide">
        <span>Context and model sentence</span>
        <Area label="Context and model sentence" v={v.context ?? ''} k="context" set={(x) => set('context', x)} ph="Two friends talk about holidays…" ro={ro} />
      </label>
      <label className="tt-f">
        <span className="tt-mfp m">Meaning</span>
        <Area label="Meaning" v={v.meaning ?? ''} k="meaning" set={(x) => set('meaning', x)} ph="A past experience; the time is not important" rows={3} ro={ro} />
      </label>
      <label className="tt-f">
        <span className="tt-mfp f">Form</span>
        <Area label="Form" v={v.form ?? ''} k="form" set={(x) => set('form', x)} ph="subject + have/has + past participle" rows={3} ro={ro} />
      </label>
      <label className="tt-f">
        <span className="tt-mfp p">Pronunciation</span>
        <Area label="Pronunciation" v={v.pron ?? ''} k="pron" set={(x) => set('pron', x)} ph="/aɪv bɪn tə ˈpærɪs/ weak forms of been and to" rows={3} ro={ro} />
      </label>
      <label className="tt-f wide"><span>Use, register and appropriacy</span><Area label="Use, register and appropriacy" v={v.appropriacy ?? ''} k="appropriacy" set={x=>set('appropriacy',x)} ph="Who uses this, with whom, and in which contexts? What changes with register?" ro={ro}/></label>
      <div className="tt-f wide">
        <span>Concept-checking questions, with answers</span>
        {side('ccqs') === 'closed' ? <Closed label="Concept-checking questions, with answers" /> : side('ccqs') === 'read' ? (
          <ol className="tt-ccq">{ccqs.filter((x) => x.trim()).map((x, i) => <li key={i}>{x}</li>)}</ol>
        ) : (
          <Area label="Concept-checking questions, with answers" v={v.ccqs ?? ''} set={(x) => set('ccqs', x)} ph={'Did I go to Paris? Yes.\nDo we know when? No.\nIs it important when? No.'} rows={4} />
        )}
      </div>
      <div className="tt-f wide">
        <span>Anticipated problems and solutions</span>
        {side('problems') === 'closed' ? <Closed label="Anticipated problems and solutions" /> : read ? (
          <table className="tt-table">
            <thead>
              <tr>
                <th>Problem</th>
                <th>Solution</th>
              </tr>
            </thead>
            <tbody>
              {probs.filter((x) => x.trim()).map((x, i) => {
                const [p, s] = x.split('|');
                return (
                  <tr key={i}>
                    <td>{p?.trim()}</td>
                    <td>{s?.trim()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <Problems v={v.problems ?? ''} set={(x) => set('problems', x)} />
        )}
      </div>
    </div>
  );
}

// Each problem beside its solution. Saved as it always was: one a line, with | between the two.
function Problems({ v, set }: { v: string; set: (x: string) => void }) {
  const rows = v.split('\n').map((x) => { const i = x.indexOf('|'); return i < 0 ? [x.trim(), ''] : [x.slice(0, i).trim(), x.slice(i + 1).trim()]; });
  const box = useRef<HTMLDivElement>(null);
  const [local, setLocal] = useState(rows);
  const said = (r: string[][]) => r.map(([p, s]) => (p || s ? `${p.trim()} | ${s.trim()}` : '')).join('\n');
  useEffect(() => { if (said(local) !== said(rows)) setLocal(rows); }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  const put = (next: string[][]) => (setLocal(next), set(said(next)));
  const one = (i: number, k: 0 | 1, x: string) => put(local.map((r, j) => (j === i ? (k ? [r[0], clean(x)] : [clean(x), r[1]]) : r)));
  return (
    <div className="tt-pairs" ref={box}>
      <span className="tt-pairs-h">Problem</span><span className="tt-pairs-h">Solution</span>
      {local.map(([p, s], i) => [
        <Area key={`p${i}`} label={`Problem ${i + 1}`} v={p} set={(x) => one(i, 0, x)} ph={i ? '' : tr('Learners say “I have been to Paris last year”')} />,
        <Area key={`s${i}`} label={`Solution ${i + 1}`} v={s} set={(x) => one(i, 1, x)} ph={i ? '' : 'Timeline: finished time needs the past simple'} />,
      ])}
      <span className="tt-rowacts">
        <button type="button" className="btn small-btn" onClick={() => (flushSync(() => put([...local, ['', '']])), box.current?.querySelector<HTMLElement>(`[aria-label="Problem ${local.length + 1}"]`)?.focus())}>+ Add a problem</button>
        {local.length > 1 && <button type="button" className="btn link small" onClick={() => put(local.slice(0, -1))}>Remove the last one</button>}
      </span>
    </div>
  );
}
const clean = (x: string) => x.replace(/ ?[|\n] ?/g, ' ');

/** The length of the lesson, from what is written under “Level and length”: “B1, 45 minutes”, “1 hour”, “1.5 h”. */
export const minutesSaid = (x: string): number => {
  const m = /(\d+(?:[.,]\d+)?)\s*(min|m\b|hour|hr|h\b)/i.exec(x);
  return m ? Math.round(Number(m[1].replace(',', '.')) * (/^m/i.test(m[2]) ? 1 : 60)) : 0;
};
function Total({ v, n }: { v: Data; n: number }) {
  const total = Array.from({ length: n }, (_, i) => parseInt(v[`s${i}.time`] ?? '', 10) || 0).reduce((a, b) => a + b, 0), lesson = minutesSaid(v.level ?? ''), out = total - lesson;
  return (
    <span className="hint" role="status">
      Total: {total} minutes.{lesson > 0 && total > 0 && out !== 0 && ` The lesson is ${lesson}: ${Math.abs(out)} ${out > 0 ? 'too many' : 'left'}.`}
    </span>
  );
}

function Plan({ v, set, ro, stagesFrom }: { v: Data; set: (k: string, x: string) => void; ro?: boolean; stagesFrom?: (k: string) => void }) {
  const n = Math.max(1, Number(v.n ?? 0) || 0), stages = useSide(ro)('n');
  const cols: [string, string, number][] = [
    ['stage', 'Stage', 1],
    ['aim', 'Stage aim', 2],
    ['proc', 'Procedure', 3],
    ['int', 'Interaction', 1],
    ['time', 'Time', 1],
  ];
  return (
    <div className="tt-plan">
      <div className="tt-grid">
        <label className="tt-f wide">
          <span>Main aim</span>
          <Area label="Main aim" v={v.aim ?? ''} k="aim" set={(x) => set('aim', x)} ph="By the end of the lesson, learners will have…" ro={ro} />
        </label>
        <label className="tt-f">
          <span>Subsidiary aims</span>
          <Area label="Subsidiary aims" v={v.subaims ?? ''} k="subaims" set={(x) => set('subaims', x)} ro={ro} />
        </label>
        <label className="tt-f">
          <span>Level and length</span>
          <Area label="Level and length" v={v.level ?? ''} k="level" set={(x) => set('level', x)} ph="B1, 45 minutes" rows={1} ro={ro} />
        </label>
        <label className="tt-f">
          <span>Assumptions</span>
          <Area label="Assumptions" v={v.assume ?? ''} k="assume" set={(x) => set('assume', x)} ph="Learners know the past simple" ro={ro} />
        </label>
      </div>
      {stages === 'open' && stagesFrom && (
        <span className="tt-frames">
          <span className="hint">Lesson framework</span>
          {FRAMEWORKS.map((f) => (
            <button key={f.k} type="button" className="ap-chip" onClick={() => stagesFrom(f.k)}>
              {f.label}
            </button>
          ))}
        </span>
      )}
      {stages === 'closed' ? <div className="tt-f"><span>Stages</span><Closed label="Stages" /></div> : <div className="tt-stages">
        <table className="tt-table">
          <thead>
            <tr>
              {cols.map(([k, l]) => (
                <th key={k}>{l}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: n }, (_, i) => (
              <tr key={i}>
                {cols.map(([k, , r]) => (
                  <td key={k} className={'c-' + k}>
                    {k === 'int' && stages === 'open' ? (
                      <NSelect aria-label={`Interaction for stage ${i + 1}`} value={v[`s${i}.${k}`] ?? ''} onChange={(e) => set(`s${i}.${k}`, e.target.value)}>
                        <option value="">—</option>
                        {INTERACTION.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </NSelect>
                    ) : (
                      <Area label={`${cols.find((c) => c[0] === k)?.[1]} for stage ${i + 1}`} k={`s${i}.${k}`} v={v[`s${i}.${k}`] ?? ''} set={(x) => set(`s${i}.${k}`, x)} rows={r} ro={ro} />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {stages === 'open' && (
          <span className="tt-rowacts">
            <button type="button" className="btn small-btn" onClick={() => set('n', String(n + 1))}>
              + Add a stage
            </button>
            {n > 1 && (
              <button type="button" className="btn link small" onClick={() => set('n', String(n - 1))}>
                Remove the last stage
              </button>
            )}
            <Total v={v} n={n} />
          </span>
        )}
      </div>}
    </div>
  );
}

function Observe({ v, set, ro }: { v: Data; set: (k: string, x: string) => void; ro?: boolean }) {
  const side = useSide(ro);
  return (
    <div className="tt-obs">
      <div className="tt-grid">
        <label className="tt-f">
          <span>Teacher observed</span>
          <Area label="Teacher observed" v={v.who ?? ''} k="who" set={(x) => set('who', x)} rows={1} ro={ro} />
        </label>
        <label className="tt-f">
          <span>Observer</span>
          <Area label="Observer" v={v.by ?? ''} k="by" set={(x) => set('by', x)} rows={1} ro={ro} />
        </label>
        <label className="tt-f">
          <span>Lesson and date</span>
          <Area label="Lesson and date" v={v.when ?? ''} k="when" set={(x) => set('when', x)} rows={1} ro={ro} />
        </label>
      </div>
      {CRITERIA.map((g) => (
        <div key={g.g} className="tt-crit">
          <span className="tt-crit-h">{g.g}</span>
          {g.items.map((c) => (
            <div key={c.id} className="tt-crit-row">
              <span className="tt-crit-t">{c.t}</span>
              <span className="tt-rate" role="radiogroup" aria-label={c.t}>
                {OBSERVED.map((r, i) => (
                  <button key={r} type="button" role="radio" aria-checked={v[`r.${c.id}`] === String(i)} disabled={side(`r.${c.id}`) !== 'open'} className={'r' + i + (v[`r.${c.id}`] === String(i) ? ' on' : '')} onClick={() => set(`r.${c.id}`, v[`r.${c.id}`] === String(i) ? '' : String(i))}>
                    {r}
                  </button>
                ))}
              </span>
              <Area label={`Evidence: ${c.t}`} k={`c.${c.id}`} v={v[`c.${c.id}`] ?? ''} set={(x) => set(`c.${c.id}`, x)} ph="Evidence from the lesson" rows={1} ro={ro} />
            </div>
          ))}
        </div>
      ))}
      <div className="tt-grid two">
        <label className="tt-f">
          <span>Strengths</span>
          <Area label="Strengths" v={v.strengths ?? ''} k="strengths" set={(x) => set('strengths', x)} rows={3} ro={ro} />
        </label>
        <label className="tt-f">
          <span>Action points for the next lesson</span>
          <Area label="Action points for the next lesson" v={v.actions ?? ''} k="actions" set={(x) => set('actions', x)} rows={3} ro={ro} />
        </label>
      </div>
    </div>
  );
}

function CustomForm({ def, v, set, ro }: { def: TTFormDef; v: Data; set: (k: string, x: string) => void; ro?: boolean }) {
  const side = useSide(ro);
  return (
    <div className="tt-grid">
      {def.fields.map((f) =>
        f.kind === 'rating' ? (
          <div key={f.id} className="tt-f wide tt-rating">
            <span>{f.label}</span>
            {f.hint && <span className="hint">{f.hint}</span>}
            <span className="seg small-seg" role="radiogroup" aria-label={f.label}>
              {RATINGS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={v[f.id] === r} className={v[f.id] === r ? 'on' : ''} disabled={side(f.id) !== 'open'} onClick={() => set(f.id, v[f.id] === r ? '' : r)}>
                  {r}
                </button>
              ))}
            </span>
            {side(f.id) === 'closed' && <ClosedHint />}
          </div>
        ) : f.kind === 'check' ? (
          <label key={f.id} className="tt-f wide tt-check">
            <input type="checkbox" checked={v[f.id] === 'yes'} disabled={side(f.id) !== 'open'} onChange={(e) => set(f.id, e.target.checked ? 'yes' : '')} />
            <span>{f.label}</span>
            {side(f.id) === 'closed' && <ClosedHint />}
          </label>
        ) : (
          <label key={f.id} className="tt-f wide">
            <span>{f.label}</span>
            <Area label={f.label} v={v[f.id] ?? ''} k={f.id} set={(x) => set(f.id, x)} ph={f.hint} rows={f.kind === 'long' ? 3 : 1} ro={ro} />
          </label>
        ),
      )}
      {!def.fields.length && <span className="hint">This form has no fields yet.</span>}
    </div>
  );
}

function Form({ kind, v, set, setMany, ro, def }: { kind: TTKind; v: Data; set: (k: string, x: string) => void; setMany?: (p: Data) => void; ro?: boolean; def?: TTFormDef }) {
  if (DEVELOPMENT_FORMS[kind]) return <CustomForm def={DEVELOPMENT_FORMS[kind]!} v={v} set={set} ro={ro}/>;
  if (kind === 'custom') return <CustomForm def={def ?? { id: '', name: 'Form', fields: [] }} v={v} set={set} ro={ro} />;
  const stagesFrom = (k: string) => {
    const f = FRAMEWORKS.find((x) => x.k === k);
    if (f) setMany?.(withStages(v, f.stages));
  };
  if (kind === 'analysis') return <Analysis v={v} set={set} ro={ro} />;
  if (kind === 'plan') return <Plan v={v} set={set} ro={ro} stagesFrom={stagesFrom} />;
  if (kind === 'loop')
    return (
      <div className="tt-grid">
        <label className="tt-f wide">
          <span>The technique</span>
          <Area label="The technique" v={v.tech ?? ''} k="tech" set={(x) => set('tech', x)} ph="A jigsaw reading" rows={1} ro={ro} />
        </label>
        <label className="tt-f wide">
          <span>What I did, and why</span>
          <Area label="What I did, and why" v={v.why ?? ''} k="why" set={(x) => set('why', x)} ph="You each read part of the text, so you had a real reason to talk…" rows={4} ro={ro} />
        </label>
        <label className="tt-f wide">
          <span>Questions for you</span>
          <Area label="Questions for you" v={v.qs ?? ''} k="qs" set={(x) => set('qs', x)} ph="How would you set this up with a large class?" rows={2} ro={ro} />
        </label>
      </div>
    );
  return <Observe v={v} set={set} ro={ro} />;
}

// What trainees see: the trainer's model, or a form to complete.
export type TrainerPart = { questions: string[]; fields?: Data; set?: (fields: Data) => void };
export function TTBlock({ kind, title, mode, data, value, onChange, disabled, def, trainer, old, attrs }: { kind: TTKind; title: string; mode: 'model' | 'complete'; data: Data; value?: Fields; onChange?: (v: Fields) => void; disabled?: boolean; def?: TTFormDef; /** The questions the trainer fills in, with what they wrote (nothing until Done). `set`: this is the trainer, writing. */ trainer?: TrainerPart; /** An earlier version, only to read. */ old?: boolean; /** The element's attributes, for the marks on the trainer's words. */ attrs?: Record<string, unknown> }) {
  const [opened, setOpened] = useState(false);
  if (attrs) return <RichForm.Provider value={{ attrs }}><TTBlock kind={kind} title={title} mode={mode} data={data} value={value} onChange={onChange} disabled={disabled} def={def} trainer={trainer} old={old} /></RichForm.Provider>;
  if (kind === 'loop')
    return (
      <div className={'tt k-loop' + (opened ? ' open' : '')}>
        <button type="button" className="tt-loop-btn" onClick={() => setOpened((o) => !o)} aria-expanded={opened}>
          <span className="tt-kind">Step back</span>
          <b>{title ? <TitleWords title={title} /> : data.tech || 'What did your trainer just do?'}</b>
          <span className="tt-loop-chev" aria-hidden="true">{opened ? '−' : '+'}</span>
        </button>
        {opened && <Form kind="loop" v={data} set={() => {}} ro />}
      </div>
    );
  return <TTForm kind={kind} title={title} mode={mode} data={data} value={value} onChange={onChange} disabled={disabled} def={def} trainer={trainer} old={old} />;
}
function TitleWords({ title }: { title: string }) {
  const rich = useContext(RichForm);
  return rich ? <AttrWords attrs={rich.attrs} field="title" text={title} /> : <>{title}</>;
}
function TTForm({ kind, title, mode, data, value, onChange, disabled, def, trainer, old }: { kind: TTKind; title: string; mode: 'model' | 'complete'; data: Data; value?: Fields; onChange?: (v: Fields) => void; disabled?: boolean; def?: TTFormDef; trainer?: TrainerPart; old?: boolean }) {
  const label = kind === 'custom' ? def?.name ?? 'Form' : TT_KINDS.find((k) => k.k === kind)?.label ?? '';
  const model = mode === 'model', theirs = model ? [] : trainer?.questions ?? [], form: FormAttrs = { kind, mode, def, trainer: theirs };
  const isTheirs = (k: string) => theirs.includes(questionOfField(kind, k));
  // A trainer's question shows only what the trainer wrote, never what was typed there by anyone else.
  const now = (): Data => (model ? data : { ...fieldsOf(form, { ...data, ...(value?.fields ?? {}) }, 'trainee'), ...fieldsOf(form, trainer?.fields, 'trainer') });
  const [local, setLocal] = useState<Data>(now);
  useEffect(() => setLocal(now()), [JSON.stringify(data), JSON.stringify(value?.fields ?? {}), JSON.stringify(trainer?.fields ?? {}), theirs.join(), model]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMany = (p: Data) => {
    const next = { ...local, ...p }, keys = Object.keys(p);
    setLocal(next);
    if (keys.some(isTheirs)) trainer?.set?.(fieldsOf(form, next, 'trainer'));
    // Words from before a question became the trainer's stay in the trainee's answer.
    if (keys.some((k) => !isTheirs(k))) onChange?.({ fields: { ...fieldsOf(form, value?.fields, 'trainer'), ...Object.fromEntries(Object.entries(fieldsOf(form, next, 'trainee')).filter(([key]) => next[key] !== data[key])) } });
  };
  const set = (k: string, x: string) => setMany({ [k]: x });
  const ro = model || disabled || !onChange;
  const sides = { says: THEIRS, of: (k: string): Side => (isTheirs(k) ? (trainer?.set ? 'open' : isMarkedForm(trainer?.fields) ? 'read' : 'closed') : ro ? 'read' : 'open') };
  return (
    <div className={'tt k-' + kind}>
      <div className="tt-head">
        <span className="tt-kind">{label}</span>
        {title && <b><TitleWords title={title} /></b>}
        {!model && !trainer?.set && !old && <span className="hint">{theirs.length ? 'Complete your part. Your trainer sees your answers.' : 'Complete it. Your trainer sees your answers.'}</span>}
      </div>
      <Sides.Provider value={theirs.length ? sides : null}><Form kind={kind} v={local} set={set} setMany={setMany} ro={ro} def={def} /></Sides.Provider>
    </div>
  );
}

// Things in a form that act on a click (a tick box, a rating, a menu, a button). Words are typed where they are.
const TT_ACTS = 'input[type="checkbox"], input[type="radio"], [role="radio"], [role="checkbox"], select, [role="combobox"], button';

function TTView({ node, updateAttributes, editor, selected, getPos }: NodeViewProps) {
  // The first click on a form chooses it: nothing is ticked, opened or pressed until it is chosen (or already being typed in).
  const wrap = useRef<HTMLDivElement>(null), swallow = useRef(false);
  const firstClick = (e: MouseEvent<HTMLElement>) => {
    if (!editor.isEditable || selected || wrap.current?.contains(document.activeElement)) return false;
    return !!(e.target as HTMLElement).closest(TT_ACTS);
  };
  const choose = () => { const pos = typeof getPos === 'function' ? getPos() : undefined; if (typeof pos === 'number') editor.chain().focus().setNodeSelection(pos).run(); };
  // A framework's stages all at once: one Undo of its own takes them back, so the form is chosen, not a field in it.
  const fill = (p: Data) => {
    const pos = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof pos !== 'number') return;
    const richWords = Object.keys(p).reduce<Record<string, JSONContent> | null>((r, k) => withRichWords({ richWords: r }, `data.${k}`, null), (node.attrs.richWords ?? null) as Record<string, JSONContent> | null);
    const tr = closeHistory(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, data: { ...(node.attrs.data ?? {}), ...p }, richWords }));
    editor.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
    editor.view.focus();
  };
  const a = node.attrs as { kind: TTKind; title: string; mode: 'model' | 'complete'; data: Data; def?: TTFormDef; trainer?: string[] | null };
  // In a shared document everyone writes in the same form, so the choice is only for lessons.
  const shared = editor.extensionManager.extensions.some((e) => e.name === 'collaboration');
  const theirs = shared ? [] : trainerQuestions(a);
  return (
    <NodeViewWrapper className={'block-node tt-node' + (selected ? ' is-selected' : '')} contentEditable={false} ref={wrap}
      onMouseDownCapture={(e: MouseEvent<HTMLElement>) => { swallow.current = firstClick(e); if (swallow.current) { e.preventDefault(); e.stopPropagation(); choose(); } }}
      onClickCapture={(e: MouseEvent<HTMLElement>) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <RichAttrField className="tt-title" attrs={node.attrs} field="title" update={updateAttributes} label="Title (optional)" placeholder="Title (optional)" />
      {!shared && <span className="hint">{a.kind === 'loop' ? 'Trainees see a closed box, and open it after you model the technique.' : a.mode === 'model' ? 'Fill in the form for trainees to read.' : theirs.length ? 'Each trainee completes their part. You fill in yours when you open their work.' : a.kind === 'observe' ? 'Each trainee fills in their own form about a lesson they watch. To write about one trainee, add this form to a Collab document and share it with them.' : 'Fill in the parts trainees start with, or leave the form empty. Each trainee fills in their own.'}</span>}
      {/* A click on a field's name goes to its words, never to a button in the field's bar. */}
      <div className={'tt k-' + a.kind} onClickCapture={(e) => {
        const t = e.target as HTMLElement, name = t.closest('label.tt-f');
        if (!name || t.closest('.cf') || t.closest('input, select, button, textarea')) return;
        const words = name.querySelector<HTMLElement>('.cf [role="textbox"]');
        if (words) { e.preventDefault(); words.focus(); }
      }}>
        <Sides.Provider value={theirs.length ? { says: 'The trainer fills in this part', of: (k) => (theirs.includes(questionOfField(a.kind, k)) ? 'closed' : 'open') } : null}><RichForm.Provider value={{ attrs: node.attrs, set: (k, words, richWords) => updateAttributes({ data: { ...(node.attrs.data ?? {}), [k]: words }, richWords }) }}>
          <Form kind={a.kind} def={a.def} v={theirs.length ? fieldsOf(a, a.data, 'trainee') : a.data ?? {}} set={(k, x) => updateAttributes({ data: { ...(node.attrs.data ?? {}), [k]: x } })}
setMany={fill} />
        </RichForm.Provider></Sides.Provider>
      </div>
    </NodeViewWrapper>
  );
}

export const TTNode = Node.create({
  name: 'tt',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'analysis' }, title: { default: '' }, mode: { default: 'model' }, data: { default: {} }, def: { default: null }, trainer: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-tt]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-tt': '' })],
  addNodeView: () => ReactNodeViewRenderer(TTView),
});
export const newTTCustom = (def: TTFormDef) => ({ type: 'tt', attrs: { id: newId(), kind: 'custom', title: '', mode: 'complete', data: {}, def } });
export const newTT = (kind: TTKind) => ({ type: 'tt', attrs: { id: newId(), kind, title: '', mode: ['observe','rehearsal','exam','reflection'].includes(kind) ? 'complete' : 'model', data: {}, ...(kind === 'observe' ? { trainer: OBSERVER_FILLS } : {}) } });

// Is this class a teacher training course? Cached, for the editor and what trainees see.
const kinds: Record<string, string> = {};
/** A downloaded lesson says itself what kind of class it came from. */
export const knowClassKind = (classId: string, kind: string) => { kinds[classId] = kind; };
export function useTrainingClass(classId?: string) {
  const [k, setK] = useState(classId ? kinds[classId] ?? '' : '');
  useEffect(() => {
    if (!classId || classId.includes(':')) return;
    return onSnapshot(
      doc(db, 'classes', classId),
      (s) => {
        kinds[classId] = String(s.data()?.kind ?? 'language');
        setK(kinds[classId]);
      },
      () => {},
    );
  }, [classId]);
  return k === 'training';
}

// Who fills in each question: a row for each, and one for all of them.
const QUESTION_LABELS: Record<string, string> = {
  target: 'Target language', context: 'Context and model sentence', meaning: 'Meaning', form: 'Form', pron: 'Pronunciation', appropriacy: 'Use, register and appropriacy', ccqs: 'Concept-checking questions, with answers', problems: 'Anticipated problems and solutions',
  aim: 'Main aim', subaims: 'Subsidiary aims', level: 'Level and length', assume: 'Assumptions', stages: 'Stages',
  who: 'Teacher observed', by: 'Observer', when: 'Lesson and date', strengths: 'Strengths', actions: 'Action points for the next lesson',
  ...Object.fromEntries(CRITERIA.flatMap((g) => g.items.map((c) => [c.id, c.t]))),
};
const labelOf = (a: FormAttrs, id: string) => (a.kind === 'custom' ? a.def : DEVELOPMENT_FORMS[a.kind ?? 'analysis'])?.fields.find((f) => f.id === id)?.label ?? QUESTION_LABELS[id] ?? id;
const WHO = [['trainee', 'Trainee'], ['trainer', 'Trainer']] as const;
const inLesson = (editor: Editor) => !editor.extensionManager.extensions.some((e) => e.name === 'collaboration');
function WhoFills({ node, update }: ElementProps) {
  const a = node.attrs as FormAttrs, all = formQuestions(a), theirs = trainerQuestions(a);
  const put = (ids: string[]) => update({ trainer: ids.length ? all.filter((id) => ids.includes(id)) : null });
  return (
    <PSection title="Who fills in this part">
      {all.length > 1 && <PSeg label="All the questions" value={(!theirs.length ? 'trainee' : theirs.length === all.length ? 'trainer' : '') as 'trainee' | 'trainer'} options={WHO} set={(v) => put(v === 'trainer' ? all : [])} />}
      {!asksTrainee(a) && <PHint>Leave at least one question for the trainee. You fill in your part on the work they hand in.</PHint>}
      {all.map((id) => <PSeg key={id} label={labelOf(a, id)} value={theirs.includes(id) ? 'trainer' : 'trainee'} options={WHO} set={(v) => put(v === 'trainer' ? [...theirs, id] : theirs.filter((x) => x !== id))} />)}
    </PSection>
  );
}

registerElement('tt', {
  name: (n) => (n.attrs.kind === 'custom' ? (n.attrs.def as TTFormDef | undefined)?.name ?? 'Form' : TT_KINDS.find((k) => k.k === n.attrs.kind)?.label ?? 'Form'),
  noAnswer: true,
  hasPanel: (n) => n.attrs.mode === 'complete' && formQuestions(n.attrs).length > 0,
  Panel: (p) => (inLesson(p.editor) ? <WhoFills {...p} /> : null),
  choices: ({ editor, node, update }) =>
    node.attrs.kind !== 'loop' && inLesson(editor)
      ? [{ type: 'seg', label: 'How trainees use it', value: String(node.attrs.mode ?? 'model'), options: [{ value: 'model', label: 'They read it' }, { value: 'complete', label: 'They fill it in' }], set: (v) => update({ mode: v }) }]
      : [],
});
