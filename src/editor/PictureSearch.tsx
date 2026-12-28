import './picture-search.css';
import { useEffect, useRef, useState } from 'react';
import { searchPictures, type Found, type PicKind, type WebPic } from '../lib/commons';

// Pictures found with a search, in the picture window: Wikimedia Commons and stock libraries together
// (src/lib/webPictures.ts), and stock videos in the Media Editor. One screen for all. A chosen picture keeps its credit.

export type PicSource = {
  label: string;
  /** What it can look for, when it isn't pictures of every kind. The first is chosen. */
  kinds?: PicKind[];
  /** The fewest letters it searches for. */
  shortest?: number;
  search: (q: string, page: number, kind: PicKind) => Promise<Found>;
  get: (p: WebPic) => Promise<Blob>;
  /** Each library's own site, named above the results. */
  homes?: Record<string, string>;
  none: (q: string) => string;
  failed: (e: unknown) => string;
  notAdded: (e: unknown) => string;
};
export const COMMONS: PicSource = {
  label: 'Search Wikimedia Commons',
  search: searchPictures,
  get: async (p) => {
    const r = await fetch(p.url);
    if (!r.ok) throw Error('picture');
    return r.blob();
  },
  homes: { 'Wikimedia Commons': 'https://commons.wikimedia.org/' },
  none: () => 'Nothing found. Try another word.',
  failed: () => 'We couldn’t search Wikimedia Commons. Check your connection and try again.',
  notAdded: () => 'We couldn’t add this picture. Try another one.',
};
const KINDS: Record<PicKind, string> = { all: 'All', photo: 'Photos', drawing: 'Drawings', video: 'Videos' };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const PAUSE = 700; // ms without typing before it searches by itself
const NO_ROOM = 'We couldn’t add this picture. You may not have enough space left. Delete something you don’t need, then add the picture again.';

// find: words to look for as the tab opens (a flashcard's own word).
// onTake: takes the result itself, in place of its bytes (a video, whose file goes into the library on our server).
export function PictureSearch({ source, onPick, onTake, find = '' }: { source: PicSource; onPick?: (blob: Blob, title: string, credit: string) => Promise<void>; onTake?: (p: WebPic) => Promise<void>; find?: string }) {
  const kinds = source.kinds ?? (['all', 'photo', 'drawing'] as PicKind[]);
  const [q, setQ] = useState(find);
  const [kind, setKind] = useState<PicKind>(kinds[0]);
  const [found, setFound] = useState<(Found & { q: string; kind: PicKind; page: number }) | null>(null);
  const [busy, setBusy] = useState<'' | 'search' | 'more' | 'add'>('');
  const [error, setError] = useState('');
  // A video plays, without sound, while the pointer or the keyboard is on it.
  const [playing, setPlaying] = useState('');
  const typed = useRef(0), looking = useRef(''), [now, setNow] = useState(''); // the words being looked for
  const asked = useRef(0), list = useRef<HTMLDivElement>(null), focusAt = useRef(-1);
  const run = async (words: string, k: PicKind, page = 1) => {
    const w = words.trim();
    if (w.length < (source.shortest ?? 1) || busy === 'add') return;
    window.clearTimeout(typed.current);
    const ask = `${w}|${k}|${page}`;
    if (looking.current === ask) return; // already on its way
    looking.current = ask;
    const me = ++asked.current;
    setNow(w);
    setBusy(page > 1 ? 'more' : 'search');
    setError('');
    try {
      const got = await source.search(w, page, k);
      if (me !== asked.current) return;
      // The next page can bring back one that is already here.
      const before = page > 1 ? found!.pics : [], have = new Set(before.map((p) => p.id));
      if (page > 1) focusAt.current = before.length;
      setFound({ q: w, kind: k, page, more: got.more, notes: got.notes, pics: [...before, ...got.pics.filter((p) => !have.has(p.id))] });
    } catch (e) {
      if (me !== asked.current) return;
      if (page === 1) setFound(null);
      setError(source.failed(e));
    } finally {
      if (me === asked.current) { looking.current = ''; setBusy(''); }
    }
  };
  // The words it opened with; and the same search again when there is another library to look in.
  useEffect(() => {
    const words = looking.current ? now : found?.q ?? find;
    looking.current = '';
    if (words.trim()) void run(words, kind);
  }, [source]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(typed.current), []);
  // A pause in the typing searches, so nobody has to find the button. Search and Enter do it at once.
  const type = (words: string) => {
    setQ(words);
    window.clearTimeout(typed.current);
    const w = words.trim();
    if (w.length >= Math.max(3, source.shortest ?? 1) && w !== found?.q) typed.current = window.setTimeout(() => void latest.current(w), PAUSE);
  };
  const latest = useRef((_: string) => {});
  latest.current = (w) => void run(w, kind);
  // After Show more, the keyboard is on the first new picture.
  useEffect(() => {
    if (focusAt.current < 0) return;
    list.current?.querySelectorAll('button')[focusAt.current]?.focus();
    focusAt.current = -1;
  }, [found]);
  const add = async (p: WebPic) => {
    if (busy) return;
    setBusy('add');
    setError('');
    try {
      if (onTake) await onTake(p);
      else await onPick!(await source.get(p), p.title, p.credit);
    } catch (e) {
      setError((e as { code?: string })?.code === 'permission-denied' ? NO_ROOM : source.notAdded(e));
    } finally {
      setBusy('');
    }
  };
  const short = q.trim().length < (source.shortest ?? 1);
  const pics = found?.pics ?? [], from = [...new Set(pics.map((p) => p.from).filter((x): x is string => !!x))];
  return (
    <section className="pic-search">
      <form className="commons-form" onSubmit={(e) => { e.preventDefault(); void run(q, kind); }}>
        <label className="commons-find">
          {source.label}
          <input value={q} maxLength={100} onChange={(e) => type(e.target.value)} placeholder="For example, a street market" />
        </label>
        <button className="btn" disabled={busy === 'add'}>Search</button>
        {short && <p className="hint">Describe the picture you want.</p>}
      </form>
      <span className="seg small-seg" role="radiogroup" aria-label="Search words">
        {kinds.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); if (found || error) void run(found?.q ?? q, k); }}>
            {KINDS[k]}
          </button>
        ))}
      </span>
      {(busy === 'search' || busy === 'add') && <p role="status" className="ps-now"><span className="ps-spin" aria-hidden="true" />{busy === 'add' ? 'Adding the picture…' : `Searching for “${now}”…`}</p>}
      {error && <p role="alert">{error}</p>}
      {!!from.length && busy !== 'search' && (
        <p className="hint">
          From {from.map((name, i) => <span key={name}>{i > 0 && ' and '}{source.homes?.[name] ? <a href={source.homes[name]} target="_blank" rel="noreferrer noopener">{name}</a> : name}</span>)}.
          {from.every((x) => x === 'Pixabay') ? ' Safe search is on.' : from.includes('Pixabay') && ' Pixabay’s safe search is on.'}
        </p>
      )}
      {busy !== 'search' && found?.notes?.map((x) => <p key={x} role="status" className="hint">{x}</p>)}
      <div className="inline-image-list" ref={list} aria-busy={busy === 'search' || undefined}>
        {busy === 'search' && Array.from({ length: 8 }, (_, i) => <span key={i} className="ps-blank" aria-hidden="true"><i /><b /><b /></span>)}
        {busy !== 'search' && pics.map((p) => (
          <button type="button" className="btn" key={p.id} aria-disabled={busy ? true : undefined} onClick={() => void add(p)} {...(p.preview ? { onMouseEnter: () => setPlaying(p.id), onMouseLeave: () => setPlaying(''), onFocus: () => setPlaying(p.id), onBlur: () => setPlaying('') } : {})}>
            <span className="ps-pic">
              <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" />
              {p.preview && playing === p.id && <video src={p.preview} poster={p.thumb} muted loop autoPlay playsInline aria-hidden="true" tabIndex={-1} />}
              {!!p.seconds && <span className="ps-time">{clock(p.seconds)}</span>}
            </span>
            <strong title={p.title}>{p.title}</strong>
            <small title={p.credit}>{p.from ? `${p.by ? `By ${p.by}. ` : ''}From ${p.from}` : p.credit}</small>
          </button>
        ))}
      </div>
      {found && !pics.length && !found.notes?.length && !busy && !error && <p role="status">{source.none(found.q)}</p>}
      {found?.more && busy !== 'search' && (
        <button type="button" className="btn pic-more" aria-disabled={busy ? true : undefined} onClick={() => { if (!busy) void run(found.q, found.kind, found.page + 1); }}>
          {busy === 'more' ? 'One moment…' : 'Show more'}
        </button>
      )}
    </section>
  );
}
