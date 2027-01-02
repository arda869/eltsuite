import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { brokenRules, enough, MOST, optionsOf, questionsOf, refused, reorder, unreachable, type SurveyForm, type SurveyQ, type SurveySection } from '../../functions/surveys/model.js';
import { AddQuestion } from './AddQuestion';
import { moveKeys } from './keys';
import { UiIcon } from '../components/UiIcon';
import { PictureDialog } from '../editor/PictureDialog';
import { audioUrl } from '../lib/media';
import { showUndo } from '../components/UndoToast';
import { AnswerInput, Mark } from './AnswerInput';
import { surveyColour } from './colour';
import { gripRow } from './grip';
import { Grow } from './Grow';
import { condWords, copyQuestion, mapQuestion, mapSection, canSkip, minutes, moveQuestion, newSection, nudge, putBack, removeQuestion, removeSection, sectionBack, sectionName } from './making';
import { Mark as SuiteMark } from '../components/Mark';
import { useChoosing } from './press';
import { lookOf, sizeOf, titleSize, useLook } from './look';
import { Sheet } from './Sheet';
import { SurveyPicture } from './SurveyPicture';
import './survey.css';
import './making.css';

// The survey in the middle of its page, in its own look and colour, written in place: the cover, every question on a page of
// its own as people get it, and the last page. A click on a question only chooses it, and its settings are on the right
// (Settings.tsx); the list on the left goes to it (Outline.tsx).

export type Sel = { q: string } | { s: string } | 'cover' | 'end' | null;
export const Grip = ({ label, onPointerDown, onKeyDown }: { label: string; onPointerDown: (e: React.PointerEvent<HTMLElement>) => void; onKeyDown: (e: KeyboardEvent) => void }) => (
  <button type="button" className="svc-grip" aria-label={label} data-tip="Drag to move, or use the arrow keys" onPointerDown={onPointerDown} onKeyDown={onKeyDown}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="5.5" cy="3.5" r="1.3" /><circle cx="10.5" cy="3.5" r="1.3" /><circle cx="5.5" cy="8" r="1.3" /><circle cx="10.5" cy="8" r="1.3" /><circle cx="5.5" cy="12.5" r="1.3" /><circle cx="10.5" cy="12.5" r="1.3" /></g></svg></button>
);
const Cross = ({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) => <button type="button" className="svc-x" aria-label={label} data-tip={label} disabled={disabled} onClick={onClick}><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button>;
export type Adding = { s: string; at: number };
type Shared = { survey: SurveyForm; change: (s: SurveyForm) => void; space: string };
/** The survey as it is when Undo is pressed, not when something was deleted. */
type Latest = { current: SurveyForm };

/** Choices written in place: Enter goes to the empty one below, or on to a new one, Backspace in an empty one takes it away, and a pasted list becomes many. */
function Rows({ list, set, name, least, most, mark, onOrder, other, more, how }: { list: string[]; /** Words only. */ set: (l: string[]) => void; name: string; least: number; most: number; mark: (i: number) => ReactNode; /** The old place of each one, -1 for a new one: `words` are theirs now. */ onOrder: (order: number[], words: string[]) => void; /** After the last one: “Other…”. */ other?: ReactNode; /** Beside Add. */ more?: ReactNode; /** Over them: what people read. */ how?: string }) {
  const box = useRef<HTMLDivElement>(null);
  // The cursor is in the new line as soon as it is drawn: the next letter may already be on its way.
  const next = useRef(-1), to = (i: number) => { next.current = i; };
  useLayoutEffect(() => { const el = next.current < 0 ? null : box.current?.querySelectorAll<HTMLTextAreaElement>('textarea')[next.current]; next.current = -1; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); });
  const all = list.map((_, i) => i);
  const insert = (at: number, words: string[]) => { const add = words.slice(0, most - list.length); onOrder([...all.slice(0, at), ...add.map(() => -1), ...all.slice(at)], [...list.slice(0, at), ...add, ...list.slice(at)]); to(at + add.length - 1); };
  const drop = (i: number) => { onOrder(all.filter((x) => x !== i), list.filter((_, x) => x !== i)); to(Math.max(0, i - 1)); };
  const move = (from: number, at: number) => { const o = all.filter((x) => x !== from); o.splice(from < at ? at - 1 : at, 0, from); onOrder(o, o.map((x) => list[x])); };
  return (
    <div className={'svc-rows' + (name === 'choice' ? ' svq-list' : '')} ref={box} role="group" aria-label={name === 'choice' ? 'Choices' : name === 'statement' ? 'Statements' : 'The scale'}>
      {how && <p className="svq-how">{how}</p>}
      {list.map((o, i) => (
        <div key={i} className={'svc-row' + (name === 'choice' ? ' svq-opt' : '')} data-row={i}>
          <Grip label={`Move ${name} ${i + 1}`} onPointerDown={(e) => gripRow(e, { row: e.currentTarget.closest<HTMLElement>('.svc-row')!, onto: () => [...box.current!.querySelectorAll<HTMLElement>('.svc-row')], drop: (el, after) => move(i, Number(el.dataset.row) + (after ? 1 : 0)), landed: (el, after) => { const at = Number(el.dataset.row) + (after ? 1 : 0); return box.current?.querySelector<HTMLElement>(`:scope > [data-row="${i < at ? at - 1 : at}"]`) ?? null; } })} onKeyDown={moveKeys((w) => { if (i + w < 0 || i + w >= list.length) return; move(i, w > 0 ? i + 2 : i - 1); window.setTimeout(() => box.current?.querySelectorAll<HTMLElement>('.svc-grip')[i + w]?.focus(), 0); })} />
          {mark(i)}
          <Grow className="svc-in" oneLine value={o} maxLength={MOST.option} aria-label={`${name[0].toUpperCase() + name.slice(1)} ${i + 1}`} placeholder={`${name[0].toUpperCase() + name.slice(1)} ${i + 1}`} onText={(t) => set(list.map((x, k) => (k === i ? t : x)))}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { const below = box.current?.querySelectorAll<HTMLTextAreaElement>('textarea')[i + 1]; if (i < list.length - 1 && !list[i + 1].trim()) below?.focus(); else if (i === list.length - 1 || !e.shiftKey) insert(i + 1, ['']); } else if (e.key === 'Backspace' && !o && list.length > least) { e.preventDefault(); drop(i); } }}
            onPaste={(e) => { const lines = e.clipboardData.getData('text').split(/\r?\n/).map((x) => x.replace(/^\s*(?:[-•*]|\(?[a-z0-9]{1,2}[.)])\s+/i, '').trim()).filter(Boolean); if (lines.length < 2) return; e.preventDefault(); if (o.trim()) insert(i + 1, lines); else { onOrder([...all.slice(0, i + 1), ...lines.slice(1).map(() => -1), ...all.slice(i + 1)].slice(0, most), [...list.slice(0, i), ...lines, ...list.slice(i + 1)].slice(0, most)); } }} />
          <Cross label={`Remove ${name} ${i + 1}`} disabled={list.length <= least} onClick={() => drop(i)} />
        </div>
      ))}
      {other}
      <div className="svc-more">{list.length < most && <button type="button" className="svc-add" onClick={() => insert(list.length, [''])}><span className="svc-plus" aria-hidden="true">+</span> Add {name === 'answer' ? 'an' : 'a'} {name}</button>}{more}</div>
    </div>
  );
}

function Pictures({ q, survey, change, space }: { q: SurveyQ } & Shared) {
  const [choosing, setChoosing] = useState<number | null>(null), load = useMemo(() => (m: string) => audioUrl(space, m), [space]);
  const pics = q.pictures ?? [], opts = q.options ?? [], all = opts.map((_, i) => i);
  const put = (patch: (q: SurveyQ) => SurveyQ) => change(mapQuestion(survey, q.id, patch));
  return (
    <div className="svq-pics svc-pics">
      {opts.map((o, i) => (
        <div key={i} className="svq-opt">
          <button type="button" className="svc-pic" aria-label={pics[i]?.src ? `Change picture ${i + 1}` : `Add picture ${i + 1}`} onClick={() => setChoosing(i)}>{pics[i]?.src ? <SurveyPicture src={pics[i].src} alt={pics[i].alt} load={load} /> : <span className="svq-pic"><span><UiIcon name="picture" size={24} /> Add a picture</span></span>}</button>
          <span className="svq-pic-words"><Mark /><Grow className="svc-in" oneLine value={o} maxLength={MOST.option} aria-label={`Words under picture ${i + 1}`} placeholder="Words, if you like" onText={(t) => put((x) => ({ ...x, options: opts.map((y, k) => (k === i ? t : y)) }))} /><Cross label={`Remove picture ${i + 1}`} disabled={opts.length <= 2} onClick={() => change(reorder(survey, q.id, all.filter((k) => k !== i)))} /></span>
        </div>
      ))}
      {opts.length < 12 && <button type="button" className="svq-opt svc-more-pic" onClick={() => change(reorder(survey, q.id, [...all, -1]))}><span className="svc-plus" aria-hidden="true">+</span> Add a picture</button>}
      {choosing !== null && <PictureDialog classId={space} onClose={() => setChoosing(null)} pick={{ title: pics[choosing]?.src ? 'Change the picture' : 'Add a picture', options: null, task: true, onPick: (src, about) => put((x) => ({ ...x, pictures: opts.map((_, k) => (k === choosing ? { src, alt: about.alt } : pics[k] ?? { src: '', alt: '' })) })) }} />}
    </div>
  );
}

function Body({ q, survey, change, space }: { q: SurveyQ } & Shared) {
  const put = (patch: Partial<SurveyQ>) => change(mapQuestion(survey, q.id, (x) => ({ ...x, ...patch })));
  if (q.type === 'single' || q.type === 'multi' || q.type === 'rank') return (
    <Rows list={q.options ?? []} name="choice" least={q.other ? 1 : 2} most={MOST.options} how={q.type === 'multi' ? 'You can choose more than one.' : q.type === 'rank' ? 'Press your first choice. Then press your second, and so on.' : undefined} more={!q.other && q.type !== 'rank' && <button type="button" className="svc-add is-quiet" onClick={() => put({ other: true })}>Add “Other…”</button>} mark={(i) => (q.type === 'rank' ? <span className="svq-n" aria-hidden="true">{i + 1}</span> : <Mark square={q.type === 'multi'} />)} set={(options) => put({ options })} onOrder={(order, words) => change(reorder(survey, q.id, order, words))}
        other={q.other && <div className="svc-row svq-opt is-other"><span className="svc-grip" /><Mark square={q.type === 'multi'} /><span className="svc-in">Other… <small>People write their own</small></span><Cross label="Remove Other" disabled={(q.options?.length ?? 0) < 2} onClick={() => put({ other: undefined })} /></div>} />
  );
  if (q.type === 'grid') return (
    <div className="svc-grid svq-write">
      <Rows list={q.rows ?? []} name="statement" least={1} most={MOST.rows} mark={() => null} set={(rows) => put({ rows })} onOrder={(_, rows) => put({ rows })} />
      <Rows list={q.options ?? []} name="answer" least={2} most={7} mark={() => <Mark />} set={(options) => put({ options })} onOrder={(order, words) => change(reorder(survey, q.id, order, words))} />
    </div>
  );
  if (q.type === 'picture') return <Pictures q={q} survey={survey} change={change} space={space} />;
  const ends = q.type === 'scale' || q.type === 'nps';
  return (
    <div className="svq-write">
      <div {...{ inert: '' }}><AnswerInput q={{ ...q, low: undefined, high: undefined }} value={undefined} onChange={() => {}} labelled={`w-${q.id}`} load={async () => ''} dead /></div>
      {ends && <div className="svc-ends">{(['low', 'high'] as const).map((k) => <input key={k} className="svc-in" value={q[k] ?? ''} maxLength={60} aria-label={`What ${k === 'low' ? optionsOf(q)[0] : optionsOf(q).at(-1)} means`} placeholder={`What ${k === 'low' ? optionsOf(q)[0] : optionsOf(q).at(-1)} means`} onChange={(e) => put({ [k]: e.target.value })} />)}</div>}
    </div>
  );
}

export function Canvas({ survey, change, sel, onSel: onChoose, hold, space, title, name, about, colour, anonymous, asksName, latest, toSettings, adding, onAdding, to }: Shared & { /** Where a question is being added: its section, and its place in it. */ adding: Adding | null; onAdding: (a: Adding | null) => void; /** Not to be shown yet: something over it is still on its way. */ hold?: boolean; /** What the list on the left was asked for: the page scrolls to it. */ to: { sel: Sel; n: number }; latest: Latest; /** Its link is on, with names: people write theirs first. */ asksName?: boolean; sel: Sel; onSel: (s: Sel) => void; title: string; /** The file's name, renamed on the cover too. */ name?: ReactNode; about: { by: string; org: string; logo: string }; colour?: string; anonymous: boolean; toSettings: () => void }) {
  const box = useRef<HTMLDivElement>(null), all = questionsOf(survey), many = survey.sections.length > 1;
  const said = useMemo(() => {
    const lost = new Set(unreachable(survey).ids), broken = brokenRules(survey), no = new Map(refused({ ...survey, anonymous }, title).map((x) => [x.id, x.why]));
    return { lost, broken: new Set(broken.map((x) => x.question ?? x.section)), no };
  }, [survey, anonymous, title]);
  const look = lookOf(survey), worn = useLook(look), parts = worn?.parts ?? {}, tone = surveyColour(colour, survey.look), one = survey.layout === 'one', motif = survey.art ?? 'hills';
  const pages = one ? all.length : survey.layout === 'all' ? 1 : survey.sections.filter((s) => s.questions.length).length;
  // Choosing something opens what belongs to it and closes it in the one before: what was pressed stays where it is on the screen.
  const still = useRef<{ el: Element; top: number } | null>(null);
  const onSel = (s: Sel, el?: Element | null) => { still.current = el ? { el, top: el.getBoundingClientRect().top } : null; window.setTimeout(() => { still.current = null; }, 0); onChoose(s); };
  useLayoutEffect(() => { const s = still.current; still.current = null; if (!s?.el.isConnected || !box.current) return; const by = s.el.getBoundingClientRect().top - s.top; if (Math.abs(by) >= 1) box.current.scrollTop += by; }, [sel]);
  // A line that comes over the page or goes (“People still see…”) doesn't move what somebody is writing.
  const from = useRef(-1);
  useLayoutEffect(() => { const el = box.current!, top = el.getBoundingClientRect().top; if (from.current >= 0 && top !== from.current && el.scrollTop > 0) el.scrollTop += top - from.current; from.current = top; });
  const choosing = useChoosing(({ s, el }: { s: Sel; el: Element }) => onSel(s, el));
  const went = useRef(to.n); // coming back to the page doesn't go there again
  useEffect(() => {
    if (!to.sel || to.n === went.current) return;
    went.current = to.n;
    const el = box.current?.querySelector<HTMLElement>(to.sel === 'cover' ? '.svc-cover' : to.sel === 'end' ? '.svc-endcard' : 'q' in to.sel ? `[data-card="${to.sel.q}"]` : `[data-section="${to.sel.s}"] .svc-sec`);
    el?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [to]);
  const focus = (id: string) => window.setTimeout(() => { const el = box.current?.querySelector<HTMLElement>(`[data-card="${id}"]`); el?.scrollIntoView({ block: 'nearest' }); el?.querySelector<HTMLTextAreaElement>('.svc-prompt')?.focus({ preventScroll: true }); }, 30);
  const add = (section: string, at: number, q: SurveyQ) => { change(mapSection(survey, section, (s) => ({ ...s, questions: [...s.questions.slice(0, at), q, ...s.questions.slice(at)] }))); onSel({ q: q.id }); focus(q.id); };
  const addSection = (after: number, at?: number) => {
    const s = newSection(), from = survey.sections[after], cut = at === undefined ? from.questions.length : at;
    // Put between two questions, the new section takes the ones after it.
    change({ ...survey, sections: [...survey.sections.slice(0, after), { ...from, questions: from.questions.slice(0, cut) }, { ...s, questions: from.questions.slice(cut) }, ...survey.sections.slice(after + 1)] });
    onSel({ s: s.id });
    window.setTimeout(() => box.current?.querySelector<HTMLTextAreaElement>(`[data-section="${s.id}"] .svc-sec-title`)?.focus(), 30);
  };
  const removeQ = (q: SurveyQ) => { const was = survey, i = all.indexOf(q); change(removeQuestion(survey, q.id)); const near = all[i + 1] ?? all[i - 1]; onSel(near ? { q: near.id } : null); showUndo('Question deleted.', () => { change(putBack(was, latest.current, q.id)); onSel({ q: q.id }); }); };
  const removeS = (s: SurveySection) => { const was = survey; change(removeSection(survey, s.id)); onSel(null); showUndo('Section removed. Its questions are in the section beside it.', () => { change(sectionBack(was, latest.current, s.id)); onSel({ s: s.id }); }); };
  const step = (id: string, way: -1 | 1) => { change(nudge(survey, id, way)); window.setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-card="${id}"]`)?.scrollIntoView({ block: 'nearest' }), 30); };
  const chosen = (id: string) => typeof sel === 'object' && !!sel && (('q' in sel && sel.q === id) || ('s' in sel && sel.s === id));
  const plus = (section: SurveySection, at: number) => (
    <div className="svc-gap" key={'gap' + at}><button type="button" aria-label="Add a question here" data-tip="Add a question here" aria-haspopup="dialog" onClick={() => onAdding({ s: section.id, at })}><UiIcon name="plus" size={16} /></button></div>
  );
  const sheet = (at: 'cover' | 'step' | 'end', children: ReactNode, o: { i?: number; words?: string; quiet?: boolean } = {}) => (
    <Sheet look={worn?.k ?? look} parts={parts} page={{ motif, tone, at, i: o.i ?? 0, n: Math.max(1, pages) }} layout={survey.layout} words={o.words} title={titleSize(title)} quiet={o.quiet} foot={at === 'step' && <Foot i={o.i ?? 0} n={pages} />}>{children}</Sheet>
  );

  const card = (q: SurveyQ, section: SurveySection, i: number) => {
    const n = all.indexOf(q) + 1, on = chosen(q.id);
    const notes = [
      said.no.get(q.id) === 'secret' && 'A survey can’t ask for passwords, codes or bank details. Change this question.',
      said.no.get(q.id) === 'who' && 'This survey is anonymous, so it can’t ask who somebody is. Change this question, or ask with names.',
      said.broken.has(q.id) && 'This question depends on one that comes later. Move it down, or change its rule.',
      !said.broken.has(q.id) && said.lost.has(q.id) && 'Nobody will see this question. Check the rules before it.',
      q.prompt.trim() && !enough(q) && (q.type === 'picture' ? 'Add at least two pictures.' : q.type === 'grid' ? 'Write at least one statement and two answers.' : 'Write at least two choices.'),
    ].filter(Boolean) as string[];
    const says = [q.needed && 'Needs an answer', q.showIf && `Shows when ${condWords(survey, q.showIf)}`].filter(Boolean) as string[];
    const words = (
      <section className="svy-q" data-kind={q.type} data-fit="">
        <h2>{!one && <span className="svy-num">{n}</span>}<Grow className="svc-in svc-prompt" oneLine value={q.prompt} maxLength={MOST.prompt} aria-label={`Question ${n}`} placeholder="Write your question" onKeyDown={(e) => { if (e.key !== 'Enter' || e.nativeEvent.isComposing) return; const first = e.currentTarget.closest('.svy-q')?.querySelector<HTMLTextAreaElement>('.svc-rows textarea'); first?.focus(); first?.setSelectionRange(first.value.length, first.value.length); }} onText={(prompt) => change(mapQuestion(survey, q.id, (x) => ({ ...x, prompt })))} /></h2>
        {(on || q.help) && <div className="svy-help"><Grow className="svc-in svc-help" oneLine value={q.help ?? ''} maxLength={MOST.help} aria-label="A note under the question" placeholder="Add a note, if it helps" onText={(help) => change(mapQuestion(survey, q.id, (x) => ({ ...x, help: help || undefined })))} /></div>}
        <Body q={q} survey={survey} change={change} space={space} />
      </section>
    );
    return (
      <article key={q.id} className="svc-card" data-card={q.id} data-on={on || undefined} data-at={i} aria-label={`Question ${n}`} onClickCapture={(e) => { if (!on) choosing.click({ s: { q: q.id }, el: e.target as Element }); }} onFocusCapture={(e) => { if (!on) choosing.focus({ s: { q: q.id }, el: e.target }); }}>
        <Grip label={`Move question ${n}`} onPointerDown={(e) => gripRow(e, { row: e.currentTarget.closest<HTMLElement>('.svc-card')!, scroll: box.current, onto: () => [...box.current!.querySelectorAll<HTMLElement>('.svc-card, .svc-empty')], drop: (el, after) => change(moveQuestion(survey, q.id, el.closest<HTMLElement>('[data-section]')!.dataset.section!, el.dataset.at === undefined ? 0 : Number(el.dataset.at) + (after ? 1 : 0))) })} onKeyDown={moveKeys((w) => step(q.id, w))} />
        {one ? sheet('step', <div className="svy-step"><div className="svy-body"><div className="svy-part">{words}</div></div></div>, { i: n - 1, words: sizeOf([q]) }) : words}
        {notes.map((t) => <p key={t} className="svc-note" role="status"><UiIcon name="info" size={16} /> {t}</p>)}
        <div className="svc-foot">
          <p className="svc-says">{says.map((t) => <span key={t}>{t}</span>)}</p>
          {on && <div role="group" aria-label={`Question ${n}: actions`}>
            <button type="button" className="svc-act" aria-label="Move up" data-tip="Move up" disabled={n === 1 && section === survey.sections[0]} onClick={() => step(q.id, -1)}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 14.5 12 8.5l6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
            <button type="button" className="svc-act" aria-label="Move down" data-tip="Move down" disabled={n === all.length && section === survey.sections.at(-1)} onClick={() => step(q.id, 1)}><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
            <button type="button" className="svc-act" aria-label="Copy question" data-tip="Copy question" onClick={() => add(section.id, i + 1, copyQuestion(q))}><UiIcon name="copyall" size={18} /></button>
            <button type="button" className="svc-act" aria-label="Delete question" data-tip="Delete question" onClick={() => removeQ(q)}><UiIcon name="trash" size={18} /></button>
            <button type="button" className="svc-act is-settings" onClick={toSettings}>Settings</button>
          </div>}
        </div>
      </article>
    );
  };

  const head = (s: SurveySection, si: number) => (many || !!s.title || !!s.text) && (
    <header className="svc-sec svy-section" data-on={chosen(s.id) || undefined} onClickCapture={(e) => onSel({ s: s.id }, e.target as Element)}>
      <Grow className="svc-in svc-sec-title" oneLine value={s.title} maxLength={200} aria-label={`Section ${si + 1}: title`} placeholder="Name this section" onText={(t) => change(mapSection(survey, s.id, (x) => ({ ...x, title: t })))} />
      {(chosen(s.id) || s.text) && <Grow className="svc-in svc-help" value={s.text} aria-label={`Section ${si + 1}: words under the title`} placeholder="Add a few words, if they help" onText={(t) => change(mapSection(survey, s.id, (x) => ({ ...x, text: t })))} />}
      {s.next?.map((j, k) => <p key={k} className="svc-says"><span>When {condWords(survey, j.when)}, go to {sectionName(survey, j.to)}</span></p>)}
      {said.broken.has(s.id) && <p className="svc-note" role="status"><UiIcon name="info" size={16} /> This section skips back, or depends on a later question. Change its rule.</p>}
      {chosen(s.id) && many && <div className="svc-foot"><div><button type="button" className="svc-act" onClick={() => removeS(s)}>Remove section</button><button type="button" className="svc-act is-settings" onClick={toSettings}>Settings</button></div></div>}
    </header>
  );
  const section = (s: SurveySection, si: number) => {
    const inside = <>
      {!s.questions.length && <p className="svc-empty">No questions here yet. Choose Add a question, or drag one here.</p>}
      {s.questions.map((q, i) => <div key={q.id} className="svc-slot">{i > 0 && plus(s, i)}{card(q, s, i)}</div>)}
    </>;
    return (
      <section key={s.id} data-section={s.id} aria-label={many ? sectionName(survey, s.id) : 'Questions'}>
        {head(s, si)}
        {inside}
        {si < survey.sections.length - 1 && <div className="svc-adds is-in"><button type="button" className="svc-add" aria-haspopup="dialog" onClick={() => onAdding({ s: s.id, at: s.questions.length })}><UiIcon name="plus" size={16} /> Add a question</button></div>}
      </section>
    );
  };
  const last = survey.sections.length - 1, teacher = about.by || 'The person who made it', who = [about.by, about.org].filter(Boolean).join(' · '), mins = minutes(survey), off = (e: React.MouseEvent) => { if (e.target === e.currentTarget) onSel(null); };
  // The pages of a survey asked a section at a time, or all together: its questions stand on them as people get them.
  const stands = (list: SurveySection[], at: number, i: number) => sheet('step', <div className="svy-step"><div className="svy-body" data-fit="">{list.map((s, k) => section(s, at + k))}</div></div>, { quiet: true, i });

  return (
    <div className="svc svq" data-history="" ref={box} style={{ ['--svy' as string]: tone }} onClick={off}>
      <div className="svc-page" data-layout={survey.layout} data-wait={worn && !hold ? undefined : ''} onClick={off}>
        <header className="svc-cover" data-on={sel === 'cover' || undefined} onClickCapture={(e) => onSel('cover', e.target as Element)}>
          {sheet('cover', <div className="svy-cover">
            <div className="svy-front" data-fit="">
              {parts.Cover && <parts.Cover motif={motif} tone={tone} mins={mins} />}
              <span className="svy-logo">{about.logo ? <img src={about.logo} alt={about.org} /> : <><SuiteMark size={24} /><b>ELT Suite</b></>}</span>
              <div><h1>{name ?? title}</h1>{who && <p>{who}</p>}</div>
            </div>
            <div className="svy-open" data-fit="">
              <div className="svy-intro"><Grow className="svc-in" value={survey.intro} aria-label="Introduction" placeholder="Say what the survey is for, if you like" onText={(intro) => change({ ...survey, intro })} /></div>
              <button type="button" className="svy-who svc-who" data-tip="Change who sees the answers" onClick={toSettings}><UiIcon name={anonymous ? 'lock' : 'person'} size={22} /><span>{anonymous ? <><b>Your answers are anonymous.</b> {teacher} can’t see who wrote them.</> : <b>{teacher} can see your name and your answers.</b>}</span></button>
              {asksName && !anonymous && <p className="svc-says"><span>People who open the link write their name first, so you don’t need to ask for it.</span></p>}
              <span className="svy-go" aria-hidden="true">Start</span>
              <p className="svy-long">{all.length === 1 ? '1 question' : canSkip(survey) ? `Up to ${all.length} questions` : `${all.length} questions`} · about {mins === 1 ? '1 minute' : `${mins} minutes`}</p>
            </div>
          </div>)}
        </header>
        {one ? survey.sections.map(section) : survey.layout === 'all' ? stands(survey.sections, 0, 0) : survey.sections.map((s, i) => <div key={s.id} className="svc-stand">{stands([s], i, i)}</div>)}
        <div className="svc-adds">
          <button type="button" className="btn primary" aria-haspopup="dialog" disabled={all.length >= MOST.questions} onClick={() => onAdding({ s: survey.sections[last].id, at: survey.sections[last].questions.length })}><UiIcon name="plus" size={16} /> Add a question</button>
          <button type="button" className="btn" disabled={survey.sections.length >= MOST.sections} onClick={() => addSection(last)}>Add a section</button>
        </div>
        <footer className="svc-endcard" data-on={sel === 'end' || undefined} onClickCapture={(e) => onSel('end', e.target as Element)}>
          {sheet('end', <div className="svy-end" data-fit="">
            <span className="svy-done" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48"><path d="M13 25.2 20.6 32.6 35.5 16.6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
            <h1><Grow className="svc-in" oneLine value={survey.end.title} maxLength={200} aria-label="Last page: title" placeholder="Thank you" onText={(t) => change({ ...survey, end: { ...survey.end, title: t } })} /></h1>
            <div className="svy-intro"><Grow className="svc-in" value={survey.end.text} aria-label="Last page: words" placeholder="Add a few words, if you like" onText={(t) => change({ ...survey, end: { ...survey.end, text: t } })} /></div>
          </div>)}
        </footer>
      </div>
      {adding && <AddQuestion tone={tone} onClose={() => onAdding(null)} onPick={(q) => add(adding.s, adding.at, q)} onSection={survey.sections.length < MOST.sections ? () => addSection(survey.sections.findIndex((s) => s.id === adding.s), adding.at) : undefined} />}
    </div>
  );
}

/** Back, how far, and Next, as they stand under a page. A picture here. */
const Foot = ({ i, n }: { i: number; n: number }) => (
  <div className="svy-nav" aria-hidden="true">
    <span className="svy-back"><svg viewBox="0 0 24 24" width="20" height="20"><path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>Back</span>
    {n > 1 && <span className="svy-way"><i style={{ width: `${((i + 1) / n) * 100}%` }} /><b>{i + 1} of {n}</b></span>}
    <span className="svy-go">{i >= n - 1 ? 'Send' : 'Next'}</span>
  </div>
);
