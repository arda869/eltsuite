import './commons-images.css';
import { useEffect, useRef, useState } from 'react';
import { searchPictures, type WebPic } from '../lib/commons';

// Pictures from Wikimedia Commons, in the picture window: search, then choose one. It keeps its credit.

// find: words to look for as the tab opens (a flashcard's own word).
export function CommonsImages({ onPick, find = '' }: { onPick: (blob: Blob, title: string, credit?: string) => Promise<void>; find?: string }) {
  const [q, setQ] = useState(find);
  const [pics, setPics] = useState<WebPic[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (find.trim()) form.current?.requestSubmit(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section>
      <form
        ref={form}
        className="commons-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!q.trim()) return;
          setBusy(true);
          setError('');
          try {
            setPics(await searchPictures(q));
            setSearched(true);
          } catch {
            setError('We couldn’t search Wikimedia just now. Check your connection and try again.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="commons-find">
          Search Wikimedia Commons
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example, a street market" />
        </label>
        <button className="btn" disabled={busy}>Search</button>
        {!q.trim() && <p className="hint">Type what you’re looking for.</p>}
      </form>
      {busy && <p role="status">One moment…</p>}
      {error && <p role="alert">{error}</p>}
      <div className="inline-image-list">
        {pics.map((p) => (
          <button
            type="button"
            className="btn"
            key={p.id}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                const r = await fetch(p.url);
                if (!r.ok) throw Error();
                await onPick(await r.blob(), p.title, p.credit);
              } catch {
                setError('We couldn’t add this picture. Try another one.');
              } finally {
                setBusy(false);
              }
            }}
          >
            <img src={p.thumb} alt={p.title} loading="lazy" />
            <strong title={p.title}>{p.title}</strong>
            <small title={p.credit}>{p.credit}</small>
          </button>
        ))}
      </div>
      {searched && !busy && !pics.length && <p>Nothing found. Try another word.</p>}
    </section>
  );
}
