import type { CSSProperties } from 'react';
import { useImageSrc } from '../editor/PackNode';
import { MainWords } from './richText';
import type { ActivityItem, ActivityPicture } from './model';
import { fishSets, sameSet } from './goFish';
import './goFish.css';

// A Go fish card: whose set it is at the top, its own word or picture, and at the foot the three other cards of the
// set, ticked where you hold them. The same card in a hand, on the table, in the lesson editor and in the pane.

const TICK = <svg className="gfc-tick" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="m2.5 6.4 2.4 2.4 4.8-5.4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" /></svg>;
export function FishPicture({ picture, classId }: { picture: ActivityPicture; classId: string }) {
  const src = useImageSrc(classId, picture.src);
  return src ? <img className="gfc-pic" src={src} alt="" draggable={false} /> : <span className="gfc-pic" />;
}
/** The longest word's letters, so the type is as large as fits it: a word is never broken. */
const longest = (texts: readonly string[]) => ({ '--wl': Math.max(4, ...texts.flatMap(t => t.split(/\s+/).map(w => w.length))) }) as CSSProperties;
export const fishOthers = (items: readonly ActivityItem[], item: ActivityItem) => items.filter(i => i.id !== item.id && sameSet(i, item));
/** What a screen reader says for a card. */
export const cardName = (item: ActivityItem) => `${item.title}, ${item.match ?? ''}`;

export function FishCard({ item, others = [], hand, classId = '', className = '' }: { item: ActivityItem; others?: ActivityItem[]; hand?: readonly string[]; classId?: string; className?: string }) {
  const only = !!item.picture?.src && item.picture.layout === 'only';
  return <span className={`gfc${item.picture?.src ? ' has-pic' : ''}${only ? ' only-pic' : ''} ${className}`} style={longest([item.title])}>
    <span className="gfc-set">{item.match}</span>
    <span className="gfc-face">{item.picture?.src && <FishPicture picture={item.picture} classId={classId} />}{!only && <span className="gfc-word"><MainWords item={item} text={item.title} classId={classId} /></span>}</span>
    {others.length > 0 && <span className="gfc-rest">{others.map(o => <span key={o.id} className={`gfc-mini${hand?.includes(o.id) ? ' have' : ''}`}><i>{hand?.includes(o.id) ? TICK : o.picture?.src ? <FishPicture picture={o.picture} classId={classId} /> : null}</i><em>{o.title}</em></span>)}</span>}
  </span>;
}
/** The back of a card, the same for every card. */
export const FishBack = ({ className = '' }: { className?: string }) => <span className={`gfc-back ${className}`} aria-hidden="true" />;

/** Every set, laid out: what the teacher shows after a game, and what is typed on in the lesson editor. */
export function FishSheet({ items, classId = '' }: { items: readonly ActivityItem[]; classId?: string }) {
  const at = (i: ActivityItem | undefined, key: string) => `${items.findIndex(x => x.id === i?.id)}:${key}`;
  return <ul className="gf-sheet" style={longest(items.map(i => i.title))} aria-label="All the sets">{fishSets(items).map((set, n) => <li key={set.cards[0]?.id ?? n} className="gf-set">
    <h4 className="gf-set-name" data-typed={at(set.cards[0], 'match')}>{set.name}</h4>
    <ul className="gf-set-cards">{set.cards.map(i => <li key={i.id} data-fish-card={i.id} data-typed-box="">{i.picture?.src && <FishPicture picture={i.picture} classId={classId} />}<span className="gf-set-word" data-typed={at(i, 'title')}><MainWords item={i} text={i.title} classId={classId} /></span></li>)}</ul>
  </li>)}</ul>;
}
