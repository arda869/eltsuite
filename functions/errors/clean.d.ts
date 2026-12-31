export type FaultKind = 'screen' | 'part' | 'code' | 'told' | 'server' | 'job';
export type Fault = { kind: FaultKind; name: string; words: string; lines: string[]; place: string; who: string; browser: string; build: number };
export type FaultRecord = { kind: FaultKind; name: string; words: string; lines: string[]; build: number; places: string[]; who: string[]; browsers: string[]; count: number; people: number; first: number; last: number; state: 'open' | 'fixed' | 'quiet'; back: boolean; fixedAt: number; fixedBuild: number; mailedCount: number; problems?: string[] };
export const KINDS: FaultKind[];
export const PLACES: Record<string, string>;
export const KEEP_DAYS: number;
export const isBrowser: (v: unknown) => boolean;
export const placeAt: (path: string) => string;
export const cleanWords: (text: unknown) => string;
export const linesOf: (stack: unknown) => string[];
export const isFault: (name: string, message: string, code?: string) => boolean;
export const faultOf: (d: unknown) => Fault | null;
export const keyOf: (f: Fault) => string;
export const nextRecord: (was: FaultRecord | null, f: Fault, now: number, fresh: boolean) => FaultRecord;
export const worthMail: (r: FaultRecord) => boolean;
export const titleOf: (r: Pick<FaultRecord, 'kind' | 'places'>) => string;

/** Everything an error's record says, as names and words, and as text. */
export function factsOf(r: FaultRecord): [string, string][];
export function factsText(r: FaultRecord): string;
