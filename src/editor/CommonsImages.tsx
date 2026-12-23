import './commons-images.css';
import { useState } from 'react';
import { searchPictures, type WebPic } from '../lib/commons';

// Pictures from Wikimedia Commons, in the picture window: search, then choose one. It keeps its credit.

export function CommonsImages({ onPick }: { onPick: (blob: Blob, title: string, credit?: string) => Promise<void> }) {
  const [q, setQ] = useState('');
  const [pics, setPics] = useState<WebPic[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  return (
    <section>
      <form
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
            <strong>{p.title}</strong>
            <small>{p.credit}</small>
          </button>
        ))}
      </div>
      {searched && !busy && !pics.length && <p>Nothing found. Try another word.</p>}
    </section>
  );
}
