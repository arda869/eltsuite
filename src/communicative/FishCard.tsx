import type { CSSProperties } from 'react';
import { useImageSrc } from '../editor/PackNode';
import { MainWords } from './richText';
import type { ActivityItem } from './model';
import { fishSets, sameSet } from './goFish';
import { fishArt } from './fishPictures';
import './goFish.css';

// A Go fish card: one big picture, and under it the other three of its family, small, ticked where you hold them.
// No words, so learners remember them, unless the teacher turns the words on or a card has no picture. The same card
// in a hand, on the table and in the lesson editor.

const TICK = <svg className="gfc-tick" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m2.5 6.4 2.4 2.4 4.8-5.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
/** A card's picture; its word where it has none. */
export function FishPicture({ item, classId }: { item: ActivityItem; classId: string }) {
  const art = fishArt(item), src = useImageSrc(classId, art?.src ?? '');
  return !art ? <b className="gfc-noart">{item.title}</b> : src ? <img className="gfc-pic" src={src} alt="" draggable={false} /> : <span className="gfc-pic" />;
}
/** The longest word's letters, so the type is as large as fits it: a word is never broken. */
const longest = (texts: readonly string[]) => ({ '--wl': Math.max(4, ...texts.flatMap(t => t.split(/\s+/).map(w => w.length))) }) as CSSProperties;
export const fishOthers = (items: readonly ActivityItem[], item: ActivityItem) => items.filter(i => i.id !== item.id && sameSet(i, item));

export function FishCard({ item, others = [], hand, want = '', labels = false, classId = '', className = '' }: { item: ActivityItem; others?: ActivityItem[]; hand?: readonly string[]; /** The small picture being asked for. */ want?: string; /** Words under the pictures. */ labels?: boolean; classId?: string; className?: string }) {
  return <span className={`gfc ${className}`} style={longest([item.title])}>
    <span className="gfc-face"><FishPicture item={item} classId={classId} />{labels && fishArt(item) && <span className="gfc-word">{item.title}</span>}</span>
    {others.length > 0 && <span className="gfc-rest">{others.map(o => { const have = hand?.includes(o.id); return <span key={o.id} data-mini={o.id} className={`gfc-mini${have ? ' have' : ''}${want === o.id ? ' want' : ''}`}><FishPicture item={o} classId={classId} />{have && <i>{TICK}</i>}</span>; })}</span>}
  </span>;
}
/** The back of a card, the same for every card. */
export const FishBack = ({ className = '' }: { className?: string }) => <span className={`gfc-back ${className}`} aria-hidden="true" />;

/** Every family with its words: what the teacher shows after a game, and what is typed on in the lesson editor. */
export function FishSheet({ items, classId = '' }: { items: readonly ActivityItem[]; classId?: string }) {
  const at = (i: ActivityItem | undefined, key: string) => `${items.findIndex(x => x.id === i?.id)}:${key}`;
  return <ul className="gf-sheet" style={longest(items.map(i => i.title))} aria-label="All the families">{fishSets(items).map((set, n) => <li key={set.cards[0]?.id ?? n} className="gf-set">
    <h4 className="gf-set-name" data-typed={at(set.cards[0], 'match')}>{set.name}</h4>
    <ul className="gf-set-cards">{set.cards.map(i => <li key={i.id} data-fish-card={i.id} data-typed-box="">{fishArt(i) && <FishPicture item={i} classId={classId} />}<span className="gf-set-room" data-typed-room={fishArt(i) ? '' : undefined}><span className="gf-set-word" data-fit-words="" data-typed={at(i, 'title')}><MainWords item={i} text={i.title} classId={classId} /></span></span></li>)}</ul>
  </li>)}</ul>;
}
