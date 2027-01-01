import { WinActions, Window } from './Window';
import { useState } from 'react';
import type { ClassDoc } from '../lib/classes';
import { restoreClass, softDeleteClass } from '../lib/deletion';
import { showUndo } from './UndoToast';
import { classText, download } from '../lib/transfer';

// Deleting a class is deliberate: say what goes, ask for the class name, offer an export first.
export function DeleteClassDialog({ c, onClose, onDeleted }: { c: ClassDoc; onClose: () => void; onDeleted: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ok = typed.trim().toLowerCase() === c.name.trim().toLowerCase();
  return (
    <Window title={<>Delete {c.name}?</>} label="Delete class" size="sm" onClose={onClose} contained>
      <p style={{ margin: 0 }}>
          This removes all lessons and work, <strong>{c.learnerCount ?? 0} learner accounts</strong>, their answers, feedback and board posts, and the class code.
        </p>
        <p className="hint" style={{ margin: 0 }}>
          The class goes to <strong>Recently deleted</strong>, where you can restore it for 30 days. Then we delete it for good, with its chats. Until then, the class’s chats are under Past classes in People, and people can only read them. If you might need the class again, archive it instead.
        </p>
        <button type="button" className="btn small-btn" style={{ alignSelf: 'flex-start' }} onClick={async () => download(c.name, await classText(c.id, c.name, true))}>
          Export the lessons first
        </button>
        <label className="field">
          Type the class name to confirm
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={c.name} data-autofocus />
        </label>
        {error && <span className="error" role="alert">{error}</span>}
        <WinActions>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary danger-btn"
            disabled={!ok || busy}
            onClick={async () => {
              setBusy(true);
              setError('');
              try {
                await softDeleteClass(c);
              } catch (e) {
                console.error(e);
                setBusy(false);
                return setError('We couldn’t delete the class. Check your connection and try again. The class is still here.');
              }
              onDeleted();
              showUndo(`${c.name} is in Recently deleted.`, () => restoreClass(c));
            }}
          >
            {busy ? 'Deleting…' : 'Delete class'}
          </button>
        </WinActions>
    </Window>
  );
}
