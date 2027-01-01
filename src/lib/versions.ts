// Writing and files a learner changed after handing them in, as functions/learning/versions.js keeps them: the version
// that was handed in stays with the teacher until a new one comes, and what they gave stays with the version it was for.
// Only type imports here, so the rules can be tested in Node.
import type { Annotation } from './annotations';
import type { Correction, Mark } from './tasks';
import type { Response, Responses } from './questions';

/** `at`: when the next version was handed in. No `response`: it is older than this was kept, and its words have gone. */
export type Version = { response: Response | null; mark?: Mark; correction?: Correction; submittedAt: number | null; at: number };
export type Versioned = {
  /** What was handed in, while the learner changes it. */ handedIn?: { responses: Responses; score: number; total: number };
  /** When the end of a live lesson took this in (functions/learning/taken-in.js). Gone once the learner hands in. */ takenIn?: number;
  earlier?: Record<string, Version[]>;
  /** For teachers: this is what was handed in, and the learner is changing it. Never saved. */ changing?: boolean;
};
/** An earlier version as it is shown, with the notes made on it. `current`: the teacher has it still. */
export type ShownVersion = Omit<Version, 'at'> & { notes: Annotation[]; current?: true };

/** A learner's work as the teacher has it: what was handed in, until a new version is. */
export const asHandedIn = <T extends { checked?: boolean } & Versioned>(a: T): T =>
  a.checked || !(a.handedIn || a.takenIn) ? a : { ...a, ...a.handedIn, checked: true, changing: !sentAsItIs(a), handedIn: undefined };

// The answers come back from the database with their keys in an order of its own.
const plain = (v: unknown): unknown => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, plain((v as Record<string, unknown>)[k])])) : v ?? null);
/** The end of a lesson sent this to the teacher, and the learner hasn't changed it since. */
export const sentAsItIs = (a: { checked?: boolean; responses?: Responses } & Versioned) => !a.checked && !!a.takenIn && (!a.handedIn || JSON.stringify(plain(a.handedIn.responses)) === JSON.stringify(plain(a.responses)));

/** Which version of an answer is the one to mark: 0 for the first, or when it was handed in. */
export const versionOf = (a: Versioned | null | undefined, qid: string) => a?.earlier?.[qid]?.at(-1)?.at ?? 0;

const madeAt = (n: Annotation) => n.at?.toMillis?.() ?? Infinity;
/** The notes a teacher made on the answer as it was last handed in. */
export const notesNow = (notes: Annotation[], a: Versioned | null | undefined, qid: string) => {
  const from = versionOf(a, qid);
  return from ? notes.filter((n) => madeAt(n) >= from) : notes;
};
/** One answer's earlier versions, oldest first. `opened`: the learner is changing it, so what was handed in is one too. */
export function versionsOf(a: (Versioned & { checked?: boolean; submittedAt?: number; marks?: Record<string, Mark>; corrections?: Record<string, Correction> }) | null | undefined, qid: string, notes: Annotation[]): ShownVersion[] {
  let from = 0;
  const out: ShownVersion[] = (a?.earlier?.[qid] ?? []).map(({ at, ...v }) => { const mine = notes.filter((n) => madeAt(n) >= from && madeAt(n) < at); from = at; return { ...v, notes: mine }; });
  // What a lesson took in was never handed in by the learner: it is a version only once the teacher has said something about it.
  const now = !a?.checked && !(a?.takenIn && !a.marks?.[qid] && !a.corrections?.[qid]) ? a?.handedIn?.responses[qid] : undefined;
  if (now !== undefined && now !== null) out.push({ response: now, ...(a!.marks?.[qid] ? { mark: a!.marks[qid] } : {}), ...(a!.corrections?.[qid] ? { correction: a!.corrections[qid] } : {}), submittedAt: a!.submittedAt ?? null, notes: notes.filter((n) => madeAt(n) >= from), current: true });
  return out;
}
/** Every file a teacher can still open in an earlier version: taking one out of a new version leaves it there. */
export const filesKept = (versions: { response: Response | null }[]) => new Set(versions.flatMap((v) => ((v.response as unknown as { files?: { id: string }[] } | null)?.files ?? []).map((f) => f.id)));
/** Notes that still sit on their own words, and those whose words have changed. */
export function placed(text: string, notes: Annotation[]) {
  const on = (n: Annotation) => !n.quote || text.slice(n.start, n.end) === n.quote;
  return { on: notes.filter(on), off: notes.filter((n) => !on(n)) };
}
