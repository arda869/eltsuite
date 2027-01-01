import { useEffect, useMemo, useRef, useState } from 'react';
import { sheetWork, sorry, type SheetLink } from './data';

// The owner's Google sheet: what is new in it comes in when the app opens, and the practice goes back into it afterwards.
// The server does the work (functions/cantonese/sheet.js). What can't be written now is written the next time.

const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return 'UTC'; } };
export type Came = { added: number; changed: number; gone: number; odd?: { n: number; what: 'cantonese' | 'jyutping' }[] };
export type Sheet = { busy: 'read' | 'write' | null; came: Came | null; problem: string; read: () => Promise<void>; write: () => void; both: () => Promise<void> };

export function useSheet(uid: string, sheet: SheetLink | null): Sheet {
  const [busy, setBusy] = useState<Sheet['busy']>(null), [came, setCame] = useState<Came | null>(null), [problem, setProblem] = useState(''), now = useRef(sheet), asked = useRef(''), run = useRef<Promise<void>>(Promise.resolve());
  now.current = sheet;
  const api = useMemo(() => {
    // One after the other, never two at once.
    const then = (f: () => Promise<void>) => (run.current = run.current.then(f, f));
    const read = () => then(async () => {
      if (!now.current) return;
      setBusy('read'); setProblem('');
      try { setCame((await sheetWork({ do: 'read' })).data as Came); } catch (e) { console.error(e); setProblem(sorry(e, 'We couldn’t read your sheet just now. Your phrases are still here.')); }
      setBusy(null);
    });
    const write = () => then(async () => {
      const s = now.current;
      if (!s?.progress || !s.editor) return;
      setBusy('write');
      const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      // Nothing is lost when this doesn't work: it goes with the next one. The settings say what the matter is.
      try { await sheetWork({ do: 'write', today, zone: zone() }); setProblem(''); } catch (e) { if ((e as { details?: { why?: string } }).details?.why !== 'busy') { console.error(e); setProblem(sorry(e, 'We couldn’t write in your sheet just now. Your practice is safe, and goes in the next time.')); } }
      setBusy(null);
    });
    return { read, write: () => void write(), both: async () => { await read(); await write(); } };
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps
  // Once for each visit, as the app opens.
  useEffect(() => { if (sheet?.id && asked.current !== sheet.id) { asked.current = sheet.id; void api.read(); } }, [sheet?.id, api]);
  return useMemo(() => ({ ...api, busy, came, problem }), [api, busy, came, problem]);
}
