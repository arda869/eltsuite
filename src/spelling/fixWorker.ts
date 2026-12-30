// The typo fixer's search, in a background worker: it holds the words and answers in a millisecond or two, while the
// next letter is being typed. Nothing leaves the device: the files are the suite's own.
import { fixData } from './fixData';
import { Fixer, type FixAsk } from './fixEngine';

const built = new Map<string, Promise<Fixer>>();
let words: Promise<string> | null = null;
const get = (path: string) => fetch(path).then((r) => { if (!r.ok) throw Error('Words unavailable'); return r.text(); });
function load(variant: string) {
  let p = built.get(variant);
  if (!p) {
    words ??= get('/typos/en.txt');
    p = Promise.all([get(`/spelling/${variant}.aff`), get(`/spelling/${variant}.dic`), words]).then(([aff, dic, text]) => new Fixer(fixData(aff, dic, text)));
    built.set(variant, p);
    p.catch(() => { built.delete(variant); words = null; });
  }
  return p;
}
const reply = (m: unknown) => (self as unknown as { postMessage: (m: unknown) => void }).postMessage(m);
type Ask = { variant: string; asks: { key: string; ask: FixAsk }[] };
self.onmessage = async (e: MessageEvent<Ask>) => {
  const { variant, asks } = e.data;
  try {
    const f = await load(variant);
    reply({ found: asks.map(({ key, ask }) => ({ key, fix: f.find(ask) })) });
  } catch { reply({ found: [], failed: true }); }
};
