import { tell } from '../lib/ask';
import { NSelect } from '../components/Select';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { newId } from '../lib/tasks';
import { auth } from '../lib/firebase';
import { formatBytes } from '../lib/archive';
import { acceptFor, allowed, canPreview, FILE_KINDS, fileUrl, kindOf, removeFile, sendFile, shrinkPhoto, SIZES, type FileKind, type SentFile } from '../lib/uploads';
import { NotHere } from '../lib/uploadPlan';
import { photoNamed, withoutPlace } from '../lib/picturePrepare';
import { UiIcon } from '../components/UiIcon';
import { useCloseGuard } from '../components/SaveState';
import { registerElement, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PHint } from './ElementPanel';
import { RichAttrField } from './RichAttrField';
import { AttrWords } from '../communicative/richText';
import { withRest } from './AtRest';
import { buzz } from '../lib/buzz';
import { byTouch } from '../lib/touch';
import './element-bar.css';
import './element-tab.css';

// "File upload": learners hand in files (a photo of their notes, a Word document, a recording,
// a short video). The teacher chooses which kinds, how large and how many.

export type UploadAttrs = { /** What is handed in is the document in the same task (src/beside/DocHandIn.tsx). */ doc?: boolean; id: string; kinds: FileKind[]; maxMB: number; maxFiles: number; shrink: boolean; note: string };
export type UploadAnswer = { files: SentFile[] };
const KIND_ICON: Record<ReturnType<typeof kindOf>, string> = { pdf: 'task', doc: 'task', slides: 'present', sheet: 'answers', picture: 'picture', sound: 'music', video: 'video', file: 'archive' };
const KIND_LABEL: Record<ReturnType<typeof kindOf>, string> = { pdf: 'PDF', doc: 'Document', slides: 'Slides', sheet: 'Spreadsheet', picture: 'Picture', sound: 'Sound', video: 'Video', file: 'File' };

/** A document somebody wrote in, to open and mark. */
export function DocRow({ classId, f }: { classId: string; f: Pick<SentFile, 'doc' | 'name'> }) {
  return (
    <li className="up-file">
      <span className="up-icon k-doc"><UiIcon name="task" size={18} /></span>
      <span className="up-text"><span className="up-name">{f.name}</span><span className="up-meta">Collab document</span></span>
      <span className="up-actions"><button type="button" className="btn small-btn" onClick={() => void import('../collab/CollabTask').then((m) => m.openDocTab({ docKey: f.doc!, title: f.name, classId, modes: ['edit', 'suggest', 'comment'] }))}>Open the document</button></span>
    </li>
  );
}
function FileRow({ classId, f, onRemove }: { classId: string; f: SentFile; onRemove?: () => void }) {
  const k = kindOf(f);
  const [thumb, setThumb] = useState('');
  useEffect(() => {
    if (k === 'picture' && canPreview(f)) fileUrl(classId, f).then(setThumb, () => {});
  }, [classId, f, k]);
  const open = async (download: boolean) => {
    const w = !download && canPreview(f) ? window.open('', '_blank') : null;
    try {
      const url = await fileUrl(classId, f);
      if (w) w.location.href = url;
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = f.name;
        a.click();
      }
    } catch {
      w?.close();
      void tell('We couldn’t open that file. Check your connection and try again.');
    }
  };
  return (
    <li className="up-file">
      <span className={'up-icon k-' + k}>{thumb ? <img src={thumb} alt="" /> : <UiIcon name={KIND_ICON[k]} size={18} />}</span>
      <span className="up-text">
        <button type="button" className="up-name" onClick={() => open(false)} title={canPreview(f) ? 'Open' : 'Download'}>
          {f.name}
        </button>
        <span className="up-meta">
          {KIND_LABEL[k]} · {formatBytes(f.size)}
        </span>
      </span>
      <span className="up-actions">
        {canPreview(f) && (
          <button type="button" className="btn small-btn" onClick={() => open(false)}>
            Open
          </button>
        )}
        <button type="button" className="btn small-btn" onClick={() => open(true)}>
          Download
        </button>
        {onRemove && (
          <button type="button" className="up-x" onClick={onRemove} aria-label={`Remove ${f.name}`}>
            ×
          </button>
        )}
      </span>
    </li>
  );
}

export function UploadBox({ classId, itemId, a, value, onChange, disabled, sample, keep }: { /** Files a teacher still has in a version handed in before: taking one out here doesn't delete it. */ keep?: Set<string>; classId: string; itemId?: string; a: UploadAttrs; value?: UploadAnswer; onChange?: (v: UploadAnswer) => void; disabled?: boolean; sample?: boolean }) {
  const files = value?.files ?? [];
  const [busy, setBusy] = useState<{ name: string; p: number }[]>([]);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const kinds = a.kinds?.length ? a.kinds : (['any'] as FileKind[]);
  const max = Math.max(1, a.maxFiles || 1);
  const maxB = (a.maxMB || 5) * 1024 * 1024;
  const room = max - files.length - busy.length;
  const can = !disabled && !!onChange && room > 0;
  const latest = useRef(files);
  latest.current = files;

  // Closed now, a file still on its way would never arrive: the browser asks first.
  useCloseGuard(busy.length > 0);

  const add = async (list: FileList | File[]) => {
    setError('');
    // Every file that couldn't go is named, not only the last one.
    const wrong: string[] = [], say = (t: string) => { wrong.push(t); setError(wrong.join(' ')); };
    const uid = auth.currentUser?.uid;
    if (!uid || !onChange) return setError('Sign in to hand in files.');
    const all = Array.from(list);
    const take = all.slice(0, Math.max(0, room));
    if (all.length > take.length) say(`You can send ${max === 1 ? 'one file' : `up to ${max} files`}.`);
    for (const f0 of take) {
      if (!allowed(kinds, f0)) {
        say(`${f0.name} isn’t a kind of file this task takes.`);
        continue;
      }
      const f = a.shrink ? await shrinkPhoto(f0) : await withoutPlace(f0);
      if (f.size > maxB) {
        say(`${f.name} is ${formatBytes(f.size)}. Files can be up to ${a.maxMB} MB.`);
        continue;
      }
      setBusy((b) => [...b, { name: f.name, p: 0 }]);
      try {
        const sent = await sendFile(classId, uid, '', '', f, (p) => setBusy((b) => b.map((x) => (x.name === f.name ? { ...x, p } : x))), itemId);
        onChange({ files: [...latest.current, sent] });
        latest.current = [...latest.current, sent];
      } catch (e) {
        say(e instanceof NotHere ? `${f.name} is a program. A program can harm someone’s computer, so you can’t send it. Choose another file.` : `${f.name} couldn’t be sent. Check your connection and try again.`);
      }
      setBusy((b) => b.filter((x) => x.name !== f.name));
    }
  };
  const remove = (f: SentFile) => {
    onChange?.({ files: files.filter((x) => x.id !== f.id) });
    if (!keep?.has(f.id)) removeFile(classId, f).catch(() => {});
  };
  const pics = kinds.includes('pictures') || kinds.includes('any');
  const what = kinds.includes('any') ? 'Any file' : kinds.map((k) => FILE_KINDS.find((x) => x.k === k)?.label).join(', ');
  // The whole box opens the files. With “Take a photo” inside it, its words are the button, so no button is inside another.
  const press = { role: 'button', tabIndex: 0, onKeyDown: (e: KeyboardEvent) => void ((e.key === 'Enter' || e.key === ' ') && can && (e.preventDefault(), pick.current?.click())) };
  return (
    <div className={'up' + (disabled ? ' locked' : '')}>
      {a.note && <p className="up-note"><AttrWords attrs={a as unknown as Record<string, unknown>} field="note" text={a.note} classId={classId} /></p>}
      {(can || sample) && (
        <div
          className={'up-drop' + (over ? ' over' : '')}
          onDragOver={(e) => (e.preventDefault(), setOver(true))}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            if (can) add(e.dataTransfer.files);
          }}
          onClick={() => can && pick.current?.click()}
          {...(pics ? {} : press)}
        >
          <span className="up-drop-icon">
            <UiIcon name="upload" size={20} />
          </span>
          <strong {...(pics ? { ...press, className: 'up-choose' } : {})}>{files.length ? 'Add another file' : byTouch() ? pics ? 'Choose a photo or a file' : 'Choose a file' : 'Drop files here, or choose them'}</strong>
          <span className="hint">
            {what} · up to {a.maxMB || 5} MB each · {max === 1 ? 'one file' : `up to ${max} files`}
          </span>
          {pics && (
            <button type="button" className="btn small-btn up-camera" onClick={(e) => (e.stopPropagation(), can && camera.current?.click())}>
              <UiIcon name="camera" size={14} /> Take a photo
            </button>
          )}
          {/* Their own clicks stay with them: one that went up to the box would open the files over the camera. */}
          <input ref={pick} type="file" hidden onClick={(e) => e.stopPropagation()} multiple={max > 1} accept={acceptFor(kinds)} onChange={(e) => (e.target.files && add(e.target.files), (e.target.value = ''))} />
          <input ref={camera} type="file" hidden onClick={(e) => e.stopPropagation()} accept="image/*" capture="environment" onChange={(e) => { if (e.target.files?.length) { buzz('done'); add([...e.target.files].map(photoNamed)); } e.target.value = ''; }} />
        </div>
      )}
      {(files.length > 0 || busy.length > 0) && (
        <ul className="up-list">
          {files.map((f) => f.doc ? <DocRow key={f.id} classId={classId} f={f} /> : (
            <FileRow key={f.id} classId={classId} f={f} onRemove={!disabled && onChange ? () => remove(f) : undefined} />
          ))}
          {busy.map((b) => (
            <li key={b.name} className="up-file sending">
              <span className="up-icon">
                <UiIcon name="upload" size={18} />
              </span>
              <span className="up-text">
                <span className="up-name">{b.name}</span>
                <span className="up-bar">
                  <span style={{ width: `${Math.round(b.p * 100)}%` }} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {disabled && !files.length && !sample && <p className="hint">No files handed in.</p>}
      {error && <p className="hint warn">{error}</p>}
    </div>
  );
}

function UploadView({ node, updateAttributes, selected }: NodeViewProps) {
  const a = node.attrs as UploadAttrs;
  if (a.doc) return <NodeViewWrapper className={'block-node up-node' + (selected ? ' is-selected' : '')} contentEditable={false}><p className="hint">Learners press “Hand in” when they finish the document.</p></NodeViewWrapper>;
  return (
    <NodeViewWrapper className={'block-node up-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <div className="up-settings">
        <div className="md-set up-note-set">
          <span aria-hidden="true">Note for learners</span>
          <RichAttrField attrs={node.attrs} field="note" update={updateAttributes} className="el-field-box" label="Note for learners" placeholder="For example: Upload a photo of your mind map" />
        </div>
      </div>
      <UploadBox classId="" a={a} sample disabled />
    </NodeViewWrapper>
  );
}

export const UploadBlock = Node.create({
  name: 'upload',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: '' },
    kinds: { default: ['documents', 'pictures'] },
    maxMB: { default: 5 },
    maxFiles: { default: 1 },
    shrink: { default: true },
    note: { default: '' },
    doc: { default: false, renderHTML: () => ({}) },
  }),
  parseHTML: () => [{ tag: 'div[data-upload]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-upload': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(UploadView, 'File upload')),
});

export const newUpload = () => ({ type: 'upload', attrs: { id: newId(), kinds: ['documents', 'pictures'], maxMB: 5, maxFiles: 1, shrink: true, note: '' } });

function UploadPanel({ node, update }: ElementProps) {
  const a = node.attrs as UploadAttrs;
  const kinds = a.kinds ?? [];
  const toggle = (k: FileKind) => {
    if (k === 'any') return update({ kinds: kinds.includes('any') ? [] : ['any'] });
    const next = kinds.filter((x) => x !== 'any');
    update({ kinds: next.includes(k) ? next.filter((x) => x !== k) : [...next, k] });
  };
  return (
    <ElementPanel
      answer={
        <>
          <div className="el-field">
            <span className="el-label">Learners can send</span>
            <span className="el-row up-kinds">
              {FILE_KINDS.map((k) => (
                <button key={k.k} type="button" className={'ap-chip' + (kinds.includes(k.k) ? ' on' : '')} aria-pressed={kinds.includes(k.k)} onClick={() => toggle(k.k)} data-tip={k.about}>
                  {k.label}
                </button>
              ))}
            </span>
          </div>
          <label className="el-field">
            <span className="el-label">Largest file</span>
            <NSelect value={a.maxMB} onChange={(e) => update({ maxMB: Number(e.target.value) })}>
              {SIZES.map((s) => <option key={s} value={s}>{s} MB</option>)}
            </NSelect>
          </label>
          <PHint>{a.maxMB >= 10 ? 'Large files use up the free space quickly. Most work fits in 5 MB.' : 'On the free plan, choose smaller files. Photos are made smaller than 1 MB.'}</PHint>
          <label className="el-field">
            <span className="el-label">Files per learner</span>
            <NSelect value={a.maxFiles} onChange={(e) => update({ maxFiles: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 10].map((n) => <option key={n} value={n}>{n === 1 ? 'One file' : `Up to ${n}`}</option>)}
            </NSelect>
          </label>
          <PCheck on={!!a.shrink} set={(v) => update({ shrink: v })}>Make photos smaller before sending</PCheck>
        </>
      }
    />
  );
}

registerElement('upload', { name: 'File upload', Panel: UploadPanel, noAnswer: (n) => !!n.attrs.noCorrectAnswer });
