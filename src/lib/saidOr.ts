const OURS = ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'DOMException', 'NetworkError', 'AbortError'];
/** What an error says, when the words were written for a person. The browser’s own words, or none, give `otherwise`. */
export const saidOr = (e: unknown, otherwise: string) => {
  const { message: m = '', name = '' } = (e ?? {}) as { message?: string; name?: string };
  return m && !/^internal$/i.test(m) && !OURS.includes(name) && !(e instanceof TypeError) ? m : otherwise;
};
