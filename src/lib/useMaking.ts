import { useCallback } from 'react';
import { showDone } from '../components/UndoToast';
import { tell } from './ask';
import { fetchFilePage } from './fetchAhead';
import { useOpenFile } from './openFile';
import type { DocKind } from './sharedDocs';
import { waiting, type Look } from './waiting';

// Making something new, one way everywhere: the waiting screen from the press until the file is there, one at a time,
// the file's page fetched meanwhile. If it can't be made, the page is as it was, with the usual message. Someone who
// leaves is told when it is ready, and it doesn't open over what they are doing.

export type Making = Look & {
  /** What it is, in “We couldn’t make the …”. */
  thing: string;
  /** Its page's code is fetched while it is made. */
  opens?: DocKind | (() => void);
  /** The whole message when it fails, or what is done instead of one (a window that says it itself). */
  failed?: string | ((e: unknown) => void);
  /** Where it is, for someone who left: “My Files”. */
  where?: string;
};

type Job = { from: string; to?: string; left?: boolean; focus: Element | null; release: () => void };
let job: Job | null = null;
/** Opens an address from wherever the person is by then (set by WaitingHost). */
let goTo: (to: string) => void = () => {};
export const setGoTo = (f: typeof goTo) => { goTo = f; };
/** Something is being made and hasn't opened yet. */
export const isMaking = () => !!job && !job.to;
/** The person left, or is at `path` now. Says whether something was being made here. */
export function leaveMaking(path?: string) {
  if (!job || job.to || path === job.from) return false;
  const j = job;
  j.left = true;
  job = null;
  waiting.stop();
  back(j.focus);
  return true;
}
const back = (el: Element | null) => { if (el instanceof HTMLElement && el.isConnected && (document.activeElement === document.body || !document.activeElement)) el.focus({ preventScroll: true }); };

/** Makes it, then goes to the address `make` answers with. Answers whether it was made. */
export async function makeThing(m: Making, make: () => Promise<string>, go: (to: string) => void): Promise<boolean> {
  if (job) return false;
  const me: Job = (job = { from: window.location.pathname, focus: document.activeElement, release: waiting.hold(m, true) });
  if (typeof m.opens === 'function') m.opens(); else if (m.opens) fetchFilePage(m.opens);
  try {
    const to = await make();
    if (me.left) { showDone(`Your ${m.thing} is in ${m.where ?? 'My Files'}.`, 'Open it', () => goTo(to)); return true; }
    me.to = to;
    go(to);
    return true;
  } catch (e) {
    if (!me.left) { waiting.stop(); back(me.focus); }
    if (typeof m.failed === 'function') m.failed(e);
    else void tell(e instanceof Error && e.cause === 'say' ? e.message : m.failed ?? `We couldn’t make the ${m.thing}. Check your connection and try again.`);
    return false;
  } finally {
    if (job === me) job = null;
    me.release();
  }
}

const LINE: Partial<Record<DocKind, [string, string]>> = {
  lesson: ['Making your lesson…', 'lesson'], doc: ['Making your document…', 'document'], flash: ['Making your cards…', 'set of cards'], minigame: ['Making your minigame…', 'minigame'],
  survey: ['Making your survey…', 'survey'], map: ['Making your map…', 'map'], chart: ['Making your chart…', 'chart'], talk: ['Making your conversation…', 'conversation'], write: ['Making your writing task…', 'writing task'],
  say: ['Making your pronunciation practice…', 'pronunciation practice'], pd: ['Making your Reading Journal…', 'Reading Journal'], pdf: ['Making your PDF…', 'PDF'],
};
/** The words and the icon for a file of this kind. `sub`: a lesson's type. */
export const makingFile = (kind: DocKind, sub?: string): Making => { const [line, thing] = LINE[kind] ?? ['Making your file…', 'file']; return { kind, sub, line, thing, opens: kind }; };

/** The same for a copy of a file. */
export const makingCopy = (d: { kind: DocKind; mode?: string; ltype?: string }): Making => ({ ...makingFile(d.kind, d.kind === 'lesson' ? d.mode ?? d.ltype : undefined), line: 'Making your copy…', thing: 'copy' });

/** Makes a file and opens it as any file opens from here. `make` answers with its id. */
export function useMakeFile(label?: string) {
  const open = useOpenFile(label);
  return useCallback((m: Making, make: () => Promise<string>) => makeThing(m, async () => `/doc/${await make()}`, open), [open]);
}
