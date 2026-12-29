import { TitleField } from '../predict/TitleField';
import { questionIn } from '../predict/useOwnTasks';
import { PictureCredits } from '../components/PictureCredits';
import { Window } from '../components/Window';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { JSONContent } from '@tiptap/react';
import { TaskEditor } from '../editor/TaskEditor';
import { InstrEditor } from '../editor/InstrEditor';
import { TaskRenderer } from '../components/TaskRenderer';
import { FileIcon } from '../components/FileIcon';
import { UiIcon } from '../components/UiIcon';
import { parseUse, updateLibTask, type LibTask } from '../lib/libtasks';
import { splitKey } from '../lib/questions';
import { leafOf } from '../lib/archive';
import { ChainIcon } from './FolderDetail';

// The library's own parts for tasks: a window to edit a task, and the pane on the right for a chosen one.

const LABEL: Record<string, string> = { gap: 'Gaps', choice: 'Choices', mcq: 'Choices', match: 'Matching', media: 'Sound or video', collab: 'Shared document', image: 'Pictures', writing: 'Writing', table: 'Table', dialogue: 'Dialogue', textBox: 'Text box' };
export function kindsIn(n?: JSONContent | null, out = new Set<string>()) {
  if (!n) return out;
  if (n.type && LABEL[n.type]) out.add(LABEL[n.type]);
  n.content?.forEach((c) => kindsIn(c, out));
  return out;
}
const when = (t: number) => (t ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

// Edit a task right in the library. Changes save as you go and reach every lesson that uses it.
export function TaskWindow({ uid, task, onClose }: { uid: string; task: LibTask; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [instr, setInstr] = useState<{ doc: JSONContent | null; text: string }>({ doc: task.instrDoc ?? null, text: task.instructions });
  const [content, setContent] = useState<JSONContent>(task.content);
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const pending = useRef<Partial<{ title: string; instructions: string; instrDoc: JSONContent | null; content: JSONContent }> | null>(null);
  const timer = useRef(0);
  const flush = async () => {
    window.clearTimeout(timer.current);
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    try {
      await updateLibTask(uid, task.id, p);
      setStatus(pending.current ? 'saving' : 'saved');
    } catch {
      setStatus('error');
    }
  };
  const change = (p: NonNullable<typeof pending.current>) => {
    pending.current = { ...(pending.current ?? {}), ...p };
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 800);
  };
  useEffect(() => () => void flush(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const predictIn = (kind: 'title' | 'instruction' | 'text') => ({ uid, about: { topic: kind === 'title' ? '' : title }, ctx: { kind, ...(kind === 'title' ? {} : { prev: kind === 'text' ? instr.text : title, task: questionIn(content) }) } });
  const close = async () => {
    await flush();
    onClose();
  };
  return (
    <Window steady title="Edit a task" label={`Edit ${task.title}`} kicker={`My Files${task.folder ? ` › ${task.folder.split('/').join(' › ')}` : ''}`} size="xl" className="lt-window" onClose={() => void close()}
      box={{ onKeyDown: (e) => { if (e.key === 'Escape' && (e.target as HTMLElement).closest('.ProseMirror')) e.preventDefault(); } }}
      sub={task.uses.length > 0 && (
        <span className="lib-link small">
          <ChainIcon /> Used in {task.uses.length} {task.uses.length === 1 ? 'lesson' : 'lessons'}. If you change the task here, it changes there too.
        </span>
      )}
      headActions={<span className={'lt-status ' + status}>{status === 'error' ? 'Not saved' : ''}</span>}
    >
        <div className="lt-body">
          <div className="frame-head">
            <TitleField writer={() => predictIn('title')} className="task-title input" value={title} placeholder="Task title" aria-label="Task title" onChange={(e) => (setTitle(e.target.value), change({ title: e.target.value }))} />
            <InstrEditor predict={() => predictIn('instruction')} classId={'user:' + uid} doc={instr.doc} text={instr.text} onChange={(d, t) => (setInstr({ doc: d, text: t }), change({ instrDoc: d, instructions: t }))} />
          </div>
          <div className="frame-body">
            <TaskEditor predict={() => predictIn('text')} content={content} onChange={(c) => (setContent(c), change({ content: c }))} classId={'user:' + uid} />
          </div>
        </div>
    </Window>
  );
}

// The lessons a task is in, with their names.
function useUses(task: LibTask) {
  const [rows, setRows] = useState<{ key: string; lesson: string; cls: string; classId: string; itemId: string; taskId: string }[] | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all(
      task.uses.map(async (k) => {
        const u = parseUse(k);
        const [it, c] = await Promise.all([getDoc(doc(db, 'classes', u.classId, 'items', u.itemId)).catch(() => null), getDoc(doc(db, 'classes', u.classId)).catch(() => null)]);
        return { key: k, ...u, lesson: String(it?.data()?.title ?? 'A lesson'), cls: String(c?.data()?.name ?? 'A class') };
      }),
    ).then((r) => live && setRows(r));
    return () => {
      live = false;
    };
  }, [task.uses.join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

export function TaskDetail({ task, onOpen, onDownload, onRemove, onClose }: { task: LibTask; onOpen: () => void; onDownload: () => void; onRemove: () => void; onClose: () => void }) {
  const uses = useUses(task);
  const kinds = [...kindsIn(task.content)];
  return (
    <aside className="ma-detail" aria-label={task.title}>
      <div className="ma-detail-head">
        <span className="pop-type">Task</span>
        <button type="button" className="ma-x big" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="lt-preview" onDoubleClick={onOpen} title="Double-click to edit">
        <b className="lt-preview-t">{task.title}</b>
        {task.instructions && <span className="hint">{task.instructions}</span>}
        <div className="lt-preview-body doc">
          <LocalActivityMode.Provider value={true}><TaskRenderer content={splitKey(task.content,true).content} responses={{}} onChange={() => {}} disabled classId="" /></LocalActivityMode.Provider>
          <PictureCredits contents={[task.content]} />
        </div>
      </div>
      <span className="ma-detail-acts">
        <button type="button" className="btn small-btn primary" onClick={onOpen}>
          <UiIcon name="edit" size={14} /> Edit
        </button>
        <button type="button" className="btn small-btn" onClick={onDownload}>
          <UiIcon name="import" size={14} /> Download .md
        </button>
      </span>
      {kinds.length > 0 && (
        <span className="ma-card-tags lt-kinds">
          {kinds.map((k) => (
            <span key={k}>{k}</span>
          ))}
        </span>
      )}
      <dl className="ma-facts">
        <dt>Folder</dt>
        <dd>{task.folder ? leafOf(task.folder) : 'My Files'}</dd>
        <dt>Changed</dt>
        <dd>{when(task.updatedAt)}</dd>
        <dt>Added</dt>
        <dd>{when(task.createdAt)}</dd>
        <dt>Used in</dt>
        <dd>{task.uses.length ? `${task.uses.length} ${task.uses.length === 1 ? 'lesson' : 'lessons'}, linked` : 'No lesson yet'}</dd>
      </dl>
      {task.uses.length > 0 && (
        <div className="ma-uses">
          {uses === null ? (
            <span className="hint">Finding the lessons…</span>
          ) : (
            uses.map((u) => (
              <Link key={u.key} to={`/class/${u.classId}/lesson/${u.itemId}?task=${u.taskId}`} className="ma-use">
                <FileIcon kind="lesson" size={22} />
                <span>
                  <b>{u.lesson}</b>
                  <span className="hint">
                    {u.cls} · <ChainIcon /> linked
                  </span>
                </span>
              </Link>
            ))
          )}
        </div>
      )}
      <button type="button" className="btn link ma-remove" onClick={onRemove}>
        <UiIcon name="trash" size={14} /> Remove from the library
      </button>
    </aside>
  );
}
