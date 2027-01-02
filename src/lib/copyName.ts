// What a copy is called, everywhere one is made: “Plan (copy)”, then “Plan (copy 2)”, “Plan (copy 3)”.
const COPY = / \(copy(?: (\d{1,4}))?\)$/, plain = (s: string) => s.normalize('NFKC').trim().toLocaleLowerCase('en');
/** `taken`: the names already beside it. */
export function copyName(title: string, taken: Iterable<string> = []): string {
  const was = COPY.exec(title), base = was ? title.slice(0, was.index) : title, used = new Set([...taken].map(plain));
  for (let n = was ? Number(was[1] ?? 1) + 1 : 1; ; n++) { const name = `${base} (copy${n > 1 ? ` ${n}` : ''})`; if (!used.has(plain(name))) return name; }
}
export const isCopyName = (title: string) => COPY.test(title);
/** A copy's name, moved on when it is taken. Any other name is left as it is. */
export const freeCopyName = (title: string, taken: Iterable<string>) => { const all = [...taken]; return isCopyName(title) && all.some((t) => plain(t) === plain(title)) ? copyName(title, all) : title; };
