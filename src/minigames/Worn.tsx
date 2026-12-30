import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/core';
import { altOf, askedOf, seenNow, wardrobeOf, type Dress, type Side, type Wardrobe } from './dress';
import type { MiniGame, MiniItem } from './model';
import { loadFrom } from './voice';
import './worn.css';

// Words of a minigame wherever a page writes them: the plate, what is answered with, the version with nothing drawn, the result and
// the teacher's live answers. Each says its plain words here and gets them with their formatting and their picture, when they have
// some. On signs and papers the same is drawn by dressDraw.ts.

export type Closet = { game: MiniGame['game']; look: Wardrobe | null; picture: (src: string) => Promise<string>; /** The plate is dark, with pale words. */ pale?: boolean };
export const MiniCloset = createContext<Closet | null>(null);
/** The addresses of a game's pictures, from where its class or link keeps them. */
export const pictureFrom = (load: ((id: string) => Promise<string>) | undefined, space: string | undefined) => async (src: string) => { if (!src.startsWith('media:')) return src; try { return await (load ?? (space ? loadFrom(space) : async () => ''))(src.slice(6)); } catch { return ''; } };

const Words = lazy(() => import('./WornWords'));
export function WornPic({ src, alt, onLook }: { src: string; alt: string; /** It can be seen larger. */ onLook?: (url: string, alt: string) => void }) {
  const closet = useContext(MiniCloset), [url, setUrl] = useState('');
  useEffect(() => { let on = true; setUrl(''); if (src) void closet?.picture(src).then((u) => { if (on) setUrl(u); }).catch(() => {}); return () => { on = false; }; }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!url) return alt ? <span className="mini-shot is-coming"><b className="mini-unseen">{alt}</b></span> : null;
  return onLook ? <button type="button" className="mini-shot" aria-label={alt ? `${alt}. See it larger` : 'See the picture larger'} title="See it larger" onClick={() => onLook(url, alt)}><img src={url} alt="" /></button> : <img className="mini-shot" src={url} alt={alt} />;
}
/** These words, dressed like this. `plain`: how they are written without their marks. */
export function Dressed({ text, d, plain, pale, onLook }: { text: string; d: Dress; plain?: ReactNode; pale?: boolean; onLook?: (url: string, alt: string) => void }) {
  const words = d.only && d.pic ? null : d.nodes ? <Suspense fallback={plain ?? text}><Words nodes={d.nodes as JSONContent[]} pale={pale} /></Suspense> : plain ?? text;
  return <span className={'mini-worn' + (d.pic && !words ? ' is-only' : '')}>{d.pic && <WornPic src={d.pic} alt={altOf(d, text)} onLook={onLook} />}{words}</span>;
}
/** A word, an answer or a sentence. over: it is all over, so what would have given it away can be seen. pic: the game itself says which picture is
 * seen here now (Odd one out, What’s missing), so its own is never shown when that isn't given. */
export function Worn({ text, side, over, given }: { text: string; side?: Side; over?: boolean; given?: { pic?: string } }) {
  const closet = useContext(MiniCloset), found = (side && closet?.look?.[side](text)) || closet?.look?.any(text);
  let d = seenNow(found, over);
  if (d?.given && !given && !over) d = d.nodes ? { nodes: d.nodes } : undefined;
  if (given) d = given.pic ? { ...d, pic: given.pic, only: false } : d?.nodes ? { nodes: d.nodes } : undefined;
  // In a list of answers a picture always has its words with it.
  if (d && over && d.only) d = { ...d, only: false };
  return d ? <Dressed text={text} d={d} /> : <>{text}</>;
}
/** The clue of an item in a list, when it is over. */
export function WornClue({ it }: { it: MiniItem }) {
  const closet = useContext(MiniCloset), d = closet ? askedOf(closet.game, it, it.c, closet.look) ?? closet.look?.c(it.c) : undefined;
  return d ? <Dressed text={it.c} d={d} /> : <>{it.c}</>;
}
/** Gives a list of answers its game's formatting and pictures. */
export function ClosetFor({ game, space, load, children }: { game: MiniGame; space?: string; load?: (id: string) => Promise<string>; children: ReactNode }) {
  const closet = useMemo(() => ({ game: game.game, look: wardrobeOf(game), picture: pictureFrom(load, space) }), [game, space, load]);
  return <MiniCloset.Provider value={closet}>{children}</MiniCloset.Provider>;
}
