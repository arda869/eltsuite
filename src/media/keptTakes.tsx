import './kept-takes.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ask } from '../lib/ask';
import { drafts, flagDrafts, whenKept, type KeptTake } from './draftStore';

// A voice that has been recorded and hasn’t arrived yet: a track in Record together, or a voice-over. It is kept in
// this browser before it is sent and goes only once it has arrived, so a dropped connection or a reload never loses it.
// where: the session or the video it belongs to.
export type { KeptTake };

export function useKeptTakes(uid: string | undefined, where: string) {
  const [list, setList] = useState<KeptTake[]>([]);
  const [loaded, setLoaded] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!uid) return;
    let on = true;
    void drafts.takes(uid, where).catch(() => []).then((l) => { if (on) { setList((now) => [...now, ...l.filter((t) => !now.some((x) => x.id === t.id))]); setLoaded(true); } });
    return () => { on = false; };
  }, [uid, where]);
  // safe: false when this browser can’t keep it, so it is only on this page.
  const keep = useCallback(async (t: KeptTake) => {
    if (alive.current) setList((now) => [...now.filter((x) => x.id !== t.id), t]);
    try { await drafts.keepTake(t); flagDrafts(true); return true; } catch { return false; }
  }, []);
  const drop = useCallback(async (t: KeptTake) => {
    if (alive.current) setList((now) => now.filter((x) => x.id !== t.id));
    await drafts.dropTake(t).catch(() => {});
  }, []);
  // The video they are for has an address of its own now.
  const now = useRef(list);
  now.current = list;
  const move = useCallback(async (to: string) => {
    for (const t of now.current) if (t.where !== to) { if (await keep({ ...t, where: to })) await drafts.dropTake(t).catch(() => {}); }
  }, [keep]);
  return { list, loaded, keep, drop, move };
}

export function downloadTake(t: KeptTake) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(t.blob);
  a.download = `${t.name.replace(/[\\/:*?"<>|]+/g, '-')}.${/mp4|m4a|aac/.test(t.blob.type) ? 'm4a' : /ogg/.test(t.blob.type) ? 'ogg' : 'webm'}`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** The voices still waiting. again: what Try again does; without it there is only the download. */
export function KeptTakes({ list, say, again, againLabel = 'Try again', drop }: { list: KeptTake[]; say: (t: KeptTake) => string; again?: (t: KeptTake) => void; againLabel?: string; drop: (t: KeptTake) => void }) {
  if (!list.length) return null;
  return (
    <div className="kept-takes" role="status">
      {list.map((t) => (
        <div key={t.id} className="kept-take">
          <span><b>{t.name}</b>, recorded {whenKept(t.at)}. {say(t)}</span>
          {again && <button type="button" className="btn small-btn primary" onClick={() => again(t)}>{againLabel}</button>}
          <button type="button" className="btn small-btn" onClick={() => downloadTake(t)}>Download</button>
          <button type="button" className="btn small-btn" onClick={() => void ask(`Delete “${t.name}”? This is the only copy. You can’t undo this.`, { ok: 'Delete', danger: true }).then((yes) => { if (yes) drop(t); })}>Delete</button>
        </div>
      ))}
    </div>
  );
}
