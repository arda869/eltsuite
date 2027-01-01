import { useEffect, useMemo, useRef, useState } from 'react';
import { meaningsOf, syllablesOf, toneOf } from '../../functions/cantonese/jyutping.js';
import { levelOf, type Did } from '../../functions/cantonese/levels.js';
import { UiIcon } from '../components/UiIcon';
import { applyAttempt, sessionId, type Attempt, type CardProgress } from '../flash/evidence';
import { comesBack, whenLabel } from '../flash/review';
import { useCardSwipe } from '../flash/swipeCard';
import { change, type Book, type Phrase } from './data';
import { useStudies, type Doing } from './log';
import { LevelMark, Meaning } from './parts';
import { askAgain, othersFor, planOf, readyIn, type Item, type Kind, type Way } from './plan';
import { SayIt } from './SayIt';
import { Matching } from './Matching';
import { isShort, ToneMark } from './ToneMark';
import './cantonese.css';

// Practice: what is due first, in several short ways. Saying a phrase and hearing one move the same spacing on; reading its
// characters has its own. Everything done is a line in the log. Nothing is counted up as a score.

const DID: Record<Way, Did> = { say: 'flashcard-say', understand: 'flashcard-understand', read: 'flashcard-read', choice: 'choice' };
const ASK: Record<Way, string> = { say: 'How do you say this?', understand: 'What does this mean?', read: 'What does this say?', choice: 'What does this mean?' };
type Last = { at: number; items: Item[]; id: string; set: 'speak' | 'read'; was: CardProgress | undefined; doing: Doing };

export function Practice({ uid, book, tag, kind, onDone, onOver }: { uid: string; book: Book; tag: string; kind: Kind; onDone: () => void; /** All of it is done: what was learned can go to the sheet. */ onOver: () => void }) {
  const { log, speak, read } = useStudies(), from = useMemo(() => book.phrases.filter((p) => !tag || p.tags.includes(tag)), [book.phrases, tag]);
  const [items, setItems] = useState(() => planOf(from, speak.progress, read.progress, kind)), [at, setAt] = useState(0), [turned, setTurned] = useState(false), [chosen, setChosen] = useState<string | null>(null), [last, setLast] = useState<Last | null>(null), [bar, setBar] = useState<HTMLElement | null>(null);
  const item = items[at], phrase = item && item.way !== 'match' ? book.phrases.find((p) => p.id === item.id) : undefined, over = at >= items.length, study = item?.way === 'read' ? read : speak;
  const session = useRef(sessionId()), turn = useRef(0), began = useRef(log.seconds), doing = useRef<Doing | null>(null), did = useRef(new Map<string, { way: Way; again: boolean }>()), place = useRef<HTMLDivElement>(null);

  // One that was deleted meanwhile is passed over.
  useEffect(() => { if (item && item.way !== 'match' && !phrase) setAt(at + 1); }, [item, phrase, at]);
  const key = item ? `${at}-${item.key}` : '';
  useEffect(() => { if (phrase && item && item.way !== 'match' && !(doing.current && !doing.current.ended)) doing.current = log.begin(phrase, DID[item.way], item.way === 'read' ? { read: true } : {}); }, [key, !!phrase]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = useRef(() => {});
  const ended = useRef(false);
  finish.current = () => { if (ended.current) return; ended.current = true; last?.doing.end(); if (!over) doing.current?.drop(); if (did.current.size) log.begin(null, 'session', { seconds: log.seconds - began.current }).end(); };
  useEffect(() => { ended.current = false; return () => finish.current(); }, []);
  useEffect(() => { if (over && items.length) { finish.current(); onOver(); } }, [over]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = () => { setTurned(false); setChosen(null); setAt((n) => n + 1); };
  const grade = (good: boolean, result: string, kindOf: 'self' | 'choice' = 'self') => {
    if (!phrase || !item || item.way === 'match') return;
    const set = item.way === 'read' ? 'read' : 'speak', was = study.progress[phrase.id], a: Attempt = { id: `${session.current}-${++turn.current}`, card: phrase.id, mode: 'learn', kind: kindOf, dir: item.way === 'say' ? 'back' : 'front', help: kindOf === 'choice' ? 'choices' : 'none', out: kindOf === 'choice' ? (good ? 'right' : 'wrong') : good ? 'good' : 'again' };
    study.record(a);
    last?.doing.end();
    const mine = doing.current!; doing.current = null;
    mine.note({ result, level: levelOf(applyAttempt(was, a)), ...(set === 'read' ? { read: true } : {}) }); mine.pause();
    setLast({ at, items, id: phrase.id, set, was, doing: mine });
    const before = did.current.get(`${set}-${phrase.id}`);
    did.current.set(`${set}-${phrase.id}`, { way: item.way, again: !good || !!before?.again });
    if (!good) setItems(askAgain(items, at));
  };
  const answer = (good: boolean) => { grade(good, good ? 'got it' : 'again'); go(); };
  const back = () => {
    if (!last) return;
    (last.set === 'read' ? read : speak).putBack(last.id, last.was);
    doing.current?.drop(); doing.current = last.doing;
    last.doing.note({ result: '' }); last.doing.go();
    did.current.delete(`${last.set}-${last.id}`);
    setItems(last.items); setAt(last.at); setTurned(last.items[last.at].way !== 'choice'); setChosen(null); setLast(null);
  };
  useCardSwipe(place, turned && !!phrase && item?.way !== 'choice', { done: (way) => answer(way > 0), may: (e) => !(e.target as Element).closest('.cy-pic, .cy-time, button') }, key + turned);
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (!phrase || e.ctrlKey || e.metaKey || e.altKey || e.repeat || (e.target as HTMLElement).closest('input, textarea, dialog, [role="dialog"]')) return;
    const press = e.key === 'Enter' || e.key === ' ', onButton = (e.target as HTMLElement).closest('button');
    if (item?.way === 'choice') { if (chosen && press && !onButton) { e.preventDefault(); go(); } return; }
    if (!turned && press && !onButton) { e.preventDefault(); setTurned(true); }
    else if (turned && (e.key === '1' || e.key === 'ArrowLeft')) { e.preventDefault(); answer(false); }
    else if (turned && (e.key === '2' || e.key === 'ArrowRight')) { e.preventDefault(); answer(true); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f); }, []);

  if (!items.length) return <div className="cy-none"><h2>Nothing to practise yet</h2><p>{kind === 'match' ? 'Matching needs three phrases at least.' : 'Add a phrase first. You can practise it as soon as its Jyutping is there.'}</p><button type="button" className="btn primary" onClick={onDone}>Back to your phrases</button></div>;
  if (over) return <Over book={book} from={from} did={did.current} seconds={log.seconds - began.current} onDone={onDone} onMore={() => { session.current = sessionId(); ended.current = false; began.current = log.seconds; did.current = new Map(); setLast(null); setItems(planOf(from, speak.progress, read.progress, kind)); setAt(0); }} kind={kind} />;
  const way = item.way, show = turned || !!chosen, progress = phrase && study.progress[phrase.id];
  return (
    <div className="cy-run">
      <div className="cy-runhead">
        <span className="cy-count"><b>{at}</b> of {items.length} done</span>
        <span className="cy-runline" aria-hidden="true"><i style={{ width: `${(at / items.length) * 100}%` }} /></span>
        <button type="button" className="cy-link" disabled={!last} onClick={back}><UiIcon name="undo" size={18} />Undo</button>
      </div>
      <div className="cy-card" ref={place}>
        <div className="fc cy-paper" key={key}>
          <span className="st-way know" aria-hidden="true">Got it</span><span className="st-way learn" aria-hidden="true">Again</span>
          {way === 'match' ? <Matching key={key} phrases={item.ids.map((id) => book.phrases.find((p) => p.id === id)!).filter(Boolean)} settings={book.settings} uid={uid} onDone={go} />
            : phrase && <>
              <header className={'cy-top' + (!show && (way === 'say' || way === 'read') ? ' is-front' : '')}>
                {!show && <p className="cy-ask">{ASK[way]}</p>}
                {(way === 'say' || show) && <Meaning as="h1" english={phrase.english} />}
                {chosen && <p className="cy-ask" role="status">{chosen === phrase.id ? 'That’s the one.' : `You chose “${meaningsOf(book.phrases.find((p) => p.id === chosen)?.english ?? '').first}”.`}</p>}
                {way === 'read' && !show && <p className="cy-chunk" lang="yue-Hant-HK">{phrase.text}</p>}
              </header>
              {way === 'read' && !show ? null : <SayIt key={key} uid={uid} p={phrase} settings={book.settings} learn={way === 'read' || phrase.learn} practising auto={way !== 'say' || show} bar={bar}
                front={show ? null : way === 'say' ? 'say' : 'hear'} onShow={way === 'choice' ? undefined : () => setTurned(true)}
                foot={!show ? undefined : way === 'choice' ? <button type="button" className="btn primary cy-next" onClick={go}>Next</button> : <Grades progress={progress} onGrade={answer} />} />}
              {way === 'choice' && !show && <Meanings p={phrase} all={book.phrases} onChoose={(id) => { setChosen(id); grade(id === phrase.id, id === phrase.id ? 'right' : 'wrong', 'choice'); }} />}
              {show && phrase.note && <p className="cy-note is-mid">{phrase.note}</p>}
              {show && <p className="cy-learnrow"><button type="button" className="cy-link" onClick={() => void change(uid, phrase.id, { learn: !phrase.learn }).catch((e) => console.error(e))}>{phrase.learn ? 'Don’t learn the characters' : 'Recognise the characters'}</button></p>}
            </>}
        </div>
      </div>
      <div className="cy-bar is-run" ref={setBar}>{way === 'read' && !show && <button type="button" className="btn primary cy-next" onClick={() => setTurned(true)}>Show</button>}</div>
    </div>
  );
}

function Grades({ progress, onGrade }: { progress: CardProgress | undefined; onGrade: (good: boolean) => void }) {
  return (
    <div className="cy-grades" role="group" aria-label="Did you know it?">
      <button type="button" onClick={() => onGrade(false)}>Again<small>in a moment</small></button>
      <button type="button" className="is-good" onClick={() => onGrade(true)}>Got it<small>{comesBack(progress, 'good')}</small></button>
    </div>
  );
}
function Meanings({ p, all, onChoose }: { p: Phrase; all: Phrase[]; onChoose: (id: string) => void }) {
  const list = useMemo(() => [p, ...othersFor(p, all)].map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]), [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="cy-options" role="group" aria-label="Choose the meaning">{list.map((x) => <button key={x.id} type="button" onClick={() => onChoose(x.id)}>{meaningsOf(x.english).first}</button>)}</div>;
}
function Over({ book, from, did, seconds, kind, onDone, onMore }: { book: Book; from: Phrase[]; did: Map<string, { way: Way; again: boolean }>; seconds: number; kind: Kind; onDone: () => void; onMore: () => void }) {
  const { speak, read } = useStudies(), ready = readyIn(from, speak.progress, read.progress, kind === 'match' ? 'mix' : kind), done = [...did.keys()].map((k) => ({ id: k.slice(k.indexOf('-') + 1), set: k.startsWith('read') ? read : speak, reading: k.startsWith('read'), ...did.get(k)! })), m = Math.round(seconds / 60), more = ready.due + ready.fresh > 0;
  return (
    <div className="cy-over">
      <h1>{more ? 'Done for now' : 'All done for now'}</h1>
      <p>{done.length ? `${done.length === 1 ? '1 card' : `${done.length} cards`} in ${m < 1 ? 'less than a minute' : m === 1 ? 'a minute' : `${m} minutes`}. ` : ''}{more ? 'There is more if you want it.' : ready.next ? `More comes back ${whenLabel(ready.next)}.` : ''}</p>
      <div className="cy-overdo"><button type="button" className="btn primary" onClick={onDone}>Back to your phrases</button>{(more || kind === 'match') && <button type="button" className="btn" onClick={onMore}>Practise more</button>}</div>
      <ul className="cy-overlist">{done.map(({ id, set, reading }) => { const p = book.phrases.find((x) => x.id === id); return p && <li key={id + reading}><span className="cy-imarks" aria-hidden="true">{syllablesOf(p.jyutping).slice(0, 10).map((s, i) => <ToneMark key={i} tone={toneOf(s)} size={18} short={isShort(s)} />)}</span><b lang={reading ? 'yue-Hant-HK' : undefined}>{reading ? p.text : p.jyutping}</b><span>{meaningsOf(p.english).first}</span><LevelMark of={set.progress[id]} when /></li>; })}</ul>
    </div>
  );
}
