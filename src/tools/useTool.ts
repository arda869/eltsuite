import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { SaveStatus } from '../components/SaveState';
import { db } from '../lib/firebase';
import type { SharedDoc } from '../lib/sharedDocs';
import { savable } from '../lib/tasks';
import type { ToolContent } from './model';

/** A tool file's content (useKept, for its `tool`). */
export function useTool(d: SharedDoc, start: () => ToolContent) {
  const { value: tool, ...rest } = useKept<ToolContent>(d.id, 'tool', d.tool, start);
  return { tool, ...rest };
}
/** One field of a file, kept as it is changed: a moment after the last change, and at once on leaving. */
export function useKept<T extends object>(id: string, field: 'tool' | 'survey' | 'dash', now: T | undefined, start: () => T) {
  const [local, setLocal] = useState<T | null>(null);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const first = useRef<T | null>(null);
  const value = local ?? now ?? (first.current ??= start());
  const waiting = useRef<T | null>(null), timer = useRef(0), run = useRef(0);
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    const t = waiting.current;
    if (!t) return;
    const mine = ++run.current;
    try {
      await updateDoc(doc(db, 'sharedDocs', id), { [field]: savable(t), updatedAt: serverTimestamp() });
      if (waiting.current === t) { waiting.current = null; setStatus('saved'); setLocal((l) => (l === t ? null : l)); }
    } catch { if (mine === run.current) setStatus('problem'); }
  }, [id, field]);
  const change = useCallback((t: T) => {
    waiting.current = t;
    setLocal(t); setStatus('pending');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void save(), 600);
  }, [save]);
  useEffect(() => {
    const leave = () => void save();
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); };
  }, [save]);
  return { value, change, status, save };
}
