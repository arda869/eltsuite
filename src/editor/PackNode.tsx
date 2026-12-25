import { isActivityPicture, resolveActivityPicture } from '../communicative/privatePictures';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { useEffect, useState } from 'react';
import { newId } from '../lib/tasks';
import { newPackData, PACK_LABELS, type PackKind } from '../lib/pack';
import { audioUrl as mediaUrl, saveImage } from '../lib/media';
import { auth } from '../lib/firebase';
import { archiveAdd, resourceFolderForClass } from '../lib/archive';
import { PIC_SIZES, PictureDialog, type PicSize } from './Picture';
import { isLearnerEmail } from '../lib/learners';
import { useEditorClass } from './context';
import { PIC_QUALITY, shrinkPicture as shrink, type PicQuality } from '../lib/picturePrepare';
import { registerElement } from './elementKinds';
import { PACK_EMPTY, PackForm, PackPanel } from './PackPanel';
import { PackText } from './PackText';
import { withRest } from './AtRest';
export { PIC_QUALITY, preparePicture } from '../lib/picturePrepare';
export type { PicQuality } from '../lib/picturePrepare';

// Pictures: a web address, or "media:<id>" for a picture uploaded to the class.
export function useImageSrc(classId: string, src: string) {
  const [url, setUrl] = useState(src.startsWith('media:') || isActivityPicture(src) ? '' : src);
  useEffect(() => {
    if (!src.startsWith('media:') && !isActivityPicture(src)) {
      setUrl(src);
      return;
    }
    // A learner's class can be briefly unavailable while a proxy view restores on reload.
    // Wait for it before resolving a class-owned picture, rather than constructing an
    // invalid Firestore path and taking down the whole lesson.
    setUrl('');
    if (!classId) return;
    let active = true;
    (isActivityPicture(src)?resolveActivityPicture(classId,src):mediaUrl(classId, src.slice(6))).then((value) => {
      if (active) setUrl(value);
    }).catch(() => {
      if (active) setUrl('');
    });
    return () => { active = false; };
  }, [classId, src]);
  return url;
}

// Picture quality when uploading: smaller files take less space in the resources library.
// Shrinks a picture and stores it with the class: "media:<id>", its size and a small preview.
export async function uploadPictureFull(classId: string, file: Blob, quality: PicQuality = 'standard') {
  const bmp = await createImageBitmap(file);
  const p = PIC_QUALITY.find((x) => x.k === quality) ?? PIC_QUALITY[1];
  const { blob } = await shrink(bmp, p.max[0], p.max[1], p.q, p.limit);
  const thumb = await shrink(bmp, 240, 180, 0.7, 24);
  const preview = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(thumb.blob);
  });
  return { src: 'media:' + (await saveImage(classId, blob)), size: blob.size, thumb: preview };
}
// Every picture a teacher uploads also goes into their resources library, to use again anywhere.
// Sizes in the archive are the space the picture takes as stored (a third more than the file).
export async function uploadPicture(classId: string, file: File | Blob, quality: PicQuality = 'standard', name?: string, folder = '', mustList = false) {
  const r = await uploadPictureFull(classId, file, quality);
  const u = auth.currentUser;
  if (u && !isLearnerEmail(u.email)) {
    const destination = await resourceFolderForClass(u.uid,classId,folder);
    await archiveAdd(u.uid, {
      kind: 'image',
      name: (name ?? (file instanceof File ? file.name : '')).replace(/\.[a-z0-9]+$/i, '').trim() || 'Picture',
      folder: destination,
      tags: [],
      size: Math.round((r.size * 4) / 3),
      home: { classId, mediaId: r.src.slice(6) },
      thumb: r.thumb,
      // mustList: in My Files the entry is the picture, so one that wasn't kept is said, not passed over.
    }).catch((e) => { if (mustList) throw e; });
  }
  return r.src;
}

// A picture for a question, chosen in the one picture window (Picture.tsx). With
// size, the teacher also chooses how big it shows (on screen and on paper).
// `own`: a picture of an activity's own, kept private to it (src/communicative).
export function PictureField({ value, onChange, label = 'Picture', size, onSize, own = false }: { value: string; onChange: (v: string) => void; label?: string; size?: PicSize; onSize?: (s: PicSize) => void; own?: boolean }) {
  const { classId } = useEditorClass();
  const [choosing, setChoosing] = useState(false);
  return (
    <span className="pq-pic-wrap">
      <span className="pq-pic">
        <span className="pq-lab">{label}</span>
        <span className={'pq-pic-state' + (value ? ' has' : '')} aria-live="polite">{value ? 'Picture added' : 'No picture yet'}</span>
        <button type="button" className="btn small-btn" disabled={!classId} onClick={() => setChoosing(true)}>{value ? 'Change' : 'Add a picture'}</button>
        {value && (
          <button type="button" className="icon-btn" aria-label="Remove picture" onClick={() => onChange('')}>
            ×
          </button>
        )}
      </span>
      {onSize && (
        <span className="pq-pic-size" role="radiogroup" aria-label={`${label} size`}>
          <span className="pq-lab">Size</span>
          {PIC_SIZES.map((o) => (
            <button key={o.k} type="button" role="radio" aria-checked={(size ?? 'l') === o.k} className={(size ?? 'l') === o.k ? 'on' : ''} onClick={() => onSize(o.k)}>
              {o.label}
            </button>
          ))}
        </span>
      )}
      {choosing && <PictureDialog classId={classId} onClose={() => setChoosing(false)} pick={{ title: value ? 'Change the picture' : 'Add a picture', options: null, task: !own, onPick: (src) => onChange(src) }} />}
    </span>
  );
}

// The task shows only what learners see (AtRest.tsx); everything a teacher writes for one is in its settings
// (PackPanel.tsx). Away from a page with settings, the same form stands in the text.
function PackView({ node, updateAttributes, selected }: NodeViewProps) {
  return (
    <NodeViewWrapper className={'block-node q-block pq-node' + (selected ? ' is-selected' : '')} contentEditable={false} data-kind={node.attrs.kind}>
      <div className="el-panel"><PackForm attrs={node.attrs} update={updateAttributes} /></div>
    </NodeViewWrapper>
  );
}

const Resting = withRest(PackView, 'Question', { ownPanel: true, empty: (n) => PACK_EMPTY[n.attrs.kind as PackKind]?.(n.attrs.data ?? {}) ?? '' });
// Gapped text and Highlight are long texts: they are written in the task itself (PackText.tsx).
const IN_TASK: PackKind[] = ['gapped', 'highlight'];
const PackItem = (p: NodeViewProps) => (IN_TASK.includes(p.node.attrs.kind as PackKind) && p.editor.isEditable ? <PackText {...p} /> : <Resting {...p} />);

export const PackNode = Node.create({
  name: 'pq',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes: () => ({ id: { default: null }, kind: { default: 'fix' }, data: { default: null }, hint: { default: '' }, feedback: { default: '' }, example: { default: false } }),
  parseHTML: () => [{ tag: 'div[data-pq]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-pq': '' })],
  addNodeView: () => ReactNodeViewRenderer(PackItem),
});

export const newPack = (kind: PackKind) => ({ type: 'pq', attrs: { id: newId(), kind, data: newPackData(kind) } });

registerElement('pq', {
  name: (n) => PACK_LABELS[n.attrs.kind as PackKind] ?? 'Question',
  example: (n) => n.attrs.kind !== 'speaking',
  noAnswer: (n) => n.attrs.kind !== 'speaking',
  placesFlags: true,
  Panel: PackPanel,
});
