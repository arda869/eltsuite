import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import '../communicative/activities.css';
import '../communicative/pieces.css';
import '../styles.css';
import '../friday-ui.css';
import '../cohesion.css';
import '../visual-system.css';
import '../ui-polish.css';
import '../controls.css';
import '../windows.css';
import '../frame.css';
import '../components/page-frame.css';
import '../identity.css';
import '../dark.css';
import '../lessons/youngLesson.css';
import '../lessons/examLesson.css';
import '../lessons/themeLayers.css';
import '../lessons/density.css';
import './player.css';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { equationCss } from '../collab/math/equationCss';
import { ActivityHalfContext } from '../communicative/wayContext';
import { AppLogo } from '../components/AppGrid';
import { Chevron } from '../components/Chevron';
import { IdentityMark, RefsContext, VersionName } from '../components/Identity';
import { TimerChip, TimerMenu } from '../components/LiveExtras';
import { PaneResizer, usePaneWidths } from '../components/PaneResizer';
import { PanelToggle, usePanels } from '../components/PanelToggles';
import { questionCount, TaskRenderer } from '../components/TaskRenderer';
import { TooltipLayer } from '../components/Tooltip';
import { IconBtn } from '../components/UiIcon';
import { Window } from '../components/Window';
import { InstrView } from '../editor/InstrView';
import { ExamPartLine } from '../lessons/examStyle';
import { YoungBanner, YoungInstr } from '../lessons/young';
import { wearAppColour } from '../lib/appTint';
import { anchorOf, refTargets, versionLetter } from '../lib/identity';
import { hasHalves } from '../lib/interaction';
import { miniLookOf, strongAccent } from '../lib/lessonStyle';
import { revealedSubset, type LiveState } from '../lib/live';
import type { SharedPick } from '../lib/picks';
import { questionIds, splitKey, type Response, type Responses } from '../lib/questions';
import { speakAs, tr } from '../lib/terms';
import { theme } from '../lib/themes';
import { MiniStyle } from '../minigames/together';
import { knowClassKind } from '../training/Training';
import { OfflineAnswers } from './answers';
import { openLesson } from './opening';
import { ASSET, type OfflinePackage, type OfflineTask } from './package';

// The lesson in a downloaded file: the same bar, task list, task and answers as when the teacher teaches live,
// from the same parts. Only what works without the internet is here.

declare global { interface Window { __eltGames?: Record<string, string> } }

const isVersion = (t: OfflineTask) => !!t.family && t.family !== t.id;
/** What learners have opened or played in one task, and the answers shown. */
type Shown = { n: number; singles: string[]; picks: Record<string, SharedPick>; played: Responses };
const NOTHING: Shown = { n: 0, singles: [], picks: {}, played: {} };

const remember = (id: string) => { try { localStorage.setItem('elt.offline.noted.' + id, '1'); } catch { /* a file may not be allowed to keep anything */ } };
const remembered = (id: string) => { try { return localStorage.getItem('elt.offline.noted.' + id) === '1'; } catch { return false; } };

function Player({ data }: { data: OfflinePackage }) {
  const { tasks, lessonStyle: style } = data, young = style === 'young', exam = style === 'exam';
  const steps = useMemo(() => tasks.filter((t) => t.kind !== 'section'), [tasks]);
  const main = useMemo(() => steps.filter((t) => !isVersion(t)), [steps]);
  const familyOf = useCallback((t: OfflineTask) => (t.family ? steps.filter((x) => x.id === t.family || x.family === t.family) : [t, ...steps.filter((x) => x.family === t.id)]).filter((x, i, all) => all.indexOf(x) === i), [steps]);
  const [selected, setSelected] = useState(() => steps[0]?.id ?? '');
  const [letter, setLetter] = useState('A');
  const [shown, setShown] = useState<Record<string, Shown>>({});
  const [timer, setTimer] = useState<LiveState['timer']>();
  const [timerOpen, setTimerOpen] = useState(false);
  const [about, setAbout] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [full, setFull] = useState(false);
  const panels = usePanels('elt.offline.panes'), panes = usePaneWidths();

  const task = useMemo(() => { const t = steps.find((x) => x.id === selected); return t && (withFiles(t) as OfflineTask); }, [steps, selected]), at = steps.findIndex((t) => t.id === selected);
  const family = steps[at] ? familyOf(steps[at]) : [], first = family.find((t) => !isVersion(t)) ?? steps[at];
  const number = first ? main.indexOf(first) + 1 : 0;
  // Spot the difference and the like: one task that holds learner A's and learner B's halves.
  const halves = (t: OfflineTask) => familyOf(t).length === 1 && hasHalves(t.content), half = letter === 'B' ? 'B' : 'A';
  const { content, key } = useMemo(() => splitKey(task?.content ?? { type: 'doc' }, true), [task]);
  // Only what has an answer to show: writing and reflection don’t (revealedSubset).
  const questions = useMemo(() => questionIds(content).filter(({ id }) => key[id] && !key[id].ungraded && key[id].kind !== 'writing'), [content, key]), count = questions.length;
  const now = shown[selected] ?? NOTHING;
  const change = (part: Partial<Shown> | ((s: Shown) => Partial<Shown>)) => setShown((all) => { const s = all[selected] ?? NOTHING; return { ...all, [selected]: { ...s, ...(typeof part === 'function' ? part(s) : part) } }; });

  const select = useCallback((id: string, follow = false) => {
    const to = steps.find((t) => t.id === id);
    if (!to) return;
    // Going on to the next task keeps to the version on screen, as in the lesson.
    const same = follow && !isVersion(to) && letter !== 'A' ? familyOf(to).find((t) => versionLetter(t.variant) === letter) : undefined;
    if (!follow && familyOf(to).length > 1) setLetter(versionLetter(to.variant) || 'A');
    setSelected((same ?? to).id);
    setListOpen(false);
  }, [steps, letter, familyOf]);
  const go = (by: 1 | -1) => {
    if (letter === 'A' || !first) return void (steps[at + by] && select(steps[at + by].id, true));
    const next = main[main.indexOf(first) + by];
    if (next) select(next.id, true);
  };
  const canGo = (by: 1 | -1) => (letter === 'A' || !first ? !!steps[at + by] : !!main[main.indexOf(first) + by]);

  const all = now.n < 0 || now.n >= count;
  const showNext = () => change((s) => ({ n: Math.min(count, s.n + 1) }));
  const showAll = () => change({ n: -1 });
  const hide = () => change({ n: 0, singles: [] });
  const showOne = (e: MouseEvent) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-qid]')?.dataset.qid;
    if (id) change((s) => ({ singles: s.singles.includes(id) ? s.singles.filter((x) => x !== id) : [...s.singles, id] }));
  };

  const startTimer = (secs: number) => { setTimer({ endsAt: Date.now() + secs * 1000, startedAt: Date.now() } as LiveState['timer']); setTimerOpen(false); };
  const countUp = () => { setTimer({ endsAt: 0, up: true, startedAt: Date.now() } as LiveState['timer']); setTimerOpen(false); };
  const addMinute = () => setTimer((t) => (t && !t.up ? { ...t, endsAt: Math.max(t.endsAt, Date.now()) + 60000 } : t));
  const stopTimer = () => { setTimer(undefined); setTimerOpen(false); };
  const timerOn = !!timer && (!!timer.up || timer.endsAt > Date.now());

  const fullScreen = (on: boolean) => {
    setFull(on);
    if (on) void document.documentElement.requestFullscreen?.().catch(() => undefined);
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  };
  useEffect(() => {
    const left = () => { if (!document.fullscreenElement) setFull(false); };
    document.addEventListener('fullscreenchange', left);
    return () => document.removeEventListener('fullscreenchange', left);
  }, []);
  useEffect(() => {
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') return void (timerOpen ? setTimerOpen(false) : listOpen ? setListOpen(false) : full && fullScreen(false));
      const t = e.target as Element | null;
      if (about || t?.closest?.('input, textarea, select, [contenteditable="true"], [role="slider"], [role="dialog"], .mini, video')) return;
      const does: Record<string, (() => void) | undefined> = {
        ArrowRight: () => go(1), ArrowLeft: () => go(-1),
        r: count ? () => (all ? hide() : showNext()) : undefined, R: count ? () => (now.n < 0 ? hide() : showAll()) : undefined, h: hide, H: hide,
        f: () => fullScreen(!full), F: () => fullScreen(!full), t: () => (timerOn ? stopTimer() : setTimerOpen((o) => !o)),
      };
      const act = does[e.key] ?? (e.key === 'T' ? does.t : undefined);
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  // The timer's own menu closes when anything else is pressed.
  useEffect(() => {
    if (!timerOpen) return;
    const outside = (e: PointerEvent) => { if (!(e.target as Element).closest('.offline-timer')) setTimerOpen(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [timerOpen]);

  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { body.current?.scrollTo(0, 0); }, [selected]);
  useLayoutEffect(() => wearAppColour(data.className ? '#c8764a' : '#a8553c'), [data.className]);
  useEffect(() => {
    const r = data.reading ?? {}, h = document.documentElement;
    h.classList.toggle('rd-clear', r.font === 'clear'); h.classList.toggle('rd-contrast', !!r.contrast); h.classList.toggle('rd-focus', !!r.focus);
    h.style.setProperty('--rd-letter', ['0', '0.04em', '0.09em'][r.letter || 0] || '0'); h.style.setProperty('--rd-line', ['1', '1.25', '1.5'][r.line || 0] || '1');
  }, [data.reading]);

  const refs = useMemo(() => {
    const letters = [...new Set(steps.filter((t) => familyOf(t).length > 1).map((t) => versionLetter(t.variant) || (isVersion(t) ? '' : 'A')).filter(Boolean))].sort();
    return { targets: refTargets(tasks), versions: letters, here: first ? anchorOf(first) : undefined };
  }, [steps, tasks, first, familyOf]);
  const together = useMemo(() => ({ responses: now.played, write: (id: string, value: Response) => change((s) => ({ played: { ...s.played, [id]: value } })) }), [now.played, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = (id: string) => select(id), missing = (id: string) => (steps.some((t) => t.id === id) ? 'open' as const : 'missing' as const);
  const colours = theme(data.themeColor), kicker = [data.className, data.level].filter(Boolean).join(' · ');
  const classId = data.training ? 'offline:lesson' : undefined;
  const label = (t: OfflineTask) => { const l = versionLetter(t.variant) || (t.variant ? '' : 'A'); return l ? <VersionName word={/^learner/i.test(t.variant ?? '') ? 'Learner' : 'Version'} v={l} /> : <>{t.variant}</>; };
  const instruction = task && <InstrView doc={task.instrDoc} text={task.instructions} onOpenTask={open} taskState={missing} />;
  const answersNow = now.n === 0 ? 'answers hidden' : all ? 'all shown' : `${now.n} of ${count} shown`;

  return (
    <div className={'shell wide classes-shell offline-shell' + (full ? ' is-full' : '')} style={{ '--accent': colours.accent, '--accent-text': colours.text, '--accent-strong': strongAccent(colours.accent) } as CSSProperties}>
      <header className="topbar suite-topbar is-file">
        <div className="suite-mark" style={{ '--app': data.className ? '#c8764a' : '#a8553c' } as CSSProperties}>
          <span className="suite-icon" aria-hidden="true"><AppLogo k={data.className ? 'classes' : 'lessons'} size={28} /></span>
          <span className="suite-names">
            <span className="suite-path"><span className="suite-k">{kicker || 'ELT Suite'}</span></span>
            <b className="suite-title" title={data.title}>{data.title}</b>
          </span>
        </div>
        <div className="right offline-acts">
          <span className="offline-timer">
            <IconBtn icon="timer" label={timerOn ? 'Timer (T) · on' : 'Timer (T)'} active={timerOn || timerOpen} aria-expanded={timerOpen} onClick={() => setTimerOpen((o) => !o)} />
            {timerOpen && <TimerMenu running={timerOn} up={!!timer?.up} onStart={startTimer} onCountUp={countUp} onAdd={addMinute} onStop={stopTimer} />}
          </span>
          <IconBtn icon="fullscreen" label="Full screen (F)" onClick={() => fullScreen(true)} />
          <button type="button" className="btn offline-about-btn" aria-haspopup="dialog" aria-label="About this lesson" onClick={() => setAbout(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.6" /><path d="M12 11v5M12 7.8v.1" /></svg>
            <span className="offline-about-long">About this lesson</span>
          </button>
        </div>
      </header>

      <div className={'lesson-layout learner offline-layout' + panels.cls} style={panes.style}>
        <button type="button" className="mobile-task-toggle" aria-expanded={listOpen} aria-controls="offline-tasks" onClick={() => setListOpen((o) => !o)}>
          <span><strong>Tasks</strong><span>{first ? `${number}. ${first.title || 'Untitled task'}` : 'Choose a task'}</span></span>
          <Chevron open={listOpen} />
        </button>
        <nav id="offline-tasks" className={'task-list' + (listOpen ? ' mobile-open' : '')} aria-label="Tasks">
          {tasks.map((t) => t.kind === 'section' ? <span key={t.id} className="section-label">{t.title}</span> : (
            <div key={t.id} className="offline-rows">
              <div className={'task-row' + (isVersion(t) ? ' variant-row' : '') + (t.id === selected ? ' on' : '')}>
                <button type="button" className="task-pick" aria-current={t.id === selected ? 'step' : undefined} onClick={() => select(t.id)}>
                  {isVersion(t) ? <><span className="n variant-n" aria-hidden="true">↳</span><span className="variant-label">{label(t)}</span></> : <><span className="n">{main.indexOf(t) + 1}</span><span>{t.title || 'Untitled task'}</span></>}
                </button>
              </div>
              {halves(t) && (['A', 'B'] as const).map((l) => (
                <div key={l} className={'task-row variant-row half-row' + (t.id === selected && half === l ? ' on' : '')}>
                  <button type="button" className="task-pick" aria-pressed={t.id === selected && half === l} onClick={() => { setLetter(l); if (t.id !== selected) setSelected(t.id); setListOpen(false); }}>
                    <span className="n variant-n" aria-hidden="true">↳</span><span className="variant-label"><VersionName word="Learner" v={l} /></span>
                  </button>
                </div>
              ))}
            </div>
          ))}
        </nav>
        {panels.left && <PaneResizer side="left" width={panes.widths.left} onWidth={(px) => panes.set('left', px)} onReset={() => panes.reset('left')} />}
        <div className="center-col">
          <div className="panel-toggles"><PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the task list" /></div>
          <main className="task-frame" data-lesson-style={style} data-density={data.density} data-activity-number={number || undefined} style={{ '--ts': data.textScale || 1 } as CSSProperties}>
            {task ? (
              <div className="frame-inner" key={task.id}>
                <div className="frame-head">
                  {first?.identity && <div className="aid-row"><IdentityMark identity={first.identity} /></div>}
                  {family.length > 1 && <span className="ver-badge">{label(task)}</span>}
                  {young && number === 1 && <YoungBanner kicker={kicker} title={data.title} art={<span className="cover" aria-hidden="true" dangerouslySetInnerHTML={{ __html: data.cover }} />} />}
                  {exam && <ExamPartLine n={number} count={questionCount(content)} />}
                  <h1 className="task-title">{young && <span className="yl-activity-number" aria-hidden="true">{number}</span>}{task.title}</h1>
                  {young && (task.instrDoc || task.instructions) ? <YoungInstr content={content} icon={task.ylIcon} instructions={task.instructions}>{instruction}</YoungInstr> : instruction}
                </div>
                <TimerChip timer={timer} onStop={stopTimer} onAdd={timer?.up ? undefined : addMinute} />
                <div ref={body} tabIndex={0} className="frame-body teach-view" onClick={showOne}>
                  <LocalActivityMode.Provider value={true}><ActivityHalfContext.Provider value={halves(steps[at]) ? half : undefined}><MiniStyle.Provider value={miniLookOf(data)}><OfflineAnswers.Provider value={together}><RefsContext.Provider value={refs}>
                    <TaskRenderer
                      content={content} responses={{}} disabled teacher classId={classId} layout={task.layout ?? 'single'} colScroll={task.colScroll ?? 'separate'}
                      revealed={revealedSubset(key, questions, now.n, now.singles)} onOpenTask={open} taskState={missing}
                      shared={now.picks} pickTogether
                      onSharedDraw={(id, next, seq) => change((s) => ({ picks: { ...s.picks, [id]: { taskId: task.id, pickId: id, h: next.h, b: next.b, seq, by: '' } } }))}
                      onSharedReset={(id) => change((s) => ({ picks: { ...s.picks, [id]: { taskId: task.id, pickId: id, h: [], b: [], seq: (s.picks[id]?.seq ?? 0) + 1, by: '' } } }))}
                    />
                  </RefsContext.Provider></OfflineAnswers.Provider></MiniStyle.Provider></ActivityHalfContext.Provider></LocalActivityMode.Provider>
                </div>
                <div className="frame-foot">
                  <span className="hint">{count > 0 ? 'Teaching · click a question to show its answer to the class' : ''}</span>
                  <span className="foot-acts">
                    {count > 0 && (
                      <span className="reveal-ctl foot-reveal" role="group" aria-label="Answers">
                        <IconBtn icon="revealOne" label={`Show the next answer (R) · ${answersNow}`} disabled={all} onClick={showNext} />
                        <IconBtn icon="revealAll" label="Show all answers (Shift + R)" disabled={now.n < 0} onClick={showAll} />
                        <IconBtn icon="hideAnswers" label="Hide the answers again (H)" disabled={now.n === 0 && !now.singles.length} onClick={hide} />
                      </span>
                    )}
                    {full && <IconBtn icon="fullscreenOff" label="Leave full screen (F)" onClick={() => fullScreen(false)} />}
                    <IconBtn icon="prev" label="Previous task" data-tip="Previous task (←)" className="nav-arrow" disabled={!canGo(-1)} onClick={() => go(-1)} />
                    <IconBtn icon="next" label="Next task" data-tip="Next task (→)" className="nav-arrow" disabled={!canGo(1)} onClick={() => go(1)} />
                  </span>
                </div>
              </div>
            ) : <div className="empty offline-empty"><h2>No tasks in this lesson</h2><p>Add tasks to it in ELT Suite, then download it again.</p></div>}
          </main>
        </div>
      </div>

      <WhoseWork data={data} />
      {about && <About data={data} onClose={() => setAbout(false)} />}
      <TooltipLayer />
    </div>
  );
}

/** After the opening: whose work this is, in the words of the printed worksheet. It waits at the side and blocks nothing. */
function WhoseWork({ data }: { data: OfflinePackage }) {
  const [state, setState] = useState<'open' | 'going' | 'gone'>(() => (remembered(data.id) ? 'gone' : 'open'));
  if (state === 'gone') return null;
  const close = () => { remember(data.id); setState('going'); window.setTimeout(() => setState('gone'), 220); };
  return (
    <section className={'offline-credit' + (state === 'going' ? ' is-going' : '')} aria-label="Whose work this is">
      <span className="cover offline-credit-art" aria-hidden="true" dangerouslySetInnerHTML={{ __html: data.cover }} />
      <div className="offline-credit-words"><strong>{data.credit.by}</strong><p>{data.credit.note}</p></div>
      <button type="button" className="btn primary small-btn" onClick={close}>Got it</button>
    </section>
  );
}

function About({ data, onClose }: { data: OfflinePackage; onClose: () => void }) {
  // In the lesson's own order, each task once.
  const byTask = [...data.gaps.reduce((m, g) => m.set(g.task, [...(m.get(g.task) ?? []), g]), new Map<string, OfflinePackage['gaps']>())];
  return (
    <Window title="About this lesson" onClose={onClose} size="sm" className="offline-about" note={`Downloaded on ${data.made}`} actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
      <section><h3>Whose work it is</h3><p><strong>{data.credit.by}</strong></p><p>{data.credit.note}</p></section>
      <section><h3>This copy</h3><p>{tr('It opens without the internet, and it doesn’t change when the lesson does. The answers are in the file, so share it with teachers, not learners. Your notes stay in ELT Suite.')}</p></section>
      {byTask.length > 0 && <section><h3>What needs the internet</h3><dl>{byTask.map(([task, list]) => <div key={task}><dt>{task}</dt>{list.map((g, i) => <dd key={i}><b>{g.what}</b> {tr(g.say)}</dd>)}</div>)}</dl></section>}
    </Window>
  );
}

// Pictures and recordings stand in the file on their own; each is put back where the lesson uses it as its task
// opens, so a long file opens as fast as a short one. A recording becomes a file of the browser's own, so it can
// start anywhere in it at once.
const files = new Map<string, string>();
function fileAt(name: string): string {
  if (!files.has(name)) {
    const url = document.getElementById(name)?.textContent ?? '', [, type, text] = /^data:((?:audio|video)\/[^;,]+)[^,]*;base64,(.*)$/s.exec(url) ?? [];
    if (!type) files.set(name, url);
    else {
      const raw = atob(text), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      files.set(name, URL.createObjectURL(new Blob([bytes], { type })));
    }
  }
  return files.get(name)!;
}
const withFiles = (v: unknown): unknown =>
  typeof v === 'string' ? (v.startsWith(ASSET) ? fileAt(v) : v) : Array.isArray(v) ? v.map(withFiles) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, withFiles(x)])) : v;

// The letters of equations are in the file already, so their styles don’t ask for them again.
const eq = document.createElement('style');
eq.id = 'eq-css';
eq.textContent = equationCss().replace(/@font-face\s*\{[^}]*\}/, '');
document.head.append(eq);

const data = JSON.parse(document.getElementById('offline-data')!.textContent!) as OfflinePackage;
window.__eltGames = data.games;
if (data.terms) speakAs(data.terms);
if (data.training) knowClassKind('offline:lesson', 'training');
createRoot(document.getElementById('root')!).render(<MemoryRouter><Player data={data} /></MemoryRouter>);
openLesson();
