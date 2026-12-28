import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { plainText, type ActivityConfig, type ActivityItem, type ActivityPicture, type Participant } from './model';
import { budgetOf, isEvidence, type PairKind } from './pairModel';
import { accountVerdict, accountWords, allHandedIn, auctionOutcome, matchOf, sameAccount, teamName, teamOf, type Auction } from './pairActivities';
import type { ActivityAction, ActivityState } from './state';
import { isGameKind } from './gameModel';
import { GameRoomsSummary, TeamGameStage } from './TeamGameStage';
import './pair-activities.css';

// The live screens for sealed bids, compare two accounts, find your partner and case conference.
// Learners get only what their own view holds (see pairStateForLearner); teachers see the whole room.

export type PairStageProps = {
  c: ActivityConfig; s: ActivityState; selfId: string; teacher: boolean; canAct: boolean;
  send: (action: ActivityAction) => void;
  body: (item: ActivityItem) => ReactNode;
  picture: (picture: ActivityPicture) => ReactNode;
  avatar: (p: Participant, size?: number) => ReactNode;
  Private: ComponentType<{ label: string; children: ReactNode }>;
  Wait: ComponentType<{ title: string; children: ReactNode }>;
  /** The teacher's next step and “Show the answers” are in the right-hand pane, so they aren't here as well. */
  inPane?: boolean; showKey?: boolean; onShowKey?: (show: boolean) => void;
};

const nameOf = (s: ActivityState, id: string, selfId = '') => id === selfId ? 'You' : s.people.find(p => p.id === id)?.name ?? 'Learner';
const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
const stars = (n: number) => `${n} ${n === 1 ? 'star' : 'stars'}`;

export function PairStage(props: PairStageProps) {
  if (isGameKind(props.c.kind)) return <TeamGameStage {...props} />;
  switch (props.c.kind as PairKind) {
    case 'sealedBids': return <SealedBids {...props} />;
    case 'compareAccounts': return <CompareAccounts {...props} />;
    case 'findPartner': return <FindPartner {...props} />;
    case 'caseConference': return <CaseConference {...props} />;
  }
  return null;
}

/* ---------- 4.08 Sealed bids ---------- */
const STEP: Record<Auction['step'], string> = { ready: 'Not open yet', open: 'Bidding open', closed: 'Bidding closed', revealed: 'Bids revealed' };
const bidText = (amount: number | null) => amount === null ? 'No bid' : amount === 0 ? 'Pass' : String(amount);

function Verdict({ item, correct }: { item: ActivityItem; correct: boolean }) {
  return <div className={`ca-pair-verdict ${correct ? 'ok' : 'no'}`}><b>{correct ? 'Correct sentence' : 'Incorrect sentence'}</b>
    {!correct && item.correction && <span>Correct version: <q>{item.correction}</q></span>}{item.note && <small>{item.note}</small>}</div>;
}

/** The teacher's next step in an auction. */
export function bidNext(s: ActivityState): { label: string; step: 'open' | 'close' | 'reveal' | 'next' } | null {
  const au = s.auction;
  if (!au) return null;
  return au.step === 'ready' ? { label: 'Open bidding', step: 'open' } : au.step === 'open' ? { label: 'Close bidding', step: 'close' } : au.step === 'closed' ? { label: 'Reveal bids', step: 'reveal' } : au.done ? null : { label: 'Next sentence', step: 'next' };
}

function SealedBids({ c, s, selfId, teacher, canAct, send, body, Wait, inPane, showKey = false, onShowKey }: PairStageProps) {
  // Typing stays open while an earlier answer is saving, so nothing typed is lost.
  const typing = s.phase === 'running' && !teacher;
  const au = s.auction;
  const [amount, setAmount] = useState('');
  useEffect(() => setAmount(''), [au?.lot, s.startedAt]);
  if (!au) return <Wait title="Waiting for the auction">Your teacher will open bidding for the first sentence.</Wait>;
  const name = (t: string) => teamName(c, s, t), total = c.items.length, item = c.items[au.lot];
  const settledLot = (n: number) => au.ledger.find(l => l.n === n);
  const current = settledLot(au.lot);
  const standings = [...au.teams].sort((x, y) => au.balances[y].stars - au.balances[x].stars || au.balances[y].left - au.balances[x].left);
  const where = <><b>Sentence {Math.min(au.lot + 1, total)} of {total}</b><span className={`ca-pair-tag ${au.step}`}>{au.done && au.step === 'revealed' ? 'Auction over' : STEP[au.step]}</span></>;

  if (teacher) {
    const next = bidNext(s);
    return <div className="ca-pair-bids">
      <div className="ca-pair-bar">{where}{!inPane && <label className="ca-pair-check"><input type="checkbox" checked={showKey} onChange={e => onShowKey?.(e.target.checked)} />Show the answers</label>}</div>
      <ol className="ca-pair-lots" aria-label="Sentences">{c.items.map((lotItem, n) => {
        const lot = settledLot(n), now = n === au.lot && !lot;
        const tag = lot ? (lot.winner ? `Bought by ${name(lot.winner)} for ${lot.paid}` : 'Nobody bought it') : now && au.step !== 'ready' ? `${au.submitted.length} of ${au.teams.length} ${au.teams.length === 1 ? 'team has' : 'teams have'} bid` : '';
        return <li key={lotItem.id} className={`ca-pair-lot ${lot ? 'settled' : ''} ${now ? 'now' : ''} ${n > au.lot ? 'later' : ''}`} aria-current={now ? 'step' : undefined}>
          <span className="ca-pair-n">{n + 1}</span>
          <div className="ca-pair-lot-main"><div className="ca-pair-sentence">{body(lotItem)}</div>
            {lot ? <Verdict item={lotItem} correct={lot.correct} /> : showKey && <Verdict item={lotItem} correct={lotItem.verdict === 'correct'} />}
            {lot?.tie.length ? <small className="ca-pair-tie">A tie at {lot.paid}. {name(lot.winner!)} bid first.</small> : null}
          </div>
          {(lot || now) && <div className="ca-pair-chips">{au.teams.map(t => {
            const amount = lot?.bids.find(b => b.team === t)?.amount ?? null, sent = au.submitted.includes(t);
            return <span key={t} className={`ca-pair-chip ${lot ? (lot.winner === t ? 'won' : '') : sent ? 'in' : ''}`} title={`${name(t)}: ${lot ? bidText(amount) : sent ? 'has bid' : 'not yet'}`}><small>{name(t)}</small>{lot ? bidText(amount) : <><span aria-hidden="true">{sent ? '✓' : '…'}</span><span className="sr-only">{sent ? ' has bid' : ' not yet'}</span></>}</span>;
          })}</div>}
          {tag && <span className={`ca-pair-tag ${lot ? 'done' : 'open'}`}>{tag}</span>}
        </li>;
      })}</ol>
      <div className="ca-pair-teams" aria-label="Team budgets">{standings.map(t => <div key={t}><b>{name(t)}</b><span>{au.balances[t].left} left</span><span>{stars(au.balances[t].stars)}</span></div>)}</div>
      <div className="ca-pair-foot"><p>Bids stay hidden until you reveal them. If two teams bid the same, the first bid wins.</p>
        {next ? !inPane && <button type="button" className="btn primary" disabled={!canAct} onClick={() => send({ type: 'bidStep', step: next.step })}>{next.label}</button> : <span role="status">That was the last sentence.</span>}</div>
    </div>;
  }

  const team = teamOf(s, selfId), wallet = au.balances[team] ?? { left: budgetOf(c), stars: 0 }, own = au.bids.find(b => b.team === team);
  const value = Number(amount), valid = amount.trim() !== '' && Number.isInteger(value) && value >= 0 && value <= wallet.left;
  const submit = (e: FormEvent) => { e.preventDefault(); if (valid && canAct) send({ type: 'bid', lot: au.lot, amount: value }); };
  // Without teams everyone bids for themselves, so the words are “you”, never “your team”.
  const alone = !s.people.some(p => p.teamId), teamWord = alone ? 'You' : name(team);
  const top = au.balances[standings[0]]?.stars ?? 0, draw = standings.filter(t => au.balances[t].stars === top).length > 1;
  const bought = au.ledger.filter(l => l.winner === team);
  let step: ReactNode;
  if (au.done && current) step = null;
  else if (au.step === 'ready') step = <Wait title="Bidding isn’t open yet">{alone ? 'Read the sentence.' : 'Read the sentence with your team.'} Is it correct?</Wait>;
  else if (au.step === 'open' && !own) step = <form className="ca-pair-bid" onSubmit={submit}>
    <label htmlFor={`bid-${c.id}`}>{teamWord === 'You' ? 'Your bid' : 'Your team’s bid'}</label>
    <div className="ca-pair-bid-row"><input id={`bid-${c.id}`} type="number" inputMode="numeric" min={0} max={wallet.left} step={1} value={amount} onChange={e => setAmount(e.target.value)} disabled={!typing} />
      <button type="submit" className="btn primary" disabled={!canAct || !valid}>{teamWord === 'You' ? 'Send my bid' : 'Send our bid'}</button></div>
    <p className="hint">{teamWord === 'You' ? 'One bid for each sentence.' : 'Agree with your team first. One bid for each team.'} A bid of 0 is a pass. You have {wallet.left} points.</p>
  </form>;
  else if (au.step === 'open' || au.step === 'closed') step = <div className="ca-pair-sent" role="status">
    {own ? <p><b>{teamWord === 'You' ? 'You' : 'Your team'} {own.amount === 0 ? 'passed' : `bid ${own.amount}`}.</b> {own.by !== selfId ? `${nameOf(s, own.by)} sent it. ` : ''}Bids stay hidden until your teacher reveals them.</p> : <p><b>Bidding has closed for this sentence.</b> {alone ? 'You' : 'Your team'} didn’t bid.</p>}
    <p className="hint">{au.step === 'closed' ? 'Bidding has closed. Your teacher will reveal the bids.' : `${au.submitted.length} of ${au.teams.length} ${alone ? au.teams.length === 1 ? 'learner has' : 'learners have' : au.teams.length === 1 ? 'team has' : 'teams have'} bid.`}</p>
  </div>;
  return <div className="ca-pair-bids learner">
    <div className="ca-pair-bar">{where}</div>
    <div className="ca-pair-lotcard"><div className="ca-pair-sentence">{item ? body(item) : null}</div>
      {current && item && <><p className="ca-pair-outcome" role="status">{auctionOutcome(c, s, current, team)}</p><Verdict item={item} correct={current.correct} />
        <ul className="ca-pair-allbids" aria-label="Every bid">{current.bids.map(b => <li key={b.team} className={b.team === current.winner ? 'won' : ''}><span>{b.team === team ? alone ? 'You' : 'Your team' : name(b.team)}</span><b>{bidText(b.amount)}</b></li>)}</ul></>}
    </div>
    {step}
    {au.done && current && <p className="ca-pair-end" role="status">The auction has ended. {draw ? `${standings[0] === team ? alone ? 'You win' : 'Your team wins' : `${name(standings[0])} wins`}. You had the same number of stars, so the points left decided it.` : standings[0] === team ? alone ? 'You have the most stars.' : 'Your team has the most stars.' : `${name(standings[0])} has the most stars.`}</p>}
    <div className="ca-pair-wallet"><span>{teamWord === 'You' ? 'You' : name(team)}</span><b>{wallet.left}</b><small>points left · {stars(wallet.stars)}</small></div>
    {bought.length > 0 && <div className="ca-pair-ledger"><h4>{teamWord === 'You' ? 'Your sentences' : 'Your team’s sentences'}</h4><ul>{bought.map(l => <li key={l.lot} className={l.correct ? 'ok' : 'no'}><span>{l.n + 1}</span>{plainText(c.items.find(i => i.id === l.lot)?.content) || c.items.find(i => i.id === l.lot)?.title}<b>{l.paid}</b><small>{l.correct ? 'Correct' : 'Incorrect'}</small></li>)}</ul></div>}
    <div className="ca-pair-teams small" aria-label="All teams">{standings.map(t => <div key={t} className={t === team ? 'me' : ''}><b>{t === team ? (teamWord === 'You' ? 'You' : 'Your team') : name(t)}</b><span>{au.balances[t].left} left</span><span>{stars(au.balances[t].stars)}</span></div>)}</div>
  </div>;
}

/* ---------- 4.09 Compare two accounts ---------- */
function AccountsSideBySide({ c, s, selfId, body }: PairStageProps) {
  const people = s.people, rows = c.items.map(item => people.map(p => s.answers[p.id]?.[item.id] ?? ''));
  const same = rows.filter(values => values.every(v => v.trim()) && sameAccount(values)).length;
  return <div className="ca-pair-accounts" style={{ '--pair-cols': people.length } as CSSProperties}>
    <div className="ca-pair-acc-head" aria-hidden="true"><span />{people.map(p => <b key={p.id}>{p.id === selfId ? 'You said' : `${p.name} said`}</b>)}</div>
    {c.items.map((item, n) => {
      // Same or Different is said once everyone has answered the question, never before.
      const values = rows[n], verdict = accountVerdict(values);
      return <section key={item.id} className={`ca-pair-acc-row ${verdict === 'same' ? 'same' : verdict === 'different' ? 'diff' : ''}`}>
        <h4><span className="ca-pair-n">{n + 1}</span><span className="ca-pair-q">{body(item)}</span>{verdict && <span className={`ca-pair-tag ${verdict === 'same' ? 'done' : 'open'}`}>{verdict === 'same' ? 'Same' : 'Different'}</span>}</h4>
        {people.map((p, k) => <p key={p.id}><small>{p.id === selfId ? 'You' : p.name}</small>{values[k].trim() ? accountWords(values[k], values.filter((_, j) => j !== k)).map((w, i) => w.different ? <mark key={i}>{w.text}</mark> : <span key={i}>{w.text}</span>) : <em>No answer yet</em>}</p>)}
      </section>;
    })}
    <p className="ca-pair-sum" role="status">{same} of {c.items.length} answers match. Different words are marked.</p>
  </div>;
}

function CompareAccounts(props: PairStageProps) {
  const { c, s, selfId, teacher, canAct, send, body, Wait } = props;
  // Typing stays open while an earlier answer is saving, so nothing typed is lost.
  const typing = s.phase === 'running' && !teacher;
  const [values, setValues] = useState<Record<string, string>>(s.answers[selfId] ?? {});
  useEffect(() => setValues(s.answers[selfId] ?? {}), [c.id, s.phase, s.startedAt, selfId]); // eslint-disable-line react-hooks/exhaustive-deps
  const handedIn = s.completed ?? [], waitingFor = s.people.filter(p => !handedIn.includes(p.id));
  const together = s.phase === 'revealed' || allHandedIn(s);
  if (teacher) return <div className="ca-pair-acc-wrap">
    <p className="ca-pair-progress" role="status">{together ? 'Everyone has handed in.' : `Handed in: ${handedIn.length} of ${s.people.length}.${waitingFor.length ? ` Still writing: ${list(waitingFor.map(p => p.name))}.` : ''}`}</p>
    <AccountsSideBySide {...props} />
  </div>;
  if (together) return <div className="ca-pair-acc-wrap"><h3 className="ca-pair-title">Your accounts side by side</h3><AccountsSideBySide {...props} /></div>;
  if (handedIn.includes(selfId)) return <div className="ca-pair-acc-wrap">
    <Wait title="Your account is handed in">Waiting for {list(waitingFor.map(p => p.name)) || 'your partner'}. Then you’ll see your accounts side by side.</Wait>
    <button type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'changeAccount' })}>Change my answers</button>
  </div>;
  const complete = c.items.every(item => values[item.id]?.trim());
  return <form className="ca-pair-acc-form" onSubmit={e => { e.preventDefault(); if (canAct && complete) send({ type: 'handIn', values }); }}>
    {c.items.map((item, n) => <div key={item.id} className="ca-pair-field"><label htmlFor={`acc-${c.id}-${item.id}`}><span className="ca-pair-n">{n + 1}</span><span className="ca-pair-q">{body(item)}</span></label>
      <textarea id={`acc-${c.id}-${item.id}`} rows={2} maxLength={1000} value={values[item.id] ?? ''} disabled={!typing} onChange={e => setValues(v => ({ ...v, [item.id]: e.target.value }))} onBlur={() => { if ((values[item.id] ?? '') !== (s.answers[selfId]?.[item.id] ?? '')) send({ type: 'account', itemId: item.id, value: values[item.id] ?? '' }); }} /></div>)}
    <button type="submit" className="btn primary ca-go" disabled={!canAct || !complete} onMouseDown={e => e.preventDefault()}>Hand in</button>
    {!complete && <p className="hint">Answer every question to hand in.</p>}
  </form>;
}

/* ---------- 4.10 Find your partner ---------- */
const halfOf = (item: ActivityItem | undefined, side: 'a' | 'b') => !item ? { text: '', picture: undefined } : side === 'a' ? { text: item.title || plainText(item.content), picture: item.picture } : { text: item.match ?? '', picture: item.matchPicture };

function FindPartner({ c, s, selfId, teacher, canAct, send, picture, avatar, Private, Wait }: PairStageProps) {
  const p = s.partners;
  if (!p) return <Wait title="Waiting for your card">Your teacher will start the activity.</Wait>;
  const itemOf = (id: string) => c.items.find(i => i.id === p.cards[id]?.item);
  const half = (id: string) => { const card = p.cards[id]; return halfOf(itemOf(id), card?.side ?? 'a'); };
  const cardFace = (id: string, big = false) => { const h = half(id); return <div className={`ca-pair-card ${big ? 'big' : ''}`}>{h.picture?.src ? picture(h.picture) : null}{h.text && <span>{h.text}</span>}</div>; };
  const pairs = Math.floor(s.people.length / 2);
  if (teacher) {
    const looking = s.people.filter(x => !matchOf(p, x.id));
    return <div className="ca-pair-partners">
      <p className="ca-pair-progress" role="status">{p.matches.filter(m => m.correct).length} of {pairs} {pairs === 1 ? 'pair' : 'pairs'} found{p.matches.some(m => m.correct === false) ? ` · ${p.matches.filter(m => m.correct === false).length} wrong` : ''}.</p>
      {p.matches.length > 0 && <ul className="ca-pair-matches" aria-label="Matches">{p.matches.map(m => <li key={m.id} className={m.correct ? 'ok' : 'no'}>
        <span className="ca-pair-people">{m.people.map(id => <span key={id}>{avatar(s.people.find(x => x.id === id) ?? { id, name: nameOf(s, id) }, 24)}<b>{nameOf(s, id)}</b>{cardFace(id)}</span>)}</span>
        <span className={`ca-pair-tag ${m.correct ? 'done' : 'no'}`}>{m.correct ? 'Right' : 'Not a match'}</span>
        <button type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'reopenMatch', matchId: m.id })}>Open again</button></li>)}</ul>}
      {looking.length > 0 && <div className="ca-pair-looking"><h4>Still looking</h4><ul>{looking.map(x => <li key={x.id}>{avatar(x, 24)}<b>{x.name}</b>{cardFace(x.id)}{p.proposals[x.id] && <small>chose {nameOf(s, p.proposals[x.id])}</small>}</li>)}</ul></div>}
    </div>;
  }
  if (s.phase === 'revealed') {
    // Everyone's cards are open now: each learner sees who has the other half of theirs.
    const card = p.cards[selfId], half = s.people.filter(x => x.id !== selfId && card && p.cards[x.id]?.item === card.item && p.cards[x.id].side !== card.side);
    return <div className="ca-pair-partners learner"><div className={`ca-pair-matched ${half.length ? 'ok' : ''}`} role="status">
      <p><b>{half.length ? `Your partner is ${list(half.map(x => x.name))}. Your cards go together.` : 'Nobody has the other half of your card this time.'}</b></p>
      <div className="ca-pair-together">{[selfId, ...half.map(x => x.id)].map(id => <div key={id}><small>{nameOf(s, id, selfId)}</small>{cardFace(id)}</div>)}</div>
    </div></div>;
  }
  const mine = matchOf(p, selfId), chosen = p.proposals[selfId];
  const askers = Object.entries(p.proposals).filter(([, to]) => to === selfId).map(([from]) => from).filter(id => !mine?.people.includes(id));
  const odd = s.people.length % 2 === 1;
  const taken = (id: string) => { const m = matchOf(p, id); return !!m && !(odd && m.people.length < 3); };
  const others = s.people.filter(x => x.id !== selfId);
  return <div className="ca-pair-partners learner">
    <Private label="Only you can see this card">{cardFace(selfId, true)}</Private>
    {mine ? <div className={`ca-pair-matched ${mine.correct ? 'ok' : 'no'}`} role="status">
      <p><b>{mine.correct ? `You’re with ${list(mine.people.filter(id => id !== selfId).map(id => nameOf(s, id)))}. Your cards go together.` : `You’re with ${list(mine.people.filter(id => id !== selfId).map(id => nameOf(s, id)))}, but your cards don’t go together.`}</b></p>
      <div className="ca-pair-together">{mine.people.map(id => <div key={id}><small>{nameOf(s, id, selfId)}</small>{cardFace(id)}</div>)}</div>
      {!mine.correct && <p className="hint">Choose Not a match and look again.</p>}
      {askers.map(id => <button key={id} type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'propose', to: id })}>Let {nameOf(s, id)} join you</button>)}
      <button type="button" className={`btn ${mine.correct ? 'small-btn' : 'primary'}`} disabled={!canAct} onClick={() => send({ type: 'reopenMatch' })}>Not a match</button>
    </div> : <>
      {askers.length > 0 && <div className="ca-pair-asks" role="status">{askers.map(id => <p key={id}><b>{nameOf(s, id)} thinks you’re partners.</b><button type="button" className="btn primary small-btn" disabled={!canAct} onClick={() => send({ type: 'propose', to: id })}>Confirm {nameOf(s, id)}</button></p>)}</div>}
      {chosen ? <div className="ca-pair-chosen" role="status"><p>You chose <b>{nameOf(s, chosen)}</b>. Now they need to choose you too.</p><button type="button" className="btn small-btn" disabled={!canAct} onClick={() => send({ type: 'withdrawProposal' })}>Choose someone else</button></div>
        : <p className="hint">Walk around and read your card to your classmates. When you find your partner, choose their name. They need to choose yours too.</p>}
      <div className="ca-pair-people-pick" data-keys="" role="group" aria-label="Choose your partner">{others.map(x => <button key={x.id} type="button" className={chosen === x.id ? 'on' : ''} aria-pressed={chosen === x.id} disabled={!canAct || taken(x.id)} onClick={() => send(chosen === x.id ? { type: 'withdrawProposal' } : { type: 'propose', to: x.id })}>{avatar(x, 28)}<span className="who">{x.name}</span>{taken(x.id) && <small>Has a partner</small>}</button>)}</div>
    </>}
  </div>;
}

/* ---------- 4.11 Case conference ---------- */
function CaseConference({ c, s, selfId, teacher, canAct, send, body, avatar, Private, Wait }: PairStageProps) {
  // Typing stays open while an earlier answer is saving, so nothing typed is lost.
  const typing = s.phase === 'running' && !teacher;
  const record = s.caseRecord ?? null, options = c.settings.caseOptions ?? [];
  const [editing, setEditing] = useState(false);
  const [decision, setDecision] = useState(record?.decision ?? '');
  const [reasons, setReasons] = useState(record?.reasons ?? '');
  // Somebody in the group saves a decision while you are writing: yours stays as you typed it, beside theirs.
  const seen = useRef(record), [theirs, setTheirs] = useState(false);
  useEffect(() => {
    const was = seen.current, clean = decision === (was?.decision ?? '') && reasons === (was?.reasons ?? '');
    const same = !!record && decision.trim() === record.decision && reasons.trim() === record.reasons;
    seen.current = record;
    if (record && !clean && !same) { setEditing(true); setTheirs(true); return; }
    setDecision(record?.decision ?? ''); setReasons(record?.reasons ?? ''); setEditing(false); setTheirs(false);
  }, [record?.version, s.startedAt, c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const evidence = c.items.filter(isEvidence);
  const roleIds = teacher || s.phase === 'revealed' ? null : s.assignments[selfId] ?? [];
  const roles = c.items.filter(i => !isEvidence(i) && (!roleIds || roleIds.includes(i.id)));
  const holder = (itemId: string) => Object.entries(s.assignments).filter(([, ids]) => ids.includes(itemId)).map(([id]) => nameOf(s, id, selfId));
  const agreedNames = s.agreed.map(id => nameOf(s, id, selfId));
  const recordCard = record && <div className="ca-pair-record" aria-label="Your group’s record">
    <span className="ca-pair-kicker">{teacher ? 'The group’s decision' : 'Our decision'}</span>
    <p className="ca-pair-decision">{record.decision}</p>
    <p className="ca-pair-reasons">{record.reasons}</p>
    <div className="ca-pair-agreed"><span className="ca-pair-dots">{s.people.map(p => <span key={p.id} className={s.agreed.includes(p.id) ? 'yes' : 'wait'} title={`${p.name}: ${s.agreed.includes(p.id) ? 'agrees' : 'not yet'}`}>{avatar(p, 24)}</span>)}</span>
      <small>{s.submitted ? 'Everyone agrees.' : `${list(agreedNames)} ${agreedNames.length === 1 && agreedNames[0] !== 'You' ? 'agrees' : 'agree'}. Written by ${nameOf(s, record.by, selfId)}.`}</small></div>
  </div>;
  const form = <>{theirs && record && <>{recordCard}<p role="status">Your group has saved this decision. What you wrote is still here. Save yours, or keep the saved one.</p></>}<form className="ca-pair-case-form" onSubmit={e => { e.preventDefault(); if (canAct) send({ type: 'caseRecord', decision, reasons, version: record?.version ?? 0 }); }}>
    {options.length ? <fieldset><legend>Our decision</legend><div className="ca-pair-options">{options.map(o => <label key={o}><input type="radio" name={`case-${c.id}`} value={o} checked={decision === o} disabled={!typing} onChange={() => setDecision(o)} /><span>{o}</span></label>)}</div></fieldset>
      : <label className="ca-pair-field">Our decision<input type="text" maxLength={300} value={decision} disabled={!typing} onChange={e => setDecision(e.target.value)} /></label>}
    <label className="ca-pair-field">Our reasons<textarea rows={3} maxLength={2000} value={reasons} disabled={!typing} onChange={e => setReasons(e.target.value)} placeholder="Give at least one reason…" /></label>
    <div className="ca-pair-actions">{record && <button type="button" className="btn small-btn" onClick={() => { setEditing(false); setTheirs(false); setDecision(record.decision); setReasons(record.reasons); }}>Keep the saved decision</button>}
      <button type="submit" className="btn primary" disabled={!canAct || !decision.trim() || !reasons.trim()}>Save our decision</button></div>
    {record && <p className="hint">If you save a new decision, everyone has to agree again.</p>}
  </form></>;
  return <div className="ca-pair-case">
    {c.settings.caseQuestion && <p className="ca-pair-question">{c.settings.caseQuestion}</p>}
    <div className="ca-pair-case-grid">
      <section className="ca-pair-evidence" aria-label="Evidence"><span className="ca-pair-kicker">Evidence for everyone</span>{evidence.map(item => <article key={item.id} className="ca-paper bar">{body(item)}</article>)}</section>
      <section className="ca-pair-roles" aria-label={teacher || s.phase === 'revealed' ? 'Roles' : 'Your role'}>
        {roleIds ? roles.map(item => <Private key={item.id} label="Your role · only you can see this"><div className="ca-private-body">{body(item)}</div></Private>)
          : <><span className="ca-pair-kicker">{teacher ? 'Roles' : 'Everyone’s roles'}</span>{roles.map(item => <article key={item.id} className="ca-paper ca-pair-role">{body(item)}{holder(item.id).length > 0 && <small>{list(holder(item.id))}</small>}</article>)}</>}
        {roleIds && !roles.length && <Wait title="No role for you yet">Your teacher will give you a role.</Wait>}
      </section>
    </div>
    <section className="ca-pair-case-record">
      {teacher ? (recordCard || <p className="hint">This group hasn’t saved a decision yet.</p>)
        : !record || editing ? form
        : <>{recordCard}<div className="ca-pair-actions">
            <button type="button" className="btn small-btn" disabled={!canAct} onClick={() => setEditing(true)}>Change the decision</button>
            <button type="button" className={`btn ${s.agreed.includes(selfId) ? 'small-btn' : 'primary'}`} disabled={!canAct} aria-pressed={s.agreed.includes(selfId)} onClick={() => send({ type: 'caseAgree', version: record.version })}>{s.agreed.includes(selfId) ? 'I don’t agree now' : 'I agree'}</button>
          </div></>}
    </section>
  </div>;
}

/** The teacher's look across groups: each group's record or how far the accounts match. */
export function PairRoomsSummary({ rooms }: { rooms: { id: string; name: string; config: ActivityConfig; state: ActivityState }[] }) {
  const kind = rooms[0]?.config.kind;
  if (kind && isGameKind(kind)) return <GameRoomsSummary rooms={rooms} />;
  if (kind === 'caseConference') return <div className="ca-pair-rooms" aria-label="Every group’s decision">{rooms.map(r => <section key={r.id}><h4>{r.name}</h4>
    {r.state.caseRecord ? <><p className="ca-pair-decision">{r.state.caseRecord.decision}</p><p className="ca-pair-reasons">{r.state.caseRecord.reasons}</p><small>{r.state.submitted ? 'Everyone agrees.' : `${r.state.agreed.length} of ${r.state.people.length} agree.`}</small></> : <p className="hint">No decision yet.</p>}</section>)}</div>;
  if (kind === 'compareAccounts') return <div className="ca-pair-rooms" aria-label="Every pair’s accounts">{rooms.map(r => {
    const handed = r.state.completed?.length ?? 0, same = r.config.items.filter(item => { const v = r.state.people.map(p => r.state.answers[p.id]?.[item.id] ?? ''); return v.every(x => x.trim()) && sameAccount(v); }).length;
    return <section key={r.id}><h4>{r.name}</h4><p>{handed} of {r.state.people.length} handed in</p><small>{same} of {r.config.items.length} answers match</small></section>;
  })}</div>;
  return null;
}
