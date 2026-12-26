import { useCallback, useEffect, useRef, useState } from 'react';
import { keepEdit } from './checks';

/** Words the learner will read, changed where they stand. It grows with what is in it. */
export function CheckText({ label, value, onChange, rows = 2, hint, max = 600 }: { label: string; value: string; onChange: (v: string) => void; rows?: number; hint?: string; max?: number }) {
  const at = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = at.current; if (t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; } }, [value]);
  return <label className="chf"><b>{label}</b><textarea ref={at} rows={rows} maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />{hint && <small>{hint}</small>}</label>;
}

/** The teacher's changes to one draft: kept beside it a moment after they stop, and at once when they go on. */
export function useEdit<E extends object>(classId: string, id: string | null, saved: E | null | undefined) {
  const [local, setLocal] = useState<{ id: string; edit: E } | null>(null), [failed, setFailed] = useState(false);
  const due = useRef<{ id: string; edit: E } | null>(null), timer = useRef(0);
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const d = due.current; due.current = null;
    if (d) try { await keepEdit(classId, d.id, d.edit); setFailed(false); } catch (e) { console.error(e); setFailed(true); }
  }, [classId]);
  useEffect(() => () => void flush(), [id, flush]);
  const edit = (local && local.id === id ? local.edit : saved) ?? ({} as E);
  const change = (patch: Partial<E>) => {
    if (!id) return;
    const next = { ...edit, ...patch };
    setLocal({ id, edit: next }); due.current = { id, edit: next };
    window.clearTimeout(timer.current); timer.current = window.setTimeout(() => void flush(), 800);
  };
  return { edit, change, flush, failed };
}
