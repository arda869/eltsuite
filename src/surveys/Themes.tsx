import { languageName } from '../../functions/surveys/languages.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { themesAllowed } from '../../functions/surveys/model.js';
import { AiLive } from '../ai/live/AiLive';
import { liveCallable, useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { AiButton } from '../components/AiMark';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { useMyOrg } from '../lib/admin';
import { ask } from '../lib/ask';
import { saidOr } from '../lib/saidOr';
import { newId } from '../lib/tasks';
import { desk, whyNot, type Round, type SurveyState } from './store';
import './themes.css';

// The themes of one question's written answers. AI may suggest them (functions/surveys/themes.js); the teacher checks them here:
// changes a name, moves an answer, joins two, takes one away. Only what they save shows anywhere else.

type Said = { k: string; t: string; n: number };
type Kept = { themes: { id: string; name: string }[]; of: Record<string, string>; read?: number; all?: number };
type Got = { /** The language AI put the answers into, where they weren’t in it. */ to?: string; round: number; q: string; anonymous: boolean; draft: Kept | null; checked: Kept | null; answers: Said[] };
const find = liveCallable<{ id: string; round: number; q: string }, { found: number }>('surveyThemes', { timeout: 180000 });
const LOST = 'We couldn’t get the answers. Check your connection and try again.', FEW = 5, MOST = 12;
const answers = (n: number) => (n === 1 ? '1 answer' : `${n} answers`);
const useSorts = (round: Round) => { const org = useMyOrg(); return { ai: themesAllowed(org) && round.ai === true, why: !themesAllowed(org) ? 'Your organisation hasn’t turned on AI for survey answers.' : 'People weren’t told that AI may read their answers in this round.' }; };

/** Under a written question's name: what can be done about its themes. */
export function ThemesBar({ id, state, round, q, prompt, n, rest, showing, show }: { id: string; state: SurveyState; round: Round; q: string; prompt: string; n: number; /** Answers in no theme. */ rest: number; showing: boolean; show: (on: boolean) => void }) {
  const at = state.themed?.[round.n]?.[q], [open, setOpen] = useState<'' | 'find' | 'check'>(''), { ai } = useSorts(round);
  if (n < FEW) return null;
  return (
    <div className="thm-bar">
      {at === 'checked' && <div className="seg" role="group" aria-label={`${prompt}: how the answers show`}><button type="button" className={showing ? 'on' : ''} aria-pressed={showing} onClick={() => show(true)}>Themes</button><button type="button" className={showing ? '' : 'on'} aria-pressed={!showing} onClick={() => show(false)}>All answers</button></div>}
      {at ? <button type="button" className={`btn${at === 'draft' ? ' primary' : ''}`} onClick={() => setOpen('check')}>{at === 'draft' ? 'Check the themes' : 'Change the themes'}</button>
        : <>{ai && <AiButton className="btn" credits={1} uses="surveyThemes" onClick={() => setOpen('find')}>Find themes with AI</AiButton>}<button type="button" className="btn" onClick={() => setOpen('check')}>{ai ? 'Sort them yourself' : 'Sort into themes'}</button></>}
      {at === 'draft' && <p>AI has suggested themes. Only you can see them until you check and save them.</p>}
      {at === 'checked' && rest > 0 && showing && <p>{answers(rest)} in no theme.</p>}
      {open && <CheckThemes id={id} round={round} q={q} prompt={prompt} start={open} onClose={() => setOpen('')} onSaved={() => { setOpen(''); show(true); }} />}
    </div>
  );
}

function CheckThemes({ id, round, q, prompt, start, onClose, onSaved }: { id: string; round: Round; q: string; prompt: string; start: 'find' | 'check'; onClose: () => void; onSaved: () => void }) {
  const live = useLiveAi(), [got, setGot] = useState<Got | null>(null), [themes, setThemes] = useState<Kept['themes']>([]), [of, setOf] = useState<Kept['of']>({}), [from, setFrom] = useState<Kept | null>(null);
  const [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), [note, setNote] = useState(''), [more, setMore] = useState<Record<string, boolean>>({}), [noName, setNoName] = useState(''), box = useRef<HTMLDivElement>(null), changed = useRef(false), { ai } = useSorts(round);
  const take = (k: Kept | null) => { setThemes(k?.themes ?? []); setOf(k?.of ?? {}); setFrom(k); changed.current = false; };
  const load = async (draft: boolean) => { const g = await desk<Got>(id, 'themes', { round: round.n, q }); setGot(g); take(draft ? g.draft : g.draft ?? g.checked); };
  const suggest = async () => {
    setWrong(''); setNote('');
    try {
      const r = await live.run(find, { id, round: round.n, q });
      await load(r.data.found > 0);
      if (!r.data.found) setNote('AI found nothing that several people wrote about. You can make themes yourself.');
    } catch (e) {
      if (wasStopped(e) && start === 'find' && !got) return onClose();
      if (!wasStopped(e)) setWrong(saidOr(e, 'We couldn’t find themes just now. Try again in a moment. Your answers haven’t changed.'));
      if (!got) await load(false).catch(() => setWrong(LOST));
    }
  };
  const begun = useRef(false);
  useEffect(() => { if (begun.current) return; begun.current = true; if (start === 'find') void suggest(); else load(false).catch((e) => setWrong(whyNot(e, LOST))); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const at = useMemo(() => { const m = new Map<string, Said[]>(themes.map((t) => [t.id, []])), rest: Said[] = []; for (const a of got?.answers ?? []) (m.get(of[a.k]) ?? rest).push(a); return { m, rest }; }, [got, themes, of]);
  const people = (l: Said[]) => l.reduce((n, a) => n + a.n, 0), touch = () => { changed.current = true; setNote(''); setWrong(''); };
  const move = (a: Said, to: string) => { touch(); setOf((o) => { const { [a.k]: _was, ...others } = o; return to ? { ...others, [a.k]: to } : others; }); };
  const nameOf = (i: number) => themes[i].name.trim() || `Theme ${i + 1}`;
  const add = (a?: Said) => { touch(); const t = { id: newId(), name: '' }; setThemes((l) => [...l, t]); if (a) setOf((o) => ({ ...o, [a.k]: t.id })); window.setTimeout(() => box.current?.querySelector<HTMLInputElement>(`[data-theme="${t.id}"] input`)?.focus(), 40); };
  const join = (i: number, k: number) => { touch(); const [gone, stay] = [themes[i].id, themes[k].id]; setOf((o) => Object.fromEntries(Object.entries(o).map(([a, t]) => [a, t === gone ? stay : t]))); setThemes((l) => l.filter((t) => t.id !== gone)); };
  const drop = (i: number) => { touch(); setThemes((l) => l.filter((_, k) => k !== i)); };
  const moveMenu = (el: HTMLElement, a: Said, here: string) => openMenuAt(el, [...themes.flatMap((t, i): MenuItem[] => (t.id === here ? [] : [{ label: nameOf(i), onClick: () => move(a, t.id) }])), ...(here ? [{ label: 'Not sure', onClick: () => move(a, '') }] : []), ...(themes.length < MOST ? ['sep' as const, { label: 'A new theme', onClick: () => add(a) }] : [])] as MenuItem[]);
  const save = async () => {
    const blank = themes.find((t) => !t.name.trim()), twice = themes.find((t, i) => themes.findIndex((x) => x.name.trim().toLowerCase() === t.name.trim().toLowerCase()) !== i);
    if (blank || twice) { const t = (blank ?? twice)!; setNoName(t.id); setWrong(blank ? 'Give every theme a name. Then save.' : 'Two themes have the same name. Change one, or join them.'); return box.current?.querySelector<HTMLInputElement>(`[data-theme="${t.id}"] input`)?.focus(); }
    if (!themes.length && got?.checked && !(await ask('Take the themes away? They go from the dashboard too. The answers stay. You can’t undo this.', { ok: 'Take them away', danger: true }))) return;
    setBusy(true); setWrong('');
    try { await desk(id, 'sort', { round: round.n, q, themes, of }); onSaved(); } catch (e) { setWrong(whyNot(e, 'We couldn’t save the themes. Check your connection and try again. Your changes are still here.')); }
    setBusy(false);
  };
  const close = async () => { if (!busy && (!changed.current || await ask('Close without saving? Your changes to the themes go. You can’t undo this.', { ok: 'Close without saving', danger: true }))) onClose(); };
  const again = async () => { if (!changed.current || await ask('Ask AI again? Its new suggestion takes the place of your changes here. You can’t undo this.', { ok: 'Ask again' })) void suggest(); };
  const list = (key: string, l: Said[]) => { const all = more[key] || l.length <= 6, here = key === 'rest' ? '' : key; return <><ul className="thm-said">{(all ? l : l.slice(0, 5)).map((a) => <li key={a.k} data-called={`Move “${a.t.length > 40 ? a.t.slice(0, 39).trimEnd() + '…' : a.t}”`}><p>{a.t}{a.n > 1 && <small> ({a.n} people wrote this)</small>}</p>{(here || themes.length > 0) && <button type="button" className="btn small-btn" aria-haspopup="menu" aria-label={`Move “${a.t.slice(0, 40)}”`} onClick={(e) => moveMenu(e.currentTarget, a, here)}>Move</button>}</li>)}</ul>{!all && <button type="button" className="btn small-btn thm-more" onClick={() => setMore((m) => ({ ...m, [key]: true }))}>Show {l.length - 5} more</button>}</>; };
  const small = !!got?.anonymous && themes.some((t) => { const n = people(at.m.get(t.id) ?? []); return n > 0 && n < FEW; }), working = live.showing;
  return (
    <Window steady size="lg" title={from && from === got?.checked ? 'Change the themes' : 'Check the themes'} sub={prompt} className="thm-win" onClose={() => void close()} closeDisabled={busy}
      note={ai && got && !working ? <AiButton className="btn" credits={1} uses="surveyThemes" onClick={() => void again()}>{from ? 'Suggest again' : 'Find themes with AI'}</AiButton> : undefined}
      actions={got && !working ? <><button type="button" className="btn" disabled={busy} onClick={() => void close()}>Cancel</button><button type="button" className="btn primary" disabled={busy || (!themes.length && !got.checked)} onClick={() => void save()}>{busy ? 'Saving…' : 'Save the themes'}</button></> : undefined}>
      {working && <AiLive live={live} {...suiteWork.surveyThemes} />}
      <div className="thm" ref={box} hidden={working}>
        {wrong && <p className="error" role="alert">{wrong}{!got && <> <button type="button" className="btn small-btn" onClick={() => { setWrong(''); load(false).catch((e) => setWrong(whyNot(e, LOST))); }}>Try again</button></>}</p>}
        {!got && !wrong && <p className="hint" role="status">One moment…</p>}
        {got && <>
          <p className="thm-how" role="status">{note || (from && from === got.draft ? `AI read ${from.read === from.all ? `all ${answers(from.all ?? 0)}` : `${from.read} of ${answers(from.all ?? 0)}`}, without names, and suggests these themes. Check that each answer is in the right one. Nobody else sees them until you save.` : themes.length ? 'Change a name, move an answer or join two themes. Then save.' : 'Make a theme, then move the answers that belong in it.')}</p>
          {got.to && <p className="hint">If an answer wasn’t in {languageName(got.to)}, you see AI’s translation of it.</p>}
          {themes.map((t, i) => { const l = at.m.get(t.id) ?? [], n = people(l); return (
            <section key={t.id} data-theme={t.id} className="thm-one" aria-label={nameOf(i)}>
              <header><input className="fs-in" aria-label={`Name of theme ${i + 1}`} placeholder="What do these answers say?" maxLength={80} value={t.name} aria-invalid={noName === t.id || undefined} onChange={(e) => { touch(); setNoName(''); setThemes((x) => x.map((y) => (y.id === t.id ? { ...y, name: e.target.value } : y))); }} />
                <b>{answers(n)}</b>
                <button type="button" className="btn thm-menu" aria-haspopup="menu" aria-label={`More for ${nameOf(i)}`} onClick={(e) => openMenuAt(e.currentTarget, [...themes.flatMap((_, k): MenuItem[] => (k === i ? [] : [{ label: `Join with “${nameOf(k)}”`, onClick: () => join(i, k) }])), ...(themes.length > 1 ? ['sep' as const] : []), { label: 'Remove this theme', icon: 'trash', onClick: () => drop(i) }] as MenuItem[])}><UiIcon name="more" size={18} /></button></header>
              {got.anonymous && n < FEW && <p className="hint">{n ? 'Fewer than five people. These answers go to Not sure when you save.' : 'Nothing here yet. Use Move on an answer to put it here.'}</p>}
              {!got.anonymous && !n && <p className="hint">Nothing here yet. Use Move on an answer to put it here.</p>}
              {list(t.id, l)}
            </section>
          ); })}
          {themes.length < MOST && <button type="button" className="btn thm-add" onClick={() => add()}><UiIcon name="plus" size={16} /> Add a theme</button>}
          <section className="thm-one is-rest" aria-label="Not sure"><header><h3>Not sure</h3><b>{answers(people(at.rest))}</b></header>
            {at.rest.length ? list('rest', at.rest) : <p className="hint">Every answer is in a theme.</p>}</section>
          {small && <p className="hint">The survey is anonymous, so a theme needs at least five people.</p>}
        </>}
      </div>
    </Window>
  );
}
