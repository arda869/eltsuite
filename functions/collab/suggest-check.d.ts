import type * as Y from 'yjs';
export type Read = { texts: Map<string, string>; rest: string; waiting: string; clocks: Map<number, number> };
export const MOST_BYTES: number;
export function tabsOf(doc: Y.Doc): Set<string>;
export function readFor(doc: Y.Doc, uid: string): Read;
export function writersIn(update: Uint8Array, clocks: Map<number, number>): number[];
export function compare(before: Read, after: Read, owned: (id: number) => boolean): string;
export function checkSuggestion(state: Uint8Array | null, update: Uint8Array, uid: string, ownerOf?: (id: number) => string | null | undefined): string;
