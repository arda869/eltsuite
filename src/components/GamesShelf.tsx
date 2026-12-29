import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/core';
import { getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { endOf, saidOf } from '../lib/chatGames';
import { msgsCol, useChats, type Msg, type Person } from '../lib/chat';
import type { Item } from '../lib/classes';
import { familyOf, isVariant } from '../lib/groups';
import { bodyRef, tasksCol, type AnswerDoc, type Task } from '../lib/tasks';
import { miniOf } from '../minigames/MiniTask';
import { lookOf, miniName, type MiniGame, type MiniLook } from '../minigames/model';
import { miniNeeds } from '../minigames/needs';
import { playFrom } from '../minigames/rules';
import { pictureOf } from '../minigames/worlds';
import { gameAhead, type Next } from '../minigames/phone/ahead';
import { cross } from '../minigames/phone/cross';
import { askFor, minisIn } from '../minigames/phone/flow';
import { Stars, useChatGame } from './GameCard';
import './games-shelf.css';

// A learner's games on a phone: every minigame in the lessons they can open, and those a teacher sent them in a chat, the newest
// first, with the ones they haven't finished over them. It reads only what the lessons and the chats themselves read, so a game in a
// hidden or locked lesson, or in the chat of a closed class, isn't here. A game from a lesson opens in its lesson: the answers,
// the place in the lesson and what the teacher sees are the lesson's own.

type Shelved = { key: string; name: string; game: MiniGame; look: MiniLook; at: number; from: string } & ({ lesson: Item; task: string; id: string } | { lesson?: undefined; chat: string; m: Msg; attrs: JSONContent['attrs']; sender: string });
type InLesson = { task: string; /** The task's own name, for a game that has none. */ called: string; id: string; mini: MiniGame };

/** How many lessons are looked in at a time, the newest first. */
const SOME = 12, CHATS = 6, LAST = 60;
const lessonsRead = new Map<string, InLesson[]>();
const madeAt = (i: Item) => Math.max((i as { createdAt?: { toMillis?: () => number } }).createdAt?.toMillis?.() ?? 0, i.schedule?.at && i.schedule.at < Date.now() ? i.schedule.at : 0);

/** The tasks of a lesson as this learner has them: one version of each, never one that is hidden, locked or only on paper. */
async function gamesIn(classId: string, item: Item, learnerId: string): Promise<InLesson[]> {
  const all = (await getDocs(query(tasksCol(classId, item.id), where('hidden', '==', false), where('locked', '==', false)))).docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Task, 'id'>) })).filter((t) => t.kind !== 'section' && !t.exam && t.print?.show !== 'paper').sort((a, b) => a.order - b.order);
  const mine = (t: Task) => !t.restricted || !!t.allowed?.includes(learnerId), out: InLesson[] = [];
  for (const m of all) {
    if (isVariant(m) && all.some((x) => x.id === m.family)) continue;
    const t = familyOf(all, m).filter(mine)[0]; if (!t) continue;
    const content = t.restricted ? ((await getDoc(bodyRef(classId, item.id, t.id)).catch(() => null))?.data()?.content as JSONContent | undefined) : t.content;
    for (const g of minisIn(content)) out.push({ task: t.id, called: /^(new|untitled) task$/i.test(t.title?.trim() ?? '') ? '' : t.title?.trim() ?? '', ...g });
  }
  return out;
}

/** Everything on the shelf. null: not read yet. `more`: there are older lessons to look in. */
function useShelf(classId: string, items: Item[], learnerId: string, me: Person | null, look: MiniLook) {
  const [many, setMany] = useState(SOME), [read, setRead] = useState<Record<string, InLesson[]>>({}), [sent, setSent] = useState<Shelved[] | null>(null), [failed, setFailed] = useState(false), [again, setAgain] = useState(0);
  // A lesson that says there is nothing to answer in it has no game either.
  const open = useMemo(() => items.filter((i) => !(i.work && i.work.of === i.id && i.work.n === i.taskCount && !i.work.units.length)).sort((a, b) => madeAt(b) - madeAt(a) || (b.order ?? 0) - (a.order ?? 0)), [items]);
  const ids = open.slice(0, many).map((i) => i.id).join();
  useEffect(() => {
    let on = true; setFailed(false);
    for (const i of open.slice(0, many)) {
      const key = `${classId}/${i.id}/${learnerId}`, had = lessonsRead.get(key);
      if (had) setRead((r) => ({ ...r, [i.id]: r[i.id] ?? had }));
      void gamesIn(classId, i, learnerId).then((l) => { lessonsRead.set(key, l); if (on) setRead((r) => ({ ...r, [i.id]: l })); }, (e) => { console.error(e); if (on) { setFailed(true); setRead((r) => ({ [i.id]: [], ...r })); } });
    }
    return () => { on = false; };
  }, [classId, learnerId, ids, again]); // eslint-disable-line react-hooks/exhaustive-deps
  // Chats of a closed class aren't in this list (useChats).
  const chats = useChats(me?.key), last = chats?.filter((c) => Object.entries(c.roles ?? {}).some(([k, r]) => r === 'teacher' && k !== me?.key)).slice(0, CHATS), chatKey = last?.map((c) => `${c.id}:${c.lastAt}`).join();
  useEffect(() => {
    if (!me) return setSent([]);
    if (!last) return;
    let on = true;
    void Promise.all(last.map(async (c) => {
      const since = c.hidden?.[me.key] ?? 0, s = await getDocs(query(msgsCol(c.id), orderBy('at', 'desc'), limit(LAST)));
      return s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>) })).filter((m) => m.role === 'teacher' && !m.deleted && !m.takenDown && m.at > since && m.content).flatMap((m) => minisIn(m.content).map(({ id, mini }): Shelved => {
        const game = miniOf({ mini }), sender = (c.names[m.by] ?? m.name).split(' ')[0];
        return { key: `${c.id}/${m.id}/${id}`, name: game.title.trim() || miniName(game.game), game, look: lookOf(game), at: m.at, from: `From ${sender}`, chat: c.id, m, attrs: { id, mini }, sender };
      }));
    })).then((l) => { if (on) setSent(l.flat()); }, (e) => { console.error(e); if (on) { setFailed(true); setSent((s) => s ?? []); } });
    return () => { on = false; };
  }, [chatKey, me?.key, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = sent !== null && open.slice(0, many).every((i) => read[i.id]);
  const list = useMemo(() => [
    ...open.flatMap((i) => (read[i.id] ?? []).map(({ task, called, id, mini }): Shelved => { const game = miniOf({ mini }); return { key: `${i.id}/${id}`, name: game.title.trim() || called || miniName(game.game), game, look: lookOf(game, look), at: madeAt(i), from: i.title, lesson: i, task, id }; })),
    ...(sent ?? []),
  ].filter((g) => g.game.items.length > 0 && !miniNeeds(g.game)).sort((a, b) => b.at - a.at), [open, read, sent, look]);
  return { list, ready, failed, retry: () => setAgain((n) => n + 1), more: open.length > many ? () => setMany((n) => n + SOME) : null };
}

const Play = () => <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.500v15l12.500-7.500z" fill="currentColor" /></svg>;
type Went = { begun: boolean; /** What came of it, in words, and its stars. */ said: string; stars?: number };
function Tile({ g, went, onOpen }: { g: Shelved; went: Went; onOpen: (from: DOMRect) => void }) {
  return (
    <li className={'gs-tile' + (went.begun ? ' is-begun' : '')}>
      <button type="button" onClick={(e) => onOpen(e.currentTarget.querySelector('img')!.getBoundingClientRect())} aria-label={`${went.begun ? 'Carry on' : 'Play'} ${g.name}. ${g.from}${went.said ? `. ${went.said}` : ''}`}>
        <span className="gs-pic"><img src={pictureOf(g.game.game, g.look)} alt="" loading="lazy" /><i className="gs-go" aria-hidden="true"><Play />{went.begun && 'Carry on'}</i></span>
        <span className="gs-t"><b>{g.name}</b><small>{g.from}</small>{went.said && <span className="gs-went">{went.stars === undefined ? went.said : <Stars n={went.stars} />}</span>}</span>
      </button>
    </li>
  );
}
function ChatTile({ g, me, next, asked, onOpened }: { g: Shelved & { lesson?: undefined }; me: Person; next: Next | null; /** “Next game” asked for it. */ asked: boolean; onOpened: () => void }) {
  const x = useChatGame({ attrs: g.attrs, m: g.m, chatId: g.chat, me, sender: g.sender, next });
  useEffect(() => { if (asked) { onOpened(); x.start(null, false); } }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><Tile g={g} went={{ begun: x.begun, said: x.own ? saidOf(g.game, x.own) : '', stars: x.own?.st }} onOpen={(from) => x.start(from, false)} />{x.shown}</>;
}

export function GamesShelf({ classId, items, answers, learnerId, me, look }: { classId: string; /** The lessons this learner can open. */ items: Item[]; answers: AnswerDoc[]; learnerId: string; me: Person | null; look: MiniLook }) {
  const navigate = useNavigate(), { list, ready, failed, retry, more } = useShelf(classId, items, learnerId, me, look), [asked, setAsked] = useState('');
  const went = (g: Shelved): Went => {
    if (!g.lesson) return { begun: false, said: '' };
    const p = playFrom(answers.find((a) => a.taskId === g.task)?.responses?.[g.id]);
    if (!p) return { begun: false, said: '' };
    if (!p.d) return { begun: Object.keys(p.a).length > 0, said: '' };
    const end = endOf(g.game, p); return { begun: false, said: saidOf(g.game, end), stars: end.st };
  };
  const begun = list.filter((g) => went(g).begun), rest = list.filter((g) => !begun.includes(g)), row = [...begun, ...rest];
  const open = (g: Shelved, from: DOMRect | null) => {
    if (from || g.lesson) cross(pictureOf(g.game.game, g.look), from);
    if (g.lesson) { askFor(g.lesson.id, g.id); navigate(`/learn/${g.lesson.id}?task=${g.task}`); } else setAsked(g.key);
  };
  const after = (g: Shelved): Next | null => { const n = row[row.indexOf(g) + 1]; return n ? { name: n.name, game: n.game.game, look: n.look, go: () => { cross(pictureOf(n.game.game, n.look)); open(n, null); } } : null; };
  // Whoever looks at the shelf most likely plays its first game.
  const first = row[0];
  useEffect(() => (first ? gameAhead(first.game.game, first.look) : undefined), [first?.key]); // eslint-disable-line react-hooks/exhaustive-deps
  const tiles = (l: Shelved[]) => <ul className="gs-list">{l.map((g) => (g.lesson ? <Tile key={g.key} g={g} went={went(g)} onOpen={(from) => open(g, from)} /> : me && <ChatTile key={g.key} g={g} me={me} next={after(g)} asked={asked === g.key} onOpened={() => setAsked('')} />))}</ul>;
  return (
    <section className="gs" aria-label="Games" aria-busy={!ready}>
      {begun.length > 0 && <><h2 className="gs-h">Carry on</h2>{tiles(begun)}</>}
      {begun.length > 0 && rest.length > 0 && <h2 className="gs-h">All games</h2>}
      {tiles(rest)}
      {!ready ? <p className="hint" role="status">One moment…</p> : failed ? <p className="hint" role="alert">We couldn’t load all your games. Check your connection. <button type="button" className="btn small-btn" onClick={retry}>Try again</button></p>
        : !list.length && !more && <div className="gs-none"><img src={pictureOf('balloon', look)} alt="" /><b>No games yet</b><span>Games from your lessons and messages will be here. Your teacher adds them.</span></div>}
      {ready && more && <button type="button" className="btn gs-more" onClick={more}>{list.length ? 'Show older games' : 'Look in older lessons'}</button>}
    </section>
  );
}
