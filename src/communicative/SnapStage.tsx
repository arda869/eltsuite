import type { ActivityConfig } from './model';
import { currentPerson, type ActivityAction, type ActivityState } from './state';
import { snapGroup, snapQuestion, snapRule } from './snap';
import './games.css';

type Props = { c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean; send: (action: ActivityAction) => void };

// Snap (board 22): the two cards on top of the pile, big enough to read on a phone, and one Snap button.
// Cards turn over in turn, at the same moment on every screen. The first right call wins the pile.
export function Snap({ c, s, selfId, teacher, canAct, send }: Props) {
  const pile = s.snapPile ?? [], top = pile[pile.length - 1], under = pile[pile.length - 2];
  const turned = s.snapTurned ?? 0, left = s.snapLeft ?? 0, total = turned + left;
  const nameOf = (id: string) => (id === selfId && !teacher ? 'You' : s.people.find(p => p.id === id)?.name ?? 'Someone');
  const scoreOf = (id: string) => s.scores[s.people.find(p => p.id === id)?.teamId ?? id] ?? 0;
  const turner = currentPerson(s), myTurn = teacher || turner?.id === selfId;
  const out = !teacher && !!s.snapOut?.includes(selfId);
  const teams = !!c.settings.playTeams, last = s.snapLast;
  const lastText = !last ? '' : last.ok
    ? `${nameOf(last.by)} won the pile${last.cards?.length === 2 ? `: ${last.cards[0]} and ${last.cards[1]}` : ''}.`
    : `${nameOf(last.by)} called Snap, but the cards don’t match.${last.penalty === 'card' ? ` ${last.by === selfId && !teacher ? 'You give' : 'They give'} a card back.` : last.penalty === 'wait' ? ` ${last.by === selfId && !teacher ? 'You sit' : 'They sit'} out until someone wins the pile.` : ''}`;
  const card = (text: string | undefined, label: string, isTop: boolean) => <div role="group" className={`sn-card ${isTop ? 'top' : ''} ${text ? '' : 'empty'}`} aria-label={text ? `${label}: ${text}` : label}>
    {text ? <span className="sn-word">{text}</span> : <span className="sn-none">{isTop ? 'The next card turns over here' : ''}</span>}
  </div>;
  if (s.phase === 'revealed') return <SnapGroups c={c} />;
  return <div className="sn">
    <span className="sn-kicker">{!total ? 'No cards' : turned ? `Card ${Math.min(turned, total)} of ${total}` : `${total} ${total === 1 ? 'card' : 'cards'}`}</span>
    <h4 className="sn-head">{snapQuestion(c)} {teams ? 'Call Snap.' : 'Tap Snap.'}</h4>
    <div className="sn-cards" aria-live="polite">
      {card(under?.text, 'Card underneath', false)}
      {card(top?.text, top ? 'New card' : 'The first card turns over here', true)}
    </div>
    {!teacher && !teams && <button type="button" className="btn primary sn-snap" aria-keyshortcuts="S" disabled={!canAct || pile.length < 2 || out} onClick={() => send({ type: 'snap', at: turned })}>Snap</button>}
    {/* Teams: the class calls out, and the teacher presses the team that was first. Nothing here says whether the cards match. */}
    {teams && teacher && <div className="sn-teams" role="group" aria-label="Which team called Snap first?" data-keys="numbers">{s.people.map(p => <button key={p.id} type="button" className="btn primary" disabled={!canAct || pile.length < 2 || !!s.snapOut?.includes(p.id)} onClick={() => send({ type: 'snap', at: turned, who: p.id })}>Snap for {p.name}</button>)}</div>}
    {teacher && !teams && pile.length >= 2 && <p className="hint sn-teacher-note">{under && top && sameGroup(c, under.text, top.text) ? 'These two match. The first learner to call Snap wins the pile.' : 'These two don’t match.'}</p>}
    {left > 0 ? <button type="button" className={`btn sn-turn ${myTurn && !teacher ? 'mine' : ''}`} aria-keyshortcuts="T" disabled={!canAct || !myTurn} onClick={() => send({ type: 'snapTurn' })}>
      {teacher ? `Turn over the next card${turner ? ` for ${turner.name}` : ''}` : myTurn ? 'Turn over the next card' : `${turner?.name ?? 'The next player'} turns the next card`}
    </button> : <p className="sn-done" role="status">{s.phase === 'ended' ? 'Every card has turned over.' : 'That was the last card.'}</p>}
    <p className="sn-status" role="status">{out ? 'You sit out until someone wins the pile.' : lastText || `${left} ${left === 1 ? 'card' : 'cards'} left in the deck.`}</p>
    <p className="sn-scores">{s.people.map(p => `${nameOf(p.id)} ${scoreOf(p.id)}`).join(' · ')}{s.people.length ? ' · ' : ''}{snapRule(c)}</p>
    {teacher && !teams && <details className="sn-groups-teacher"><summary>The groups</summary><SnapGroups c={c} /></details>}
  </div>;
}

const norm = (v: string) => v.trim().toLocaleLowerCase();
const sameGroup = (c: ActivityConfig, a: string, b: string) => c.items.some(item => { const g = snapGroup(item).map(norm); return g.includes(norm(a)) && g.includes(norm(b)); });

export function SnapGroups({ c }: { c: ActivityConfig }) {
  const groups = c.items.map(item => snapGroup(item)).filter(g => g.length);
  return <ul className="sn-groups">{groups.map((g, n) => <li key={n}>{g.map((card, k) => <span key={k}>{k > 0 && <i aria-hidden="true">=</i>}{card}</span>)}{g.length === 1 && <small>No match</small>}</li>)}</ul>;
}
