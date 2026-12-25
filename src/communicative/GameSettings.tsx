import { NSelect } from '../components/Select';
import type { ActivityConfig, ActivitySettings } from './model';
import { SNAP_PENALTIES, snapCardCount, snapPenalty } from './snap';
import { COUNTER_ACCEPT, COUNTER_LINKS, COUNTER_OCCUPIED, COUNTER_WIN, counterAccept, counterCols, counterCount, counterLinks, counterOccupied, counterTarget, counterWin, touchingLines } from './counters';
import { LineDrawer } from './CounterLines';
import './games.css';

type Props = { config: ActivityConfig; update: (patch: Partial<ActivitySettings>) => void };

// Snap: what learners decide, and what a wrong call costs. The groups are the rows below.
export function SnapSettings({ config: c, update }: Props) {
  return <>
    <label className="ca-setting">Learners decide<input value={c.settings.snapQuestion ?? ''} placeholder="Do they match?" maxLength={60} onChange={e => update({ snapQuestion: e.target.value })} /><small>For example: Same meaning? Same sound? A verb and its past?</small></label>
    <label className="ca-setting">A wrong Snap<NSelect value={snapPenalty(c)} onChange={e => update({ snapPenalty: e.target.value as ActivitySettings['snapPenalty'] })}>{SNAP_PENALTIES.map(p => <option key={p.v} value={p.v}>{p.label}</option>)}</NSelect></label>
    <p className="hint">Each row is a group of cards that match. Put the first card in the first column and the cards that match it after it, separated by ;. A group of one card matches nothing. {snapCardCount(c)} cards in the deck.</p>
  </>;
}

// Counters on a board: counters, linked spaces, occupied spaces, who accepts a move and how to win.
export function CounterSettings({ config: c, update }: Props) {
  const links = counterLinks(c), win = counterWin(c);
  return <>
    <label className="ca-setting">Counters each<NSelect value={String(counterCount(c))} onChange={e => update({ counterCount: Number(e.target.value) as 1 | 2 | 3 })}><option value="1">One</option><option value="2">Two</option><option value="3">Three</option></NSelect></label>
    <label className="ca-setting">Spaces in a row<NSelect value={String(counterCols(c))} onChange={e => update({ counterCols: Number(e.target.value) })}>{[2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}</NSelect></label>
    <label className="ca-setting">Linked spaces<NSelect value={links} onChange={e => { const v = e.target.value as ActivitySettings['counterLinks']; update({ counterLinks: v, ...(v === 'own' && !c.settings.counterLines?.length ? { counterLines: touchingLines(c) } : {}) }); }}>{COUNTER_LINKS.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}</NSelect><small>A counter moves along one line at a time.</small></label>
    {links === 'own' && <LineDrawer config={c} update={update} />}
    <label className="ca-setting">A space with a counter on it<NSelect value={counterOccupied(c)} onChange={e => update({ counterOccupied: e.target.value as ActivitySettings['counterOccupied'] })}>{COUNTER_OCCUPIED.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}</NSelect></label>
    <label className="ca-setting">Who accepts a move<NSelect value={counterAccept(c)} onChange={e => update({ counterAccept: e.target.value as ActivitySettings['counterAccept'] })}>{COUNTER_ACCEPT.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}</NSelect><small>The counter moves only when the move is accepted. You can always accept or say not yet for a group.</small></label>
    <label className="ca-setting">To win<NSelect value={win} onChange={e => update({ counterWin: e.target.value as ActivitySettings['counterWin'] })}>{COUNTER_WIN.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}</NSelect></label>
    {win === 'points' && <label className="ca-setting">Accepted moves to win<input type="number" min={2} max={50} value={counterTarget(c)} onChange={e => update({ counterPoints: Math.min(50, Math.max(2, Math.round(Number(e.target.value)) || 5)) })} /></label>}
    <p className="hint">Each row below is a space, in reading order. Write the language learners use there. Mark one space Start and one Finish.</p>
  </>;
}
