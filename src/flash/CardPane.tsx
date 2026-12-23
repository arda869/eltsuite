import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { IpaField } from '../editor/Ipa';
import { plainOf, type Card, type CardValue, type Field, type FlashConfig } from '../lib/flash';
import { AlsoRight } from './AnswerCheck';
import { Design, CreditLine, FieldInput, FieldRow, GapPicker, MediaInput } from './fields';
import { FlashCard } from './FlashCard';
import { MODES, studyOptions, WhoStudies, type Mode } from './Modes';
import { extraFields, placeOf, type Part } from './places';
import { reviewPlan } from './review';
import type { SharedIn } from './SetPage';
import { known, learning, listening, useVoice, type Progress } from './study';
import { CLASSES, useNote } from './suggest';
import { isDoc } from './text';

// The right side of a set: the card chosen in the list, turned over as learners will, with the things
// that have no place on its row; then what every card holds and looks like; then practising it.

export type Tab = 'card' | 'every' | 'practise';
const Setting = ({ name, hint, children }: { name: string; hint?: ReactNode; children: ReactNode }) => <div className="fl-set"><div className="fl-set-h"><b>{name}</b>{hint && <span>{hint}</span>}</div>{children}</div>;

export function CardPane({ set, cfg, cards, card, tab, setTab, canEdit, onConfig, put, putField, onPicture, onDelete, focusIpa, progress, starred, shared, classKnown, onPractise, onMode, onShare, onWall, owner, onClose }: {
  set: string; cfg: FlashConfig; cards: Card[]; card?: Card; tab: Tab; setTab: (t: Tab) => void; canEdit: boolean; onConfig: (c: FlashConfig) => void;
  put: (card: Card, part: Part, v: CardValue) => void; putField: (card: Card, f: Field, v: CardValue) => void; onPicture: (card: Card) => void; onDelete: (card: Card) => void; focusIpa: number;
  progress: Progress; starred: number; shared: SharedIn[]; classKnown: { known: number; learning: number; learners: number } | null;
  onPractise: () => void; onMode: (m: Mode) => void; onShare?: () => void; onWall: () => void; owner: boolean; onClose: () => void;
}) {
  const [turned, setTurned] = useState(false);
  useEffect(() => setTurned(false), [card?.id]);
  const tabs: [Tab, string][] = [['card', 'This card'], ...(canEdit ? [['every', 'Every card'] as [Tab, string]] : []), ['practise', 'Practise']];
  return (
    <aside className="fl-pane" aria-label="Settings">
      <div className="fl-pane-t">
        <span className="seg" role="tablist" aria-label="Settings for">
          {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
        </span>
        <button type="button" className="fl-ic fl-pane-x" aria-label="Close the settings" onClick={onClose}><UiIcon name="close" size={18} /></button>
      </div>
      <div className="fl-pane-b" key={tab}>
        {tab === 'every' && canEdit ? <Design cfg={cfg} onChange={onConfig} sample={card ?? cards[0]} cards={cards} />
          : tab === 'practise' ? <Practise {...{ set, cfg, cards, progress, starred, shared, classKnown, onPractise, onMode, onShare, onWall, owner }} />
          : !card ? <p className="fl-none">{cards.length ? 'Choose a word in the list to see its card here.' : 'Your first card will show here as soon as you type a word.'}</p>
          : <>
            <div className="fl-live">
              <FlashCard cfg={cfg} card={card} flipped={turned} onFlip={() => setTurned((t) => !t)} />
              <span className="fl-live-n">As a learner. Click to turn it over.</span>
            </div>
            {canEdit && <ThisCard key={card.id} {...{ set, cfg, card, put, putField, onPicture, onDelete, focusIpa }} />}
          </>}
      </div>
    </aside>
  );
}

function ThisCard({ set, cfg, card, put, putField, onPicture, onDelete, focusIpa }: { set: string; cfg: FlashConfig; card: Card; put: (card: Card, part: Part, v: CardValue) => void; putField: (card: Card, f: Field, v: CardValue) => void; onPicture: (card: Card) => void; onDelete: (card: Card) => void; focusIpa: number }) {
  const id = (p: Part) => placeOf(cfg, p);
  const val = (p: Part) => (id(p) ? card.f[id(p)!] ?? null : null);
  const field = (p: Part) => cfg.fields.find((f) => f.id === id(p));
  const word = plainOf(val('word')), kind = plainOf(val('class')), ipa = plainOf(val('ipa'));
  const note = useNote(word);
  const voice = useVoice();
  const pic = typeof val('pic') === 'string' ? (val('pic') as string) : '';
  const ipaBox = useRef<HTMLDivElement>(null);
  const first = useRef(focusIpa);
  useEffect(() => { if (focusIpa !== first.current || (focusIpa && Date.now() - focusIpa < 400)) ipaBox.current?.querySelector('input')?.focus(); }, [focusIpa]);
  // Rich text on the row's own places is edited here, where its tools are.
  const rich = (['word', 'meaning', 'example'] as Part[]).map(field).filter((f): f is Field => !!f && f.type === 'rich' && isDoc(card.f[f.id]));
  const others = extraFields(cfg);
  const custom = kind && !CLASSES.some((c) => c.label === kind.toLowerCase());
  return (
    <>
      <Setting name="Picture">
        <span className="fl-set-r">
          <button type="button" className="btn small-btn" onClick={() => onPicture(card)}>{pic ? 'Change the picture' : 'Add a picture'}</button>
          {pic && <button type="button" className="btn small-btn" onClick={() => put(card, 'pic', null)}>Remove</button>}
        </span>
        {pic && field('pic') && <CreditLine card={card} f={field('pic')!} />}
      </Setting>
      <Setting name="Sound" hint={val('audio') ? 'Your own recording' : voice ? 'A voice reads the word. Record your own if you like.' : 'Record the word, or upload a sound.'}>
        <MediaInput field={field('audio') ?? { id: 'audio', name: 'Recording', type: 'audio' }} v={val('audio')} onSave={(v) => put(card, 'audio', v)} />
      </Setting>
      <Setting name="Pronunciation">
        <div ref={ipaBox}><Ipa value={ipa} word={word} onSave={(v) => put(card, 'ipa', v)} /></div>
        {!ipa && note.ipa && <button type="button" className="fl-take" onClick={() => put(card, 'ipa', note.ipa!)}>Use <span lang="en-fonipa">/{note.ipa}/</span></button>}
      </Setting>
      <Setting name="Word class">
        <NSelect aria-label="Word class" value={custom ? kind : kind.toLowerCase()} onChange={(e) => put(card, 'class', e.target.value)}>
          <option value="">Not said</option>
          {custom && <option value={kind}>{kind}</option>}
          {CLASSES.map((c) => <option key={c.label} value={c.label}>{c.label[0].toUpperCase() + c.label.slice(1)}</option>)}
        </NSelect>
        {!kind && note.kind && <button type="button" className="fl-take" onClick={() => put(card, 'class', note.kind!)}>Use “{note.kind}”</button>}
      </Setting>
      {rich.map((f) => <Setting key={f.id} name={f.name}><FieldInput field={f} v={card.f[f.id] ?? null} onSave={(v) => putField(card, f, v)} /></Setting>)}
      {id('example') && plainOf(val('example')) && <Setting name="The gap in the example"><GapPicker set={set} cfg={cfg} card={card} /></Setting>}
      {id('word') && word && <Setting name="Other right answers" hint="Learners can write these too."><AlsoRight set={set} cfg={cfg} card={card} field={id('word')!} />{id('meaning') && plainOf(val('meaning')) && <span className="fl-also-m"><span className="hint">For the meaning</span><AlsoRight set={set} cfg={cfg} card={card} field={id('meaning')!} /></span>}</Setting>}
      {others.length > 0 && <Setting name="More on this card">
        {others.map((f) => <div key={f.id} className="fl-more"><FieldRow f={f}><FieldInput field={f} v={card.f[f.id] ?? null} onSave={(v) => putField(card, f, v)} /></FieldRow><CreditLine card={card} f={f} /></div>)}
      </Setting>}
      <button type="button" className="btn small-btn set-danger fl-del" onClick={() => onDelete(card)}>Delete this card</button>
    </>
  );
}

// The phonemic keyboard's box, saved a moment after the typing stops.
function Ipa({ value, word, onSave }: { value: string; word: string; onSave: (v: string) => void }) {
  const [t, setT] = useState(value);
  const wait = useRef(0), pending = useRef<string | null>(null), save = useRef(onSave);
  save.current = onSave;
  const flush = () => { window.clearTimeout(wait.current); if (pending.current !== null) { save.current(pending.current); pending.current = null; } };
  useEffect(() => { if (pending.current === null) setT(value); }, [value]);
  useEffect(() => () => flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  return <span onBlur={flush}><IpaField value={t} word={word} onChange={(v) => { setT(v); pending.current = v.replace(/^\/|\/$/g, ''); window.clearTimeout(wait.current); wait.current = window.setTimeout(flush, 600); }} /></span>;
}

function Practise({ set, cfg, cards, progress, starred, shared, classKnown, onPractise, onMode, onShare, onWall, owner }: { set: string; cfg: FlashConfig; cards: Card[]; progress: Progress; starred: number; shared: SharedIn[]; classKnown: { known: number; learning: number; learners: number } | null; onPractise: () => void; onMode: (m: Mode) => void; onShare?: () => void; onWall: () => void; owner: boolean }) {
  const voice = useVoice();
  const heard = listening(cfg, cards, voice);
  let k = 0, l = 0;
  for (const c of cards) { const p = progress[c.id]; if (known(p)) k++; else if (learning(p)) l++; }
  const due = reviewPlan(cards, progress, { starred: studyOptions().starred }).due.length;
  if (!cards.length) return <p className="fl-none">Add a few words, then practise them here.</p>;
  const bar = (a: number, b: number) => <span className="fl-bar" aria-hidden="true"><i className="k" style={{ flex: a }} /><i className="l" style={{ flex: b }} /><i style={{ flex: Math.max(0, cards.length - a - b) }} /></span>;
  return (
    <>
      <Setting name="You" hint={`${k} known, ${l} still learning, ${cards.length - k - l} not started${starred ? `, ${starred} starred` : ''}`}>
        {bar(k, l)}
        <button type="button" className="btn primary fl-wide" onClick={onPractise}>Practise</button>
        <span className="fl-hint">A few minutes that mix turning cards, listening and writing. Words you miss come back.</span>
        {due > 0 && <button type="button" className="btn small-btn fsx-due" onClick={() => onMode('review')}>Review the {due === 1 ? 'word that’s' : `${due} words that are`} due</button>}
      </Setting>
      <Setting name="One way at a time">
        <div className="fl-ways">
          {MODES.filter((m) => m.k !== 'review').map((m) => { const off = (m.k === 'match' && cards.length < 2) || (m.k === 'spell' && !heard.on); return <button key={m.k} type="button" className="fl-way" disabled={off} title={off && m.k === 'spell' ? heard.why : m.about} onClick={() => onMode(m.k)}><UiIcon name={m.icon} size={16} /> {m.label}</button>; })}
        </div>
        {!heard.on && heard.why && <span className="fl-hint" role="note">Spell is off. {heard.why} Add recordings to the cards, or open the set on a device with an English voice.</span>}
      </Setting>
      <Setting name="Your class" hint={shared.length ? undefined : 'Share the set and learners practise a copy of it. You see how well they know each word.'}>
        {shared.map((s) => <a key={s.itemId} className="fl-cls" href={`/class/${s.classId}/lesson/${s.itemId}`}><b>{s.className}</b><span>{s.due ? `Due ${new Date(s.due).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' })}` : 'No due date'}</span></a>)}
        {classKnown && classKnown.learners > 0 && <>{bar(classKnown.known, classKnown.learning)}<span className="fl-hint">{classKnown.learners === 1 ? '1 learner has' : `${classKnown.learners} learners have`} practised. {classKnown.known} of {cards.length} words are known by most of them.</span></>}
        <span className="fl-set-r">
          {onShare && <button type="button" className="btn small-btn" onClick={onShare}>{shared.length ? 'Share with another class' : 'Share with a class'}</button>}
          <button type="button" className="btn small-btn" onClick={onWall}>Show in class</button>
        </span>
      </Setting>
      {owner && <WhoStudies set={set} total={cards.length} />}
    </>
  );
}
