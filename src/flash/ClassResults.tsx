import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { postAnnouncement, useAnnouncements } from '../lib/announce';
import type { Card, FlashConfig } from '../lib/flash';
import { downloadCsv } from '../lib/survey';
import { Chevron } from '../components/Chevron';
import { MoreButton } from '../components/MoreButton';
import { UiIcon } from '../components/UiIcon';
import { Avatar, showToast } from '../components/Window';
import { MODES } from './Modes';
import { learning, sidesOf, summarise, type Progress } from './study';
import {
  hardestWords, learnerStatus, missedLabel, STATUS_LABEL, timeLabel, wordStats,
  type DoneRule, type LearnerRecord, type TestScore,
} from './classReport';
import type { DeckUse } from './deck';
import type { Phrase, ReuseKind } from './reuse';
import { ReuseDialog } from './ReuseDialog';
import './deck-class.css';

// A set given to a class, for the teacher. Who has opened it and who is done (by the rule the
// teacher chose), each learner's practice time and how they answered (what they said they know,
// right with help, right on their own: three separate numbers of cards), answers in a race or a
// game (kept apart: they are play, not recall), the class average for each word, the hardest
// phrases as learners who missed out of learners who tried, a reminder for those who haven't
// started, and a task for the next lesson made from chosen phrases. Progress saved before answers
// were kept this way is labelled as earlier progress. Only the class's teachers read deckProgress
// (firestore.rules).
type DeckRow = { id: string; uid: string; learnerId: string; name: string; cards: Progress; updatedAt: number; firstAt: number; lastAt: number; modes: Record<string, number>; time: number; test: TestScore | null };

const fmt = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const cardsOf = (n: number) => (n === 1 ? '1 card' : `${n} cards`);
const people = (n: number) => (n === 1 ? '1 learner' : `${n} learners`);

export function DeckResults({ classId, deckKey, cfg, cards, use, title, closed }: { classId: string; deckKey: string; cfg: FlashConfig; cards: Card[]; use: DeckUse; title: string; closed?: string }) {
  const { user } = useAuth();
  const params = useParams<{ itemId?: string }>();
  const itemId = deckKey.startsWith('i_') ? deckKey.slice(2) : params.itemId ?? '';
  const who = use.who;
  const rule: DoneRule = use.done ?? { k: 'known' };
  const [rows, setRows] = useState<DeckRow[] | null>(null);
  const [roster, setRoster] = useState<{ id: string; uid: string; name: string }[] | null>(null);
  const [view, setView] = useState<'learners' | 'words'>('learners');
  const [opened, setOpened] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [reuse, setReuse] = useState<{ kind: ReuseKind; ids: string[] } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const announcements = useAnnouncements(classId);
  useEffect(() => onSnapshot(query(collection(db, 'classes', classId, 'deckProgress'), where('deckKey', '==', deckKey)),
    (s) => setRows(s.docs.map((d) => {
      const x = d.data();
      const t = x.test as TestScore | undefined;
      return {
        id: d.id, uid: String(x.uid ?? ''), learnerId: String(x.learnerId ?? ''), name: String(x.name || 'Learner'), cards: (x.cards ?? {}) as Progress,
        updatedAt: Number(x.updatedAt ?? 0), firstAt: Number(x.firstAt ?? 0), lastAt: Number(x.lastAt ?? x.updatedAt ?? 0), modes: (x.modes ?? {}) as Record<string, number>,
        time: Math.max(0, Number(x.time ?? 0) || 0), test: t && typeof t.best === 'number' ? t : null,
      };
    }).sort((a, b) => a.name.localeCompare(b.name))),
    () => setRows([])), [classId, deckKey]);
  useEffect(() => onSnapshot(collection(db, 'classes', classId, 'learners'),
    (s) => setRoster(s.docs.map((d) => ({ id: d.id, uid: String(d.data().authUid ?? ''), name: String(d.data().displayName || 'A learner') })).filter((l) => !l.id.startsWith('preview'))),
    () => setRoster([])), [classId]);
  const ids = useMemo(() => cards.map((c) => c.id), [cards]);
  const phrases = useMemo<Phrase[]>(() => cards.map((c) => { const x = sidesOf(cfg, c); return { id: c.id, front: x.front, back: x.back }; }), [cfg, cards]);
  const records = useMemo<LearnerRecord[]>(() => (rows ?? []).map((r) => ({ cards: r.cards, firstAt: r.firstAt, lastAt: r.lastAt, time: r.time, test: r.test })), [rows]);
  // Each word in the class, counted in learners (never in answers), and the hardest of them.
  const stats = useMemo(() => wordStats(records, ids), [records, ids]);
  const hardest = useMemo(() => hardestWords(stats, 5), [stats]);
  if (!rows || !roster) return <p className="hint">One moment…</p>;
  const front = (id: string) => phrases.find((p) => p.id === id)?.front || 'A picture card';
  // The class list has the learner's name as their teacher knows it; the saved name is a fallback.
  const named = rows.map((r) => ({ ...r, name: roster.find((l) => (r.learnerId && l.id === r.learnerId) || (r.uid && l.uid === r.uid))?.name ?? r.name })).sort((a, b) => a.name.localeCompare(b.name));
  const total = cards.length || 1;
  const recOf = (r: DeckRow): LearnerRecord => ({ cards: r.cards, firstAt: r.firstAt, lastAt: r.lastAt, time: r.time, test: r.test });
  const sumOf = (r: DeckRow) => summarise(r.cards, ids);
  const hardFor = (r: DeckRow) => Object.entries(r.cards).filter(([id, p]) => ids.includes(id) && (p.wrong ?? 0) > 0).sort((a, b) => (b[1].wrong ?? 0) - (a[1].wrong ?? 0)).slice(0, 2).map(([id]) => front(id));
  const modesOf = (r: DeckRow) => MODES.filter((m) => r.modes[m.k]).map((m) => m.label);
  const started = new Set(rows.flatMap((r) => [r.uid, r.learnerId]).filter(Boolean));
  const notStarted = roster.filter((l) => !started.has(l.id) && !started.has(l.uid)).sort((a, b) => a.name.localeCompare(b.name));
  const classSize = Math.max(roster.length, rows.length);
  const done = rows.filter((r) => learnerStatus(rule, recOf(r), ids) === 'done').length;
  const tally = (t: { r: number; w: number }) => `${t.r} of ${t.r + t.w} right`;
  const csv = () => {
    const cell = (v: string | number) => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
    const lines = [['Learner', 'First opened', 'Last opened', 'Cards known', 'Said they know', 'Right with help', 'Right on their own', 'Earlier progress', 'Marked right themselves', 'Nearly right', 'Not answered', 'Cards', 'Ways used', 'Hardest for them', 'Status', 'Practice time (minutes)', 'Best Test score', 'Race answers right', 'Race answers', 'Game answers right', 'Game answers'],
      ...named.map((r) => { const m = sumOf(r); return [r.name, r.firstAt ? new Date(r.firstAt).toISOString().slice(0, 10) : '', r.lastAt ? new Date(r.lastAt).toISOString().slice(0, 10) : '', m.known, m.confidence, m.assisted, m.unaided, m.earlier, m.override, m.near, m.skipped, cards.length, modesOf(r).join('; '), hardFor(r).join('; '), STATUS_LABEL[learnerStatus(rule, recOf(r), ids)], Math.round(r.time / 60000), r.test ? r.test.best : '', m.race.r, m.race.r + m.race.w, m.game.r, m.game.r + m.game.w]; }),
      ...notStarted.map((l) => [l.name, '', '', 0, 0, 0, 0, 0, 0, 0, 0, cards.length, '', '', STATUS_LABEL['not started'], 0, '', 0, 0, 0, 0])];
    downloadCsv('Flashcard progress', lines.map((l) => l.map(cell).join(',')).join('\n'));
  };
  // One reminder, only to the learners who haven't started, through class announcements: it shows
  // on their class page and as a notification on their devices.
  const last = announcements.find((a) => a.deck === deckKey);
  async function remind() {
    if (sending || !notStarted.length || closed) return;
    setSending(true);
    setError('');
    try {
      const link = itemId && location.protocol === 'https:' ? `${location.origin}/learn/${itemId}` : '';
      await postAnnouncement(classId, {
        text: `Your flashcards “${title}” are waiting. Open them from your class page and practise for a few minutes.`,
        ...(link ? { link } : {}), to: notStarted.map((l) => l.id), chime: true, byName: (user?.displayName || 'Teacher').split(' ')[0], deck: deckKey,
      });
      setSent(true);
      showToast(`Reminder sent to ${people(notStarted.length)}.`);
    } catch {
      setError('We couldn’t send the reminder just now. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }
  const reminder = notStarted.length > 0 && who === 'individual' && (
    <button type="button" className="btn deck-remind-b" disabled={sending || !!closed || sent} onClick={() => void remind()}
      data-tip={closed ? closed : last ? `You last sent a reminder on ${fmt(last.sendAt)}` : `Only the ${notStarted.length === 1 ? 'learner who hasn’t' : `${notStarted.length} learners who haven’t`} opened it`}>
      <UiIcon name="bell" size={16} /> {sent ? 'Reminder sent' : sending ? 'Sending…' : `Remind ${people(notStarted.length)}`}
    </button>
  );
  const groups = who === 'groups' && <p className="deck-note">Pairs and groups share one device, so their practice isn’t saved to any learner. To see each learner here, set the cards for individual learners.</p>;
  if (!rows.length) {
    return (
      <div className="ma-empty">
        {who === 'groups' ? <>
          <strong>Pairs and groups aren’t shown here</strong>
          <span className="hint">They share one device, so their practice isn’t saved to any learner. To see each learner here, set the cards for individual learners.</span>
        </> : use.race && who === 'class' ? <>
          <strong>No race with these cards yet</strong>
          <span className="hint">Race in Teach live: choose Activities, then Flashcards race. Each learner’s answers appear here, as race answers.</span>
        </> : <>
          <strong>No one has studied these cards yet</strong>
          <span className="hint">{roster.length ? `${roster.length === 1 ? 'Your learner appears' : `All ${roster.length} learners appear`} here as they start, with how many cards they know.` : 'Learners appear here as they start, with how many cards they know.'}</span>
          {reminder}
          {error && <span className="error" role="alert">{error}</span>}
        </>}
      </div>
    );
  }
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  // The hardest words first: they are the ones to teach again.
  const hardIds = hardest.map((h) => h.id);
  const words = [...stats].sort((a, b) => (hardIds.indexOf(a.id) + 1 || 99) - (hardIds.indexOf(b.id) + 1 || 99) || a.average - b.average);
  const chosen = picked.length ? ids.filter((id) => picked.includes(id)) : hardIds;
  const facts = (r: DeckRow): [string, ReactNode, string?][] => {
    const m = sumOf(r);
    return [
      ['Practice time', timeLabel(r.time), 'A break of more than two minutes isn’t counted'],
      ['Right on their own', cardsOf(m.unaided)],
      ['Right with help', cardsOf(m.assisted), 'The choices were on screen, or the answer had been shown'],
      ['Said they know', cardsOf(m.confidence), '“I know it” in Flashcards, and the ratings in Review'],
      ...(m.earlier > 0 ? [['Earlier progress', cardsOf(m.earlier), 'Saved before ELT Suite kept how each card was answered'] as [string, ReactNode, string]] : []),
      ...(r.test ? [['Best in Test', `${r.test.best}%`] as [string, ReactNode]] : rule.k === 'test' ? [['Best in Test', 'No Test yet'] as [string, ReactNode]] : []),
      ...(m.race.r + m.race.w > 0 ? [['Race', tally(m.race)] as [string, ReactNode]] : []),
      ...(m.game.r + m.game.w > 0 ? [['Games', tally(m.game)] as [string, ReactNode]] : []),
      ['Ways used', modesOf(r).join(', ') || 'None yet'],
    ];
  };
  const bar = (k: number, l = 0) => <span className="st-bar" aria-hidden="true"><i className="k" style={{ width: `${(k / total) * 100}%` }} /><i className="l" style={{ width: `${(l / total) * 100}%` }} /></span>;
  return (
    <div className="deck-results">
      <div className="deck-bar">
        <span className="seg small-seg" role="tablist" aria-label="Show">
          <button type="button" role="tab" aria-selected={view === 'learners'} className={view === 'learners' ? 'on' : ''} onClick={() => setView('learners')}>Learners</button>
          <button type="button" role="tab" aria-selected={view === 'words'} className={view === 'words' ? 'on' : ''} onClick={() => setView('words')}>Words</button>
        </span>
        <span className="deck-bar-t">{rows.length} of {people(classSize)} {rows.length === 1 ? 'has' : 'have'} opened it{done ? `, and ${done === 1 ? '1 is' : `${done} are`} done` : ''}.</span>
        {view === 'learners' ? reminder : chosen.length > 0 && (
          <button type="button" className="btn" onClick={() => setReuse({ kind: 'quiz', ids: chosen })}><UiIcon name="quiz" size={16} /> {picked.length ? `Make a task from ${picked.length === 1 ? 'this word' : `these ${picked.length} words`}` : `Make a task from the ${chosen.length === 1 ? 'hardest word' : `${chosen.length} hardest words`}`}</button>
        )}
        <MoreButton label="More for these results" items={() => [{ label: 'Download as CSV', icon: 'download', onClick: csv }]} />
      </div>
      {groups}
      {error && <p className="error" role="alert">{error}</p>}
      {view === 'learners' ? (
        <div className="deck-tablewrap" role="region" aria-label="Each learner’s progress">
          <table className="deck-table deck-who-t">
            <thead><tr><th scope="col">Learner</th><th scope="col">Last opened</th><th scope="col"><span data-tip="Known means right twice in a row in Learn, Write, Spell or Test">Cards known</span></th><th scope="col">Hardest words</th><th scope="col"><span className="sr-only">More</span></th></tr></thead>
            <tbody>
              {named.map((r) => {
                const m = sumOf(r), l = ids.filter((id) => learning(r.cards[id])).length, on = opened === r.id;
                return (
                  <Fragment key={r.id}>
                    <tr className={'deck-one' + (on ? ' on' : '')} onClick={() => setOpened(on ? '' : r.id)}>
                      <th scope="row" className="deck-name"><span className="deck-name-i"><Avatar name={r.name} seed={r.uid || r.learnerId} size={28} /><span className="deck-name-n">{r.name}</span>{learnerStatus(rule, recOf(r), ids) === 'done' && <span className="deck-done-c"><UiIcon name="check" size={13} /> Done</span>}</span></th>
                      <td data-k="Last opened">{r.lastAt ? fmt(r.lastAt) : ''}</td>
                      <td data-k="Cards known"><span className="deck-known">{bar(m.known, l)}<span className="deck-n">{m.known} of {cards.length}</span></span></td>
                      <td className="deck-hardfor" data-k="Hardest words">{hardFor(r).join(', ')}</td>
                      <td className="deck-more-c"><button type="button" className={'deck-chev' + (on ? ' on' : '')} aria-expanded={on} aria-label={`More about ${r.name}`} onClick={(e) => { e.stopPropagation(); setOpened(on ? '' : r.id); }}><Chevron /></button></td>
                    </tr>
                    {on && <tr className="deck-facts-r"><td colSpan={5}><dl className="deck-facts">{facts(r).map(([k, v, tip]) => <div key={k}><dt data-tip={tip}>{k}</dt><dd>{v}</dd></div>)}</dl></td></tr>}
                  </Fragment>
                );
              })}
              {who === 'individual' && notStarted.map((l) => (
                <tr key={'none-' + l.id} className="deck-row-none">
                  <th scope="row" className="deck-name"><span className="deck-name-i"><Avatar name={l.name} seed={l.uid || l.id} size={28} /><span className="deck-name-n">{l.name}</span></span></th>
                  <td colSpan={4}>Not opened yet</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="deck-tablewrap" role="region" aria-label="Each word in the class">
          <table className="deck-table deck-words">
            <thead><tr><th scope="col"><span className="sr-only">Choose</span></th><th scope="col">Word</th><th scope="col"><span data-tip="Of the learners who have started">Know it</span></th><th scope="col"><span data-tip="Their first answer was wrong">Missed it</span></th></tr></thead>
            <tbody>
              {words.map((s) => {
                const p = phrases.find((x) => x.id === s.id)!, label = p.front || 'A picture card', on = picked.includes(s.id);
                return (
                  <tr key={s.id} className={'deck-one' + (on ? ' on' : '')} onClick={() => toggle(s.id)}>
                    <td className="deck-tick"><input type="checkbox" checked={on} onClick={(e) => e.stopPropagation()} onChange={() => toggle(s.id)} aria-label={`Choose “${label}”`} /></td>
                    <th scope="row" className="deck-word"><span className="deck-word-f">{label}</span>{p.back && <span className="deck-word-b">{p.back}</span>}</th>
                    <td data-k="Know it"><span className="deck-known"><span className="st-bar" aria-hidden="true"><i className="k" style={{ width: `${(s.known / Math.max(1, s.started)) * 100}%` }} /><i className="l" style={{ width: `${Math.max(0, s.average - s.known / Math.max(1, s.started)) * 100}%` }} /></span><span className="deck-n">{s.known} of {s.started}</span></span></td>
                    <td data-k="Missed it" className="deck-missed">{s.tried ? <span title={missedLabel(s)}>{s.missed} of {s.tried}</span> : <span className="hint">No answers yet</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {reuse && <ReuseDialog classId={classId} itemId={itemId} setTitle={title} phrases={phrases} chosen={reuse.ids} kind={reuse.kind} onClose={() => setReuse(null)} />}
    </div>
  );
}
