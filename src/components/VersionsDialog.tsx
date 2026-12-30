import { WinActions, Window } from './Window';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { InstrView } from '../editor/InstrEditor';
import { useEffect, useState, type ReactNode } from 'react';
import { listVersions, splitKey, type Version } from '../lib/tasks';
import { TaskRenderer } from './TaskRenderer';

/** Earlier versions of anything: a list by time, the one chosen beside it, and a button that brings it back. */
export function VersionsWindow({ rows, title = 'Version history', failed, none, chosen, onChoose, onClose, onRestore, foot, children }: { rows: { id: string; when: string; by: string }[] | null; title?: string; /** They couldn't be loaded: said in place of “none”. */ failed?: string; none: string; chosen: string | null; onChoose: (id: string) => void; onClose: () => void; onRestore: () => Promise<void>; /** Beside the buttons. */ foot?: ReactNode; children: ReactNode }) {
  const [busy, setBusy] = useState(false);
  return (
    <Window steady title={title} label={title} size="lg" className="versions-dialog" onClose={onClose} contained>
      {failed ? (
          <span className="hint" role="alert">{failed}</span>
        ) : rows === null ? (
          <span className="hint">One moment…</span>
        ) : rows.length === 0 ? (
          <span className="hint">{none}</span>
        ) : (
          <div className="versions-grid">
            <ul className="versions-list">
              {rows.map((v) => (
                <li key={v.id}>
                  <button type="button" className={'versions-one' + (chosen === v.id ? ' on' : '')} aria-current={chosen === v.id ? 'true' : undefined} onClick={() => onChoose(v.id)}>
                    <strong>{v.when}</strong>
                    <span className="hint">{v.by || ' '}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="versions-preview">{children}</div>
          </div>
        )}
        <WinActions>
          {foot}
          <button className="btn" onClick={onClose}>
            Close
          </button>
          <button
            className="btn primary"
            disabled={!chosen || busy}
            onClick={async () => {
              setBusy(true);
              await onRestore().finally(() => setBusy(false));
            }}
          >
            Restore this version
          </button>
        </WinActions>
    </Window>
  );
}

// Earlier versions of a task: preview any of them and restore it.
export function VersionsDialog({ classId, itemId, taskId, title, onClose, onRestore }: { classId: string; itemId: string; taskId: string; title: string; onClose: () => void; onRestore: (v: Version) => Promise<void> }) {
  const [list, setList] = useState<Version[] | null>(null);
  const [sel, setSel] = useState<Version | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    listVersions(classId, itemId, taskId)
      .then((l) => (setList(l), setSel(l[0] ?? null)))
      .catch(() => setFailed(true));
  }, [classId, itemId, taskId]);
  const when = (v: Version) => (v.at?.toMillis ? new Date(v.at.toMillis()).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : 'Just now');
  return (
    <VersionsWindow title={`Earlier versions of “${title || 'Untitled task'}”`} failed={failed ? 'We couldn’t load the earlier versions. Check your connection and try again.' : undefined} rows={list && list.map((v) => ({ id: v.id, when: when(v), by: v.by ?? '' }))} none="No earlier versions yet. One is saved every few minutes while you edit." chosen={sel?.id ?? null}
      onChoose={(id) => setSel(list?.find((v) => v.id === id) ?? null)} onClose={onClose} onRestore={async () => { if (sel) await onRestore(sel); }}>
      {sel && (
        <>
          <h3 className="task-title">{sel.title}</h3>
          <InstrView doc={sel.instrDoc} text={sel.instructions} />
          <LocalActivityMode.Provider value={true}><TaskRenderer content={splitKey(sel.content,true).content} responses={{}} disabled /></LocalActivityMode.Provider>
        </>
      )}
    </VersionsWindow>
  );
}
