import { useWeekOn } from '../ai/week';
import { Opening, useDrawn } from '../components/Opening';
import { notice } from '../schwa/store';
import { useSchwaCards } from '../schwa/hooks';
import { lazy, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { collection, doc, getDocs, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import type { SharedDoc } from '../lib/sharedDocs';
import { addCards, briefOf, configOf, patchCards, plainOf, putCard, removeCard, reorder, saveConfig, setCell, sizeOfCards, tagsOf, useCards, type Card, type CardValue, type Field, type FlashConfig } from '../lib/flash';
import { newId } from '../lib/tasks';
import { command, commandTip } from '../lib/editorCommands';
import { ask, tell } from '../lib/ask';
import { useShortcutPlace } from '../lib/shortcuts';
import { AiButton, AiMark, CreditCost } from '../components/AiMark';
import { DocumentMenuBar, openRows, type DocumentMenuItem } from '../components/DocumentMenuBar';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { Glyph } from '../components/CommandIcons';
import { ToolButton } from '../components/ToolButton';
import { Chevron } from '../components/Chevron';
import { NSelect } from '../components/Select';
import { showUndo } from '../components/UndoToast';
import { UiIcon } from '../components/UiIcon';
import { PhoneFoot, usePhone } from '../components/phone';
import { PictureDialog } from '../editor/Picture';
import { HighlightTool } from '../editor/Highlight';
import { ProsodyTool } from '../editor/Prosody';
import { SymbolTool } from '../editor/Symbols';
import { TextColorTool } from '../editor/TextColor';
import { setRowOwner, ToolRowContext, useRowField } from '../editor/toolRow';
import { useAiPilot } from '../ai/pilot';
import { AnswerNotice } from './AnswerCheck';
import { LEVELS, said, suggestFor } from './AiCards';
import { CardList, type Drafted, type ListActions, type Spot, type Strength, type TextPart } from './CardList';
import { CardPane, paneTabs, type Tab } from './CardPane';
import { SidePaneLayout, usePanels } from '../components/SidePane';
import { ClassWall } from './ClassWall';
import { wordStats, type LearnerRecord } from './classReport';
import { mediaValue, useRecorder } from './fields';
import { Full } from './Full';
import { ImportCards, printCards } from './ImportPrint';
import { MODES, StudyHub, studyOptions, type ClassRecord, type Mode } from './Modes';
import { placeOf, withPlace, type Part } from './places';
import { PictureCredits, useNoteShared, useSharedIn, type SharedIn } from './SetPage';
import { RaceWhere } from './RaceWhere';
import { teachNeedsRoom } from '../lib/lessonRoom';
import { PractiseSession, sessionReady } from './Session';
import { AddToLesson } from '../tools/AddToLesson';
import type { Into } from '../tools/model';

import { playUrl, usePrepare, WRITING } from '../lib/aiVoice';
import { sayOrTell } from '../lib/useSay';
import { known, learning, saidOn, saysOn, sidesOf, strengthOf, targetFirst, useProgress, type Accent } from './study';
import { CLASSES, noteFor, type Note } from './suggest';
import './flash-app.css';
import './phone-cards.css';

// Ask AI and Fill with AI, loaded when one is opened.
const AskAi = lazy(() => import('./AiCards').then((m) => ({ default: m.AskAi })));
const FillAi = lazy(() => import('./AiCards').then((m) => ({ default: m.FillAi })));

// A flashcard set: one list of words to type into, the card on the right as learners see it, and
// practising it. The menus and the tools are drawn in the page's bar (DocPage.tsx).

function useSmall() {
  const [is, set] = useState(() => window.matchMedia('(max-width: 700px)').matches);
  useEffect(() => { const m = window.matchMedia('(max-width: 700px)'), on = () => set(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);
  return is;
}
const keep = { get: (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* fine */ } } };

// How well the classes that have the set know each word: each learner's record of it, all classes together.
function useClassRecords(shared: SharedIn[]): ClassRecord[] {
  const [rows, setRows] = useState<Record<string, ClassRecord[]>>({});
  // Each class's own names for its learners. The name saved with a record stands in until they are here.
  const [names, setNames] = useState<Record<string, string>>({});
  const key = shared.map((s) => `${s.classId}/${s.itemId}`).join(',');
  useEffect(() => {
    setRows({});
    const stops = shared.map((s) => onSnapshot(query(collection(db, 'classes', s.classId, 'deckProgress'), where('deckKey', '==', `i_${s.itemId}`)),
      (snap) => setRows((r) => ({ ...r, [`${s.classId}/${s.itemId}`]: snap.docs.map((d) => { const x = d.data(); return { id: `${s.itemId}/${d.id}`, itemId: s.itemId, className: s.className, who: `${s.classId}/${x.learnerId}`, name: String(x.name || 'Learner'), at: Number(x.updatedAt ?? 0), cards: (x.cards ?? {}) as NonNullable<LearnerRecord['cards']> }; }) })), () => {}));
    for (const id of new Set(shared.map((s) => s.classId))) void getDocs(collection(db, 'classes', id, 'learners')).then((snap) => setNames((n) => ({ ...n, ...Object.fromEntries(snap.docs.filter((d) => d.data().displayName).map((d) => [`${id}/${d.id}`, String(d.data().displayName)])) })), () => {});
    return () => stops.forEach((stop) => stop());
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => Object.values(rows).flat().map((r) => ({ ...r, name: names[r.who] ?? r.name })), [rows, names]);
}

export function FlashSet({ d, canEdit, menuSlot, toolSlot, onSharePeople, into, adding: placing, setAdding: setPlacing, canAdd }: { d: SharedDoc & { flash?: Partial<FlashConfig> }; canEdit: boolean; menuSlot?: HTMLElement | null; toolSlot?: HTMLElement | null; onSharePeople?: () => void; into?: Into; /** Add to a class, chosen in the bar or here. */ adding: boolean; setAdding: (on: boolean) => void; canAdd: boolean }) {
  const weekOn = useWeekOn();
  const [forRace, setForRace] = useState(false); // Add to a class, asked for by Race in class: a race is in a lesson
  const cards = useCards(d.id);
  const legacy = !!cards?.some((c) => ['pic', 'ipa', 'example', 'audio'].some((k) => c.f[k] !== undefined && c.f[k] !== null && c.f[k] !== ''));
  const cfg = configOf(d.flash, legacy);
  // Each word is made while the teacher writes, so it is there for them and for every learner.
  usePrepare(canEdit ? saidOn(cfg, cards ?? [], studyOptions().accent) : [], { wait: WRITING });
  const shared = useSharedIn(d.id);
  useNoteShared(d, shared, d.owner === auth.currentUser?.uid);
  const study = useProgress(d.id);
  const { progress } = study;
  const [local, setLocal] = useState<FlashConfig | null>(null);
  const cur = local ?? cfg;
  const now = useRef({ cfg: cur, cards: cards ?? [] });
  now.current = { cfg: cur, cards: cards ?? [] };

  // ---------------------------------------------------------------- what is chosen and open
  const [sel, setSel] = useState<string | null>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [tab, setTab] = useState<Tab>('card');
  const panels = usePanels('ll.flashPanels', 1100);
  const [q, setQ] = useState('');
  const [finding, setFinding] = useState(false);
  const [by, setBy] = useState(() => keep.get('ll.fsGroup.' + d.id));
  const [ipaAt, setIpaAt] = useState(0);
  const [picFor, setPicFor] = useState<string | null>(null);
  const [importing, setImporting] = useState<'' | 'list' | 'quizlet'>('');
  const [ai, setAi] = useState<'' | 'ask' | 'fill'>('');
  const [open, setOpen] = useState<'' | 'practise' | 'wall' | 'race' | Mode>('');
  useSchwaCards(d.id, cards ? cards.length : -1, open);
  const aiOn = useAiPilot();
  const small = useSmall(), phone = usePhone();
  const [row, setRow] = useState<HTMLElement | null>(null);
  const field = useRowField();
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const point = useCallback((id: string, part: TextPart, x?: number, y?: number) => setSpot({ id, part, x, y, n: Date.now() + Math.random() }), []);
  const owner = useCallback((el: HTMLElement | null) => setRowOwner(el), []);

  // ---------------------------------------------------------------- saving, with Undo
  // What is being typed in the last row: it follows the cursor when a new card, or the list itself, takes its place.
  const typing = useRef('');
  const past = useRef<{ undo: () => unknown; redo: () => unknown }[]>([]), future = useRef<typeof past.current>([]);
  const act = (redo: () => unknown, undo: () => unknown) => { past.current.push({ undo, redo }); if (past.current.length > 100) past.current.shift(); future.current = []; redraw(); return redo(); };
  const undo = () => { const x = past.current.pop(); if (x) { future.current.push(x); redraw(); void x.undo(); } };
  const redo = () => { const x = future.current.pop(); if (x) { past.current.push(x); redraw(); void x.redo(); } };
  const saveT = useRef(0);
  const change = (c: FlashConfig, wait = 500) => {
    now.current.cfg = c;
    setLocal(c);
    window.clearTimeout(saveT.current);
    saveT.current = window.setTimeout(() => void saveConfig(d.id, c).then(() => setLocal((l) => (l === c ? null : l))), wait);
  };
  /** The field for a part, made the first time it is needed. */
  const place = (part: Part) => { const x = withPlace(now.current.cfg, part); if (x.cfg !== now.current.cfg) change(x.cfg, 0); return x.id; };
  const saveField = (card: Card, f: Pick<Field, 'id' | 'type'>, v: CardValue, credit?: string) => {
    const was = now.current.cards.find((c) => c.id === card.id)?.f[f.id] ?? null;
    if (JSON.stringify(was) === JSON.stringify(v)) return;
    const pic = f.type === 'image';
    const write = (x: CardValue, c?: string) => (pic ? patchCards(d.id, [{ id: card.id, f: { [f.id]: x }, credit: c ?? '' }]) : setCell(d.id, card.id, f.id, x));
    act(() => write(v, credit), () => write(was, card.credit));
  };
  const put = (card: Card, part: Part, v: CardValue, credit?: string) => { const id = place(part); saveField(card, { id, type: now.current.cfg.fields.find((f) => f.id === id)!.type }, v, credit); };

  // ---------------------------------------------------------------- the list's actions
  const fresh = useRef(new Set<string>());
  const settle = (ids: string[]) => { ids.forEach((id) => fresh.current.add(id)); window.setTimeout(() => { ids.forEach((id) => fresh.current.delete(id)); redraw(); }, 500); };
  const choose = (id: string | null) => { setSel(id); if (id) setTab((t) => (t === 'practise' ? 'card' : t)); };
  const remove = (card: Card) => {
    const list = now.current.cards, i = list.findIndex((c) => c.id === card.id);
    const back = () => putCard(d.id, card);
    void act(() => removeCard(d.id, card.id), back);
    if (sel === card.id) choose(list[i + 1]?.id ?? list[i - 1]?.id ?? null);
    const word = plainOf(card.f[placeOf(now.current.cfg, 'word') ?? ''] ?? null);
    showUndo(word ? `“${word}” is deleted.` : 'Card deleted.', () => { past.current = past.current.filter((x) => x.undo !== back); redraw(); return back(); });
  };
  const move = (id: string, by: 1 | -1) => {
    const ids = now.current.cards.map((c) => c.id), i = ids.indexOf(id), j = i + by;
    if (i < 0 || j < 0 || j >= ids.length) return;
    const was = [...ids];
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrder(ids);
    act(() => reorder(d.id, ids), () => reorder(d.id, was));
  };
  const duplicate = async (card: Card) => {
    const id = newId(), was = now.current.cards.map((c) => c.id), at = was.indexOf(card.id) + 1, ids = [...was.slice(0, at), id, ...was.slice(at)];
    settle([id]);
    await act(async () => { await putCard(d.id, { ...card, id, order: card.order + 0.5 }); await reorder(d.id, ids); }, () => removeCard(d.id, id));
    setSel(id);
  };
  const say = (card: Card) => { const s = targetFirst(now.current.cfg, sidesOf(now.current.cfg, card)); void (async () => { if (!s.frontAudio || (await playUrl(s.frontAudio)) === 'failed') await sayOrTell(saysOn(s, 'front', studyOptions().accent)); })(); };
  const actions: ListActions = {
    choose: (id, at) => {
      if (id === 'new') { setSel(null); if (at) point('new', 'word'); return; }
      choose(id);
      if (at) { if (canEdit) point(id, at.part, at.x, at.y); } else if (sel !== id) setSpot(null);
    },
    put,
    add: (f, then) => {
      notice(['card-added']);
      const values = Object.fromEntries(Object.entries(f).map(([p, v]) => [place(p as Part), v!]));
      const order = Math.max(-1, ...now.current.cards.map((c) => c.order)) + 1;
      // The cursor goes on at once, never waiting for the card to be saved: that can take a while, or for ever offline.
      const id = newId(), make = () => putCard(d.id, { id, order, f: values });
      settle([id]);
      void act(make, () => removeCard(d.id, id));
      if (then === 'meaning') { setSel(id); point(id, 'meaning'); }
    },
    remove: (card, to) => {
      const list = now.current.cards, prev = list[list.findIndex((c) => c.id === card.id) - 1];
      remove(card);
      if (to && prev) { setSel(prev.id); point(prev.id, 'word'); }
    },
    // Rows from a spreadsheet fill the list from here: each column one field, adding cards as needed.
    paste: (rows, { card, part }) => {
      if (rows.length > 1) notice(['list-pasted']);
      const id = place(part);
      const cols = now.current.cfg.fields.filter((f) => ['text', 'ipa', 'tag', 'rich'].includes(f.type));
      const from = cols.slice(Math.max(0, cols.findIndex((f) => f.id === id)));
      if (rows.some((r) => r.length > 1) && from.length < 2 && part === 'word') place('meaning');
      const list = now.current.cards, start = card ? list.findIndex((c) => c.id === card.id) : list.length;
      const values = rows.map((r) => Object.fromEntries(from.map((f, k) => [f.id, r[k] ?? '']).filter(([, v]) => v !== '')) as Record<string, CardValue>);
      const old = values.map((_, i) => list[start + i]).filter(Boolean);
      const extra = values.slice(old.length).map((f) => ({ id: newId(), f }));
      settle(extra.map((x) => x.id));
      const patches = old.map((c, i) => ({ id: c.id, f: values[i] })).filter((p) => Object.keys(p.f).length);
      const undoTo = patches.map((p) => ({ id: p.id, f: Object.fromEntries(Object.keys(p.f).map((k) => [k, list.find((c) => c.id === p.id)?.f[k] ?? null])) }));
      const order = Math.max(-1, ...list.map((c) => c.order)) + 1;
      void act(async () => { if (patches.length) await patchCards(d.id, patches); if (extra.length) await addCards(d.id, order, extra); },
        async () => { if (undoTo.length) await patchCards(d.id, undoTo); await Promise.all(extra.map((x) => removeCard(d.id, x.id))); });
    },
    drop: (id, before, tag) => {
      const was = now.current.cards.map((c) => c.id), ids = was.filter((x) => x !== id);
      let at = before ? ids.indexOf(before) : -1;
      if (at < 0) {
        const inGroup = group && tag !== null ? now.current.cards.filter((c) => c.id !== id && (tagsOf(c.f[group.id] ?? null)[0] ?? '') === tag) : [];
        at = inGroup.length ? ids.indexOf(inGroup[inGroup.length - 1].id) + 1 : ids.length;
      }
      ids.splice(at, 0, id);
      setOrder(ids);
      act(() => reorder(d.id, ids), () => reorder(d.id, was));
      if (group && tag !== null) {
        const c = now.current.cards.find((x) => x.id === id), tags = tagsOf(c?.f[group.id] ?? null);
        if (c && (tags[0] ?? '') !== tag) saveField(c, group, [tag, ...tags.slice(1)].filter(Boolean).join(', '));
      }
    },
    picture: (card) => setPicFor(card.id),
    say,
    star: study.star,
    menu: (card) => [
      { label: placeOf(cur, 'pic') && card.f[placeOf(cur, 'pic')!] ? 'Change the picture' : 'Add a picture', swipe: 'Picture', icon: 'picture', onClick: () => setPicFor(card.id) },
      { label: 'Listen', icon: 'music', onClick: () => say(card) },
      { label: progress[card.id]?.star ? 'Remove star' : 'Star', icon: 'star', onClick: () => study.star(card.id) },
      'sep',
      { label: 'Duplicate', icon: 'duplicate', swipe: 'Duplicate', onClick: () => void duplicate(card) },
      { label: 'Move up', icon: 'moveUp', disabled: list[0]?.id === card.id, onClick: () => move(card.id, -1) },
      { label: 'Move down', icon: 'moveDown', disabled: list[list.length - 1]?.id === card.id, onClick: () => move(card.id, 1) },
      'sep',
      { label: 'Delete', icon: 'trash', danger: true, swipe: 'Delete', onClick: () => remove(card) },
    ],
  };
  // Leaving with a word still in the last row (the browser’s Back): it is a card, as leaving its box would make it.
  const leaving = useRef(() => {});
  leaving.current = () => { const word = typing.current.trim(); typing.current = ''; if (word && canEdit) actions.add({ word }, 'word'); };
  useEffect(() => () => leaving.current(), []);

  // While a new order is saved, show it at once.
  const [order, setOrder] = useState<string[] | null>(null);
  useEffect(() => setOrder(null), [cards]);
  const list = useMemo(() => (order ? (order.map((id) => cards?.find((c) => c.id === id)).filter(Boolean) as Card[]) : cards ?? []), [cards, order]);
  const shown = useMemo(() => list.filter((c) => !q.trim() || Object.values(c.f).some((v) => typeof v === 'string' && v.startsWith('data:') ? false : plainOf(v).toLowerCase().includes(q.trim().toLowerCase()))), [list, q]);
  const tagFields = cur.fields.filter((f) => f.type === 'tag');
  const group = tagFields.find((f) => f.id === by) ?? null;
  const groupBy = (id: string) => { setBy(id); keep.set('ll.fsGroup.' + d.id, id); };
  const card = list.find((c) => c.id === sel);

  // ---------------------------------------------------------------- suggestions
  // Free, from our own word files: every card without a pronunciation or a word class.
  const [notes, setNotes] = useState<Map<string, Note>>(new Map());
  const wordId = placeOf(cur, 'word'), ipaId = placeOf(cur, 'ipa'), classId = placeOf(cur, 'class'), meaningId = placeOf(cur, 'meaning'), exampleId = placeOf(cur, 'example');
  useEffect(() => {
    if (!canEdit || !wordId) return;
    let stop = false;
    const t = window.setTimeout(() => {
      const need = list.map((c) => ({ id: c.id, word: plainOf(c.f[wordId] ?? null), ipa: !!plainOf((ipaId && c.f[ipaId]) || null), kind: !!plainOf((classId && c.f[classId]) || null) })).filter((x) => x.word && (!x.ipa || !x.kind)).slice(0, 300);
      void Promise.all(need.map(async (x) => { const n = await noteFor(x.word); return [x.id, { ...(x.ipa ? {} : n.ipa ? { ipa: n.ipa } : {}), ...(x.kind ? {} : n.kind ? { kind: n.kind } : {}) }] as const; }))
        .then((all) => { if (!stop) setNotes(new Map(all.filter(([, n]) => n.ipa || n.kind))); });
    }, 500);
    return () => { stop = true; window.clearTimeout(t); };
  }, [list, canEdit, wordId, ipaId, classId]);
  const takeNotes = () => {
    const some = [...notes];
    const ipa = some.some(([, n]) => n.ipa) ? place('ipa') : '', kind = some.some(([, n]) => n.kind) ? place('class') : '';
    const patches = some.map(([id, n]) => ({ id, f: { ...(n.ipa ? { [ipa]: n.ipa } : {}), ...(n.kind ? { [kind]: n.kind } : {}) } as Record<string, CardValue> }));
    setNotes(new Map());
    act(() => patchCards(d.id, patches), () => patchCards(d.id, patches.map((p) => ({ id: p.id, f: Object.fromEntries(Object.keys(p.f).map((k) => [k, null])) }))));
  };
  // Meanings and examples from AI, one credit for the whole set, when the teacher asks.
  const [drafted, setDrafted] = useState<Map<string, Drafted>>(new Map());
  const [level, setLevelState] = useState(() => keep.get('ll.flashLevel') || 'B1');
  const [thinking, setThinking] = useState(false);
  const missing = list.filter((c) => wordId && plainOf(c.f[wordId] ?? null) && (!plainOf((meaningId && c.f[meaningId]) || null) || (cur.roles?.example !== null && !plainOf((exampleId && c.f[exampleId]) || null))));
  const unasked = missing.filter((c) => !drafted.has(c.id));
  const suggest = async () => {
    setThinking(true);
    try { const got = await suggestFor(now.current.cfg, unasked, level); setDrafted((m) => new Map([...m, ...got])); }
    catch (e) { void tell(said(e, 'We couldn’t get suggestions. Try again in a moment. Your set hasn’t changed.')); }
    finally { setThinking(false); }
  };
  const waiting = missing.filter((c) => { const g = drafted.get(c.id); return g && ((g.meaning && !plainOf((meaningId && c.f[meaningId]) || null)) || (g.example && !plainOf((exampleId && c.f[exampleId]) || null))); });
  const takeDrafts = () => {
    const m = waiting.some((c) => drafted.get(c.id)!.meaning) ? place('meaning') : '', x = waiting.some((c) => drafted.get(c.id)!.example) && cur.roles?.example !== null ? place('example') : '';
    const patches = waiting.map((c) => {
      const g = drafted.get(c.id)!, f: Record<string, CardValue> = {};
      if (g.meaning && m && !plainOf(c.f[m] ?? null)) f[m] = g.meaning;
      if (g.example && x && !plainOf(c.f[x] ?? null)) f[x] = g.example;
      return { id: c.id, f };
    }).filter((p) => Object.keys(p.f).length);
    act(() => patchCards(d.id, patches), () => patchCards(d.id, patches.map((p) => ({ id: p.id, f: Object.fromEntries(Object.keys(p.f).map((k) => [k, null])) }))));
  };

  // ---------------------------------------------------------------- how well each word is known
  const records = useClassRecords(shared);
  const ids = useMemo(() => list.map((c) => c.id), [list]);
  const stats = useMemo(() => (records.length ? new Map(wordStats(records, ids).map((s) => [s.id, s])) : null), [records, ids]);
  const strength = useMemo(() => new Map<string, Strength>(ids.map((id) => {
    const s = stats?.get(id);
    if (s) {
      const of = Math.max(0, Math.min(1, s.average));
      return [id, { of, kind: s.known > records.length / 2 ? 'known' : s.started ? 'learning' : 'new', label: s.started ? `${s.known} of ${records.length} ${records.length === 1 ? 'learner knows' : 'learners know'} this word` : 'No one has practised this word yet' }];
    }
    const p = progress[id];
    return [id, { of: strengthOf(p), kind: known(p) ? 'known' : learning(p) ? 'learning' : 'new', label: known(p) ? 'You know this word' : learning(p) ? 'You’re still learning this word' : 'You haven’t practised this word yet' }];
  })), [ids, stats, records.length, progress]);
  const classKnown = stats ? { known: ids.filter((id) => strength.get(id)?.kind === 'known').length, learning: ids.filter((id) => strength.get(id)?.kind === 'learning').length, learners: records.length } : null;
  const stars = useMemo(() => new Set(ids.filter((id) => progress[id]?.star)), [ids, progress]);

  // The space the set takes, for the owner's storage; how many cards it has and its first word, for lists of files.
  useEffect(() => {
    if (!cards || !canEdit) return;
    const t = window.setTimeout(() => {
      const size = sizeOfCards(cards), brief = briefOf(now.current.cfg, cards), was = d.flash?.brief;
      const known = was?.n === brief.n && was.first === brief.first;
      if (Math.abs(size - (d.size ?? 0)) > 1024 || !known) void updateDoc(doc(db, 'sharedDocs', d.id), { size, 'flash.brief': brief }).catch(() => {});
    }, 4000);
    return () => window.clearTimeout(t);
  }, [cards, canEdit, d.id, d.size, d.flash?.brief?.n, d.flash?.brief?.first]);

  // ---------------------------------------------------------------- the picture and sound buttons
  const file = useRef<HTMLInputElement>(null);
  const cardRef = useRef(card);
  cardRef.current = card;
  const { rec, record } = useRecorder((f) => { const c = recFor.current; if (c) void mediaValue('audio', f).then((v) => v && put(c, 'audio', v)); });
  const recFor = useRef<Card | undefined>(undefined);
  const searchBox = useRef<HTMLInputElement>(null);
  const find = () => { setFinding(true); window.setTimeout(() => searchBox.current?.focus(), 0); };
  const showPane = (t: Tab) => { setTab(t); if (!panels.right) panels.toggleRight(); };
  // On a phone the settings cover the list, so they open on a card: the first, if none is chosen.
  const togglePane = () => { if (phone && canEdit && !panels.right && !sel && shown[0]) choose(shown[0].id); panels.toggleRight(); };
  const setWordClass = (label: string) => card && put(card, 'class', label);

  useShortcutPlace(['flashset']);
  useDrawn(!!cards);
  if (!cards) return <Opening kind="flash" />;
  const title = d.title || 'Flashcards';
  const opts = studyOptions();
  const isOwner = d.owner === auth.currentUser?.uid;
  const ready = sessionReady(MODES.map((m) => m.k), cur, cards);
  const practise = () => setOpen(ready ? 'practise' : 'flashcards');
  const deleteSet = (n: number) => ask(`Delete ${n} empty ${n === 1 ? 'card' : 'cards'}? They have no words, picture or sound. You can’t undo this.`, { ok: 'Delete', danger: true });
  const empty = cards.filter((c) => !Object.values(c.f).some((v) => (typeof v === 'string' ? v.trim() : v)));
  const deleteEmpty = () => void deleteSet(empty.length).then((ok) => { if (ok) void Promise.all(empty.map((c) => removeCard(d.id, c.id))); });
  const ed = field?.editor;
  const off = (label: string, icon: Parameters<typeof Glyph>[0]['icon']) => <ToolButton label={label} tip={`${label}. Click in a word first`} disabled onClick={() => {}}><Glyph icon={icon} /></ToolButton>;
  const mark = (k: 'bold' | 'italic' | 'underline') => { if (!ed) return; const c = ed.chain().focus(); void (k === 'bold' ? c.toggleBold() : k === 'italic' ? c.toggleItalic() : c.toggleUnderline()).run(); };
  const canText = (w: 'undo' | 'redo') => { try { return !!ed?.isFocused && ed.can()[w](); } catch { return false; } };
  const step = (w: 'undo' | 'redo') => { if (canText(w)) void (w === 'undo' ? ed!.chain().focus().undo() : ed!.chain().focus().redo()).run(); else if (w === 'undo') undo(); else redo(); };
  const pickClass = (el: HTMLElement) => { const nowIs = card && classId ? plainOf(card.f[classId] ?? null).toLowerCase() : ''; openMenuAt(el, [...CLASSES.map((c): MenuItem => ({ label: c.label[0].toUpperCase() + c.label.slice(1), hint: c.short, checked: nowIs === c.label, onClick: () => setWordClass(c.label) })), 'sep', { label: 'None', onClick: () => setWordClass('') }]); };
  const add = () => { setQ(''); point('new', 'word'); };

  const modeItem = (m: Mode, label: string): DocumentMenuItem => ({ label, icon: MODES.find((x) => x.k === m)!.icon, disabled: !cards.length || (m === 'match' && cards.length < 2), run: () => setOpen(m) });
  const accents: [Accent, string][] = [['en-GB', 'British voice'], ['en-US', 'American voice'], ['en-AU', 'Australian voice']];
  const setAccent = (a: Accent) => { keep.set('ll.flashStudy', JSON.stringify({ ...studyOptions(), accent: a })); redraw(); };
  const practiseMenu: DocumentMenuItem[] = [
    { label: 'Practise', icon: 'check', disabled: !cards.length, run: practise, keys: ['study', 'learn', 'mixed'] },
    { label: 'Show in class', icon: 'present', disabled: !cards.length, run: () => setOpen('wall'), keys: ['present', 'board', 'full screen', 'wall'] },
    'sep',
    modeItem('flashcards', 'Flashcards'), modeItem('learn', 'Learn'), modeItem('write', 'Write'), modeItem('spell', 'Spell'), modeItem('review', 'Review'),
    'sep',
    modeItem('match', 'Match'), modeItem('test', 'Test'), { label: 'Race in class', icon: 'timer', disabled: !cards.length, run: () => { if (!teachNeedsRoom()) setOpen('race'); }, keys: ['game', 'compete'] },
  ];
  const menus: { label: string; items: DocumentMenuItem[] }[] = canEdit ? [
    { label: 'File', items: [
      { label: 'Import cards…', icon: 'import', run: () => setImporting('list'), keys: ['paste a list', 'spreadsheet', 'csv'] },
      { label: 'Bring a Quizlet set…', icon: 'import', run: () => setImporting('quizlet') },
      'sep',
      ...(onSharePeople ? [{ label: 'Share with colleagues…', icon: 'groups', run: onSharePeople }] : []),
      ...(canAdd ? [{ label: 'Add to a class…', icon: 'classes', run: () => setPlacing(true) }] : []),
      { label: 'Print', icon: 'print', disabled: !cards.length, items: [{ label: 'Cut-out cards', run: () => printCards(cur, shown, title, 'cards'), keys: ['print'] }, { label: 'Word list', run: () => printCards(cur, shown, title, 'list'), keys: ['print'] }] },
    ] },
    { label: 'Edit', items: [
      { ...command('undo', () => step('undo')), disabled: !canText('undo') && !past.current.length },
      { ...command('redo', () => step('redo')), disabled: !canText('redo') && !future.current.length },
      'sep',
      { label: 'Find a word', icon: 'find', run: find },
      'sep',
      { label: 'Duplicate card', icon: 'copy', disabled: !card, run: () => card && void duplicate(card) },
      { label: 'Move up', icon: 'moveUp', disabled: !card, run: () => card && move(card.id, -1), shortcut: 'moveUp' },
      { label: 'Move down', icon: 'moveDown', disabled: !card, run: () => card && move(card.id, 1), shortcut: 'moveDown' },
      'sep',
      { label: 'Delete card', icon: 'trash', danger: true, disabled: !card, run: () => card && remove(card) },
      ...(empty.length ? [{ label: `Delete ${empty.length} empty ${empty.length === 1 ? 'card' : 'cards'}…`, icon: 'trash', danger: true, run: deleteEmpty }] : []),
    ] },
    { label: 'View', items: [
      { label: 'Card settings', checked: panels.right, run: togglePane, keys: ['pane', 'right side'] },
      { label: 'Show in class', icon: 'present', disabled: !cards.length, run: () => setOpen('wall') },
      ...(tagFields.length ? ['sep' as const, { label: 'Keep the list in order', checked: !group, run: () => groupBy('') }, ...tagFields.map((f) => ({ label: `Group by ${f.name.toLowerCase()}`, checked: group?.id === f.id, run: () => groupBy(f.id) }))] : []),
    ] },
    { label: 'Insert', items: [
      { label: 'Words', icon: 'add', run: add, keys: ['card', 'new'] },
      { label: 'Picture…', icon: 'picture', disabled: !card, run: () => card && setPicFor(card.id) },
      { label: 'Sound file…', icon: 'sound', disabled: !card, run: () => file.current?.click() },
      { label: rec ? 'Stop recording' : 'Record the word', icon: 'mic', disabled: !card, run: () => { recFor.current = card; void record(); } },
      'sep',
      { label: 'A field on every card…', icon: 'colAdd', run: () => showPane('every'), keys: ['column', 'tag', 'translation'] },
      ...(aiOn ? ['sep' as const, { label: 'Make cards with AI…', icon: 'videoSparkles', run: () => setAi('ask') }, { label: 'Fill what’s missing with AI…', icon: 'videoSparkles', disabled: !cards.length, run: () => setAi('fill') }] : []),
    ] },
    { label: 'Language', items: [
      { label: 'Pronunciation', icon: 'ipa', disabled: !card, run: () => { showPane('card'); setIpaAt(Date.now()); } },
      { label: 'Word class', icon: 'labels', disabled: !card, items: CLASSES.map((c) => ({ label: c.label[0].toUpperCase() + c.label.slice(1), checked: !!card && !!classId && plainOf(card.f[classId] ?? null).toLowerCase() === c.label, run: () => setWordClass(c.label) })) },
      { label: 'Add them for every word', icon: 'add', disabled: !notes.size, run: takeNotes, keys: ['ipa', 'suggest'] },
      'sep',
      ...accents.map(([a, l]) => ({ label: l, checked: opts.accent === a, run: () => setAccent(a) })),
    ] },
    { label: 'Practise', items: practiseMenu },
  ] : [
    { label: 'File', items: [{ label: 'Print', icon: 'print', disabled: !cards.length, items: [{ label: 'Cut-out cards', run: () => printCards(cur, shown, title, 'cards') }, { label: 'Word list', run: () => printCards(cur, shown, title, 'list') }] }] },
    { label: 'View', items: [{ label: 'Find a word', icon: 'find', run: find }, { label: 'Card settings', checked: panels.right, run: togglePane }, { label: 'Show in class', icon: 'present', disabled: !cards.length, run: () => setOpen('wall') }] },
    { label: 'Practise', items: practiseMenu },
  ];
  const toMenu = (items: DocumentMenuItem[]): (MenuItem | 'sep')[] => items.map((i) => (i === 'sep' ? i : { label: i.label, icon: i.icon, disabled: i.disabled, ...('run' in i ? { checked: i.checked, danger: i.danger, onClick: i.run } : { onClick: () => {} }) }));
  // On a phone, ••• is one list of what the set has. What belongs to a card is on the card.
  const more = (el: HTMLElement) => {
    const list = (items: DocumentMenuItem[]) => () => openRows(el, items, { label: 'Back', go: () => more(el) });
    const voice: DocumentMenuItem[] = [...accents.map(([a, l]) => ({ label: l, checked: opts.accent === a, run: () => setAccent(a) })), ...(canEdit ? ['sep' as const, { label: 'Add pronunciation and word class', icon: 'plus', disabled: !notes.size, run: takeNotes }] : [])];
    const print: DocumentMenuItem[] = [{ label: 'Cut-out cards', icon: 'cards', run: () => printCards(cur, shown, title, 'cards') }, { label: 'Word list', icon: 'print', run: () => printCards(cur, shown, title, 'list') }];
    const groups: DocumentMenuItem[] = [{ label: 'Keep the list in order', checked: !group, run: () => groupBy('') }, ...tagFields.map((f) => ({ label: `Group by ${f.name.toLowerCase()}`, checked: group?.id === f.id, run: () => groupBy(f.id) }))];
    openMenuAt(el, [
      ...(canEdit ? [{ label: 'Add words', drawn: <Glyph icon="add" />, onClick: add }] : []),
      ...(cards.length ? [{ label: 'Find a word', drawn: <Glyph icon="find" />, onClick: find }] : []),
      ...(canEdit ? [{ label: 'Undo', drawn: <Glyph icon="undo" />, disabled: !past.current.length, onClick: undo }, { label: 'Redo', drawn: <Glyph icon="redo" />, disabled: !future.current.length, onClick: redo }, 'sep' as const,
        { label: 'Import cards…', icon: 'import', onClick: () => setImporting('list') }, { label: 'Bring a Quizlet set…', icon: 'import', onClick: () => setImporting('quizlet') },
        ...(aiOn ? [{ label: 'Make cards with AI…', icon: 'videoSparkles', onClick: () => setAi('ask') }, { label: 'Fill what’s missing with AI…', icon: 'videoSparkles', disabled: !cards.length, onClick: () => setAi('fill') }] : [])] : []),
      'sep' as const,
      ...(cards.length ? [{ label: 'Show in class', icon: 'present', onClick: () => setOpen('wall') }, { label: 'Every way to practise…', icon: 'cards', onClick: list(practiseMenu.slice(3).filter((i) => i === 'sep' || i.label !== 'Race in class')) }] : []),
      ...(tagFields.length ? [{ label: 'Order of the list…', icon: 'filter', onClick: list(groups) }] : []),
      { label: 'Voice…', drawn: <Glyph icon="sound" />, onClick: list(voice) },
      'sep' as const,
      ...(canEdit && canAdd ? [{ label: 'Add to a class…', icon: 'classes', onClick: () => setPlacing(true) }] : []),
      ...(cards.length ? [{ label: 'Print…', icon: 'print', onClick: list(print) }] : []),
      ...(canEdit && empty.length ? [{ label: `Delete ${empty.length} empty ${empty.length === 1 ? 'card' : 'cards'}…`, icon: 'trash', danger: true, onClick: deleteEmpty }] : []),
    ]);
  };

  return (
    <ToolRowContext.Provider value={row}>
    <div className="fl side-pane-shell">
      {menuSlot && createPortal(phone ? <button type="button" className="btn document-menu-one" aria-label="More" aria-haspopup="menu" onClick={(e) => more(e.currentTarget)}><UiIcon name="more" size={24} /></button> : <DocumentMenuBar className="lesson-menubar" label="Flashcards menus" editor={ed} menus={menus} oneButton={small} />, menuSlot)}
      {toolSlot && !phone && cards.length > 0 && createPortal(<span className="fl-bar-a">
        <button type="button" className="btn fl-show" aria-label="Show in class" data-tip="Show in class" onClick={() => setOpen('wall')}><UiIcon name="present" size={17} /></button>
        <span className="fl-split"><button type="button" className="btn" onClick={practise}><UiIcon name="cards" size={16} /> Practise</button><button type="button" className="btn" aria-label="More ways to practise" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget.parentElement!, toMenu(practiseMenu.slice(1)))}><Chevron /></button></span>
      </span>, toolSlot)}
      {canEdit && (
        <div className={'lesson-tools-row fl-tools' + (finding || q ? ' is-finding' : '')} role="toolbar" aria-label="Tools" ref={setRow}>
          <ToolButton label="Undo" tip={commandTip('undo')} disabled={!canText('undo') && !past.current.length} onClick={() => step('undo')}><Glyph icon="undo" /></ToolButton>
          <ToolButton label="Redo" tip={commandTip('redo')} disabled={!canText('redo') && !future.current.length} onClick={() => step('redo')}><Glyph icon="redo" /></ToolButton>
          <span className="tool-sep" aria-hidden="true" />
          {(['bold', 'italic', 'underline'] as const).map((k) => <ToolButton key={k} label={k[0].toUpperCase() + k.slice(1)} tip={commandTip(k)} disabled={!ed} on={!!ed?.isActive(k)} onClick={() => mark(k)}><Glyph icon={k} /></ToolButton>)}
          {phone && (ed ? <><TextColorTool editor={ed} /><HighlightTool editor={ed} /></> : <>{off('Text colour', 'textColour')}{off('Highlight', 'highlight')}</>)}
          <span className="tool-sep" aria-hidden="true" />
          <ToolButton label="Picture" tip={card ? 'Add a picture' : 'Picture. Choose a word first'} disabled={!card} onClick={() => card && setPicFor(card.id)}><Glyph icon="picture" /></ToolButton>
          <ToolButton label="Sound" tip={card ? 'Upload a sound' : 'Sound. Choose a word first'} disabled={!card} onClick={() => file.current?.click()}><Glyph icon="sound" /></ToolButton>
          <ToolButton label={rec ? 'Stop recording' : 'Record'} tip={rec ? 'Stop recording' : card ? 'Record the word' : 'Record. Choose a word first'} className={rec ? 'fl-rec' : ''} on={!!rec} disabled={!card && !rec} onClick={() => { recFor.current = card; void record(); }}><Glyph icon="mic" /></ToolButton>
          {phone && (ed ? <SymbolTool editor={ed} /> : off('Grammar', 'labels'))}
          {ed ? <ProsodyTool editor={ed} /> : off('Pronunciation', 'ipa')}
          <ToolButton label="Word class" tip={card ? 'Word class' : 'Word class. Choose a word first'} disabled={!card} onClick={(e) => pickClass(e.currentTarget)}><Glyph icon={phone ? 'thesaurus' : 'labels'} /></ToolButton>
          <span className="tool-sep" aria-hidden="true" />
          <button type="button" className="tool tb-box tb-add" onMouseDown={(e) => e.preventDefault()} onClick={add}><UiIcon name="plus" size={14} /> Add words</button>
          <span className="fl-sp" />
          {finding || q ? <span className="fl-find"><UiIcon name="search" size={15} /><input ref={searchBox} type="search" aria-label="Find a word" value={q} placeholder="Find a word" onChange={(e) => setQ(e.target.value)} onBlur={() => !q && setFinding(false)} onKeyDown={(e) => { if (e.key === 'Escape') { setQ(''); setFinding(false); } }} /></span>
            : <ToolButton label="Find a word" tip="Find a word" onClick={find}><Glyph icon="find" /></ToolButton>}
          <input ref={file} type="file" hidden accept="audio/*" onChange={(e) => { const f = e.target.files?.[0], c = cardRef.current; e.target.value = ''; if (f && c) void mediaValue('audio', f).then((v) => v && put(c, 'audio', v)); }} />
        </div>
      )}
      <SidePaneLayout panels={panels} label="Card settings" tabs={paneTabs(canEdit)} tab={tab} onTab={setTab} pane={<CardPane {...{ set: d.id, cfg: cur, cards: list, card: card ?? (canEdit ? undefined : list[0]), tab, canEdit, onConfig: (c: FlashConfig) => change(c), put, putField: (c: Card, f: Field, v: CardValue) => saveField(c, f, v), onPicture: (c: Card) => setPicFor(c.id), onDelete: remove, focusIpa: ipaAt, progress, starred: stars.size, shared, records, classKnown, onPractise: practise, onMode: (m: Mode) => setOpen(m), onShare: canAdd ? () => setPlacing(true) : undefined, onWall: () => setOpen('wall'), owner: isOwner }} />}>
        <main className="fl-main" onClick={(e) => { if (e.target === e.currentTarget) setSel(null); }}>
          {!canEdit && finding && <span className="fl-find solo"><UiIcon name="search" size={15} /><input ref={searchBox} type="search" aria-label="Find a word" value={q} placeholder="Find a word" onChange={(e) => setQ(e.target.value)} /></span>}
          {!cards.length && !canEdit ? <div className="ma-empty"><strong>No cards yet</strong><span className="hint">No cards yet. They’ll appear here when the set’s owner adds them.</span></div>
            : !cards.length ? (
              <section className="fl-start" aria-labelledby="fl-start-h">
                <h2 id="fl-start-h">No cards yet. Add your first words.</h2>
                <CardList {...{ setId: d.id, cfg: cur, cards: [], all: [], canEdit, sel, spot, stars, strength, drafted, fresh: fresh.current, group: null, act: actions, onOwner: owner, typing }} />
                <div className="fl-start-g">
                  <button type="button" onClick={() => setImporting('list')}><UiIcon name="paste" size={18} /><b>Paste a list</b><span>From a document or a spreadsheet, one word on each line.</span></button>
                  <button type="button" onClick={() => setImporting('quizlet')}><UiIcon name="import" size={18} /><b>Bring a Quizlet set</b><span>Export it from Quizlet, then paste the text here.</span></button>
                  {aiOn && <button type="button" onClick={() => setAi('ask')}><AiMark size={18} /><b>Make cards with AI</b><span>Say what you need, and check the cards before you add them. {!weekOn && <CreditCost credits={1} />}</span></button>}
                </div>
              </section>
            ) : <>
              {q.trim() && !shown.length ? <div className="ma-empty"><strong>Nothing matches</strong><span className="hint">Try another search.</span></div> : (
                <CardList {...{ setId: d.id, cfg: cur, cards: shown, all: list, canEdit, sel, spot, stars, strength, drafted, fresh: fresh.current, group, act: actions, onOwner: owner, typing }}>
                  {canEdit && !q.trim() && (notes.size > 0 || (aiOn && missing.length > 0)) && (
                    <div className="fl-offer" role="group" aria-label="Suggestions">
                      {notes.size > 0 && <span><b>{notes.size === 1 ? '1 word' : `${notes.size} words`}</b> can have a pronunciation and a word class. <button type="button" className="btn small-btn" onClick={takeNotes}>Add {notes.size === 1 ? 'it' : 'them'}</button></span>}
                      {aiOn && waiting.length > 0 && <span><b>{waiting.length === 1 ? '1 word' : `${waiting.length} words`}</b> {waiting.length === 1 ? 'has a suggestion' : 'have suggestions'} in grey. {phone ? '' : 'Press Tab to use one. '}<button type="button" className="btn small-btn" onClick={takeDrafts}>Use {waiting.length === 1 ? 'the suggestion' : 'all the suggestions'}</button></span>}
                      {aiOn && unasked.length > 0 && <span className="fl-offer-ai"><AiButton type="button" className="btn small-btn" credits={1} uses="flashcards" working={thinking} disabled={thinking} onClick={() => void suggest()}>{thinking ? 'Getting suggestions…' : 'Suggest meanings and examples'}</AiButton><NSelect aria-label="Level" value={level} onChange={(e) => { setLevelState(e.target.value); keep.set('ll.flashLevel', e.target.value); }}>{LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}</NSelect></span>}
                    </div>
                  )}
                </CardList>
              )}
              {canEdit && <AnswerNotice set={d.id} cfg={cur} cards={cards} />}
              <PictureCredits cards={shown} />
            </>}
        </main>
      </SidePaneLayout>
      {phone && cards.length > 0 && (
        <PhoneFoot label="These cards">
          <button type="button" className="btn" aria-haspopup="dialog" onClick={togglePane}><UiIcon name="settings" size={20} /> Card settings</button>
          <button type="button" className="btn primary" onClick={practise}><UiIcon name="cards" size={20} /> Practise</button>
        </PhoneFoot>
      )}
      {picFor && (() => {
        const c = list.find((x) => x.id === picFor);
        if (!c) return null;
        const word = plainOf((wordId && c.f[wordId]) || null);
        return <PictureDialog classId="" onClose={() => setPicFor(null)} pick={{ title: word ? `A picture for “${word}”` : 'A picture for this card', find: drafted.get(c.id)?.find || word, options: null, onPick: (src, about) => { put(c, 'pic', src, about.credit); setPicFor(null); } }} />;
      })()}
      {importing && <ImportCards set={d.id} cfg={cur} count={cards.length} quizlet={importing === 'quizlet'} onClose={() => setImporting('')} />}
      {ai && canEdit && <Suspense fallback={null}>{ai === 'ask' ? <AskAi setId={d.id} onClose={() => setAi('')} /> : <FillAi setId={d.id} cfg={cur} cards={cards} onClose={() => setAi('')} />}</Suspense>}
      {open === 'race' && <RaceWhere d={d} onAdd={() => { setOpen(''); setForRace(true); setPlacing(true); }} onClose={() => setOpen('')} />}
      {placing && <AddToLesson d={d} into={into} lesson={forRace} lack={cards.length ? '' : 'Add some cards first. Then the set can go in a class.'} onClose={() => { setPlacing(false); setForRace(false); }} />}
      {open === 'practise' && <PractiseSession standalone cfg={cur} cards={list} all={list} study={study} opts={opts} ways={MODES.map((m) => m.k)} title={title} onClose={() => setOpen('')} />}
      {open === 'wall' && <ClassWall cfg={cur} cards={shown.length ? shown : list} title={shared.length === 1 ? `${title} · ${shared[0].className}` : title} strength={records.length ? strength : new Map()} opts={opts} onClose={() => setOpen('')} />}
      {(open === 'learn' || open === 'write' || open === 'spell') && <StudyHub start={open} set={d.id} cfg={cur} cards={list} owner={false} onClose={() => setOpen('')} />}
      {(open === 'flashcards' || open === 'test' || open === 'match' || open === 'review') && <Full label={title} onClose={() => setOpen('')} className="fl-hub" bar={<h2 className="fl-wall-t">{title}</h2>}><StudyHub name={title} start={open} set={d.id} cfg={cur} cards={list} owner={isOwner} learners={records} onClose={phone ? () => setOpen('') : undefined} /></Full>}
    </div>
    </ToolRowContext.Provider>
  );
}
