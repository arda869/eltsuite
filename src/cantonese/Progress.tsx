import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { LEVELS, levelOf, replyCard, sayLevel } from '../../functions/cantonese/levels.js';
import { hardForms, KIND_WORDS, KINDS, levelIn, rangeWords } from '../../functions/cantonese/numbers.js';
import { meaningsOf } from '../../functions/cantonese/jyutping.js';
import { db } from '../lib/firebase';
import { DAY, type CardProgress, type Progress as Cards } from '../flash/evidence';
import { dayDiff, time } from '../lib/days';
import type { Book, LogEvent, Phrase } from './data';
import { daysOf, hardWords, lastDays, lineWords, listenNext, soundsOf, spent, tonesOf, troubleOf } from './figures';
import { knownOf, useStudies } from './log';
import type { Known } from './spacing';
import { useNumbers } from './Numbers';
import { onDay, timesUsed } from './Used';
import { ToneMark, TONE_WORDS } from './ToneMark';
import './cantonese.css';

// Progress: how well the phrases are known, what was done each day, what is coming back, and where the trouble is. Every
// figure is counted from what was really done (figures.ts).

const SHOWN = 28;
const noon = (day: string) => new Date(`${day}T12:00:00`).getTime();
const named = (day: string) => { const d = dayDiff(noon(day), Date.now()); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : new Date(noon(day)).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }); };
const lastUse = (p: Phrase) => p.used!.reduce((a, b) => (b.at > a.at ? b : a));
const s = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const MOSTLY: Record<string, string> = { high: 'mostly too high', low: 'mostly too low', rise: 'often didn’t rise', fall: 'often didn’t fall', level: 'often not level' };

export function Progress({ uid, book, onOpen }: { uid: string; book: Book; onOpen: (id: string) => void }) {
  const known = knownOf(useStudies()), [events, setEvents] = useState<LogEvent[] | null>(null), [failed, setFailed] = useState(false), [day, setDay] = useState<string | null>(null), [all, setAll] = useState(false), [list, setList] = useState(false);
  useEffect(() => onSnapshot(query(collection(db, 'cantonese', uid, 'events'), where('at', '>=', new Date().setHours(0, 0, 0, 0) - 60 * DAY)), (x) => setEvents(x.docs.map((d) => ({ ...(d.data() as Omit<LogEvent, 'id'>), id: d.id }))), (e) => { console.error(e); setFailed(true); }), [uid]);
  const days = useMemo(() => daysOf(events ?? [], lastDays(SHOWN)), [events]), tones = useMemo(() => tonesOf(events ?? []), [events]), trouble = useMemo(() => troubleOf((events ?? []).filter((e) => e.at > Date.now() - 30 * DAY)), [events]);
  const phrases = book.phrases.filter((p) => p.jyutping), learn = phrases.filter((p) => p.learn), replies = phrases.flatMap((p) => (p.replies ?? []).map((r) => ({ ...p, id: replyCard(p.id, r.id) }))), by = new Map(book.phrases.map((p) => [p.id, p])), used = book.phrases.filter((p) => p.used?.length).sort((a, b) => lastUse(b).at - lastUse(a).at), numbers = useNumbers(uid), heard = KINDS.filter((k) => numbers?.kinds?.[k]?.seen), hardOnes = hardForms(numbers);
  if (failed) return <p className="cy-says is-off" role="alert">We couldn’t open your practice. Check your connection and open this page again.</p>;
  if (!events) return <p className="cy-quiet">One moment…</p>;
  if (!phrases.length) return <div className="cy-none"><h2>Nothing here yet</h2><p>Add a phrase and practise it. What you do will show here, day by day.</p></div>;
  const week = days.slice(-7), weekSecs = week.reduce((n, d) => n + d.seconds, 0), onDays = week.filter((d) => d.events.length).length, top = Math.max(60, ...days.map((d) => d.seconds)), open = day ?? [...days].reverse().find((d) => d.events.length)?.day ?? days.at(-1)!.day, shown = days.find((d) => d.day === open)!, lines = [...shown.events].sort((a, b) => b.at - a.at);
  const month = events.filter((e) => e.at > Date.now() - 30 * DAY), sounds = soundsOf(month), next = listenNext(month.filter((e) => e.at > Date.now() - 7 * DAY && e.did === 'said').flatMap((e) => e.hard ?? []));
  const told = [...tones].filter(([, t]) => t.told > 0);
  return (
    <div className="cy-figures">
      <section>
        <h2>How well you know them</h2>
        <LevelBar phrases={phrases} known={known.say} level={(x, p) => Math.max(p.tries?.length ? 1 : 0, sayLevel(x))} label="Saying them" />
        <LevelBar phrases={phrases} known={known.hear} label="Following them by ear" />
        {replies.length > 0 && <LevelBar phrases={replies} known={known.hear} label="Following what people say back" />}
        {learn.length > 0 && <LevelBar phrases={learn} known={known.read} label="Reading the characters" />}
        <p className="cy-note">Saying one is known after good recordings on two different days.</p>
      </section>
      <section>
        <h2>Coming back</h2>
        <Coming phrases={phrases} replies={replies.map((r) => r.id)} known={known} />
      </section>
      <section className="is-wide">
        <h2>What you did</h2>
        <p className="cy-note">{weekSecs ? `${spent(weekSecs)} in the last seven days, on ${s(onDays, 'day')}.` : 'Nothing in the last seven days.'}</p>
        <div className="cy-days" role="group" aria-label="Time each day. Choose a day to see what you did.">
          {days.map((d) => <button key={d.day} type="button" aria-pressed={open === d.day} className={open === d.day ? 'on' : ''} title={`${named(d.day)}: ${d.seconds ? spent(d.seconds) : 'nothing'}`} aria-label={`${named(d.day)}, ${d.seconds ? spent(d.seconds) : 'nothing'}`} onClick={() => { setDay(d.day); setAll(false); setList(true); }}><i style={{ height: d.seconds ? `${Math.max(5, (d.seconds / top) * 100)}%` : 0 }} /></button>)}
        </div>
        <div className="cy-dayends" aria-hidden="true"><span>{new Date(noon(days[0].day)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><span>Today</span></div>
        <div className="cy-daylist">
          <h3>{named(open)}{shown.seconds > 0 && <small>{spent(shown.seconds)}, {s(shown.phrases.size, 'phrase')}</small>}</h3>
          {!lines.length ? <p className="cy-quiet">Nothing that day.</p> : <button type="button" className="cy-link" aria-expanded={list} onClick={() => setList(!list)}>{list ? 'Hide the log' : 'Show the log'}</button>}
          {list && <>
            <ul>{lines.slice(0, all ? undefined : 10).map((e) => <li key={e.id}><time>{time(e.at)}</time><span>{e.phrase || e.number ? <><b>{e.jyutping}</b> <em>{e.english}</em></> : <b>{lineWords(e)}</b>}{(e.phrase || e.number) && <small>{[lineWords(e), e.result, e.number?.given && `you answered ${e.number.given}`, ...(e.hard ?? []).slice(0, 3).map(hardWords)].filter(Boolean).join(' · ')}</small>}</span><span className="cy-secs">{e.seconds ? spent(e.seconds) : ''}</span></li>)}</ul>
            {lines.length > 10 && !all && <button type="button" className="cy-link" onClick={() => setAll(true)}>Show all {lines.length}</button>}
          </>}
        </div>
      </section>
      <section>
        <h2>Your tones</h2>
        {next && <p className="cy-nexttime is-left">{next}</p>}
        {told.length ? <ul className="cy-tones">{told.map(([t, x]) => { const worst = Object.entries(x.signs).sort((a, b) => b[1] - a[1])[0]; return <li key={t}><ToneMark tone={t} size={34} /><span><b>Tone {t}</b> {TONE_WORDS[t]}</span><span className="cy-meter" aria-hidden="true"><i style={{ width: `${(x.clear / x.told) * 100}%` }} /></span><small>{x.clear} of {x.told} came through{worst && worst[1] > 1 ? `. The others were ${MOSTLY[worst[0]]}`.replace('were often didn’t', 'often didn’t') : ''}</small></li>; })}</ul>
          : <p className="cy-quiet">Record yourself saying a phrase, and how your tones come through will show here.</p>}
      </section>
      <section>
        <h2>Your sounds</h2>
        {sounds.length ? <ul className="cy-trouble is-plain">{sounds.map((x) => <li key={x.name}><b>{x.name}</b><span>{x.n === 1 ? 'once' : `${x.n} times`}, in {[...x.like].slice(0, 4).join(', ')}</span></li>)}</ul>
          : <p className="cy-quiet">{told.length ? 'No sound was different in the last 30 days.' : 'A sound that was different, such as an end that is missing, will show here.'}</p>}
      </section>
      {heard.length > 0 && <section>
        <h2>Numbers by ear</h2>
        <ul className="cy-trouble is-plain">{heard.map((k) => { const x = numbers!.kinds![k]!; return <li key={k}><b>{KIND_WORDS[k]}</b><span>{rangeWords(k, levelIn(numbers, k))}</span><small>{x.right} of {x.seen} right</small></li>; })}</ul>
        {hardOnes.length > 0 && <p className="cy-note">Harder for you: {hardOnes.slice(0, 3).map((h) => h.words).join('; ')}.</p>}
      </section>}
      <section>
        <h2>Used with someone</h2>
        {used.length ? <><p className="cy-note">{s(used.length, 'phrase')}, {timesUsed(used.reduce((n, p) => n + p.used!.length, 0))} in all.</p><ul className="cy-trouble">{used.slice(0, 6).map((p) => { const last = lastUse(p); return <li key={p.id}><button type="button" onClick={() => onOpen(p.id)}><b>{p.jyutping}</b><span>{meaningsOf(p.english).first}</span><small>{[p.used!.length > 1 ? timesUsed(p.used!.length) + ', last ' + onDay(last.at) : onDay(last.at), last.note].filter(Boolean).join('. ').replace(/^./, (c) => c.toUpperCase())}</small></button></li>; })}</ul></>
          : <p className="cy-quiet">When you have said a phrase to somebody, open it and press “I used this with someone”. It will show here.</p>}
      </section>
      <section>
        <h2>Worth another go</h2>
        {trouble.length ? <ul className="cy-trouble">{trouble.map((t) => { const p = by.get(t.id); return p && <li key={t.id}><button type="button" onClick={() => onOpen(t.id)}><b>{p.jyutping}</b><span>{meaningsOf(p.english).first}</span>{t.hard.length > 0 && <small>{[...new Set(t.hard.filter((h) => h.what !== 'stop').map(hardWords))].slice(0, 3).join(', ')}</small>}</button></li>; })}</ul>
          : <p className="cy-quiet">A phrase shows here when something in its last recording was off, until it comes right.</p>}
      </section>
    </div>
  );
}

function LevelBar({ phrases, known, label, level = levelOf }: { phrases: Phrase[]; known: Cards; label: string; level?: (x: CardProgress | undefined, p: Phrase) => number }) {
  const count = LEVELS.map((_, n) => phrases.filter((p) => level(known[p.id], p) === n).length);
  return (
    <div className="cy-levelbar">
      {label && <p>{label}</p>}
      <div aria-hidden="true">{count.map((n, k) => (n ? <i key={k} className={'is-' + k} style={{ flexGrow: n }} title={`${LEVELS[k]}: ${n}`} /> : null))}</div>
      <ul>{LEVELS.map((l, k) => <li key={l}><i className={'is-' + k} aria-hidden="true" /><b>{count[k]}</b> {l}</li>)}</ul>
    </div>
  );
}
/** How many cards come back on each of the next seven days: saying, hearing and reading each have their own. What is late counts for today. */
function Coming({ phrases, replies, known: { say, hear, read } }: { phrases: Phrase[]; replies: string[]; known: Known }) {
  const today = new Date().setHours(0, 0, 0, 0), dues = [...phrases.flatMap((p) => [say[p.id], hear[p.id]]), ...replies.map((id) => hear[id]), ...phrases.filter((p) => p.learn).map((p) => read[p.id])].filter((x) => x?.seen).map((x) => Math.max(0, dayDiff(today, x.due)));
  const count = Array.from({ length: 7 }, (_, i) => dues.filter((d) => d === i).length), top = Math.max(1, ...count), later = dues.filter((d) => d > 6).length;
  if (!dues.length) return <p className="cy-quiet">When you have practised a phrase, the day it comes back shows here.</p>;
  return (
    <>
      <ol className="cy-coming">{count.map((n, i) => { const d = new Date(today); d.setDate(d.getDate() + i); return <li key={i}><b>{n || ''}</b><i style={{ height: `${(n / top) * 64}px` }} className={n ? '' : 'is-none'} /><span>{i === 0 ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'short' })}</span></li>; })}</ol>
      {later > 0 && <p className="cy-note">{s(later, 'more comes', 'more come')} back later.</p>}
    </>
  );
}
