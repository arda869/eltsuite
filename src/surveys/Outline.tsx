import { useEffect, useRef } from 'react';
import { questionsOf, type SurveyForm } from '../../functions/surveys/model.js';
import { UiIcon } from '../components/UiIcon';
import type { Sel } from './Canvas';
import { gripRow } from './grip';
import { moveKeys } from './keys';
import { KindMark } from './KindMark';
import { kindName, moveQuestion, nudge, sectionName } from './making';

// The questions down the left of a survey's page, as a lesson has its tasks: in their sections, with their numbers and a small
// mark of how each is answered. A press goes to it on the page; its handle moves it.

const Dots = () => <svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="2.500" cy="3" r="1.300" /><circle cx="7.500" cy="3" r="1.300" /><circle cx="2.500" cy="8" r="1.300" /><circle cx="7.500" cy="8" r="1.300" /><circle cx="2.500" cy="13" r="1.300" /><circle cx="7.500" cy="13" r="1.300" /></g></svg>;

export function Outline({ survey, sel, onGo, change, onAdd, full, marked, tone }: { tone: string; survey: SurveyForm; sel: Sel; onGo: (s: Sel) => void; change: (s: SurveyForm) => void; onAdd: () => void; full: boolean; /** Questions that need another look. */ marked: Set<string> }) {
  const box = useRef<HTMLDivElement>(null), all = questionsOf(survey), many = survey.sections.length > 1;
  const on = (id: string) => !!sel && typeof sel === 'object' && (('q' in sel && sel.q === id) || ('s' in sel && sel.s === id));
  const step = (id: string, way: -1 | 1) => { change(nudge(survey, id, way)); window.setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-row="${id}"] .svo-grip`)?.focus(), 0); };
  // What is chosen on the page shows in the list too, when the list is longer than the window.
  useEffect(() => { const list = box.current?.closest<HTMLElement>('.task-list'), r = box.current?.querySelector('[aria-current]')?.getBoundingClientRect(); if (!list || !r) return; const b = list.getBoundingClientRect(); if (r.top < b.top) list.scrollTop -= b.top - r.top + 8; else if (r.bottom > b.bottom) list.scrollTop += r.bottom - b.bottom + 8; }, [sel]);
  return (
    <div className="svo" ref={box} style={{ ['--svy' as string]: tone }}>
      <button type="button" className="svo-row" aria-current={sel === 'cover' || undefined} onClick={() => onGo('cover')}><i className="svo-page is-cover" aria-hidden="true" /><span>Cover</span></button>
      {survey.sections.map((s) => (
        <div key={s.id} role="group" aria-label={many || s.title ? sectionName(survey, s.id) : 'Questions'} data-section={s.id}>
          {(many || !!s.title) && <button type="button" className="svo-head" aria-current={on(s.id) || undefined} onClick={() => onGo({ s: s.id })}>{sectionName(survey, s.id)}</button>}
          {!s.questions.length && <p className="svo-none" data-put-here="">No questions yet</p>}
          {s.questions.map((q, i) => { const n = all.indexOf(q) + 1; return (
            <div key={q.id} className="svo-item" data-row={q.id} data-at={i}>
              <button type="button" className="svo-row" aria-current={on(q.id) || undefined} onClick={() => onGo({ q: q.id })}><span className="svo-n">{n}</span><span className="svo-words">{q.prompt.trim() || <em>No question yet</em>}</span>{marked.has(q.id) ? <span className="svo-look"><UiIcon name="info" size={16} /><span className="sr-only">Needs another look</span></span> : <span className="svo-kind" data-tip={kindName(q.type)}><KindMark kind={q.type} /></span>}</button>
              <button type="button" className="svo-grip" aria-label={`Move question ${n} in the list`} data-tip="Drag to move, or use the arrow keys" onKeyDown={moveKeys((w) => step(q.id, w))}
                onPointerDown={(e) => gripRow(e, { row: e.currentTarget.closest<HTMLElement>('.svo-item')!, scroll: box.current?.closest<HTMLElement>('.task-list'), onto: () => [...box.current!.querySelectorAll<HTMLElement>('.svo-item, .svo-none')], drop: (el, after) => change(moveQuestion(survey, q.id, el.closest<HTMLElement>('[data-section]')!.dataset.section!, el.dataset.at === undefined ? 0 : Number(el.dataset.at) + (after ? 1 : 0))) })}><Dots /></button>
            </div>
          ); })}
        </div>
      ))}
      <button type="button" className="svo-add" disabled={full} aria-haspopup="dialog" onClick={onAdd}><UiIcon name="plus" size={16} /> Add a question</button>
      <button type="button" className="svo-row" aria-current={sel === 'end' || undefined} onClick={() => onGo('end')}><i className="svo-page is-last" aria-hidden="true" /><span>Last page</span></button>
    </div>
  );
}
