import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveAi } from '../../ai/live/run';
import { decodeSound } from '../../lib/sound';
import { songBlob, songResult, startLyrics, startSong, startSongStems, type SongBrief } from '../../lib/songs';
import { nameFrom, songKey, startBrief, styleReady, type Step } from '../../lib/makeSound';
import type { KeptSound } from '../draftStore';
import type { KeptWork } from './kept';
import type { SongMade } from './maker';
import { codeOf, failedWords } from './cost';

// The words and the music of a song. A song is a job on the server that is asked for once and then looked up, so a
// lost connection, a closed window or a closed tab never makes a second one.

export type SongMode = 'full' | 'instrumental' | 'vocals';
/** One song that was made: what it was made from, and whether its sing-along was left out on purpose. */
export type SongVersion = { id: string; brief: SongBrief; asOne?: boolean };
export type SongWork = {
  step: Step; brief: SongBrief; own: string | null;
  /** Asked for, and not back yet. */ pending?: { id: string; brief: SongBrief }; versions: SongVersion[]; at: number;
  /** The words before Write it again. */ before?: { title: string; lyrics: string };
};
export const startSongWork = (): SongWork => ({ step: 0, brief: { ...startBrief }, own: null, versions: [], at: 0 });
type Stems = { status: 'working' | 'complete' | 'failed'; progress: number; error?: string };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function useSong({ keep, step }: { keep: KeptWork; step: (s: Step) => void }) {
  const [work, setWork] = useState(startSongWork), now = useRef(work);
  now.current = work;
  const patch = useCallback((p: Partial<SongWork>) => setWork((w) => ({ ...w, ...p })), []);
  const edit = useCallback((p: Partial<SongBrief>) => setWork((w) => ({ ...w, brief: { ...w.brief, ...p } })), []);
  const live = useLiveAi();
  const [doing, setDoing] = useState<'' | 'lyrics' | 'song' | 'recover'>(''), [error, setError] = useState('');
  const kind = useRef<'lyrics' | 'song' | 'recover'>('song');
  if (doing) kind.current = doing;
  const lock = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [sounds, setSounds] = useState<ReadonlyMap<string, Blob>>(new Map()), urls = useRef(new Map<Blob, string>());
  useEffect(() => () => { urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current.clear(); }, []);
  const urlOf = (b: Blob) => { let u = urls.current.get(b); if (!u) urls.current.set(b, (u = URL.createObjectURL(b))); return u; };
  const put = (what: string, blob: Blob) => { setSounds((s) => new Map(s).set(what, blob)); keep.keepSound(what, blob); };

  const version = work.versions[work.at] as SongVersion | undefined;
  const full = version && sounds.get('full|' + version.id);
  const words = work.brief.lyrics.trim(), current = !!version && songKey(version.brief) === songKey(work.brief);

  // ---------------------------------------------------------------- one job, asked for once
  const collect = async (id: string, brief: SongBrief) => {
    const until = Date.now() + 550000;
    while (alive.current) {
      const r = await songResult(id);
      if (r.status === 'failed') { patch({ pending: undefined }); throw Object.assign(Error(r.error || 'This didn’t finish. Your words are still here.'), { details: r.charged === undefined ? null : { charged: r.charged } }); }
      if (r.status === 'complete') {
        const w = now.current;
        if (id.startsWith('lyrics-')) {
          const before = w.brief.lyrics.trim() ? { title: w.brief.title, lyrics: w.brief.lyrics } : undefined;
          patch({ pending: undefined, before, brief: { ...w.brief, lyrics: r.lyrics || '', title: r.title?.trim() || w.brief.title || nameFrom(brief.prompt || brief.focus, 'Song') } });
          step(1);
        } else {
          put('full|' + id, songBlob(r));
          const versions = [...w.versions.filter((v) => v.id !== id), { id, brief }];
          patch({ pending: undefined, versions, at: versions.length - 1 });
          step(2);
        }
        return;
      }
      if (Date.now() > until) throw Error('Your song is still being made. Close this and open it again in a few minutes. It won’t be charged twice.');
      await wait(3000);
    }
  };
  const run = async (what: 'lyrics' | 'song' | 'recover') => {
    if (lock.current || live.showing) return;
    const w = now.current;
    if (what === 'recover' && !w.pending) return;
    lock.current = true; setError(''); setDoing(what);
    const id = what === 'recover' ? w.pending!.id : `${what}-${crypto.randomUUID()}`;
    const brief: SongBrief = what === 'recover' ? w.pending!.brief : { ...w.brief, title: w.brief.title.trim() || nameFrom(w.brief.prompt || w.brief.focus || w.brief.lyrics, 'Song') };
    live.begin();
    if (what === 'recover') live.setStage('read');
    else {
      // Kept before it is asked for, so it can be looked up whatever happens next.
      const next = { ...w, brief: { ...w.brief, title: brief.title }, pending: { id, brief } };
      setWork(next);
      keep.keep(brief.title, next);
      await keep.flush();
    }
    try {
      if (what !== 'recover') {
        // Pressing “Make the song” is how the teacher says the words are right (the server asks for that).
        try { if (what === 'lyrics') await live.run(startLyrics, { id, brief }, { keep: true }); else await live.run(startSong, { id, brief, approved: true }, { keep: true }); }
        catch (e) {
          live.begin(); live.setStage('read');
          // The connection can go while the server carries on, so look before saying it failed.
          try { await collect(id, brief); live.settle(); return; }
          catch (again) { if (codeOf(again).includes('not-found')) { patch({ pending: undefined }); throw e; } throw again; }
        }
      }
      await collect(id, brief);
      live.finish();
    } catch (e) {
      live.settle();
      if (!alive.current) return;
      if (codeOf(e).includes('not-found')) patch({ pending: undefined });
      setError(failedWords(e, 'We couldn’t finish it just now. Your words are still here.'));
    } finally { lock.current = false; if (alive.current) setDoing(''); }
  };

  // ---------------------------------------------------------------- the sing-along: singing and music apart
  const [stems, setStems] = useState<Stems | null>(null), [attempt, setAttempt] = useState(0);
  const have = !!version && sounds.has('vocals|' + version.id) && sounds.has('instrumental|' + version.id), vid = version?.id, asOne = !!version?.asOne;
  useEffect(() => {
    if (!vid || asOne) return setStems(null);
    if (have) return setStems({ status: 'complete', progress: 1 });
    let active = true;
    setStems({ status: 'working', progress: 0 });
    void (async () => {
      try {
        const first = await songResult(vid, { metaOnly: true });
        let failed: Error | undefined, seen = false;
        const started = Date.now();
        if (!active) return;
        if (first.stems?.status !== 'complete') void startSongStems(vid).catch((e) => { failed = e; });
        while (active) {
          const r = await songResult(vid, { metaOnly: true });
          if (r.stems?.status === 'complete') {
            const [v, b] = await Promise.all([songResult(vid, { stem: 'vocals' }), songResult(vid, { stem: 'instrumental' })]);
            if (!active) return;
            put('vocals|' + vid, songBlob(v)); put('instrumental|' + vid, songBlob(b));
            return;
          }
          if (r.stems?.status === 'working') seen = true;
          if (failed) throw failed;
          if (r.stems?.status === 'failed' && (seen || Date.now() - started > 10000)) throw Error(r.stems.error);
          if (Date.now() - started > 1840000) throw Error();
          setStems({ status: 'working', progress: r.stems?.progress || 0 });
          await wait(4000);
        }
      } catch (e) { console.warn(e); if (active) setStems({ status: 'failed', progress: 0, error: 'We couldn’t make the sing-along just now. Your song is still here.' }); }
    })();
    return () => { active = false; };
  }, [vid, have, asOne, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    work, patch, edit, live, doing, making: doing || (live.showing ? kind.current : ''), error, setError, run, version, full, current, stems, urlOf,
    words, wordsReady: !!words && styleReady(work.brief.style),
    blobOf: (mode: SongMode) => version && sounds.get(`${mode}|${version.id}`),
    /** An earlier version, with the words and settings it was made from. Other words can be put back. */
    choose: (at: number) => { const w = now.current, b = w.versions[at].brief; patch({ at, brief: { ...b }, before: w.brief.lyrics !== b.lyrics ? { title: w.brief.title, lyrics: w.brief.lyrics } : w.before }); },
    again: () => setAttempt((n) => n + 1),
    asOne: (on: boolean) => patch({ versions: now.current.versions.map((v, i) => (i === now.current.at ? { ...v, asOne: on } : v)) }),
    putBack: () => { const w = now.current; if (w.before) patch({ brief: { ...w.brief, ...w.before }, before: { title: w.brief.title, lyrics: w.brief.lyrics } }); },
    /** The song as it goes onto a timeline. */
    made: async (): Promise<SongMade> => {
      const part = (mode: SongMode) => sounds.get(`${mode}|${version!.id}`), v = part('vocals'), b = part('instrumental');
      const [buffer, vocals, instrumental] = await Promise.all([decodeSound(full!), v && !asOne ? decodeSound(v) : undefined, b && !asOne ? decodeSound(b) : undefined]);
      return { buffer, title: version!.brief.title, lyrics: version!.brief.lyrics, ...(vocals && instrumental ? { stems: { vocals, instrumental } } : {}) };
    },
    busy: !!doing || live.showing, separating: stems?.status === 'working',
    open: (state: SongWork, kept: Map<string, KeptSound>) => {
      const got = new Map<string, Blob>();
      for (const [k, x] of kept) if (x instanceof Blob) got.set(k, x);
      // A version whose sound this browser has lost can't be played, so it isn't offered.
      const versions = state.versions.filter((v) => got.has('full|' + v.id)), step = !versions.length && state.step === 2 ? 1 : state.step;
      setSounds(got); setError(''); setWork({ ...startSongWork(), ...state, versions, at: Math.min(state.at, Math.max(0, versions.length - 1)), step });
    },
    reset: () => { setSounds(new Map()); setError(''); setWork((w) => ({ ...startSongWork(), brief: { ...startBrief, level: w.brief.level, audience: w.brief.audience } })); },
  };
}
export type Song = ReturnType<typeof useSong>;
