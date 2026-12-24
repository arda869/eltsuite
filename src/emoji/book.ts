import type { Book } from './data';
import { codeOf, toned } from './parse';
import { hasPicture } from './pictures';

type Data = typeof import('./data');
let loading: Promise<Data & { book: Book }> | null = null, ready: (Data & { book: Book }) | null = null;
/** The list of emoji, fetched the first time it is needed. */
export const emojiBook = () => (loading ??= import('./data').then((d) => (ready = { ...d, book: d.bookOf(d.LIST) }), (e) => { loading = null; throw e; }));
export const bookNow = () => ready;

// The last ones used and the skin tone are remembered on this device.
const RECENT = 'll.emoji.recent', TONE = 'll.emoji.tone';
const read = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private browsing */ } };
export const recentEmoji = () => read(RECENT).split(' ').filter(Boolean);
export const usedEmoji = (emoji: string) => write(RECENT, [emoji, ...recentEmoji().filter((e) => e !== emoji)].slice(0, 27).join(' '));
export const emojiTone = () => Number(read(TONE)) || 0;
export const setEmojiTone = (t: number) => write(TONE, t ? String(t) : '');
export const inMyTone = (e: { char: string; tones: boolean }) => (e.tones ? toned(e.char, emojiTone()) : e.char);
/** The newest ones are only offered once we have their picture: most devices would show an empty box. */
export const offered = (e: { char: string; version: number }) => e.version < 16 || hasPicture(codeOf(e.char));
