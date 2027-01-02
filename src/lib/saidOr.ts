const THEIRS = ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'DOMException', 'NetworkError', 'AbortError'];
const PLAIN = 'We couldn’t do that just now. Check your connection and try again.';
/** What an error says, when the words were written for a person: by us, or by one of our functions. The browser’s own words,
 *  the database’s, a code or none give `otherwise`. Anything that shows an error to somebody says it with this. */
export const saidOr = (e: unknown, otherwise = PLAIN) => {
  const { message: m = '', name = '', code = '' } = (e ?? {}) as { message?: string; name?: string; code?: unknown };
  if (!m || typeof m !== 'string' || !m.includes(' ')) return otherwise; // “internal”, “deadline-exceeded”
  if (e instanceof TypeError || (typeof DOMException !== 'undefined' && e instanceof DOMException) || THEIRS.includes(name)) return otherwise;
  if (typeof code === 'string' && code && !code.startsWith('functions/') && name === 'FirebaseError') return otherwise; // “Missing or insufficient permissions.”
  return /^Firebase: |^Failed to (fetch|execute|load)|^(Uncaught|Unexpected) |is not (a function|defined|an object)/.test(m) ? otherwise : m;
};
