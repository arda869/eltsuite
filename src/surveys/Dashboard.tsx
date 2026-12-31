import { viewWords } from '../../functions/surveys/languages.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { aboutOf, boardOf, looksFor, themedIn, MOST_BLOCKS, roundName, TALL, WIDE, type Block, type Board, type Filter } from '../../functions/surveys/board.js';
import { choicesOf, isOne, questionsOf, type SurveyForm } from '../../functions/surveys/model.js';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { PhoneFoot, usePhone } from '../components/phone';
import { SaveState } from '../components/SaveState';
import { NSelect } from '../components/Select';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { PCheck, PField, PHint, PSection, PSeg, PSelect } from '../editor/ElementPanel';
import { ask, tell } from '../lib/ask';
import type { SharedDoc } from '../lib/sharedDocs';
import { newId } from '../lib/tasks';
import { useKept } from '../tools/useTool';
import { BlockIn, sayOf } from './Blocks';
import { Grip } from './Canvas';
import { LOOK_NAMES, looksNow, nameOfBlock, starOf } from './charts';
import { surveyColour } from './colour';
import { DashHead, WaitWords } from './DashHead';
import { gripBlock } from './gridGrip';
import { Grow } from './Grow';
import { answeredWords, turnoutLine, useAsked, useTurnout } from './asked';
import { closeWords, desk, openNow, whyNot, type SurveyState } from './store';
import { Translating } from './Translated';
import { useChoosing } from './press';
import { useReading } from './useReading';

// The dashboard a survey has by itself, and the page where its maker changes it: a click chooses a block, its handle moves it,
// its corner makes it larger, and the settings on the right say what it shows. What is compared and filtered is one row
// over the blocks. It keeps itself, in the survey's file; the numbers come from the server.

type Tab = 'block' | 'dash';
const short = (t: string, n = 60) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t);
const Arrow = ({ way }: { way: -1 | 1 }) => <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={way < 0 ? 'M14.5 6 8.5 12l6 6' : 'M9.5 6l6 6-6 6'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
const Cross = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" className="svc-x" aria-label={label} data-tip={label} onClick={onClick}><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 3.5l9 9m0-9-9 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg></button>;

export function Dashboard({ d, title, state, survey, colour, onShare, onSend, onAnswers }: { /** Opens the Send window. */ onSend: () => void; d: SharedDoc; /** Where themes are made. */ onAnswers: () => void; title: string; state: SurveyState | null | undefined; /** As it is written now: what a dashboard is made from before anybody answers. */ survey: SurveyForm; colour?: string; onShare: () => void }) {
  const { value: raw, change: keep, status, save } = useKept<Board>(d.id, 'dash', d.dash, () => ({ v: 0 }) as unknown as Board);
  const { reading, old, wrong, again } = useReading(d.id, state, { compare: raw.compare ?? '', round: raw.round, where: raw.where ?? [], same: raw.same });
  const form = reading?.form ?? survey, themed = themedIn(state, raw.round), board = useMemo(() => boardOf(raw, form, themed), [raw, form, themed.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  // The pane has nothing to say until a block is chosen, so it opens and folds with the choice.
  const side = usePanels('ll.surveyDash', 1100), [held, setHeld] = useState(false), phone = usePhone();
  const panels = side.compact ? side : { ...side, right: held, toggleRight: () => { side.move(); setHeld((v) => !v); }, cls: side.cls.replace(' no-right', '') + (held ? '' : ' no-right') };
  const [on, setOn] = useState(''), [tab, setTab] = useState<Tab>('dash'), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null), ink = surveyColour(colour, survey.look);
  // Changing a block makes the dashboard the maker's own: until then it follows the questions.
  const change = (blocks: Block[]) => { const { auto: _auto, ...b } = board; keep({ ...b, v: 1, blocks }); };
  const set = (more: Partial<Board>) => keep({ ...board, v: 1, ...more });
  const blocks = board.blocks, at = blocks.findIndex((b) => b.id === on), chosen = blocks[at], put = (id: string, more: Partial<Block>) => change(blocks.map((b) => (b.id === id ? ({ ...b, ...more } as Block) : b)));
  const see = (id: string) => window.setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-block="${id}"]`)?.scrollIntoView({ block: 'nearest' }), 40);
  const add = (b: Block) => { change([...blocks.slice(0, at < 0 ? blocks.length : at + 1), b, ...blocks.slice(at < 0 ? blocks.length : at + 1)]); setOn(b.id); setTab('block'); see(b.id); if (b.kind === 'text') window.setTimeout(() => box.current?.querySelector<HTMLTextAreaElement>(`[data-block="${b.id}"] textarea`)?.focus(), 60); };
  const move = (id: string, to: number) => { const i = blocks.findIndex((b) => b.id === id), b = blocks[i]; if (to < 0 || to > blocks.length) return; const rest = blocks.filter((x) => x.id !== id), place = i < to ? to - 1 : to; change([...rest.slice(0, place), b, ...rest.slice(place)]); see(id); };
  const remove = (b: Block) => { const next = blocks[blocks.indexOf(b) + 1]?.id; change(blocks.filter((x) => x.id !== b.id)); setOn(''); showUndo('Block removed. The answers are all still there.', () => back.current(b, next)); };
  // Undo puts the one block back where it was, in the dashboard as it is by then.
  const back = useRef((_b: Block, _next?: string) => {}); back.current = (b, next) => { const i = blocks.findIndex((x) => x.id === next); if (!blocks.some((x) => x.id === b.id)) change([...blocks.slice(0, i < 0 ? blocks.length : i), b, ...(i < 0 ? [] : blocks.slice(i))]); };
  const size = (b: Block, w: number, h: number) => { w = Math.max(1, Math.min(WIDE, w)); h = Math.max(1, Math.min(TALL, h)); if (w !== b.w || h !== b.h) put(b.id, { w, h }); };
  const picked = !!chosen; useEffect(() => { side.move(); setHeld(picked); }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps
  const choosing = useChoosing((id: string) => { setOn(id); setTab('block'); });
  const settings = (t: Tab) => { setTab(t); if (!panels.right) panels.toggleRight(); };

  const chart = (q: string, show: string, w = 2, h = 2): Block => ({ id: newId(), kind: 'chart', q, show, w, h }) as Block;
  const addMenu = (el: HTMLElement) => openMenuAt(el, [
    { label: 'Heading', onClick: () => add({ id: newId(), kind: 'text', text: '', big: true, w: 4, h: 1 }) },
    { label: 'Text', onClick: () => add({ id: newId(), kind: 'text', text: '', w: 2, h: 1 }) }, 'sep',
    { label: 'People who answered', onClick: () => add(chart('count', 'number', 1, 1)) },
    ...(form.score?.on ? [{ label: 'Score', onClick: () => add(chart('score', 'bars')) }] : []),
    ...questionsOf(form).map((q, i) => ({ label: `${i + 1}. ${short(q.prompt)}`, onClick: () => add(chart(q.id, themed.includes(q.id) ? 'themes' : looksFor(q.type)[0], ['grid', 'text', 'short'].includes(q.type) ? 4 : 2, 2)) })),
  ] as MenuItem[]);

  // What can be compared. For an anonymous survey the server says, because each way it is split limits the next.
  const round = state?.rounds.find((r) => r.n === board.round) ?? state?.rounds.at(-1), named = !!state && !state.anonymous, places = Object.values(round?.by ?? {}).filter((n) => n > 0).length, shared = !!state?.board?.link || Object.keys(state?.board?.people ?? {}).length > 0;
  const ones = questionsOf(form).filter((q) => isOne(q)), ways = [...(named ? (places > 1 ? ['from'] : []) : ['from']), ...((reading?.langs.length ?? 0) > 1 ? ['lang'] : []), 'day', ...ones.map((q) => `q:${q.id}`)];
  const [able, setAble] = useState<{ ways: string[]; over: boolean } | null>(null);
  const asked = !!round && !!state?.anonymous && !!round.done, mark = `${round?.n}.${round?.open}.${round?.done}.${round?.splits.join()}`;
  useEffect(() => { if (!asked) return setAble(null); let live = true; void desk<{ ways: string[]; over: boolean }>(d.id, 'splits', { ways, round: round!.n }).then((r) => live && setAble(r), () => {}); return () => void (live = false); }, [asked, mark, reading?.langs.length, d.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const offered = named ? ways : ways.filter((w) => able?.ways.includes(w)), wayName = (w: string) => (w === 'from' ? 'Classes and groups' : w === 'lang' ? 'Languages' : w === 'day' ? 'Days' : short(ones.find((q) => `q:${q.id}` === w)?.prompt ?? 'A question that has gone', 44));
  const { asked: them, did } = useAsked(d.id, title, state, d.owner), { turnout } = useTurnout(d.id, state, { asked: them, did }), last = round && round === state?.rounds.at(-1);
  const several = (state?.rounds.filter((r) => r.count > 0).length ?? 0) > 1;
  const compare = async (by: string) => {
    if (by && by !== 'rounds' && state?.anonymous && round && !round.splits.includes(by)) {
      if (!(await ask(`Compare ${by === 'from' ? 'classes and groups' : by === 'lang' ? 'languages' : `by “${wayName(by)}”`}? Some other comparisons may not be possible after this, so nobody can be picked out from two of them. You can’t undo this.`, { ok: 'Compare them' }))) return;
      setBusy(true);
      try { const r = await desk<{ view: unknown }>(d.id, 'results', { round: round.n, by }); if (!r.view) return void tell('The parts are too small, or too alike, to compare without showing who said what. Choose another comparison.'); } catch (e) { return void tell(whyNot(e, 'We couldn’t compare them. Check your connection and try again.')); } finally { setBusy(false); }
    }
    set({ compare: by, ...(by === 'rounds' ? { round: undefined } : {}) });
  };
  const filterOf = (by: string, more: Partial<Filter>) => set({ where: board.where.map((w) => (w.by === by ? { ...w, ...more } : w)) });
  const names = state?.to.classes ?? {}, froms = Object.entries(round?.by ?? {}).filter(([, n]) => n > 0).map(([k]) => [k, names[k]?.name ?? (k === 'link' ? 'By link' : k === 'people' ? 'Colleagues' : 'A class')]);
  const addFilter = (el: HTMLElement) => openMenuAt(el, ways.filter((w) => !board.where.some((x) => x.by === w)).map((w) => ({ label: wayName(w), onClick: () => set({ where: [...board.where, w === 'day' ? { by: 'day' } : { by: w, keys: [] }] }) })));
  const narrow = (
    <>
      {(state?.rounds.length ?? 0) > 1 && board.compare !== 'rounds' && <NSelect aria-label="Which round" value={String(round?.n)} onChange={(e) => { const n = Number(e.target.value); set({ round: n === state!.rounds.at(-1)!.n ? undefined : n, ...(state!.anonymous && board.compare !== 'rounds' ? { compare: '' } : {}) }); }}>{[...state!.rounds].reverse().map((r) => <option key={r.n} value={String(r.n)}>{roundName(r)}</option>)}</NSelect>}
      <NSelect aria-label="Compare" value={board.compare} disabled={busy || !state?.rounds.length} onChange={(e) => void compare(e.target.value)}><option value="">Everyone together</option>{(several || board.compare === 'rounds') && <option value="rounds">Compare rounds</option>}{[...new Set([...offered, ...(board.compare && board.compare !== 'rounds' ? [board.compare] : [])])].map((w) => <option key={w} value={w}>{w === 'from' ? 'Compare classes and groups' : w === 'lang' ? 'Compare languages' : w === 'day' ? 'Compare days' : `By “${wayName(w)}”`}</option>)}</NSelect>
      {named && board.compare === 'rounds' && several && <label className="el-check dsh-same"><input type="checkbox" checked={!!board.same} onChange={(e) => set({ same: e.target.checked || undefined })} /><span>Only people who answered {state!.rounds.filter((r) => r.count > 0).length > 2 ? 'every round' : 'both'}</span></label>}
      {named && board.where.map((w) => (
        <span key={w.by} className="dsh-chip"><span>{wayName(w.by)}</span>
          {w.by === 'day' ? <><input type="date" aria-label="From" value={w.from ?? ''} onChange={(e) => filterOf('day', { from: e.target.value || undefined })} /><input type="date" aria-label="To" value={w.to ?? ''} onChange={(e) => filterOf('day', { to: e.target.value || undefined })} /></>
            : <NSelect aria-label={`${wayName(w.by)}: show`} value={w.keys?.[0] ?? ''} onChange={(e) => filterOf(w.by, { keys: e.target.value ? [e.target.value] : [] })}><option value="">Everyone</option>{(w.by === 'from' ? froms : w.by === 'lang' ? Object.keys(reading?.spoken ?? {}).map((v) => [v, viewWords(v)]) : ones.filter((q) => `q:${q.id}` === w.by).flatMap(choicesOf).map((t, i) => [String(i), t])).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</NSelect>}
          <Cross label={`Remove the filter: ${wayName(w.by)}`} onClick={() => set({ where: board.where.filter((x) => x !== w) })} /></span>
      ))}
      {named && board.where.length < 6 && !!round?.count && <button type="button" className="btn" aria-haspopup="menu" onClick={(e) => addFilter(e.currentTarget)}><UiIcon name="filter" size={16} /> Filter</button>}
    </>
  );
  const filtered = board.where.some((w) => w.keys?.length || w.from || w.to);
  const paper = async () => { const { dashboardSheet } = await import('./dashPaper'); return dashboardSheet({ title, board, reading: reading!, colour: ink, say: sayOf(reading, board), filtered }); };
  const print = async () => {
    const w = window.open('', '_blank');
    if (!w) return void tell('Your browser blocked the print window. Allow pop-ups for this site, then choose Print again.');
    try { const html = await paper(); (w as unknown as { __autoPrint: boolean }).__autoPrint = true; w.document.write(html); w.document.close(); w.focus(); } catch (e) { console.error(e); w.close(); void tell('We couldn’t print the dashboard. Check your connection and try again.'); }
  };
  const pdf = async () => { const [{ pdfJob }, { worksheetPdf }] = await Promise.all([import('../lib/pdfJob'), import('../lib/pdfMake')]); await pdfJob(`${title}, dashboard`, async () => worksheetPdf(await paper()), () => false); };
  const more: MenuItem[] = [...(phone ? [{ label: 'Share the dashboard…', icon: 'groups', onClick: onShare }] : []), { label: 'Print', icon: 'print', onClick: () => void print(), disabled: !reading }, { label: 'Download as PDF', icon: 'download', onClick: () => void pdf(), disabled: !reading }, ...(board.auto ? [] : [{ label: 'Start again from the questions', icon: 'sync', onClick: () => void ask('Go back to the dashboard the survey makes by itself? Your own blocks and text go. The answers stay.', { ok: 'Start again' }).then((ok) => { if (!ok) return; const was = raw; keep({ ...board, blocks: [], auto: true }); setOn(''); showUndo('The dashboard follows the questions again.', () => keep(was)); }) }])];

  const about = chosen && aboutOf(form, chosen), drawn = blocks.filter((b) => b.kind === 'text' || aboutOf(form, b)), compared = !!reading?.groups.length;
  const pane = !chosen || (phone && tab === 'dash') ? (
    <>{phone && <PSection title="What it shows"><div className="dsh-pane">{narrow}</div></PSection>}
      {!chosen && !phone && <PHint>Choose a block to change what it shows, its size or its name. Drag its handle to move it.</PHint>}
      {state?.anonymous && <PHint>{round && !round.done ? 'The survey is anonymous. When it’s closed, you see the results, and you can compare classes or answers.' : 'The survey is anonymous, so answers are compared one way at a time and never for fewer than five people. If everybody in one class gave the same answer to a question, that question isn’t compared.'}</PHint>}</>
  ) : (
    <>
      <PSection title={chosen.kind === 'text' ? 'Text' : 'Chart'}>
        {chosen.kind === 'text' ? <PSeg label="Looks like" value={chosen.big ? 'big' : 'text'} options={[['big', 'Heading'], ['text', 'Text']] as const} set={(v) => put(chosen.id, { big: v === 'big' || undefined })} />
          : <>
            <PSelect label="What it shows" value={chosen.q} options={[['count', 'People who answered'], ...(form.score?.on ? [['score', 'Score']] : []), ...questionsOf(form).map((q, i) => [q.id, `${i + 1}. ${short(q.prompt, 44)}`])] as [string, string][]} set={(q) => { const type = q === 'count' || q === 'score' ? q : questionsOf(form).find((x) => x.id === q)!.type, can = looksFor(type); put(chosen.id, { q, title: undefined, show: can.includes(chosen.show) ? chosen.show : can[0] }); }} />
            {about && looksNow(about.type, reading).length > 1 && <PSelect label="How it looks" value={looksNow(about.type, reading).includes(chosen.show) ? chosen.show : looksFor(about.type)[0]} options={looksNow(about.type, reading).map((l) => [l, LOOK_NAMES[l]] as const)} set={(show) => put(chosen.id, { show })} />}
            {chosen.show === 'themes' && about && !themed.includes(chosen.q) && <><PHint>These answers have no themes yet. Find them under Answers, then check them.</PHint><button type="button" className="btn" onClick={onAnswers}>Go to Answers</button></>}
            {about && (chosen.show === 'themes' || !['count', 'rank', 'short', 'text'].includes(about.type)) && !['number', 'line', 'whole'].includes(chosen.show) && <PCheck on={chosen.share ?? compared} set={(share) => put(chosen.id, { share })}>Show percentages</PCheck>}
            <PField label="Name" value={chosen.title ?? ''} placeholder={nameOfBlock(form, { ...chosen, title: undefined } as Block)} set={(t) => put(chosen.id, { title: t || undefined })} />
          </>}
      </PSection>
      <PSection title="Size"><PSeg label="Width" value={phone ? (chosen.w > 1 ? '2' : '1') : String(chosen.w)} options={(phone ? [['1', 'Half'], ['2', 'Full']] : [['1', '¼'], ['2', '½'], ['3', '¾'], ['4', 'Full']]) as [string, string][]} set={(w) => put(chosen.id, { w: phone && w === '2' && chosen.w > 1 ? chosen.w : Number(w) })} />
        <PSeg label="Height" value={String(chosen.h)} options={[['1', 'Small'], ['2', 'Medium'], ['3', 'Tall']] as const} set={(h) => put(chosen.id, { h: Number(h) })} /></PSection>
    </>
  );

  const acts = (b: Block, i: number) => (
    <>
      <button type="button" className="svc-act" aria-label="Move earlier" data-tip="Move earlier" disabled={i === 0} onClick={() => move(b.id, i - 1)}><Arrow way={-1} /></button>
      <button type="button" className="svc-act" aria-label="Move later" data-tip="Move later" disabled={i === blocks.length - 1} onClick={() => move(b.id, i + 2)}><Arrow way={1} /></button>
      <button type="button" className="svc-act" aria-label="Copy block" data-tip="Copy block" disabled={blocks.length >= MOST_BLOCKS} onClick={() => add({ ...b, id: newId() })}><UiIcon name="copyall" size={18} /></button>
      <button type="button" className="svc-act" aria-label="Remove block" data-tip="Remove block" onClick={() => remove(b)}><UiIcon name="trash" size={18} /></button>
    </>
  );
  // Over the blocks: how many answered, and who is still to answer.
  const star = starOf(drawn, form, reading), open = openNow(round), asking = !!last && !!turnout, waiting = !!state?.anonymous && !!round && open && !round.done, [arrange, setArrange] = useState(false), toCome = asking ? turnout.of - turnout.done : 0;
  const close = async () => { if (!(await ask(closeWords(title), { ok: 'Close the survey' }))) return; setBusy(true); try { await desk(d.id, 'stop'); } catch (e) { void tell(whyNot(e, 'We couldn’t close the survey. Check your connection and try again.')); } setBusy(false); };
  const band = <DashHead title={title} survey={survey} tone={ink} end={!!round && !open} part={asking && turnout.of ? turnout.done / turnout.of : undefined}
    when={!round ? 'Not sent yet' : [open ? 'Open' : 'Closed', (state?.rounds.length ?? 0) > 1 ? `round ${round.n}` : '', state?.anonymous ? 'anonymous' : ''].filter(Boolean).join(' · ')}
    {...(round && !round.hidden && filtered && reading?.all ? { n: reading.n, of: `of ${round.count} people who answered` } : round && !round.hidden && !waiting ? { n: asking ? turnout.n : round.count, of: answeredWords(asking ? turnout.n : round.count, asking ? turnout : null) } : {})}
    below={waiting ? <WaitWords least={reading?.least} /> : asking && !!round?.count && toCome > 0 ? <>{turnout.more > 0 && <span>{turnoutLine(turnout)}.</span>}<button type="button" onClick={onAnswers}>{toCome === 1 ? 'One person hasn’t answered yet' : `${toCome} haven’t answered yet`}</button></> : asking && !!round?.count ? <span>Everyone you asked has answered.</span> : !!round?.count && !state?.anonymous ? /* The place of the line, while it is being counted. */ <span>&nbsp;</span> : undefined}
    acts={waiting ? <><button type="button" className="btn" onClick={onSend}>Ask more people</button><button type="button" className="btn" disabled={busy} onClick={() => void close()}>Close the survey</button></> : phone ? undefined : <><button type="button" className="btn" onClick={onShare}><UiIcon name="groups" size={16} /> Share the dashboard</button><button type="button" className="btn" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, more)}>Print and more</button></>} />;
  return (
    <Translating id={d.id} state={state} reading={reading}><SidePaneLayout panels={panels} label="Dashboard settings" sheet="58dvh" tabs={phone ? (tab === 'dash' || !chosen ? [['dash', 'Compare']] : [['block', 'Block']]) : chosen ? [['block', 'Block']] : [['dash', 'Dashboard']]} tab={chosen && (!phone || tab === 'block') ? 'block' : 'dash'} onTab={setTab} pane={<div className="el-panel svs">{pane}</div>}>
      <SaveState className="svc-unsaved" status={status}>We couldn’t save your changes. Your work is still here.<button type="button" className="btn small-btn" onClick={() => void save()}>Try again</button></SaveState>
      <div className="dsh" ref={box} onClick={(e) => { if (e.target === e.currentTarget) setOn(''); }}><div className="dsh-page" onClick={(e) => { if (e.target === e.currentTarget) setOn(''); }}>
        {band}
        {waiting && <div className="dsh-after"><button type="button" className="btn" aria-expanded={arrange} onClick={() => setArrange(!arrange)}>{arrange ? 'Hide the charts to come' : 'Arrange the charts to come'}</button>{!phone && <><button type="button" className="btn" onClick={onShare}><UiIcon name="groups" size={16} /> Share the dashboard</button><button type="button" className="btn" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, more)}>Print and more</button></>}</div>}
        {!phone && (!waiting || arrange) && <div className="dsh-bar" role="group" aria-label="What the dashboard shows">{narrow}<span className="dsh-gap" />
          <button type="button" className="btn" aria-haspopup="menu" disabled={blocks.length >= MOST_BLOCKS} onClick={(e) => addMenu(e.currentTarget)}><UiIcon name="plus" size={16} /> Add a block</button></div>}
        <div role="status">{wrong ? <p className="dsh-wrong"><span>{wrong}</span><button type="button" className="btn small-btn" onClick={again}>Try again</button></p> : state !== undefined && !state?.rounds.length ? <p className="dsh-say">Nobody has been asked yet. The charts fill as people answer. <button type="button" className="s2-link" onClick={onSend}>Send the survey</button></p> : [...(shared && (state?.rounds.length ?? 0) > 1 && state!.board!.round ? [`The dashboard you shared shows round ${state!.board!.round}. You can change that in Share the dashboard.`] : []), ...(waiting ? [] : sayOf(reading, board))].map((t) => <p key={t} className="dsh-say">{t}</p>)}</div>
        {(!waiting || arrange) && <div className="dsh-grid" aria-busy={old || undefined} style={{ ['--svd-own' as string]: ink }}>
          {drawn.map((b) => { const i = blocks.indexOf(b), mine = b.id === on, name = b.kind === 'text' ? b.text.trim() || 'Text' : nameOfBlock(form, b); return (
            <section key={b.id} data-block={b.id} data-on={mine || undefined} className="dsh-block is-made" data-kind={b.kind} data-is={aboutOf(form, b)?.type} data-star={b.id === star || undefined} data-w={b.w} aria-label={short(name)} style={{ ['--w' as string]: b.w, ['--h' as string]: b.h }}
              onClickCapture={(e) => { if (!mine && !(e.target as Element).closest('.svd-by')) choosing.click(b.id); }} onFocusCapture={(e) => { if (!mine && !(e.target as Element).closest('.svd-by')) choosing.focus(b.id); }}
              onPointerDown={(e) => { if (e.pointerType !== 'mouse' && !(e.target as HTMLElement).closest('button, textarea, input, .svd-scroll')) gripBlock(e, { block: e.currentTarget, scroll: box.current, hold: true, onHeld: () => setOn(b.id), drop: (el, after) => move(b.id, blocks.findIndex((x) => x.id === el.dataset.block) + (after ? 1 : 0)) }); }}>
              <Grip label={`Move ${short(name)}`} onPointerDown={(e) => { e.stopPropagation(); gripBlock(e, { block: e.currentTarget.closest<HTMLElement>('.dsh-block')!, scroll: box.current, drop: (el, after) => move(b.id, blocks.findIndex((x) => x.id === el.dataset.block) + (after ? 1 : 0)) }); }} onKeyDown={(e) => { const way = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : 0; if (way) { e.preventDefault(); move(b.id, way < 0 ? i - 1 : i + 2); } }} />
              {b.kind === 'text' ? <Grow className={b.big ? 'dsh-big' : 'dsh-text'} aria-label={b.big ? 'Heading' : 'Text'} placeholder={b.big ? 'Write a heading' : 'Write what the numbers mean'} value={b.text} maxLength={4000} onText={(text) => put(b.id, { text })} />
                : reading || state === undefined || state?.rounds.length ? <BlockIn fine b={b} reading={reading} colour={ink} /> : <><header className="dsh-head"><h3>{name}</h3></header><p className="svd-hush svd">No answers yet.</p></>}
              {mine && !phone && <div className="dsh-acts" role="group" aria-label={`${short(name)}: actions`}>{acts(b, i)}</div>}
              {mine && <button type="button" className="dsh-size" aria-label={`Size of ${short(name)}`} data-tip="Drag to change the size, or use the arrow keys"
                onKeyDown={(e) => { const w = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, h = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0; if (w || h) { e.preventDefault(); size(b, b.w + w, b.h + h); } }}
                onPointerDown={(e) => { if (e.button !== 0) return; const el = e.currentTarget.closest<HTMLElement>('.dsh-block')!, r = el.getBoundingClientRect(), grid = el.parentElement!, col = (grid.clientWidth + 16) / WIDE, to = { w: b.w, h: b.h }, btn = e.currentTarget; btn.setPointerCapture(e.pointerId); const go = (m: PointerEvent) => { to.w = Math.max(1, Math.min(WIDE, Math.round((m.clientX - r.left + 16) / col))); to.h = Math.max(1, Math.min(TALL, Math.round((m.clientY - r.top + 16) / 112))); el.style.setProperty('--w', String(to.w)); el.style.setProperty('--h', String(to.h)); }; const end = (ok: boolean) => () => { btn.removeEventListener('pointermove', go); btn.removeEventListener('pointerup', done); btn.removeEventListener('pointercancel', lost); el.style.setProperty('--w', String(ok ? to.w : b.w)); el.style.setProperty('--h', String(ok ? to.h : b.h)); if (ok) size(b, to.w, to.h); }, done = end(true), lost = end(false); btn.addEventListener('pointermove', go); btn.addEventListener('pointerup', done); btn.addEventListener('pointercancel', lost); }}>
                <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M14 4v6a4 4 0 0 1-4 4H4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" /></svg></button>}
            </section>
          ); })}
        </div>}
        {(!waiting || arrange) && !drawn.length && <p className="dsh-none">Nothing on the dashboard yet. Choose Add a block to put a chart or some text here.</p>}
      </div></div>
    </SidePaneLayout>
      {phone && <PhoneFoot label="Dashboard">{chosen ? <>{acts(chosen, at)}<button type="button" className="btn" onClick={() => settings('block')}>Settings</button></> : <>
        <button type="button" className="btn" aria-haspopup="menu" onClick={(e) => addMenu(e.currentTarget)}><UiIcon name="plus" size={20} /> Add a block</button>
        <button type="button" className="btn" onClick={() => { setOn(''); settings('dash'); }}><UiIcon name="filter" size={20} /> Compare</button>
        <button type="button" className="btn" aria-label="Print and more" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, more)}><UiIcon name="more" size={20} /></button>
      </>}</PhoneFoot>}</Translating>
  );
}
