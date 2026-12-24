import type { Attrs } from './types';
export function put(o: Attrs, path: string, value: unknown) {
  const keys = path.split('.'), last = keys.pop()!;
  let x = o;
  for (const k of keys) x = x[k] = x[k] && typeof x[k] === 'object' ? x[k] : {};
  x[last] = value;
}
/** What is kept at a path in an element’s attributes. */
export const at = (o: Attrs, path: string) => path.split('.').reduce<any>((x, k) => x?.[k], o); // eslint-disable-line @typescript-eslint/no-explicit-any
