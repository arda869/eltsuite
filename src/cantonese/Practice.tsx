import { useEffect, useMemo, useRef, useState } from 'react';
import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import { levelOf, replyCard, sayLevel, type Did } from '../../functions/cantonese/levels.js';
import { UiIcon } from '../components/UiIcon';
import { sessionId, type Attempt } from '../flash/evidence';
import { whenLabel } from '../flash/review';
import { useCardSwipe } from '../flash/swipeCard';
import { replyWords, suggest, wantsReplies, type Book, type Hard, type Phrase } from './data';
import { Exchange } from './Exchange';
import { listenNext } from './figures';
import { NoteText } from './Notes';
import { knownOf, useStudies, type Doing } from './log';
import { LevelMark, Marked, Meaning, useBar } from './parts';
import { askAgain, cardOf, cardsIn, othersFor, planOf, readyIn, type Item, type Kind, type Way } from './plan';
import { useRowSounds } from './rowSounds';
import { SayIt } from './SayIt';
import { Used } from './Used';
import { Matching } from './Matching';
import { after, type SayProgress, type Side } from './spacing';
import './cantonese.css';

// Practice: what is due first, in several short ways. Saying a phrase, following it by ear and reading its characters each
// have their own spacing. A new phrase is taught before it is asked. Everything done is a line in the log. Nothing is counted
// up as a score.

const DID: Record<Way, Did> = { meet: 'met', say: 'flashcard-say', understand: 'flashcard-understand', read: 'flashcard-read', choice: 'choice', reply: 'reply-heard' };
const ASK: Record<Exclude<Way, 'meet' | 'reply'>, string> = { say: 'How do you say this?', understand: 'What does this mean?', read: 'What does this say?', choice: 'What does this mean?' };
const sideOf = (way: Way): Side => (way === 'say' ? 'say' : way === 'read' ? 'read' : 'hear');
const levelIn = (side: Side, p: SayProgress | undefined) => (side === 'say' ? sayLevel(p) : levelOf(p));
/** What the spacing knows it by: the phrase, or one of its replies. */
const cardIdOf = (item: Exclude<Item, { way: 'match' }>) => (item.reply ? replyCard(item.id, item.reply) : item.id);
type Done = { side: Side; id: string; reply?: string };
type Last = { at: number; items: Item[]; done: string[]; id: string; side: Side; was: SayProgress | undefined; doing: Doing };

export function Practice({ uid, book, tag, kind, onDone, onOver }: { uid: string; book: Book; tag: string; kind: Kind; onDone: () => void; /** All of it is done: what was learned can go to the sheet. */ onOver: () => void }) {
  const studies = useStudies(), { log } = studies, from = useMemo(() => book.phrases.filter((p) => !tag || p.tags.includes(tag)), [book.phrases, tag]), plan = () => planOf(from, knownOf(studies), kind);
  const [items, setItems] = useState(plan), [at, setAt] = useState(0), [done, setDone] = useState<string[]>([]), [turned, setTurned] = useState(false), [chosen, setChosen] = useState<string | null>(null), [last, setLast] = useState<Last | null>(null), [bar, setBar] = useBar();
  /** What the recording on this card showed, and whether there is one. */
  const [said, setSaid] = useState<{ missed: boolean } | null>(null);
  const item = items[at], phrase = item && item.way !== 'match' ? book.phrases.find((p) => p.id === item.id) : undefined, reply = item && item.way !== 'match' ? phrase?.replies?.find((r) => r.id === item.reply) : undefined, lost = !!item && item.way !== 'match' && (!phrase || (item.way === 'reply' && !reply)), over = at >= items.length, all = useMemo(() => cardsIn(items), [items]);
  const session = useRef(sessionId()), turn = useRef(0), began = useRef(log.seconds), doing = useRef<Doing | null>(null), did = useRef(new Map<string, Done>()), hard = useRef<Hard[]>([]), card = useRef<HTMLDivElement>(null), scroll = useRef<HTMLDivElement>(null);

  // One that was deleted meanwhile is passed over.
  useEffect(() => { if (lost) go(item); }, [item, lost, at]); // eslint-disable-line react-hooks/exhaustive-deps
  const key = item ? `${at}-${item.key}` : '';
  useEffect(() => { scroll.current?.scrollTo(0, 0); card.current?.closest('.page-frame')?.scrollTo(0, 0); if (phrase && !lost && item && item.way !== 'match' && !(doing.current && !doing.current.ended)) doing.current = log.begin(reply ? replyWords(phrase, reply) : phrase, DID[item.way], { side: sideOf(item.way), ...(reply ? { reply: reply.id } : {}), ...(item.way === 'read' ? { read: true } : {}) }); }, [key, !!phrase]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useRef(() => {});
  // What people say back is looked for once a phrase has been practised, a few phrases at a time, and is there the next time.
  const lacking = useRef(new Set<string>()), askedFor = useRef(new Set<string>());
  const askReplies = (all: boolean) => { const ids = [...lacking.current]; if (!ids.length || (!all && ids.length < 5)) return; const some = ids.slice(0, 5); some.forEach((id) => { lacking.current.delete(id); askedFor.current.add(id); }); void suggest({ phrases: some }).catch((e) => console.error(e)); };
  const ended = useRef(false);
  finish.current = () => { if (ended.current) return; ended.current = true; askReplies(true); last?.doing.end(); if (!over) doing.current?.drop(); if (did.current.size) log.begin(null, 'session', { seconds: log.seconds - began.current }).end(); };
  useEffect(() => { ended.current = false; return () => finish.current(); }, []);
  useEffect(() => { if (over && items.length) { finish.current(); onOver(); } }, [over]); // eslint-disable-line react-hooks/exhaustive-deps

  /** On to the next one. finished: this card is done, so the count goes up. */
  const go = (finished?: Item) => { if (finished && finished.way !== 'meet') setDone((d) => [...new Set([...d, cardOf(finished)])]); setTurned(false); setChosen(null); setSaid(null); setAt((n) => n + 1); };
  /** → whether the card is done: one that didn't come is asked again. */
  const grade = (good: boolean, result: string, by: 'self' | 'choice' = 'self') => {
    if (!phrase || !item || item.way === 'match') return true;
    const id = cardIdOf(item), side = sideOf(item.way), study = studies[side], was = study.progress[id] as SayProgress | undefined, a: Attempt = { id: `${session.current}-${++turn.current}`, card: id, mode: 'learn', kind: by, dir: side === 'say' ? 'back' : 'front', help: by === 'choice' ? 'choices' : 'none', out: by === 'choice' ? (good ? 'right' : 'wrong') : good ? 'good' : 'again' };
    const next = after(side, was, a, { missed: !!said?.missed });
    study.putBack(id, next);
    if (wantsReplies(phrase) && !askedFor.current.has(phrase.id)) { lacking.current.add(phrase.id); askReplies(false); }
    last?.doing.end();
    const mine = doing.current!; doing.current = null;
    mine.note({ result, level: levelIn(side, next) }); mine.pause();
    setLast({ at, items, done, id, side, was, doing: mine });
    did.current.set(`${side}-${id}`, { side, id: phrase.id, reply: item.reply });
    if (good) return true;
    const more = askAgain(items, at);
    setItems(more);
    return more === items;
  };
  const answer = (good: boolean) => { const finished = grade(good, good ? (said?.missed ? 'nearly' : 'got it') : 'again'); go(finished ? item : undefined); };
  const choose = useRef(true);
  const met = () => { grade(true, ''); go(item); };
  const back = () => {
    if (!last) return;
    studies[last.side].putBack(last.id, last.was);
    doing.current?.drop(); doing.current = last.doing;
    last.doing.note({ result: '' }); last.doing.go();
    did.current.delete(`${last.side}-${last.id}`);
    setItems(last.items); setDone(last.done); setAt(last.at); setSaid(null); setTurned(!['choice', 'meet', 'reply'].includes(last.items[last.at].way)); setChosen(null); setLast(null);
  };
  const way = item?.way, asks = way !== 'choice' && way !== 'reply' && way !== 'meet' && way !== 'match';
  useCardSwipe(card, turned && !!phrase && asks, { done: (way) => answer(way > 0), may: (e) => !(e.target as Element).closest('.cy-pic, .cy-time, button') }, key + turned);
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (!phrase || e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement).closest('input, textarea, dialog, [role="dialog"]')) return;
    const press = e.key === 'Enter' || e.key === ' ', onButton = (e.target as HTMLElement).closest('button');
    if (way === 'choice' || way === 'reply') { if (chosen && press && !onButton) { e.preventDefault(); go(choose.current ? item : undefined); } return; }
    if (way === 'meet') return;
    if (!turned && press && !onButton) { e.preventDefault(); setTurned(true); }
    else if (turned && (e.key === '1' || e.key === 'ArrowLeft')) { e.preventDefault(); answer(false); }
    else if (turned && (e.key === '2' || e.key === 'ArrowRight')) { e.preventDefault(); answer(true); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  if (!items.length) return <div className="cy-none"><h2>Nothing to practise yet</h2><p>{kind === 'match' ? 'Matching needs three phrases at least.' : kind === 'reply' ? 'Practise a few phrases first. Then you’ll find here what people say back to them.' : 'Add a phrase first. You can practise it as soon as its Jyutping is there.'}</p><button type="button" className="btn primary" onClick={onDone}>Back to your phrases</button></div>;
  if (over || !way) return <Over book={book} from={from} did={[...did.current.values()]} many={all.length} hard={hard.current} seconds={log.seconds - began.current} onDone={onDone} onMore={() => { session.current = sessionId(); ended.current = false; began.current = log.seconds; did.current = new Map(); hard.current = []; setLast(null); setDone([]); setItems(plan()); setAt(0); }} kind={kind} />;
  const show = turned || !!chosen || way === 'meet', wrong = chosen && chosen !== phrase?.id ? book.phrases.find((p) => p.id === chosen) : undefined;
  return (
    <div className="cy-run">
      <div className="cy-runhead">
        <span className="cy-count"><b>{done.length}</b> of {all.length} done</span>
        <span className="cy-runline" aria-hidden="true"><i style={{ width: `${(done.length / all.length) * 100}%` }} /></span>
        <button type="button" className="cy-link" disabled={!last} onClick={back}><UiIcon name="undo" size={18} />Undo</button>
      </div>
      <div className="cy-scroll" ref={scroll}>
        <div className="cy-card" ref={card}>
          <div className="fc cy-paper" key={key}>
            <span className="st-way know" aria-hidden="true">Got it</span><span className="st-way learn" aria-hidden="true">Again</span>
            {way === 'match' ? <Matching key={key} phrases={(item as { ids: string[] }).ids.map((id) => book.phrases.find((p) => p.id === id)!).filter(Boolean)} settings={book.settings} uid={uid} onDone={() => go(item)} />
              : phrase && reply ? <Exchange key={key} uid={uid} p={phrase} r={reply} book={book} bar={bar} answered={chosen} onNext={() => go(choose.current ? item : undefined)} onHard={(h) => hard.current.push(...h)} onAnswer={(meaning, right) => { setChosen(meaning); choose.current = grade(right, right ? 'right' : 'wrong', 'choice'); }} />
              : phrase && way !== 'reply' && <>
                <header className={'cy-top' + (!show && way !== 'choice' && way !== 'understand' ? ' is-front' : '')}>
                  {way === 'meet' && <p className="cy-ask">A new phrase</p>}
                  {!show && <p className="cy-ask">{ASK[way as 'say']}</p>}
                  {(way === 'say' || show) && <Meaning as="h1" english={phrase.english} />}
                  {chosen && !wrong && <p className="cy-ask" role="status">That’s the one.</p>}
                  {way === 'read' && !show && <p className="cy-chunk" lang="yue-Hant-HK">{phrase.text}</p>}
                </header>
                {wrong && <Mixed uid={uid} p={wrong} voice={book.settings.voice} />}
                {way === 'read' && !show ? null : <SayIt key={key} uid={uid} p={phrase} settings={book.settings} learn={way === 'read' || phrase.learn} practising auto={way !== 'say' || show} bar={bar}
                  front={show ? null : way === 'say' ? 'say' : 'hear'} onShow={way === 'choice' ? undefined : () => setTurned(true)} onSaid={(s) => { setSaid({ missed: s.missed }); hard.current.push(...s.hard); }}
                  foot={!show ? undefined : way === 'meet' ? <button type="button" className={'btn cy-next' + (said ? ' primary' : '')} onClick={met}>Next</button>
                    : way === 'choice' ? <button type="button" className="btn primary cy-next" onClick={() => go(choose.current ? item : undefined)}>Next</button>
                      : <Grades good={phraseBack(studies[sideOf(way)].progress[phrase.id], sideOf(way), !!said?.missed)} missed={!!said?.missed} onGrade={answer} />} />}
                {way === 'choice' && !show && <Meanings p={phrase} all={book.phrases} onChoose={(id) => { setChosen(id); choose.current = grade(id === phrase.id, id === phrase.id ? 'right' : 'wrong', 'choice'); }} />}
                {way === 'say' && show && <Used uid={uid} p={phrase} />}
                {show && [phrase.mine, phrase.note].filter(Boolean).map((n) => <p key={n} className="cy-note is-mid"><NoteText uid={uid} p={phrase} note={n!} phrases={book.phrases} voice={book.settings.voice} /></p>)}
              </>}
          </div>
        </div>
      </div>
      <div className="cy-bar is-run" ref={setBar}>{way === 'read' && !show && <button type="button" className="btn primary cy-next" onClick={() => setTurned(true)}>Show</button>}</div>
    </div>
  );
}
/** When it would come back. */
const phraseBack = (was: SayProgress | undefined, side: Side, missed: boolean) => whenLabel(after(side, was, { id: '', card: '', mode: 'learn', kind: 'self', dir: 'back', help: 'none', out: 'good' }, { missed }).due);

/** After a recording with something in it, saying it again is the thing to do. “Got it” stays, quietly, and the phrase comes back tomorrow. */
function Grades({ good, missed, onGrade }: { good: string; missed: boolean; onGrade: (good: boolean) => void }) {
  return (
    <div className="cy-grades" role="group" aria-label="Did you know it?">
      <button type="button" onClick={() => onGrade(false)}>Again<small>in a moment</small></button>
      <button type="button" className={missed ? '' : 'is-good'} onClick={() => onGrade(true)}>Got it<small>{good}</small></button>
    </div>
  );
}
function Meanings({ p, all, onChoose }: { p: Phrase; all: Phrase[]; onChoose: (id: string) => void }) {
  const list = useMemo(() => [p, ...othersFor(p, all)].map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="cy-options" role="group" aria-label="Choose the meaning">{list.map((x) => <button key={x.id} type="button" onClick={() => onChoose(x.id)}>{meaningsOf(x.english).first}</button>)}</div>;
}
/** The phrase that was chosen by mistake, to hear the two one after the other. */
function Mixed({ uid, p, voice }: { uid: string; p: Phrase; voice?: string }) {
  const sounds = useRowSounds(uid, useMemo(() => [p], [p]), voice, true), first = meaningsOf(p.english).first, on = sounds.on?.id === p.id;
  return <div className="cy-mixed" role="status"><span>You chose “{first}”. That sounds like this:</span><button type="button" className={'cy-play' + (on ? ' on' : '')} aria-label={`${on ? 'Stop' : 'Play'} “${first}”`} onClick={() => void sounds.press(p)}><UiIcon name={on ? 'pause' : 'play'} size={20} /></button><b>{p.jyutping}</b></div>;
}
function Over({ book, from, did, many, hard, seconds, kind, onDone, onMore }: { book: Book; from: Phrase[]; did: Done[]; many: number; hard: Hard[]; seconds: number; kind: Kind; onDone: () => void; onMore: () => void }) {
  const studies = useStudies(), ready = readyIn(from, knownOf(studies), kind === 'match' ? 'mix' : kind), m = Math.round(seconds / 60), more = ready.due + ready.fresh > 0, next = listenNext(hard);
  const WHAT: Record<Side, string> = { say: 'Say it', hear: 'Follow it', read: 'Read it' };
  return (
    <div className="cy-over">
      <h1>{more ? 'Done for now' : 'All done for now'}</h1>
      <p>{many === 1 ? '1 done' : `All ${many} done`} in {m < 1 ? 'less than a minute' : m === 1 ? 'a minute' : `${m} minutes`}. {more ? 'There is more if you want it.' : ready.next ? `More comes back ${whenLabel(ready.next)}.` : ''}</p>
      {next && <p className="cy-nexttime">{next}</p>}
      <div className="cy-overdo"><button type="button" className="btn primary" onClick={onDone}>Back to your phrases</button>{(more || kind === 'match') && <button type="button" className="btn" onClick={onMore}>Practise more</button>}</div>
      <ul className="cy-overlist">{did.map(({ id, side, reply }) => { const p = book.phrases.find((x) => x.id === id), x = reply ? p?.replies?.find((r) => r.id === reply) : p, card = reply ? replyCard(id, reply) : id; return p && x && <li key={card + side}><Marked jyutping={x.jyutping} text={side === 'read' ? x.text : undefined} /><span>{meaningsOf(x.english).first}{reply && ', somebody answers'}</span><span className="cy-overlevel"><small>{WHAT[side]}</small><LevelMark of={studies[side].progress[card]} say={side === 'say'} when /></span></li>; })}</ul>
    </div>
  );
}
