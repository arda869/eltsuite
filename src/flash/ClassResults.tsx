import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { postAnnouncement, useAnnouncements } from '../lib/announce';
import type { Card, FlashConfig } from '../lib/flash';
import { downloadCsv } from '../lib/survey';
import { UiIcon } from '../components/UiIcon';
import { MODES } from './Modes';
import { learning, sidesOf, summarise, type Progress } from './study';
import {
  averageTime, doneLabel, hardestWords, learnerStatus, missedLabel, missedShort, STATUS_LABEL, timeLabel, wordStats,
  type DoneRule, type LearnerRecord, type TestScore,
} from './classReport';
import type { DeckUse } from './deck';
import type { Phrase, ReuseKind } from './reuse';
import { ReuseDialog } from './ReuseDialog';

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
const listNames = (n: string[]) => (n.length <= 1 ? n.join('') : n.length <= 4 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : `${n.slice(0, 3).join(', ')} and ${n.length - 3} more`);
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
  const [picked, setPicked] = useState<string[]>([]);
  const [reuse, setReuse] = useState<{ kind: ReuseKind; ids: string[] } | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(0);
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
  const played = named.some((r) => { const m = sumOf(r); return m.race.r + m.race.w + m.game.r + m.game.w > 0; });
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
      setSent(notStarted.length);
    } catch {
      setError('We couldn’t send the reminder just now. Check your connection and try again.');
    } finally {
      setSending(false);
    }
  }
  const reminder = notStarted.length > 0 && who === 'individual' && (
    <div className="deck-remind">
      <button type="button" className="btn small-btn" disabled={sending || !!closed || sent > 0} onClick={() => void remind()}>
        <UiIcon name="bell" size={14} /> {sending ? 'Sending…' : notStarted.length === 1 ? 'Send them a reminder' : `Send ${notStarted.length} reminders`}
      </button>
      {closed ? <span className="hint">{closed}</span>
        : sent > 0 ? <span className="hint" role="status">Reminder sent to {people(sent)}. It’s on their class page now.</span>
        : last ? <span className="hint">You last sent a reminder on {fmt(last.sendAt)}.</span>
        : <span className="hint">Only {notStarted.length === 1 ? 'this learner gets' : `these ${notStarted.length} learners get`} it, as a class announcement.</span>}
    </div>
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
  return (
    <div className="deck-results">
      <div className="deck-sum">
        <ul aria-label="This set in the class">
          <li><b>{rows.length} of {classSize}</b> have opened it</li>
          <li><b>{done} of {classSize}</b> are done <span className="deck-sum-r">({doneLabel(rule)})</span></li>
          <li><b>{timeLabel(averageTime(records))}</b> average practice</li>
          <li><b>{cards.length}</b> {cards.length === 1 ? 'card' : 'cards'}</li>
        </ul>
      </div>
      <div className="deck-bar">
        <span className="seg small-seg" role="tablist" aria-label="Show">
          <button type="button" role="tab" aria-selected={view === 'learners'} className={view === 'learners' ? 'on' : ''} onClick={() => setView('learners')}>Learners</button>
          <button type="button" role="tab" aria-selected={view === 'words'} className={view === 'words' ? 'on' : ''} onClick={() => setView('words')}>Words</button>
        </span>
        <button type="button" className="btn small-btn" onClick={csv}>Download as CSV</button>
      </div>
      {groups}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="deck-main">
        {view === 'learners' ? (
        <div className="deck-tablewrap" role="region" aria-label="Each learner’s progress" tabIndex={0}>
        <table className="deck-table">
          <thead><tr><th scope="col">Learner</th><th scope="col">Last opened</th><th scope="col">Cards known</th><th scope="col" className="deck-num">Said they know</th><th scope="col" className="deck-num">Right with help</th><th scope="col" className="deck-num">Right on their own</th><th scope="col" className="deck-num">Practice time</th>{played && <th scope="col">Race and games</th>}<th scope="col">Ways used</th><th scope="col">Hardest for them</th></tr></thead>
          <tbody>
            {named.map((r) => {
              const m = sumOf(r), k = m.known, l = ids.filter((id) => learning(r.cards[id])).length;
              const st = learnerStatus(rule, recOf(r), ids);
              return (
                <tr key={r.id}>
                  <th scope="row" className="deck-name">
                    <span className="deck-name-n">{r.name}</span>
                    <span className={'deck-status ' + (st === 'done' ? 'done' : 'started')}>{STATUS_LABEL[st]}</span>
                    {rule.k === 'test' && <span className="deck-test">{r.test ? `Best in Test: ${r.test.best}%` : 'No Test yet'}</span>}
                  </th>
                  <td className="hint">{r.lastAt ? fmt(r.lastAt) : ''}</td>
                  <td>
                    <span className="deck-known">
                      <span className="st-bar" aria-hidden="true"><i className="k" style={{ width: `${(k / total) * 100}%` }} /><i className="l" style={{ width: `${(l / total) * 100}%` }} /></span>
                      <span className="deck-n">{k} of {cards.length}</span>
                    </span>
                    {m.earlier > 0 && <span className="deck-earlier">Earlier progress: {m.earlier} {m.earlier === 1 ? 'card' : 'cards'}</span>}
                  </td>
                  <td className="deck-num" data-k="Said they know">{m.confidence}</td>
                  <td className="deck-num" data-k="Right with help">{m.assisted}</td>
                  <td className="deck-num" data-k="Right on their own">{m.unaided}</td>
                  <td className="deck-num deck-time" data-k="Practice time">{timeLabel(r.time)}</td>
                  {played && <td className="deck-played" data-k="Race and games">{m.race.r + m.race.w > 0 && <span>Race: {tally(m.race)}</span>}{m.game.r + m.game.w > 0 && <span>Games: {tally(m.game)}</span>}{m.race.r + m.race.w + m.game.r + m.game.w === 0 && <span className="hint">None</span>}</td>}
                  <td className="deck-ways">{modesOf(r).join(', ') || <span className="hint">None yet</span>}</td>
                  <td className="deck-hardfor">{hardFor(r).join(', ') || <span className="hint">None</span>}</td>
                </tr>
              );
            })}
            {who === 'individual' && notStarted.map((l) => (
              <tr key={'none-' + l.id} className="deck-row-none">
                <th scope="row" className="deck-name"><span className="deck-name-n">{l.name}</span><span className="deck-status none">{STATUS_LABEL['not started']}</span></th>
                <td className="hint">Not opened yet</td>
                <td><span className="deck-known"><span className="st-bar" aria-hidden="true" /><span className="deck-n">0 of {cards.length}</span></span></td>
                <td className="deck-num" data-k="Said they know">0</td>
                <td className="deck-num" data-k="Right with help">0</td>
                <td className="deck-num" data-k="Right on their own">0</td>
                <td className="deck-num deck-time" data-k="Practice time">{timeLabel(0)}</td>
                {played && <td className="deck-played" data-k="Race and games"><span className="hint">None</span></td>}
                <td className="deck-ways"><span className="hint">None yet</span></td>
                <td className="deck-hardfor"><span className="hint">None</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="deck-foot">
          <p className="hint">A card is known when it has been answered right twice in a row in Learn, Write, Spell or Test. “I know it” in Flashcards and the ratings in Review count as Said they know. Right with help means choices were on screen or the answer had been shown. The numbers are cards.</p>
          <p className="hint">Practice time is the time a learner spends answering. A break of more than two minutes isn’t counted.{played ? ' Answers in a race or in Match are play: they are shown apart and never count as right on their own.' : ''}</p>
          {named.some((r) => sumOf(r).earlier > 0) && <p className="hint">Earlier progress was saved before ELT Suite kept how each card was answered. It counts in Cards known as it was saved, but we can’t say whether it was with help or on their own.</p>}
        </div>
        </div>
        ) : (
        <div className="deck-tablewrap" role="region" aria-label="Each word in the class" tabIndex={0}>
          <div className="deck-pickbar">
            <span className="hint" role="status">{picked.length ? `${picked.length === 1 ? '1 phrase' : `${picked.length} phrases`} chosen.` : 'Tick the phrases you want in a task for the next lesson.'}</span>
            <button type="button" className="btn small-btn primary" disabled={!picked.length} onClick={() => setReuse({ kind: 'quiz', ids: ids.filter((id) => picked.includes(id)) })}>{picked.length > 1 ? `Make a task from these ${picked.length}` : 'Make a task from these'}</button>
          </div>
          <table className="deck-table deck-words">
            <thead><tr><th scope="col"><span className="sr-only">Choose</span></th><th scope="col">Phrase</th><th scope="col">Class average</th><th scope="col">Learners who missed it</th></tr></thead>
            <tbody>
              {stats.map((s) => {
                const p = phrases.find((x) => x.id === s.id)!;
                const label = p.front || 'A picture card';
                return (
                  <tr key={s.id}>
                    <td className="deck-tick"><input type="checkbox" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} aria-label={`Choose “${label}”`} /></td>
                    <th scope="row" className="deck-word"><span className="deck-word-f">{label}</span>{p.back && <span className="deck-word-b">{p.back}</span>}</th>
                    <td data-k="Class average">
                      <span className="deck-known">
                        <span className="st-bar" aria-hidden="true"><i className="k" style={{ width: `${Math.round(s.average * 100)}%` }} /></span>
                        <span className="deck-n">{Math.round(s.average * 100)}%</span>
                      </span>
                      <span className="deck-earlier">{s.known} of {s.started} know it</span>
                    </td>
                    <td data-k="Missed" className="deck-missed">{s.tried ? missedLabel(s) : <span className="hint">No one has answered it yet</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="deck-foot">
            <p className="hint">The class average is how well the learners who have started know the phrase: 100% when every one of them knows it, half for one right answer. A learner missed a phrase when their first answer to it was wrong, so one learner who gets it wrong six times counts once.</p>
          </div>
        </div>
        )}
        <aside className="deck-side">
          {hardest.length > 0 && (
            <div className="deck-hard">
              <strong>Hardest in this class</strong>
              <ol>{hardest.map((h) => <li key={h.id}><span>{front(h.id)}</span><span className="hint" title={missedLabel(h)}>{missedShort(h)}</span></li>)}</ol>
              <p className="hint deck-hard-n">Learners who missed it, out of learners who tried.</p>
              <button type="button" className="btn small-btn" onClick={() => setReuse({ kind: 'quiz', ids: hardest.map((h) => h.id) })}><UiIcon name="plus" size={14} /> Make a quick quiz from these</button>
            </div>
          )}
          {notStarted.length > 0 && (
            <div className="deck-hard deck-not">
              <strong>Not started</strong>
              <p className="hint">{listNames(notStarted.map((l) => l.name))} {notStarted.length === 1 ? 'hasn’t' : 'haven’t'} opened the set yet.</p>
              {reminder}
            </div>
          )}
        </aside>
      </div>
      {reuse && <ReuseDialog classId={classId} itemId={itemId} setTitle={title} phrases={phrases} chosen={reuse.ids} kind={reuse.kind} onClose={() => setReuse(null)} />}
    </div>
  );
}
