/** Does `f` for everything in the list, up to `most` at a time, and gives the results in the list's order. When one
 *  fails, no more are started, those already going are waited for (so nothing is written after the failure is told),
 *  and the first failure is thrown. */
export async function atOnce<T, R>(list: readonly T[], f: (x: T, i: number) => Promise<R>, most = 10): Promise<R[]> {
  const out = new Array<R>(list.length), failed: unknown[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(most, list.length) }, async () => {
    while (next < list.length && !failed.length) {
      const i = next++;
      try { out[i] = await f(list[i], i); } catch (e) { failed.push(e); }
    }
  }));
  if (failed.length) throw failed[0];
  return out;
}

/** A copy that stopped at one task: it says which, in words a teacher can read. */
export class NotCopied extends Error {
  code?: string;
  constructor(name: string, why: unknown) {
    super(`We couldn’t copy “${name || 'Untitled task'}”, so there is no copy yet. The original hasn’t changed. Check your connection and try again.`);
    this.code = (why as { code?: string } | undefined)?.code; this.cause = why;
  }
}
export const named = <T,>(name: unknown, run: Promise<T>): Promise<T> => run.catch((e) => { throw e instanceof NotCopied ? e : new NotCopied(String(name ?? ''), e); });
/** Something this teacher may not open is left out of a copy, as it always was. Anything else that goes wrong (the
 *  connection, say) stops the copy, so it never seems whole with a picture or some words missing. */
export const ifLetIn = <T,>(run: Promise<T>): Promise<T | null> => run.catch((e: { code?: string; message?: string }) => {
  if (/permission[-_ ]denied/i.test(`${e?.code} ${e?.message}`)) return null;
  throw e;
});
/** Counts the steps of a long job, for whoever shows how far it is. */
export function steps(of: number, at?: (part: number) => void) {
  let done = 0;
  return <T,>(x: T): T => { at?.(Math.min(1, ++done / Math.max(1, of))); return x; };
}

/** Things sent a few at a time, each finished only once those before it are (`turn`): pictures stay in the order they
 *  were chosen in, however long each takes. When one fails the others go on being put in, unless `strict`: then
 *  `turn` fails too, so nothing after it is put in either. */
export function inOrder<F, R>(files: readonly F[], send: (f: F, i: number, turn: () => Promise<unknown>) => Promise<R>, most = 3, strict = false): Promise<R[]> {
  let before: Promise<unknown> = Promise.resolve();
  return atOnce(files, (f, i) => {
    const wait = before, mine = send(f, i, () => wait);
    before = Promise.all([wait, strict ? mine : mine.catch(() => {})]);
    before.catch(() => {}); // told by whoever waits for it
    return mine;
  }, most);
}

/** For things that go together but have one step that must be taken one after another, in their own order (a name in a
 *  folder). `step(i, f)` waits for the steps of those before; `past(i)` says that number i has none left to take. */
export function oneByOne(of: number) {
  let before: Promise<unknown> = Promise.resolve();
  const gates = Array.from({ length: of }, () => {
    const wait = before; let past = () => {};
    before = Promise.all([wait, new Promise<void>((r) => { past = r; })]);
    return { wait, past };
  });
  return {
    step: async <T,>(i: number, f: () => Promise<T>): Promise<T> => { await gates[i].wait; try { return await f(); } finally { gates[i].past(); } },
    past: (i: number) => gates[i].past(),
  };
}
