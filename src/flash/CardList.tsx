import { notice } from '../schwa/store';
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import type { Editor } from '@tiptap/react';
import { cursorIn } from '../editor/cursorIn';
import { InstrEditor } from '../editor/InstrEditor';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { Glyph } from '../components/CommandIcons';
import { UiIcon } from '../components/UiIcon';
import { RowSwipe } from '../components/phone';
import { byTouch, carry, mayCarry } from '../lib/touch';
import { useTyped } from './fields';
import { plainOf, tagsOf, type Card, type CardValue, type Field, type FlashConfig } from '../lib/flash';
import { Words } from './CardText';
import { findForm, gapOf, lineOf, rolesOf } from './sides';
import { cardsMark } from '../things/gamePaste';
import { placeOf, type Part } from './places';
import { shortClass, useNote } from './suggest';
import { isDoc } from './text';

// The set as one list: every word with its meaning and example, typed straight into. The card being
// edited has its fields open where its words are, in the same place and the same size, so choosing a
// card moves nothing. Everything else about a card is on the right (CardPane.tsx).

export type TextPart = 'word' | 'meaning' | 'example';
const TEXTS: TextPart[] = ['word', 'meaning', 'example'];
/** On the button that keeps a suggestion: its key, or what it does where there are no keys. */
const USE = (words = 'Use this') => (byTouch() ? words : 'Tab');
const EMPTY: Record<TextPart, string> = { word: 'Type a word', meaning: 'What it means', example: 'An example sentence' };
/** Where the cursor goes: a card's field, at a point on the screen or at the end. id 'new' is the last row. */
export type Spot = { id: string; part: TextPart; x?: number; y?: number; n: number };
/** What is in the last row, not a card yet. */
type Typing = MutableRefObject<string>;
export type Drafted = { meaning?: string; example?: string; find?: string };
export type Strength = { of: number; label: string; kind: 'known' | 'learning' | 'new' };

export type ListActions = {
  choose: (id: string, spot?: { part: TextPart; x?: number; y?: number }) => void;
  put: (card: Card, part: Part, v: CardValue) => void;
  add: (f: Partial<Record<Part, string>>, then: 'word' | 'meaning') => void;
  remove: (card: Card, to?: 'before') => void;
  paste: (rows: string[][], from: { card?: Card; part: TextPart }) => void;
  drop: (id: string, before: string | null, tag: string | null) => void;
  picture: (card: Card) => void;
  say: (card: Card) => void;
  star: (id: string) => void;
  menu: (card: Card) => (MenuItem | 'sep')[];
};

// Rows copied from a spreadsheet or a list: lines, with a tab between the columns.
function rowsOf(e: React.ClipboardEvent): string[][] | null {
  const t = e.clipboardData.getData('text/plain').replace(/\r/g, '');
  if (!/[\t\n]/.test(t.trim())) return null;
  return t.replace(/\n+$/, '').split('\n').filter((l) => l.trim()).map((l) => l.split('\t').map((x) => x.trim()));
}

// Rich text that is more than words (a list, colours) is edited on the right, where its tools are.
const inRow = (f: Field | undefined, v: CardValue | undefined) => !!f && (f.type === 'text' || !isDoc(v));

function Text({ card, part, field, spot, ghost, onLive, onKey, act, typing }: { card: Card; part: TextPart; field: Field; spot: Spot | null; typing: Typing; ghost?: string; onLive?: (t: string) => void; onKey: (e: KeyboardEvent, ed: Editor, part: TextPart, live: string) => boolean; act: ListActions }) {
  const v = card.f[field.id] ?? null;
  const [live, setLive] = useState(plainOf(v));
  const box = useRef<HTMLSpanElement>(null);
  const typed = useTyped(v, (x) => act.put(card, part, x)), { flush } = typed;
  // A suggestion taken, or an undo, changes the words from outside while the field is open.
  useEffect(() => { if (!typed.waiting()) { setLive(plainOf(v)); onLive?.(plainOf(v)); } }, [v]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (!spot) return;
    let tries = 0, wait = 0;
    const go = () => {
      const ed = (box.current?.querySelector('.ProseMirror') as (HTMLElement & { editor?: Editor }) | null)?.editor;
      if (!ed) { if (tries++ < 20) wait = window.setTimeout(go, 16); return; }
      const at = spot.x !== undefined ? ed.view.posAtCoords({ left: spot.x, top: spot.y! })?.pos : undefined;
      // Letters typed while the card was being made come along.
      const words = typing.current;
      typing.current = '';
      cursorIn(ed, at ?? 'end');
      if (words) ed.view.dispatch(ed.state.tr.insertText(words));
      box.current?.closest('.fl-row')?.scrollIntoView({ block: 'nearest' });
    };
    go();
    return () => window.clearTimeout(wait);
  }, [spot]);
  return (
    <span ref={box} className={`fl-t is-${part} open`}>
      {!live && <span className={'fl-empty' + (ghost ? ' fl-ghost' : '')} aria-hidden="true">{ghost ?? EMPTY[part]}{ghost && <button type="button" tabIndex={-1} className="fl-tab" onMouseDown={(e) => e.preventDefault()} onClick={() => act.put(card, part, ghost)}>{USE()}</button>}</span>}
      <InstrEditor tools="marks" label={`${part === 'word' ? 'Word' : part === 'meaning' ? 'Meaning' : 'Example'}${ghost && !live ? `. Suggestion: ${ghost}.${byTouch() ? '' : ' Press Tab to use it'}` : ''}`} doc={isDoc(typed.v) ? typed.v : null} text={typeof typed.v === 'string' ? typed.v : ''} placeholder=" "
        fieldAttrs={{ 'data-part': part, enterkeyhint: 'next' }} onBlur={flush} onKey={(e, ed) => { const t = ed.getText(); if (['Enter', 'Tab', 'Escape'].includes(e.key)) flush(); return onKey(e, ed, part, t); }}
        onChange={(d, text) => { setLive(text); onLive?.(text); typed.type(d ?? text); }} />
    </span>
  );
}

const Six = () => <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">{[2, 8, 14].flatMap((y) => [2, 8].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.4" />))}</svg>;

// The example with its word in bold: the gap learners will fill.
function ExampleLine({ cfg, card, id, word }: { cfg: FlashConfig; card: Card; id: string; word: string }) {
  void cfg;
  const v = card.f[id];
  if (isDoc(v)) return <Words t={plainOf(v)} doc={v} />;
  const line = lineOf(v);
  const at = gapOf(card, id) ?? (word ? findForm(line, word) : null);
  return at ? <>{line.slice(0, at.start)}<b>{line.slice(at.start, at.end)}</b>{line.slice(at.end)}</> : <>{line}</>;
}

function Row({ cfg, card, n, pics, on, spot, canEdit, star, strength, drafted, fresh, dragging, over, onDrag, onCarry, act, next, prev, typing }: {
  cfg: FlashConfig; card: Card; n: number; pics: boolean; on: boolean; spot: Spot | null; canEdit: boolean; star: boolean; strength?: Strength; drafted?: Drafted; fresh: boolean;
  dragging: boolean; over: boolean; onDrag: (e: 'start' | 'end' | 'over' | 'drop') => void; /** Put down with a finger on that card's place. */ onCarry: (to: string) => void; act: ListActions; next: string; prev?: string; typing: Typing;
}) {
  const id = (p: Part) => placeOf(cfg, p);
  const f = (p: Part) => cfg.fields.find((x) => x.id === id(p));
  const val = (p: Part) => (id(p) ? card.f[id(p)!] ?? null : null);
  const word = plainOf(val('word'));
  const [typed, setTyped] = useState(word);
  useEffect(() => { if (!on) setTyped(word); }, [on, word]);
  const note = useNote(typed, on && canEdit);
  const ipa = plainOf(val('ipa')).replace(/^\/|\/$/g, ''), kind = plainOf(val('class'));
  const ghostIpa = !ipa ? note.ipa : undefined, ghostKind = !kind ? note.kind : undefined;
  const pic = typeof val('pic') === 'string' ? (val('pic') as string) : '';
  const open = on && canEdit;
  const takeNotes = () => { if (ghostIpa) act.put(card, 'ipa', ghostIpa); if (ghostKind) act.put(card, 'class', ghostKind); };
  const onKey = (e: KeyboardEvent, ed: Editor, part: TextPart, live: string): boolean => {
    const go = (to: string | undefined, p: TextPart) => { if (to) act.choose(to, { part: p }); return true; };
    if (e.key === 'Enter' && !e.shiftKey) return go(next, 'word');
    if (e.key === 'Tab') {
      const i = TEXTS.indexOf(part);
      if (e.shiftKey) return i > 0 ? go(card.id, TEXTS[i - 1]) : prev ? go(prev, 'example') : false;
      if (part === 'word') takeNotes();
      const g = part !== 'word' && !live.trim() ? drafted?.[part] : undefined;
      if (g) act.put(card, part, g);
      return i < 2 ? go(card.id, TEXTS[i + 1]) : go(next, 'word');
    }
    if (e.key === 'ArrowDown' && ed.view.endOfTextblock('down')) return go(next, part);
    if (e.key === 'ArrowUp' && ed.view.endOfTextblock('up')) return prev ? go(prev, part) : false;
    if (e.key === 'Backspace' && !live && part === 'word' && !Object.values(card.f).some((v) => plainOf(v) || (typeof v === 'string' && v))) { act.remove(card, 'before'); return true; }
    if (e.key === 'Escape') { ed.commands.blur(); return true; }
    return false;
  };
  const text = (part: TextPart): ReactNode => {
    const field = f(part) ?? (canEdit ? ({ id: '', name: EMPTY[part], type: 'text' } as Field) : undefined);
    if (!field) return null;
    const v = val(part);
    const words = plainOf(v);
    const ghost = part !== 'word' && !words ? drafted?.[part] : undefined;
    if (open && inRow(field, v) && (part !== 'example' || spot?.part === part || !words || ghost)) return <Text key={part + field.id} card={card} part={part} field={field} spot={spot?.part === part ? spot : null} ghost={ghost} onLive={part === 'word' ? setTyped : undefined} onKey={onKey} act={act} typing={typing} />;
    const shown = !words ? <span className={'fl-empty' + (ghost ? ' fl-ghost' : '')}>{ghost ?? (part === 'word' ? (pic ? 'Picture card' : 'No word yet') : part === 'meaning' && canEdit ? 'Add a meaning' : '')}</span> : part === 'example' ? <ExampleLine cfg={cfg} card={card} id={field.id} word={word} /> : <Words t={words} doc={isDoc(v) ? v : undefined} />;
    const pick = (e: React.MouseEvent) => { e.stopPropagation(); act.choose(card.id, e.detail ? { part, x: e.clientX, y: e.clientY } : { part }); };
    // The word is the way in from the keyboard; Tab goes on from there.
    return part === 'word' ? <button type="button" className="fl-t is-word" aria-label={`${words || 'Card'}, card ${n}`} onClick={pick}>{shown}</button> : <span className={`fl-t is-${part}`} onClick={pick}>{shown}</span>;
  };
  // A picture is offered on the row you point at. In a set with pictures it has their place; otherwise it sits with the sound.
  const addPic = (cls: string) => <button type="button" className={cls} aria-label={`Add a picture to ${word || `card ${n}`}`} data-tip="Add a picture" onClick={(e) => { e.stopPropagation(); act.choose(card.id); act.picture(card); }}><UiIcon name="picture" size={18} /></button>;
  // Held with a finger, a card shows its menu; moving on carries it to another place in the list.
  const lift = (e: React.PointerEvent<HTMLLIElement>) => {
    const el = e.currentTarget;
    if ((e.target as Element).closest('.ProseMirror, .fl-end button')) return;
    carry(e, { hold: 300, onto: '.fl-row[data-row]', within: el.closest('.fl-list'), menu: { after: 550, open: (clientX, clientY) => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY })) }, drop: (to) => to && to !== el && onCarry(to.dataset.card!) });
  };
  return (
    <li className={'fl-row' + (on ? ' on' : '') + (fresh ? ' fresh' : '') + (dragging ? ' dragging' : '') + (over ? ' over' : '')} data-card={card.id} {...(canEdit && byTouch() ? { 'data-row': card.id, 'data-called': word || `Card ${n}`, ref: mayCarry, onPointerDown: lift } : {})} aria-current={on || undefined}
      onClick={() => act.choose(card.id)} onContextMenu={canEdit ? (e) => { if ((e.target as HTMLElement).closest('.ProseMirror')) return; if (!byTouch()) act.choose(card.id); openMenu(e, act.menu(card)); } : undefined}
      onDragOver={(e) => { e.preventDefault(); onDrag('over'); }} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); onDrag('drop'); }}>
      <span className="fl-n" draggable={canEdit} title={canEdit ? 'Drag to move the card' : undefined} onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', card.id); const r = e.currentTarget.closest('li'); if (r) e.dataTransfer.setDragImage(r, 16, 24); onDrag('start'); }} onDragEnd={() => onDrag('end')}>
        <b>{n}</b>{canEdit && <Six />}
      </span>
      {pic ? <img className="fl-pic" src={pic} alt="" draggable={false} loading="lazy" /> : pics && (canEdit ? addPic('fl-pic none') : <span />)}
      <span className="fl-w">
        {text('word')}
        <span className="fl-note">
          {ipa && <span className="fl-ipa" lang="en-fonipa">/{ipa}/</span>}
          {open && ghostIpa && <button type="button" className="fl-ipa fl-sug" lang="en-fonipa" aria-label={`Add the pronunciation /${ghostIpa}/`} data-tip="Click to add it" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); act.put(card, 'ipa', ghostIpa); }}>/{ghostIpa}/</button>}
          {kind && <span className="fl-kind" title={kind}>{shortClass(kind)}</span>}
          {open && ghostKind && <button type="button" className="fl-kind fl-sug" aria-label={`Add the word class: ${ghostKind}`} data-tip="Click to add it" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); act.put(card, 'class', ghostKind); }}>{shortClass(ghostKind)}</button>}
          {open && (ghostIpa || ghostKind) && <button type="button" tabIndex={-1} className="fl-tab" aria-label="Add both suggestions" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); takeNotes(); }}>{USE('Use these')}</button>}
        </span>
      </span>
      <span className="fl-m">{text('meaning')}{text('example')}</span>
      <span className="fl-end">
        {open && byTouch() ? <button type="button" className="fl-ic fl-card-more" aria-label={`More for ${word || `card ${n}`}`} aria-haspopup="menu" onClick={(e) => { e.stopPropagation(); openMenuAt(e.currentTarget, act.menu(card)); }}><UiIcon name="more" size={20} /></button> : !pics && canEdit && addPic('fl-ic fl-addpic')}
        <button type="button" className="fl-ic say" aria-label={`Listen to ${word || 'the card'}`} data-tip="Listen" disabled={!word && !val('audio')} onClick={(e) => { e.stopPropagation(); act.say(card); }}><Glyph icon="sound" /></button>
        <button type="button" className={'fl-ic st-star' + (star ? ' on' : '')} aria-pressed={star} aria-label={star ? `Starred: ${word}. Remove the star` : `Star ${word || `card ${n}`}`} onClick={(e) => { e.stopPropagation(); act.star(card.id); }}><UiIcon name="star" size={16} /></button>
        {strength && (strength.kind !== 'new' || strength.of > 0) && <span className={'fl-line is-' + strength.kind} role="img" aria-label={strength.label} data-tip={strength.label}><i style={{ width: `${Math.round(strength.of * 100)}%` }} /></span>}
      </span>
    </li>
  );
}

// The last row: type a word and press Enter, and the next one waits. The word is a card at once.
function NewRow({ n, pics, spot, act, typing }: { n: number; pics: boolean; spot: Spot | null; act: ListActions; typing: Typing }) {
  const [t, put] = useState(typing.current);
  const setT = (x: string) => { typing.current = x; put(x); };
  const ref = useRef<HTMLInputElement>(null);
  const note = useNote(t);
  useLayoutEffect(() => { if (spot) { ref.current?.focus({ preventScroll: true }); ref.current?.scrollIntoView({ block: 'nearest' }); } }, [spot]);
  // The whole row stays in view while it fills with suggestions.
  useEffect(() => { if (t && document.activeElement === ref.current) ref.current?.closest('li')?.scrollIntoView({ block: 'nearest' }); }, [t, note.ipa]);
  const add = (then: 'word' | 'meaning') => {
    const word = typing.current.trim();
    setT('');
    if (!word) return;
    act.add({ word, ...(then === 'meaning' ? { ...(note.ipa ? { ipa: note.ipa } : {}), ...(note.kind ? { class: note.kind } : {}) } : {}) }, then);
  };
  return (
    <li className="fl-row fl-new" onClick={() => ref.current?.focus()}>
      <span className="fl-n"><b>{n}</b></span>
      {pics && <span className="fl-pic none" aria-hidden="true"><UiIcon name="plus" size={18} /></span>}
      <span className="fl-w">
        <input ref={ref} className="fl-t is-word" value={t} aria-label="Type a word" placeholder="Type a word" autoComplete="off" autoCapitalize="off" spellCheck enterKeyHint="next"
          onChange={(e) => setT(e.target.value)} onBlur={() => add('word')}
          onPaste={(e) => { const rows = rowsOf(e); if (rows) { e.preventDefault(); e.stopPropagation(); act.paste(rows, { part: 'word' }); } else notice(['word-pasted']); }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' && byTouch() && t.trim()) { e.preventDefault(); add('meaning'); } // a phone has no Tab
            else if (e.key === 'Enter') { e.preventDefault(); add('word'); act.choose('new', { part: 'word' }); } // the first word swaps the empty page for the list, with a row of its own
            else if (e.key === 'Tab' && !e.shiftKey && t.trim()) { e.preventDefault(); add('meaning'); }
            else if (e.key === 'Escape') { setT(''); e.currentTarget.blur(); }
          }} />
        {(t.trim() || n > 1) && <span className="fl-note">{note.ipa && <span className="fl-ipa fl-sug">/{note.ipa}/</span>}{note.kind && <span className="fl-kind fl-sug">{shortClass(note.kind)}</span>}</span>}
      </span>
      <span className="fl-m"><span className="fl-hint">{t.trim() && byTouch() ? 'Next adds the word. Then you can write its meaning.' : t.trim() ? <>Press <kbd>Enter</kbd> to add the word. Press <kbd>Tab</kbd> to {note.ipa || note.kind ? 'keep the suggestions and go' : 'add it and go'} to its meaning.</> : 'We’ll suggest the pronunciation and word class. You can also paste a list here.'}</span></span>
      <span className="fl-end" />
    </li>
  );
}

export function CardList({ setId, cfg, cards, all, canEdit, sel, spot, stars, strength, drafted, fresh, group, act, onOwner, typing, children }: {
  setId: string; cfg: FlashConfig; cards: Card[]; all: Card[]; canEdit: boolean; sel: string | null; spot: Spot | null; stars: Set<string>; strength: Map<string, Strength>; drafted: Map<string, Drafted>; fresh: Set<string>;
  group: Field | null; act: ListActions; onOwner: (el: HTMLElement | null) => void; typing: Typing; children?: ReactNode;
}) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const order = new Map(all.map((c, i) => [c.id, i + 1]));
  // A set without pictures gives their place to the words, and there is no line for practice before there is any.
  const picId = placeOf(cfg, 'pic'), pics = !!picId && all.some((c) => typeof c.f[picId] === 'string' && !!c.f[picId]);
  const groups: [string, Card[]][] = !group ? [['', cards]] : (() => {
    const m = new Map<string, Card[]>();
    for (const c of cards) { const t = tagsOf(c.f[group.id] ?? null)[0] ?? ''; m.set(t, [...(m.get(t) ?? []), c]); }
    const keys = [...m.keys()].filter(Boolean).sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
    return [...keys, ...(m.has('') ? [''] : [])].map((k) => [k, m.get(k)!]);
  })();
  const flat = groups.flatMap(([, l]) => l);
  const place = new Map(flat.map((c, i) => [c.id, i]));
  const drop = (before: string | null, tag: string | null) => { if (drag && drag !== before) act.drop(drag, before, tag); setDrag(null); setOver(null); };
  return (
    <div className={'fl-list' + (pics ? '' : ' no-pics')} ref={onOwner} onCopy={(e) => {
      // Words and meanings of several cards, chosen with the mouse: one row for each card, as a spreadsheet and a minigame read them.
      const s = window.getSelection(), rows = s && !s.isCollapsed ? [...e.currentTarget.querySelectorAll<HTMLElement>('[data-card]')].filter((li) => s.containsNode(li, true)) : [], chosen = rows.flatMap((li) => all.find((c) => c.id === li.dataset.card) ?? []);
      if (chosen.length < 2) return;
      const r = rolesOf(cfg), cells = chosen.map((c) => [r.target, r.meaning, r.example].filter((id): id is string => !!id).map((id) => plainOf(c.f[id], { ipa: false }).replace(/\s+/g, ' ').trim())), esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      e.preventDefault();
      e.clipboardData.setData('text/plain', cells.map((x) => x.join('\t')).join('\n'));
      e.clipboardData.setData('text/html', `<table ${cardsMark(setId, chosen.map((c) => c.id))}><tbody>${cells.map((x) => `<tr>${x.map((y) => `<td>${esc(y)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    }} onPasteCapture={(e) => {
      const rows = canEdit && sel ? rowsOf(e) : null;
      const part = (e.target as HTMLElement).closest('[data-part]')?.getAttribute('data-part') as TextPart | undefined;
      if (!rows || !part) return;
      e.preventDefault();
      e.stopPropagation();
      act.paste(rows, { card: all.find((c) => c.id === sel), part });
    }}>
      {groups.map(([tag, list], g) => (
        <section key={tag || '-'} className="fl-group" aria-label={group ? tag || 'No tag' : 'The words'} onDragOver={(e) => drag && e.preventDefault()} onDrop={(e) => { e.preventDefault(); drop(null, group ? tag : null); }}>
          {group && <h3 className="fl-group-h">{tag || 'No tag'} <span>{list.length}</span></h3>}
          <ol className="fl-rows">
            {list.map((c) => {
              const i = place.get(c.id)!;
              return <Row key={c.id} cfg={cfg} card={c} pics={pics} n={order.get(c.id) ?? 0} on={sel === c.id} spot={spot?.id === c.id ? spot : null} canEdit={canEdit} star={stars.has(c.id)} strength={strength.get(c.id)} drafted={drafted.get(c.id)} fresh={fresh.has(c.id)}
                dragging={drag === c.id} over={!!drag && over === c.id && drag !== c.id} act={act} next={flat[i + 1]?.id ?? 'new'} prev={flat[i - 1]?.id} typing={typing}
                onCarry={(to) => { const down = place.get(to)! > i, tagTo = group ? tagsOf(flat[place.get(to)!].f[group.id] ?? null)[0] ?? '' : null; act.drop(c.id, down ? flat[place.get(to)! + 1]?.id ?? null : to, tagTo); }}
                onDrag={(e) => (e === 'start' ? setDrag(c.id) : e === 'end' ? (setDrag(null), setOver(null)) : e === 'over' ? drag && setOver(c.id) : drop(c.id, group ? tag : null))} />;
            })}
            {canEdit && g === groups.length - 1 && <NewRow n={all.length + 1} pics={pics} spot={spot?.id === 'new' ? spot : null} act={act} typing={typing} />}
          </ol>
        </section>
      ))}
      {children}
      {canEdit && byTouch() && <RowSwipe menu={(id) => { const c = cards.find((x) => x.id === id); return c ? (act.menu(c) as MenuItem[]) : []; }} />}
    </div>
  );
}
