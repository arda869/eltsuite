import { PhoneSheet, usePhone } from './phone';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GiphyFetch } from '@giphy/js-fetch-api';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useSuper } from '../lib/admin';
import { saveImage } from '../lib/media';
import { useDismiss } from '../lib/useDismiss';
import { UiIcon } from './UiIcon';

// GIFs for messages: GIPHY's Web SDK fetches G-rated GIFs so learners can use this picker too.
// A super admin adds the browser SDK key once in admin/gif. It is a client-side key.

// The picker opens at one size and keeps it: while a new search runs, the GIFs from before stay, dimmed.

type Gif = { id: string; alt: string; full: string; tiny: string; w: number; h: number; /** How wide the whole GIF is, when they say. */ wide?: number };
/** Its size, so a chat keeps its place before it has loaded. */
export type GifShape = { w: number; ar: number };
const shapeOf = (w: number, h: number): GifShape | undefined => (w > 0 && h > 0 ? { w: Math.round(Math.min(w, 240 * (w / h))), ar: Math.round((w / h) * 1000) / 1000 } : undefined);

const PAGE = 24;
async function search(key: string, q: string, offset = 0): Promise<Gif[]> {
  const gf = new GiphyFetch(key);
  const { data } = q.trim()
    ? await gf.search(q.trim().slice(0, 50), { limit: PAGE, offset, rating: 'g', lang: 'en' })
    : await gf.trending({ limit: PAGE, offset, rating: 'g' });
  return data.filter((x) => x.images?.downsized?.url && x.images?.fixed_width?.url)
    .map((x) => ({ id: String(x.id), alt: x.alt_text || x.title || 'GIF', full: x.images.downsized.url, tiny: x.images.fixed_width.url, w: x.images.fixed_width.width || 200, h: x.images.fixed_width.height || 200, wide: Number(x.images.downsized.width) || undefined }));
}

/** Checks a GIPHY key with one search, then keeps it for everyone. Also used in Super Admin → Keys. */
export async function saveGifKey(candidate: string) {
  await search(candidate, 'hello');
  await setDoc(doc(db, 'admin', 'gif'), { giphyKey: candidate }, { merge: true });
}

// Existing searches keep working until the owner adds the GIPHY key.
async function searchTenor(key: string, q: string): Promise<Gif[]> {
  const u = new URL(`https://tenor.googleapis.com/v2/${q.trim() ? 'search' : 'featured'}`);
  u.searchParams.set('key', key);
  u.searchParams.set('client_key', 'eltsuite');
  u.searchParams.set('limit', '24');
  u.searchParams.set('contentfilter', 'high');
  u.searchParams.set('media_filter', 'gif,tinygif');
  u.searchParams.set('locale', 'en_GB');
  if (q.trim()) u.searchParams.set('q', q.trim());
  const response = await fetch(u);
  if (!response.ok) throw new Error(String(response.status));
  const data = await response.json() as { results?: { id: string; content_description?: string; media_formats: Record<string, { url: string; dims: [number, number] }> }[] };
  return (data.results ?? []).filter((x) => x.media_formats.gif && x.media_formats.tinygif)
    .map((x) => ({ id: x.id, alt: x.content_description ?? 'GIF', full: x.media_formats.gif.url, tiny: x.media_formats.tinygif.url, w: x.media_formats.tinygif.dims[0], h: x.media_formats.tinygif.dims[1] }));
}

// What teachers and learners send most, one click each.
const QUICK = ['Well done', 'Thank you', 'Good luck', 'Hello', 'Happy birthday'];

// The window keeps one size from the moment it opens: as tall as the chat has room for, up to 440 px.
function useRoom(ref: React.RefObject<HTMLElement>) {
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const box = ref.current?.parentElement, chat = box?.closest<HTMLElement>('.chat');
    if (!box || !chat) return;
    const fit = () => setH(Math.round(Math.max(220, Math.min(440, box.getBoundingClientRect().top - chat.querySelector('.chat-body')!.getBoundingClientRect().top - 14))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(chat);
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return h || undefined;
}

// Whole GIFs side by side, each in the shape it has: the next one goes in the shorter column.
function columnsOf(list: Gif[], n: number) {
  const cols = Array.from({ length: n }, () => ({ h: 0, gifs: [] as Gif[] }));
  for (const g of list) {
    const c = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a));
    c.gifs.push(g);
    c.h += g.h / g.w;
  }
  return cols.map((c) => c.gifs);
}

export function GifPicker({ space, onPick, onClose }: { space: string; onPick: (src: string, alt: string, shape?: GifShape) => void; onClose: () => void }) {
  const isSuper = useSuper();
  const [key, setKey] = useState<string | null>(null);
  const [oldKey, setOldKey] = useState('');
  const [q, setQ] = useState('');
  const [list, setList] = useState<Gif[] | null>(null);
  const [looking, setLooking] = useState(false); // the GIFs from before stay until the new ones are here
  const [end, setEnd] = useState(false);
  const adding = useRef(false);
  const round = useRef(0);
  const grid = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [editingKey, setEditingKey] = useState(false);
  const [retry, setRetry] = useState(0);
  const file = useRef<HTMLInputElement>(null);
  const phone = usePhone(), ref = useDismiss<HTMLDivElement>(!phone, onClose);
  const height = useRoom(ref);
  const cols = (ref.current?.offsetWidth ?? 0) >= 460 ? 3 : 2;
  const provider = key ? 'giphy' : oldKey ? 'tenor' : '';
  useEffect(() => onSnapshot(doc(db, 'admin', 'gif'), (snapshot) => {
    setKey(String(snapshot.data()?.giphyKey ?? '').trim());
    setOldKey(String(snapshot.data()?.tenorKey ?? '').trim());
  }, () => setKey('')), []);
  useEffect(() => {
    if (!provider) return;
    let current = true;
    round.current += 1;
    adding.current = false;
    setLooking(true);
    const t = window.setTimeout(() => {
      (provider === 'giphy' ? search(key!, q) : searchTenor(oldKey, q)).then((items) => {
        if (!current) return;
        setErr('');
        setList(items);
        setEnd(provider !== 'giphy' || items.length < PAGE / 2);
        setLooking(false);
        grid.current?.scrollTo({ top: 0 });
      }, () => {
        if (current) { setList((l) => l ?? []); setLooking(false); setErr('We couldn’t reach the GIF library. Check your connection and try again.'); }
      });
    }, q ? 300 : 0);
    return () => { current = false; window.clearTimeout(t); };
  }, [key, oldKey, provider, q, retry]);
  // Near the end of the GIFs, more of them come.
  const more = async () => {
    const el = grid.current, mine = round.current;
    if (!el || !list || end || looking || adding.current || el.scrollHeight - el.scrollTop - el.clientHeight > 300) return;
    adding.current = true;
    const next = await search(key!, q, list.length).catch(() => null);
    if (mine !== round.current) return;
    adding.current = false;
    if (!next) return;
    const have = new Set(list.map((g) => g.id)), fresh = next.filter((g) => !have.has(g.id));
    setList([...list, ...fresh]);
    if (!fresh.length) setEnd(true);
  };
  const upload = async (f: File) => {
    if (f.type !== 'image/gif') return setErr('That isn’t a GIF. Choose a file that ends in .gif.');
    if (f.size > 600 * 1024) return setErr('That GIF is over 600 KB. Choose a smaller one, or search for one above.');
    setBusy(true);
    try {
      const size = await createImageBitmap(f).catch(() => null);
      onPick('media:' + (await saveImage(space, f)), f.name.replace(/\.gif$/i, ''), size ? shapeOf(size.width, size.height) : undefined);
    } catch {
      setErr('We couldn’t upload the GIF. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  const saveKey = async () => {
    const candidate = newKey.trim();
    setBusy(true); setErr('');
    try {
      await saveGifKey(candidate);
      setKey(candidate);
      setEditingKey(false);
      setNewKey('');
    } catch {
      setErr('This GIPHY key couldn’t load GIFs. Check that it’s a Web SDK key and try again.');
    } finally { setBusy(false); }
  };
  const all = (
    <div className={(phone ? 'gif-in' : 'gif-pop') + (provider && !editingKey ? ' has-grid' : '')} ref={ref} {...(phone ? {} : { role: 'dialog', 'aria-label': 'GIFs', style: provider && !editingKey ? { height } : undefined })}>
      {provider && !editingKey ? (
        <>
          <span className="gif-find">
            <UiIcon name="search" size={16} />
            <input ref={input} className="gif-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search for a GIF" aria-label="Search for a GIF" autoFocus={!phone} enterKeyHint="search" autoComplete="off" />
            {looking && list && <span className="gif-wait" aria-hidden="true" />}
          </span>
          <span className="gif-quick" role="group" aria-label="Quick searches">
            {QUICK.map((w) => (
              <button key={w} type="button" aria-pressed={q === w} className={q === w ? 'on' : ''} onClick={() => (setQ(q === w ? '' : w), phone || input.current?.focus())}>{w}</button>
            ))}
          </span>
        </>
      ) : key === '' || editingKey ? (
        <div className="gif-nokey">
          {isSuper ? (
            <>
              <b>{editingKey ? (key ? 'Change GIPHY key' : 'Switch to GIPHY') : 'Searching for GIFs needs a GIPHY Web SDK key'}</b>
              <span className="hint">Add the Web SDK key from your GIPHY developer account. We’ll check it before saving. Everyone can then search G-rated GIFs.</span>
              <span className="gif-key">
                <input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="GIPHY Web SDK key" aria-label="GIPHY Web SDK key" spellCheck={false} autoComplete="off" />
                <button type="button" className="btn small-btn primary" disabled={busy || !newKey.trim()} onClick={() => void saveKey()}>
                  {busy ? 'Checking…' : 'Save key'}
                </button>
                {editingKey && <button type="button" className="btn small-btn" onClick={() => setEditingKey(false)}>Cancel</button>}
              </span>
              {!newKey.trim() && <span className="hint">Enter your key to save it.</span>}
            </>
          ) : (
            <span className="hint">GIF search isn’t set up yet. You can still send a GIF from your device.</span>
          )}
        </div>
      ) : null}
      {provider && !editingKey && (
        <div ref={grid} className={'gif-grid' + (looking ? ' is-looking' : '')} aria-busy={looking} onScroll={() => void more()}>
          {list === null
            ? Array.from({ length: cols }, (_, c) => <span key={c} className="gif-col" aria-hidden="true">{[1.1, 0.75, 1, 0.8].map((r, i) => <i key={i} className="gif-blank" style={{ aspectRatio: String(1 / (c % 2 ? 1.7 - r : r)) }} />)}</span>)
            : columnsOf(list, cols).map((gifs, c) => (
                <span key={c} className="gif-col">
                  {gifs.map((g) => (
                    <button key={g.id} type="button" className="gif-i" onClick={() => onPick(g.full, g.alt, g.wide ? shapeOf(g.wide, (g.wide * g.h) / g.w) : undefined)} aria-label={g.alt} style={{ aspectRatio: `${g.w} / ${g.h}` }}>
                      <img src={g.tiny} alt="" loading="lazy" />
                    </button>
                  ))}
                </span>
              ))}
          {list && !list.length && !err && !looking && <span className="hint gif-none">No GIFs for that. Try another word.</span>}
        </div>
      )}
      {err && <span className="error" role="alert">{err} {provider && !editingKey && <button type="button" className="btn link small" onClick={() => setRetry((n) => n + 1)}>Try again</button>}</span>}
      <div className="gif-foot">
        <button type="button" className="btn link small" disabled={busy} onClick={() => file.current?.click()}>
          {busy ? 'Uploading…' : 'Send a GIF from your device'}
        </button>
        {provider && isSuper && <button type="button" className="btn link small" onClick={() => setEditingKey(true)}>{key ? 'Change GIPHY key' : 'Switch to GIPHY'}</button>}
        {provider === 'giphy' && <a className="gif-via" href="https://giphy.com" target="_blank" rel="noopener noreferrer">Powered by GIPHY</a>}
        {provider === 'tenor' && <span className="gif-via">Via Tenor</span>}
        <input ref={file} type="file" accept="image/gif" hidden onChange={(e) => (e.target.files?.[0] && void upload(e.target.files[0]), (e.target.value = ''))} />
      </div>
    </div>
  );
  return phone ? <PhoneSheet title="GIFs" className="gif-sheet" onClose={onClose}>{all}</PhoneSheet> : all;
}
