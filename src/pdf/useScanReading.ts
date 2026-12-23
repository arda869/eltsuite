import { useCallback, useEffect, useRef, useState } from 'react';
import type { Awareness } from 'y-protocols/awareness';
import { getPdf } from './PdfStack';
import { readPage, saveOcrPage, stopOcr } from './ocr';
import { LONG, nextToRead } from './readingPlan';

// Scanned pages are read by themselves while the PDF is open in front of someone who can change it:
// here in their browser, a page at a time, never while they scroll, and only pages nobody has read yet.
// Phones, small computers and people saving data are asked first. Two people with it open share the pages.

const small = () => { const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }; return window.matchMedia('(max-width: 700px)').matches || (n.deviceMemory ?? 8) <= 2 || !!n.connection?.saveData; };
type Say = '' | 'done' | 'stopped' | 'failed';
export type ScanReading = ReturnType<typeof useScanReading>;
export function useScanReading({ fileId, src, rev, unread, cur, canEdit, hold, stage, awareness }: { fileId: string; src: string; rev: number; unread: number[]; cur: number; canEdit: boolean; hold: boolean; stage: HTMLElement | null; awareness: Awareness }) {
  const [mode, setMode] = useState<'auto' | 'all' | 'off'>(() => (canEdit && !small() ? 'auto' : 'off'));
  const [on, setOn] = useState<number | null>(null), [done, setDone] = useState(0), [say, setSay] = useState<Say>('');
  const now = useRef({ unread, cur, mode, hold, rev, canEdit });
  now.current = { unread, cur, mode, hold, rev, canEdit };
  const live = useRef(true), going = useRef<Promise<void> | null>(null), quit = useRef<AbortController | null>(null), waits = useRef(0), had = useRef(new Set<string>()), missed = useRef(new Map<string, number>()), moved = useRef(0);
  useEffect(() => { const f = () => { moved.current = Date.now(); }; stage?.addEventListener('scroll', f, { passive: true }); return () => stage?.removeEventListener('scroll', f); }, [stage]);
  // Drawing the page to read takes a moment on the screen's own time, so it waits for a still one.
  const still = async () => { for (let k = 0; k < 40 && !document.hidden && Date.now() - moved.current < 500; k++) await new Promise((r) => setTimeout(r, 120)); if (!document.hidden && 'requestIdleCallback' in window) await new Promise<void>((r) => window.requestIdleCallback(() => r(), { timeout: 1500 })); };
  const key = (n: number) => `${now.current.rev}:${n}`;
  const others = () => [...awareness.getStates()].flatMap(([id, s]) => { const n = (s as { pdfRead?: number | null }).pdfRead; return id !== awareness.clientID && typeof n === 'number' ? [n] : []; });
  const pick = () => { const v = now.current; return !live.current || !v.canEdit || v.mode === 'off' || v.hold || waits.current > 0 ? null : nextToRead(v.unread.filter((n) => !had.current.has(key(n))), v.cur, others(), v.mode === 'all'); };
  const go = useCallback(() => {
    if (going.current || pick() === null) return;
    going.current = (async () => {
      let read = 0;
      for (let n = pick(); n !== null; n = pick()) {
        const at = now.current.rev, name = key(n), stop = (quit.current = new AbortController());
        setOn(n); setSay('');
        awareness.setLocalStateField('pdfRead', n);
        try {
          await still();
          if (pick() === null) break;
          const p = await readPage(await getPdf(src, '', at, true), n, stop.signal);
          if (at !== now.current.rev) continue; // the pages were changed meanwhile
          had.current.add(name);
          void saveOcrPage(fileId, n, p).catch((e) => { console.error('ocr', e); had.current.delete(name); if (live.current) { setMode('off'); setSay('failed'); } });
          read++;
          setDone((k) => k + 1);
        } catch (e) {
          if (stop.signal.aborted) break;
          console.error('ocr', e);
          const times = (missed.current.get(name) ?? 0) + 1;
          missed.current.set(name, times);
          if (times > 1) { missed.current.clear(); setMode('off'); now.current.mode = 'off'; setSay('failed'); break; }
        }
      }
      awareness.setLocalStateField('pdfRead', null);
      if (!live.current) return;
      setOn(null); setDone(0);
      if (read && now.current.mode !== 'off') setSay((s) => s || 'done');
    })().finally(() => { going.current = null; if (live.current && pick() !== null) go(); else window.setTimeout(() => { if (!going.current) void stopOcr(); }, 20_000); });
  }, [fileId, src, awareness]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = unread.join();
  useEffect(go, [go, left, cur, mode, hold, rev, canEdit]);
  useEffect(() => { awareness.on('change', go); return () => awareness.off('change', go); }, [awareness, go]);
  useEffect(() => { if (say !== 'done') return; const t = window.setTimeout(() => setSay(''), 8000); return () => window.clearTimeout(t); }, [say]);
  useEffect(() => { live.current = true; return () => { live.current = false; quit.current?.abort(); if (going.current) void stopOcr(); awareness.setLocalStateField('pdfRead', null); }; }, [awareness]);
  return {
    on, done, say, mode,
    long: unread.length > LONG && mode === 'auto',
    start: () => { setSay(''); setMode('all'); },
    stop: () => { now.current.mode = 'off'; setMode('off'); setSay('stopped'); quit.current?.abort(); },
    close: () => setSay(''),
    // A download reads the pages itself, in its own order: wait for the one being read, then stand aside.
    pause: async () => { waits.current++; await going.current; return () => { waits.current--; go(); }; },
  };
}
