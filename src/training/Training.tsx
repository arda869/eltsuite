import { TT_KINDS, CRITERIA, OBSERVED, RATINGS, DEVELOPMENT_FORMS, type TTKind, type TTFormDef } from './formDefinitions';
export { TT_KINDS, CRITERIA, type TTField, type TTKind, type TTFormDef } from './formDefinitions';
import { NSelect } from '../components/Select';
import { tr } from '../lib/terms';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { createContext, useContext, useEffect, useRef, useState, type MouseEvent } from 'react';
import type { JSONContent } from '@tiptap/react';
import { addDoc, collection, deleteDoc, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { newId } from '../lib/tasks';
import { fmtTime } from '../lib/sound';
import { useAuth } from '../lib/auth';
import { registerElement } from '../editor/elementKinds';
import { RichAttrField } from '../editor/RichAttrField';
import { withRichWords } from '../editor/richWords';
import { AttrWords } from '../communicative/richText';

// Teacher training: a language analysis, a lesson plan and an observation form. The trainer
// fills one in as a model, or leaves it for trainees to complete (their answers come back like
// any other task). Also: comments pinned to moments in a lesson video.

type Data = Record<string, string>;
export type Fields = { fields: Data };

// Lesson frameworks: the stages each starts with.
export const FRAMEWORKS: { k: string; label: string; stages: [string, string][] }[] = [
  { k: 'ppp', label: 'PPP', stages: [['Lead-in', tr('To engage learners and set the context')], ['Presentation', 'To clarify the meaning, form and pronunciation of the target language'], ['Controlled practice', 'To give accurate practice of the form'], ['Freer practice', 'To use the language in a communicative task'], ['Feedback', 'To praise good use and correct errors']] },
  { k: 'ttt', label: 'Test-teach-test', stages: [['Lead-in', tr('To engage learners and set the context')], ['Test 1', tr('To see what learners already know')], ['Teach', tr('To clarify the language learners needed')], ['Test 2', 'To give further practice and check progress'], ['Feedback', 'To review and correct']] },
  { k: 'tbl', label: 'Task-based (TBL)', stages: [['Pre-task', 'To introduce the topic and the task'], ['Task', 'To complete a meaningful task'], ['Planning', 'To prepare a report on the task'], ['Report', 'To present to the class'], ['Language focus', 'To analyse and practise language from the task']] },
  { k: 'esa', label: 'ESA', stages: [['Engage', tr('To arouse interest and get learners talking')], ['Study', 'To focus on language and how it works'], ['Activate', 'To use the language freely']] },
  { k: 'receptive', label: 'Reading or listening', stages: [['Lead-in', tr('To engage learners and activate what they know')], ['Pre-teach vocabulary', 'To remove blocking vocabulary'], ['Gist task', 'To understand the main idea'], ['Detail task', 'To understand specific information'], ['Follow-up', 'To respond to the text in speaking or writing']] },
];
export const INTERACTION = ['T–Ss', 'S–S', 'Ss–Ss', 'S', 'Ss–T', 'Groups'];

// ------------------------------------------------------------------ the forms

// The trainer's own words keep their marks (bold, colour, stress…): in the lesson editor each field is the
// card editor, keyed data.<field> in the element's richWords, and the model trainees read shows them.
// A trainee completing a form writes plain words, as before.
type TTRich = { attrs: Record<string, unknown>; set?: (k: string, words: string, richWords: Record<string, JSONContent> | null) => void };
const RichForm = createContext<TTRich | null>(null);

function Area({ k, v, set, ph, ro, label }: { k?: string; v: string; set: (v: string) => void; ph?: string; rows?: number; ro?: boolean; label?:string }) {
  const rich = useContext(RichForm);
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
  const ccqs = (v.ccqs ?? '').split('\n');
  const probs = (v.problems ?? '').split('\n').filter((x, i, a) => x.trim() || i === a.length - 1 || ro);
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
        {ro ? (
          <ol className="tt-ccq">{ccqs.filter((x) => x.trim()).map((x, i) => <li key={i}>{x}</li>)}</ol>
        ) : (
          <Area label="Concept-checking questions, with answers" v={v.ccqs ?? ''} set={(x) => set('ccqs', x)} ph={'Did I go to Paris? Yes.\nDo we know when? No.\nIs it important when? No.'} rows={4} />
        )}
      </div>
      <div className="tt-f wide">
        <span>Anticipated problems and solutions</span>
        {ro ? (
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
        <button type="button" className="btn small-btn" onClick={() => (put([...local, ['', '']]), requestAnimationFrame(() => box.current?.querySelector<HTMLElement>(`[aria-label="Problem ${local.length + 1}"]`)?.focus()))}>+ Add a problem</button>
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
  const n = Math.max(1, Number(v.n ?? 0) || 0);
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
      {!ro && stagesFrom && (
        <span className="tt-frames">
          <span className="hint">Start the stages from</span>
          {FRAMEWORKS.map((f) => (
            <button key={f.k} type="button" className="ap-chip" onClick={() => stagesFrom(f.k)}>
              {f.label}
            </button>
          ))}
        </span>
      )}
      <div className="tt-stages">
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
                    {k === 'int' && !ro ? (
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
        {!ro && (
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
      </div>
    </div>
  );
}

function Observe({ v, set, ro }: { v: Data; set: (k: string, x: string) => void; ro?: boolean }) {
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
                  <button key={r} type="button" role="radio" aria-checked={v[`r.${c.id}`] === String(i)} disabled={ro} className={'r' + i + (v[`r.${c.id}`] === String(i) ? ' on' : '')} onClick={() => set(`r.${c.id}`, v[`r.${c.id}`] === String(i) ? '' : String(i))}>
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
  return (
    <div className="tt-grid">
      {def.fields.map((f) =>
        f.kind === 'rating' ? (
          <div key={f.id} className="tt-f wide tt-rate">
            <span>{f.label}</span>
            {f.hint && <span className="hint">{f.hint}</span>}
            <span className="seg small-seg" role="radiogroup" aria-label={f.label}>
              {RATINGS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={v[f.id] === r} className={v[f.id] === r ? 'on' : ''} disabled={ro} onClick={() => set(f.id, v[f.id] === r ? '' : r)}>
                  {r}
                </button>
              ))}
            </span>
          </div>
        ) : f.kind === 'check' ? (
          <label key={f.id} className="tt-f wide tt-check">
            <input type="checkbox" checked={v[f.id] === 'yes'} disabled={ro} onChange={(e) => set(f.id, e.target.checked ? 'yes' : '')} />
            <span>{f.label}</span>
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
    if (!f) return;
    const p: Data = { n: String(f.stages.length) };
    f.stages.forEach(([s, a], i) => ((p[`s${i}.stage`] = s), (p[`s${i}.aim`] = a)));
    setMany?.(p);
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
export function TTBlock({ kind, title, mode, data, value, onChange, disabled, def, attrs }: { kind: TTKind; title: string; mode: 'model' | 'complete'; data: Data; value?: Fields; onChange?: (v: Fields) => void; disabled?: boolean; def?: TTFormDef; /** The element's attributes, for the marks on the trainer's words. */ attrs?: Record<string, unknown> }) {
  const [opened, setOpened] = useState(false);
  if (attrs) return <RichForm.Provider value={{ attrs }}><TTBlock kind={kind} title={title} mode={mode} data={data} value={value} onChange={onChange} disabled={disabled} def={def} /></RichForm.Provider>;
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
  return <TTForm kind={kind} title={title} mode={mode} data={data} value={value} onChange={onChange} disabled={disabled} def={def} />;
}
function TitleWords({ title }: { title: string }) {
  const rich = useContext(RichForm);
  return rich ? <AttrWords attrs={rich.attrs} field="title" text={title} /> : <>{title}</>;
}
function TTForm({ kind, title, mode, data, value, onChange, disabled, def }: { kind: TTKind; title: string; mode: 'model' | 'complete'; data: Data; value?: Fields; onChange?: (v: Fields) => void; disabled?: boolean; def?: TTFormDef }) {
  const label = kind === 'custom' ? def?.name ?? 'Form' : TT_KINDS.find((k) => k.k === kind)?.label ?? '';
  const model = mode === 'model';
  const cur = model ? data : { ...data, ...(value?.fields ?? {}) };
  const [local, setLocal] = useState<Data>(cur);
  useEffect(() => setLocal(model ? data : { ...data, ...(value?.fields ?? {}) }), [JSON.stringify(data), JSON.stringify(value?.fields ?? {}), model]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMany = (p: Data) => {
    const next = { ...local, ...p };
    setLocal(next);
    onChange?.({ fields: Object.fromEntries(Object.entries(next).filter(([key]) => next[key] !== data[key])) });
  };
  const set = (k: string, x: string) => setMany({ [k]: x });
  return (
    <div className={'tt k-' + kind}>
      <div className="tt-head">
        <span className="tt-kind">{label}</span>
        {title && <b><TitleWords title={title} /></b>}
        {!model && <span className="hint">Complete it. Your trainer sees your answers.</span>}
      </div>
      <Form kind={kind} v={local} set={set} setMany={setMany} ro={model || disabled || !onChange} def={def} />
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
  const a = node.attrs as { kind: TTKind; title: string; mode: 'model' | 'complete'; data: Data; def?: TTFormDef };
  // In a shared document everyone writes in the same form, so the choice is only for lessons.
  const shared = editor.extensionManager.extensions.some((e) => e.name === 'collaboration');
  return (
    <NodeViewWrapper className={'block-node tt-node' + (selected ? ' is-selected' : '')} contentEditable={false} ref={wrap}
      onMouseDownCapture={(e: MouseEvent<HTMLElement>) => { swallow.current = firstClick(e); if (swallow.current) { e.preventDefault(); e.stopPropagation(); choose(); } }}
      onClickCapture={(e: MouseEvent<HTMLElement>) => { if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <RichAttrField className="tt-title" attrs={node.attrs} field="title" update={updateAttributes} label="Title (optional)" placeholder="Title (optional)" />
      {!shared && <span className="hint">{a.kind === 'loop' ? 'Trainees see a closed box; they open it after you model the technique.' : a.mode === 'model' ? 'Fill it in: trainees read it.' : a.kind === 'observe' ? 'Each trainee completes their own, about a lesson they watch. To write about one trainee, add this form to a Collab document and share it with them.' : 'Fill in what trainees start with, or leave it empty: each trainee completes their own.'}</span>}
      {/* A click on a field's name goes to its words, never to a button in the field's bar. */}
      <div className={'tt k-' + a.kind} onClickCapture={(e) => {
        const t = e.target as HTMLElement, name = t.closest('label.tt-f');
        if (!name || t.closest('.cf') || t.closest('input, select, button, textarea')) return;
        const words = name.querySelector<HTMLElement>('.cf [role="textbox"]');
        if (words) { e.preventDefault(); words.focus(); }
      }}>
        <RichForm.Provider value={{ attrs: node.attrs, set: (k, words, richWords) => updateAttributes({ data: { ...(node.attrs.data ?? {}), [k]: words }, richWords }) }}>
          <Form kind={a.kind} def={a.def} v={a.data ?? {}} set={(k, x) => updateAttributes({ data: { ...(node.attrs.data ?? {}), [k]: x } })}
            setMany={(p) => updateAttributes({ data: { ...(node.attrs.data ?? {}), ...p }, richWords: Object.keys(p).reduce<Record<string, JSONContent> | null>((r, k) => withRichWords({ richWords: r }, `data.${k}`, null), (node.attrs.richWords ?? null) as Record<string, JSONContent> | null) })} />
        </RichForm.Provider>
      </div>
    </NodeViewWrapper>
  );
}

export const TTNode = Node.create({
  name: 'tt',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'analysis' }, title: { default: '' }, mode: { default: 'model' }, data: { default: {} }, def: { default: null } }),
  parseHTML: () => [{ tag: 'div[data-tt]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-tt': '' })],
  addNodeView: () => ReactNodeViewRenderer(TTView),
});
export const newTTCustom = (def: TTFormDef) => ({ type: 'tt', attrs: { id: newId(), kind: 'custom', title: '', mode: 'complete', data: {}, def } });
export const newTT = (kind: TTKind) => ({ type: 'tt', attrs: { id: newId(), kind, title: '', mode: ['observe','rehearsal','exam','reflection'].includes(kind) ? 'complete' : 'model', data: {} } });

// ------------------------------------------------------------------ comments at moments in a video

type Note = { id: string; t: number; text: string; by: string; name: string; at: number };
const notesCol = (classId: string, key: string) => collection(db, 'classes', classId, 'ttnotes', key, 'c');

export function TimeNotes({ classId, noteKey, time, seek, teacher }: { classId: string; noteKey: string; time: number; seek: (t: number) => void; teacher?: boolean }) {
  const { user, profile } = useAuth();
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState('');
  useEffect(() => {
    if (!classId || !noteKey) return;
    return onSnapshot(query(notesCol(classId, noteKey), orderBy('t')), (s) => setNotes(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Note, 'id'>) }))), () => {});
  }, [classId, noteKey]);
  const name = profile?.role === 'learner' ? profile.displayName : user?.displayName || 'Trainer';
  const add = () => {
    const t = Math.max(0, time);
    if (!text.trim() || !user) return;
    void addDoc(notesCol(classId, noteKey), { t, text: text.trim().slice(0, 1000), by: user.uid, name, at: Date.now() });
    setText('');
  };
  return (
    <div className="tn">
      <div className="tn-add">
        <span className="tn-at">{fmtTime(time)}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="A comment at this moment" aria-label="Comment" />
        <button type="button" className="btn small-btn" disabled={!text.trim()} onClick={add}>
          Add
        </button>
      </div>
      {notes.length > 0 && (
        <ol className="tn-list">
          {notes.map((n) => (
            <li key={n.id} className={Math.abs(time - n.t) < 2 ? 'now' : ''}>
              <button type="button" className="tn-t" onClick={() => seek(n.t)}>
                {fmtTime(n.t)}
              </button>
              <span className="tn-text">
                <b>{n.name.split(' ')[0]}</b> {n.text}
              </span>
              {(teacher || n.by === user?.uid) && (
                <button type="button" className="icon-btn" aria-label="Delete the comment" onClick={() => void deleteDoc(doc(notesCol(classId, noteKey), n.id))}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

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

registerElement('tt', {
  name: (n) => (n.attrs.kind === 'custom' ? (n.attrs.def as TTFormDef | undefined)?.name ?? 'Form' : TT_KINDS.find((k) => k.k === n.attrs.kind)?.label ?? 'Form'),
  noAnswer: true,
  choices: ({ editor, node, update }) =>
    node.attrs.kind !== 'loop' && !editor.extensionManager.extensions.some((e) => e.name === 'collaboration')
      ? [{ type: 'seg', label: 'How trainees use it', value: String(node.attrs.mode ?? 'model'), options: [{ value: 'model', label: 'They read it' }, { value: 'complete', label: 'They fill it in' }], set: (v) => update({ mode: v }) }]
      : [],
});
