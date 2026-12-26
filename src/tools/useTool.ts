import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { SaveStatus } from '../components/SaveState';
import { db } from '../lib/firebase';
import type { SharedDoc } from '../lib/sharedDocs';
import { savable } from '../lib/tasks';
import type { ToolContent } from './model';

/** A tool file's content, kept as it is changed: a moment after the last change, and at once on leaving. */
export function useTool(d: SharedDoc, start: () => ToolContent) {
  const [local, setLocal] = useState<ToolContent | null>(null);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const first = useRef<ToolContent | null>(null);
  const tool = local ?? d.tool ?? (first.current ??= start());
  const waiting = useRef<ToolContent | null>(null), timer = useRef(0), run = useRef(0);
  const save = useCallback(async () => {
    window.clearTimeout(timer.current);
    const t = waiting.current;
    if (!t) return;
    const mine = ++run.current;
    try {
      await updateDoc(doc(db, 'sharedDocs', d.id), { tool: savable(t), updatedAt: serverTimestamp() });
      if (waiting.current === t) { waiting.current = null; setStatus('saved'); setLocal((l) => (l === t ? null : l)); }
    } catch { if (mine === run.current) setStatus('problem'); }
  }, [d.id]);
  const change = useCallback((t: ToolContent) => {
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
  return { tool, change, status, save };
}
