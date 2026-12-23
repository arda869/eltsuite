import { useEffect, useMemo, useState } from 'react';
import { VersionsWindow } from '../components/VersionsDialog';
import { ask, tell } from '../lib/ask';
import type { Me, Page } from './data';
import { deleteVersions, HISTORY_DAYS, keepNow, listVersions, readVersion, type PageVersion } from './history';
import { PageCanvas } from './PageCanvas';
import { PageDoc } from './pageDoc';

// A page's version history, for teachers: the page as it was, drawn as the page itself is, and a way back to it.
const when = (at: number) => new Date(at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export function History({ classId, page, meta, me, onClose }: { classId: string; page: PageDoc; meta: Page; me: Me; onClose: () => void }) {
  const [list, setList] = useState<PageVersion[] | null>(null), [failed, setFailed] = useState(false);
  const [chosen, setChosen] = useState<string | null>(null);
  const [state, setState] = useState<{ id: string; s: Uint8Array | null } | null>(null);
  useEffect(() => { let on = true; listVersions(classId, meta.id).then((l) => { if (on) { setList(l); setChosen(l[0]?.id ?? null); } }, (e) => { console.error('notebook history', e); if (on) { setFailed(true); setList([]); } }); return () => { on = false; }; }, [classId, meta.id]);
  useEffect(() => { if (!chosen) return; let on = true; readVersion(classId, chosen).then((s) => on && setState({ id: chosen, s }), () => on && setState({ id: chosen, s: null })); return () => { on = false; }; }, [classId, chosen]);
  const now = state?.id === chosen ? state : null;
  const restore = async () => {
    const v = list?.find((x) => x.id === chosen);
    if (!v || !now?.s) return;
    if (!(await ask(`Go back to the page as it was on ${when(v.at)}? Everyone in the class sees that version. The page as it is now stays in the version history.`, { ok: 'Restore this version' }))) return;
    try { await keepNow(classId, meta.id, me.uid, page.doc); } catch (e) { console.error('notebook history', e); return void tell('We couldn’t keep a copy of the page as it is now, so nothing has changed. Check your connection and your storage, then try again.'); }
    page.goBack(now.s);
    onClose();
  };
  const clear = async () => {
    if (!list?.length || !(await ask(`Delete all the earlier versions of “${meta.title || 'Untitled page'}”? The page stays as it is now. You can’t undo this.`, { ok: 'Delete versions', danger: true }))) return;
    try { await deleteVersions(classId, list); setList([]); setChosen(null); } catch (e) { console.error('notebook history', e); void tell('We couldn’t delete them just now. Check your connection and try again.'); }
  };
  return (
    <VersionsWindow rows={list && list.map((v) => ({ id: v.id, when: when(v.at), by: v.who }))} chosen={chosen} onChoose={setChosen} onClose={onClose} onRestore={restore}
      none={failed ? 'We couldn’t open the version history just now. Check your connection and try again.' : `No earlier versions yet. While the class writes on this page, a version is kept every ten minutes. Each one stays for ${HISTORY_DAYS} days.`}
      foot={!!list?.length && <button type="button" className="btn cnb-old-clear" onClick={() => void clear()}>Delete all versions</button>}>
      {now?.s ? <OldPage key={now.id} classId={classId} meta={meta} me={me} state={now.s} /> : <p className="hint">{now ? 'We couldn’t open this version. Try another one.' : 'One moment…'}</p>}
    </VersionsWindow>
  );
}

const nothing = () => {};
function OldPage({ classId, meta, me, state }: { classId: string; meta: Page; me: Me; state: Uint8Array }) {
  const old = useMemo(() => new PageDoc(classId, meta.id, me, false, state), [classId, meta.id, me, state]);
  const [zoom, setZoom] = useState(0.7);
  return <div className="cnb cnb-old"><PageCanvas classId={classId} page={old} meta={meta} me={me} writes={false} tool={TYPE} zoom={zoom} setZoom={setZoom} mayTitle={false} onTitle={nothing} onEditor={nothing} onLink={nothing} onUploading={nothing} onTool={nothing} /></div>;
}
const TYPE = { k: 'type' } as const;
