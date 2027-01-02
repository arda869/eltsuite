import { BriefDialog } from './MediaBrief';
import { onPhone } from '../lib/useMedia';
import { briefOf } from '../lib/mediaBrief';
import { insideCommunicativeActivity } from '../communicative/pictureContext';
import { zoomOf } from '../lib/zoom';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type Editor, type JSONContent, type NodeViewProps } from '@tiptap/react';
import { RichAttrField } from './RichAttrField';
import { withRichWords } from './richWords';
import { AttrWords } from '../communicative/richText';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useEditorClass } from './context';
import { whyNotPicture, type PicQuality } from '../lib/picturePrepare';
import { usePhotos } from '../components/phone/Photos';
import { uploadActivityPicture, uploadPicture } from '../lib/uploadPicture';
import { useImageSrc } from '../lib/imageSrc';
import { listLabel } from '../lib/listLabel';
import { PIC_PAPER_MM } from '../lib/paperPlacement';
import { cropStyles, filterCss, PicCover, PictureEditor, type CoverMode, type CoverProps } from './PicEdit';
import { newId } from '../lib/tasks';
import { imageToData } from '../lib/flash';
import { later } from '../components/later';
import { UiIcon } from '../components/UiIcon';
import { PictureViewer } from '../components/PictureViewer';
import { byTouch } from '../lib/touch';
import { leaveSelection } from './fromWords';
import { uploadPictures } from './uploadPictures';
import { NodeSelection } from '@tiptap/pm/state';
import { registerElement, useElementChoice, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PField, PHint, PSeg } from './ElementPanel';
import type { InstrPictures } from './instrPictures';
import './element-bar.css';
import './element-tab.css';
import '../communicative/card-editor.css';

// A picture in a task: uploaded from the computer (or pasted), or from a web address. Pictures sit in
// the line, so several in a row line up side by side. Each can carry a label
// (1, 2, 3 · a, b, c · i, ii, iii) in the top-left corner that counts on from the pictures before it.

export type PicSize = 's' | 'm' | 'l' | 'full';
export type PicMark = '' | '1' | 'a' | 'A' | 'i' | 'I';
/** The widths the named sizes show at (styles.css, .pic-s .pic-m .pic-l). */
const PRESET_W: Record<string, number> = { s: 180, m: 300, l: 460 };
/** The named size a picture has, or `custom` when its width or height was set by hand to something else. */
export function picPreset(a: { size?: string; w?: number; h?: number }): string {
  if (!a.w && !a.h) return a.size || 'm';
  if (a.h) return 'custom';
  return Object.keys(PRESET_W).find((k) => PRESET_W[k] === a.w) ?? 'custom';
}
export const PIC_SIZES: { k: PicSize; label: string }[] = [
  { k: 's', label: 'Small' },
  { k: 'm', label: 'Medium' },
  { k: 'l', label: 'Large' },
  { k: 'full', label: 'Full width' },
];
const ALIGNS: { k: '' | 'center' | 'right'; label: string }[] = [{ k: '', label: 'Left' }, { k: 'center', label: 'Centre' }, { k: 'right', label: 'Right' }];
const SIZE_FOR: { k: 'screen' | 'paper'; label: string }[] = [{ k: 'screen', label: 'Screen' }, { k: 'paper', label: 'Paper' }];
export const PIC_MARKS: { k: PicMark; label: string }[] = [
  { k: '', label: 'None' },
  { k: '1', label: '1, 2, 3' },
  { k: 'a', label: 'a, b, c' },
  { k: 'A', label: 'A, B, C' },
  { k: 'i', label: 'i, ii, iii' },
];

// The label of the picture at pos: it counts the pictures with the same kind of label before it.
export function pictureLabel(doc: { descendants: (f: (n: { type: { name: string }; attrs: Record<string, unknown> }, p: number) => boolean | void) => void }, pos: number, mark: string) {
  if (!mark) return '';
  let n = 0;
  doc.descendants((node, p) => {
    if (p > pos) return false;
    if (node.type.name === 'picture' && node.attrs.mark === mark) n++;
    return true;
  });
  return listLabel(Math.max(1, n), mark);
}

export const COVERS: { k: CoverMode; label: string }[] = [
  { k: '', label: 'None' },
  { k: 'tap', label: 'Until clicked' },
  { k: 'grid', label: 'Boxes' },
];
export const GRIDS = [
  { k: '2', label: '2 × 2' },
  { k: '3', label: '3 × 3' },
  { k: '4', label: '4 × 4' },
];

// A word placed on (or just beside) a picture: a small label box, its centre at x, y (percent).
export type PicTag = { id: string; x: number; y: number; text: string };
// attrs: the picture's own, whose richWords keep each label's marks (tags.<id>).
type TagEdit = { attrs: Record<string, unknown>; onMove: (id: string, x: number, y: number) => void; onText: (id: string, text: string, richWords: Record<string, JSONContent> | null) => void; onDelete: (id: string) => void; focus?: string };

type FrameProps = { /** The picture's attributes, for the marks on its labels. */ tagAttrs?: Record<string, unknown>; w?: number; h?: number; children?: React.ReactNode; src: string; alt?: string; size?: string; label?: string; classId: string; crop?: string; ar?: number; filter?: string; cover?: CoverProps; coverHint?: string; tags?: PicTag[]; tagEdit?: TagEdit; enlarge?: boolean };
export function PicFrame({ tagAttrs, src, alt, size, label, classId, crop, ar, filter, cover, coverHint, w, h, children, tags, tagEdit, enlarge }: FrameProps) {
  const url = useImageSrc(classId, src);
  const [viewerOpen, setViewerOpen] = useState(false);
  const opener = useRef<HTMLSpanElement>(null);
  // Covered pictures must keep their hidden content hidden in teaching and learner views.
  const canEnlarge = !!enlarge && !!url && !cover && !tagEdit;
  const cs = cropStyles(crop, ar);
  // Its shape is known (one sent in a chat): its place is kept until it has loaded.
  const kept = !cs.box && !h && ar ? { width: '100%', aspectRatio: `auto ${ar}` } : undefined;
  const img = url ? <img src={url} alt={alt ?? ''} draggable={false} style={{ ...cs.img, ...kept, filter: filterCss(filter) }} /> : <span className="pic-wait" style={kept && { aspectRatio: String(ar) }} />;
  const inner = (
    <>
      {cs.box ? (
        <span className="pic-crop" style={h ? { ...cs.box, ['--pic-ar' as string]: String(ar) } : cs.box}>
          {img}
        </span>
      ) : (
        img
      )}
      {cover && <PicCover {...cover} />}
      {coverHint && <span className="pic-cover-hint">{coverHint}</span>}
      {label && <span className="pic-label">{label}</span>}
    </>
  );
  const tagged = !!(tags?.length || tagEdit);
  return (
    <span ref={opener} className={'pic pic-' + (w ? 'w' : size || 'm') + (h ? ' pic-fixed-h' : '') + (w && parseFloat(String(w)) > (String(w).endsWith('%') ? 50 : 180) ? ' pic-wide' : '') + (cover ? ' has-cover' : '') + (tagged ? ' has-tags' : '') + (canEnlarge ? ' can-enlarge' : '')} style={w || h ? { ...(w ? { width: w } : {}), ...(h ? { height: h } : {}) } : undefined} role={canEnlarge ? 'button' : undefined} tabIndex={canEnlarge ? 0 : undefined} aria-label={canEnlarge ? `Enlarge ${alt || 'picture'}` : undefined} title={canEnlarge ? 'View picture larger' : undefined} onClick={canEnlarge ? (e) => { if ((e.target as HTMLElement).closest('a, button, input')) return; setViewerOpen(true); } : undefined} onKeyDown={canEnlarge ? (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setViewerOpen(true); } } : undefined}>
      {tagged ? <span className="pic-clip">{inner}</span> : inner}
      {(tags ?? []).map((t) => (tagEdit ? <EditTag key={t.id} t={t} edit={tagEdit} /> : <span key={t.id} className="pic-tag" style={{ left: `${t.x}%`, top: `${t.y}%` }}><AttrWords attrs={tagAttrs} field={`tags.${t.id}`} text={t.text} /></span>))}
      {canEnlarge && <span className="pic-enlarge-cue" aria-hidden="true"><UiIcon name="zoomIn" size={17} /><span>View larger</span></span>}
      {children}
      {canEnlarge && viewerOpen && createPortal(<LessonPictureViewer url={url} alt={alt || 'Picture'} crop={crop} ar={ar} filter={filter} tags={tags} tagAttrs={tagAttrs} label={label} opener={opener.current} onClose={(to) => { setViewerOpen(false); if (to) to.click(); else requestAnimationFrame(() => opener.current?.focus()); }} />, document.body)}
    </span>
  );
}

// A lesson's picture in the shared viewer, with its crop, corner label and the words placed on it.
function LessonPictureViewer({ url, alt, crop, ar, filter, tags, tagAttrs, label, opener, onClose }: { opener: HTMLElement | null; url: string; alt: string; crop?: string; ar?: number; filter?: string; tags?: PicTag[]; tagAttrs?: Record<string, unknown>; label?: string; onClose: (to?: HTMLElement) => void }) {
  // With a finger, the other pictures of the same task are a swipe away.
  const [near] = useState(() => { const all = byTouch() ? [...(opener?.closest('.task-frame, .task-body')?.querySelectorAll<HTMLElement>('.can-enlarge') ?? [])] : []; return { all, at: opener ? all.indexOf(opener) : -1 }; });
  const beside = (n: number) => { const to = near.all[near.at + n]; return to?.isConnected ? () => onClose(to) : undefined; };
  const cs = cropStyles(crop, ar);
  const image = <img src={url} alt={alt} draggable={false} style={{ ...cs.img, filter: filterCss(filter) }} />;
  return (
    <PictureViewer name={alt} label={`Enlarged picture: ${alt}`} onClose={() => onClose()} others={near.all.length > 1 && near.at >= 0 ? { place: `${near.at + 1} of ${near.all.length}`, onPrev: beside(-1), onNext: beside(1) } : undefined}>
      {cs.box ? <span className="pic-crop" style={cs.box}>{image}</span> : image}
      {label && <span className="pic-label">{label}</span>}
      {(tags ?? []).map((t) => <span key={t.id} className="pic-tag" style={{ left: `${t.x}%`, top: `${t.y}%` }}><AttrWords attrs={tagAttrs} field={`tags.${t.id}`} text={t.text} /></span>)}
    </PictureViewer>
  );
}

// A label while editing: drag it to move it (it may sit a little outside the picture), type to change it.
function EditTag({ t, edit }: { t: PicTag; edit: TagEdit }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const words = useRef(t.text);
  words.current = t.text;
  // A new label takes the caret, as soon as its field is there.
  useEffect(() => {
    if (edit.focus !== t.id) return;
    const take = () => ref.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
    const timers = [0, 60, 200].map((ms) => window.setTimeout(() => { if (!ref.current?.contains(document.activeElement)) take(); }, ms));
    return () => timers.forEach(window.clearTimeout);
  }, [edit.focus, t.id]);
  const drag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('.cf') && !e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    const pic = ref.current?.closest('.pic') as HTMLElement | null;
    if (!pic) return;
    const r = pic.getBoundingClientRect();
    let p = { x: t.x, y: t.y };
    const mv = (ev: PointerEvent) => {
      p = { x: Math.round(Math.max(-25, Math.min(125, ((ev.clientX - r.left) / r.width) * 100)) * 10) / 10, y: Math.round(Math.max(-25, Math.min(125, ((ev.clientY - r.top) / r.height) * 100)) * 10) / 10 };
      setAt(p);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      setAt(null);
      if (p.x !== t.x || p.y !== t.y) edit.onMove(t.id, p.x, p.y);
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const x = at?.x ?? t.x;
  const y = at?.y ?? t.y;
  return (
    <span ref={ref} className={'pic-tag editing' + (at ? ' moving' : '')} style={{ left: `${x}%`, top: `${y}%` }} onClick={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}>
      <span className="pic-tag-grip" onPointerDown={drag} title="Drag to move" aria-hidden="true" />
      {/* The label in the card editor: words with their marks. Enter or Esc leaves it; an empty label goes. */}
      <span className="pic-tag-field" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Element | null) && !words.current.trim()) edit.onDelete(t.id); }}>
        <RichAttrField className="pic-tag-in" attrs={edit.attrs} field={`tags.${t.id}`} update={() => {}} text={t.text} label="Words on the picture" placeholder="Words"
          set={(w, richWords) => { words.current = w; edit.onText(t.id, w, richWords); }}
          onKey={(e, ed) => {
            e.stopPropagation();
            if (e.key === 'Enter' || e.key === 'Escape') { ed.commands.blur(); (ed.view.dom as HTMLElement).blur(); return true; }
            if (e.key === 'Backspace' && ed.isEmpty) { edit.onDelete(t.id); return true; }
            return false;
          }} />
      </span>
      <button type="button" className="pic-tag-x" onClick={() => edit.onDelete(t.id)} aria-label="Remove this label">
        ×
      </button>
    </span>
  );
}

// Screen pixels to printed mm, on the same scale as the old sizes (300 px on screen is 46 mm).
const pxToMm = (px: number) => Math.max(PIC_PAPER_MM.min, Math.min(PIC_PAPER_MM.max, Math.round(px * 46 / 300)));

// A width or height you type. It is kept when you press Enter or leave the field; an empty height
// means “keep the picture's shape”.
function DimField({ label, unit, value, auto, min, max, onSet }: { label: string; unit: string; value: number; auto?: number; min: number; max: number; onSet: (v: number | null) => void }) {
  const [text, setText] = useState(value ? String(value) : '');
  useEffect(() => setText(value ? String(value) : ''), [value]);
  const commit = () => {
    const t = text.trim();
    if (!t) { if (auto !== undefined) onSet(null); else setText(value ? String(value) : ''); return; }
    const v = Math.round(Number(t));
    if (!Number.isFinite(v) || v <= 0) { setText(value ? String(value) : ''); return; }
    const c = Math.min(max, Math.max(min, v));
    setText(String(c));
    if (c !== value) onSet(c);
  };
  return (
    <label className="pic-dim">
      <span>{label}</span>
      <input
        type="number"
        className="input"
        inputMode="numeric"
        min={min}
        max={max}
        value={text}
        placeholder={auto !== undefined ? String(auto || '') : undefined}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      />
      <span className="pic-dim__unit">{unit}</span>
    </label>
  );
}

// The picture's view asks for two things it keeps on the page: placing a new label, and the crop
// and colour editor. Its Settings panel (below) asks for them by this event.
const PIC_ACT = 'll:picture-act';
const picAct = (pos: number, act: 'place' | 'crop') => window.dispatchEvent(new CustomEvent(PIC_ACT, { detail: { pos, act } }));

// Side by side: a picture on a line of its own can join the picture before it, and a picture
// sharing a line can go back to a line of its own.
function picWhere(editor: Editor, pos: number) {
  if (pos == null || pos < 0) return null;
  const $p = editor.state.doc.resolve(pos);
  const d = $p.depth;
  const para = $p.parent;
  if (para.type.name !== 'paragraph' || d < 1) return null;
  // The picture before: in the nearest line above with something in it, past empty lines.
  const holder = $p.node(d - 1);
  const i = $p.index(d - 1);
  let k = i - 1;
  let at = $p.before(d);
  while (k >= 0 && holder.child(k).type.name === 'paragraph' && holder.child(k).childCount === 0) at -= holder.child(k).nodeSize, k--;
  const prev = k >= 0 ? holder.child(k) : null;
  return { pos, para, start: $p.before(d), end: $p.after(d), joinAt: at - 1, canJoin: para.childCount === 1 && prev?.type.name === 'paragraph' && prev.lastChild?.type.name === 'picture', canSplit: para.childCount > 1 };
}

function PictureView({ node, updateAttributes, selected, editor, getPos }: NodeViewProps) {
  const { classId } = useEditorClass();
  const a = node.attrs as { w: number; h: number; src: string; alt: string; credit?:string; size: PicSize; mark: PicMark; crop: string; ar: number; filter: string; cover: CoverMode; grid: number; coverBy: string; pid: string; tags: PicTag[]; bw?: string; generatedBrief?: Record<string, unknown>; align?: string };
  const [briefOpen, setBriefOpen] = useState(false);
  const [replacementError, setReplacementError] = useState('');
  const photos = usePhotos(async ([file]) => { try { if (!file.type.startsWith('image/')) throw new Error('Choose a picture file.'); const src = await uploadPicture(classId, file, 'standard', a.alt); updateAttributes({ src }); setReplacementError(''); } catch (cause) { setReplacementError(whyNotPicture(cause, (cause as Error).message || 'We couldn’t replace the picture.')); } }, { title: 'Replace the picture' });
  // “Replace” (its small bar and its tab): the one picture window, and the new picture takes this one's place.
  const [replacing, setReplacing] = useState(false);
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  // Labels on the picture: "Add words", then click where it goes.
  const [placing, setPlacing] = useState(false);
  const [newTag, setNewTag] = useState('');
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ pos: number; act: string }>).detail;
      if (typeof getPos !== 'function' || getPos() !== d.pos) return;
      if (d.act === 'place') setPlacing(true);
      if (d.act === 'crop') setEditing(true);
      if (d.act === 'replace') setReplacing(true);
    };
    window.addEventListener(PIC_ACT, on);
    return () => window.removeEventListener(PIC_ACT, on);
  }, [getPos]);
  const tags: PicTag[] = Array.isArray(a.tags) ? a.tags : [];
  const setTags = (next: PicTag[]) => updateAttributes({ tags: next });
  const tagEdit: TagEdit | undefined = editor.isEditable
    ? {
        onMove: (id, x, y) => setTags(tags.map((t) => (t.id === id ? { ...t, x, y } : t))),
        attrs: node.attrs,
        onText: (id, text, richWords) => updateAttributes({ tags: tags.map((t) => (t.id === id ? { ...t, text } : t)), richWords }),
        onDelete: (id) => updateAttributes({ tags: tags.filter((t) => t.id !== id), richWords: withRichWords(node.attrs, `tags.${id}`, null) }),
        focus: newTag,
      }
    : undefined;
  const place = (e: React.MouseEvent) => {
    const pic = (e.currentTarget as HTMLElement).querySelector('.pic') as HTMLElement | null;
    if (!placing || !pic) return false;
    const r = pic.getBoundingClientRect();
    const id = newId();
    setTags([...tags, { id, x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 10, text: '' }]);
    setNewTag(id);
    setPlacing(false);
    return true;
  };
  // One click selects the picture, so its bar shows above it.
  const select = () => {
    const at = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof at !== 'number' || !editor.isEditable) return;
    editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at)));
    editor.view.focus();
  };
  // Corner dots: drag to make the picture bigger or smaller.
  const [dragW, setDragW] = useState<number | null>(null);
  const resize = (e: React.PointerEvent, corner: 'nw' | 'ne' | 'sw' | 'se') => {
    e.preventDefault();
    e.stopPropagation();
    const pic = (e.currentTarget as HTMLElement).parentElement;
    if (!pic) return;
    const z = zoomOf(pic);
    const w0 = pic.getBoundingClientRect().width / z;
    const max = (ref.current?.closest('.ProseMirror') as HTMLElement | null)?.clientWidth ?? 900;
    const x0 = e.clientX;
    const dir = corner.endsWith('e') ? 1 : -1;
    let w = w0;
    const mv = (ev: PointerEvent) => {
      w = Math.round(Math.max(60, Math.min(max, w0 + (dir * (ev.clientX - x0)) / z)));
      setDragW(w);
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('is-resizing-pic');
      if (Math.abs(w - w0) > 2) updateAttributes({ w: w >= max - 4 ? 0 : w, size: w >= max - 4 ? 'full' : a.size });
      setDragW(null);
    };
    document.body.classList.add('is-resizing-pic');
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const readLabel = () => { const at = getPos(); return typeof at === 'number' ? pictureLabel(editor.state.doc as never, at, a.mark) : ''; };
  const [label, setLabel] = useState(readLabel);
  useEffect(() => {
    const refresh = () => setLabel(readLabel());
    refresh();
    editor.on('transaction', refresh);
    return () => { editor.off('transaction', refresh); };
  }, [editor, getPos, a.mark]);
  const hint = a.cover === 'grid' ? `Covered by ${a.grid || 3} × ${a.grid || 3} boxes` : a.cover === 'tap' ? 'Covered until clicked' : '';
  return (
    <NodeViewWrapper as="span" className={'pic-node' + (selected ? ' is-selected' : '') + (a.align ? ' pic-align-' + a.align : '')} ref={ref}>
      <span className={placing ? 'pic-placing' : ''} contentEditable={false} onClick={(e) => place(e) || select()} title={placing ? 'Click the picture to place the label' : undefined}>
        <PicFrame src={a.src} alt={a.alt} size={a.size} w={dragW ?? a.w} h={a.h} label={label} classId={classId} crop={a.crop} ar={a.ar} filter={a.filter} coverHint={hint} tags={tags} tagEdit={tagEdit} tagAttrs={node.attrs}>
          {editor.isEditable && (['nw', 'ne', 'sw', 'se'] as const).map((c) => <i key={c} className={'pic-corner c-' + c} onPointerDown={(e) => resize(e, c)} onClick={(e) => e.stopPropagation()} aria-hidden="true" />)}
          {/* Waiting in a chat's writing box: the way out of it. */}
          {editor.isEditable && classId?.startsWith('chat:') && <button type="button" className="pic-out" aria-label="Remove the photo" data-tip="Remove the photo" onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); const at = getPos(); if (typeof at === 'number') editor.view.dispatch(editor.state.tr.delete(at, at + node.nodeSize)); }}><span><UiIcon name="close" size={14} /></span></button>}
        </PicFrame>
      </span>
      <NodeViewContent as="span" contentEditable={editor.isEditable} role="textbox" aria-label="Picture description" className={'pic-caption' + (node.content.size ? ' has-text' : '')} data-placeholder={editor.isEditable ? 'Add description…' : undefined} />
      {editor.isEditable && a.generatedBrief && <span className="pic-brief-actions" contentEditable={false}><button type="button" className="btn ghost small" onClick={photos.open}>Replace</button><button type="button" className="btn ghost small" onClick={() => setBriefOpen(true)}>Brief</button><small>Teachers only</small></span>}
      {editor.isEditable && a.generatedBrief && photos.fields}
      {replacementError && <span role="alert" className="error">{replacementError}</span>}
      {editor.isEditable && briefOpen && a.generatedBrief && <BriefDialog brief={briefOf(a.generatedBrief)} onBrief={value => updateAttributes({ generatedBrief: value })} onClose={() => setBriefOpen(false)} onUse={async made => {
        if (made.kind !== 'image') throw new Error('Choose a picture.');
        const src = await uploadPicture(classId, made.blob, 'standard', made.alt);
        updateAttributes({ src, alt: made.alt });
        setBriefOpen(false);
      }} />}

      {editing && (
        <PictureEditor
          classId={classId}
          src={a.src}
          crop={a.crop}
          filter={a.filter}
          onClose={() => setEditing(false)}
          onSave={(v) => {
            updateAttributes(v);
            setEditing(false);
          }}
        />
      )}
      {replacing && <PictureDialog classId={classId} onClose={() => setReplacing(false)} pick={{ title: 'Replace the picture', options: null, task: true, onPick: (src, about) => updateAttributes({ src, crop: '', ar: 0, generatedBrief: null, ...(about.alt ? { alt: about.alt } : {}), credit: about.credit }) }} />}
    </NodeViewWrapper>
  );
}

// The picture's Settings: its size, label, words on it and description; how it sits, covers, its
// black-and-white version and crop under More.
function PicturePanel({ editor, node, pos, update }: ElementProps) {
  const { classId } = useEditorClass();
  const a = node.attrs as { w: number; h: number; alt: string; credit?: string; size: PicSize; mark: PicMark; cover: CoverMode; grid: number; coverBy: string; pid: string; tags: PicTag[]; bw?: string };
  const [sizeFor, setSizeFor] = useState<'screen' | 'paper'>('screen');
  const choice = useElementChoice();
  const paper = (node.attrs.print ?? null) as { mm: number; hmm?: number } | null;
  // The size the picture shows at now, so the fields start from what the teacher sees.
  const r = (editor.view.nodeDOM(pos) as HTMLElement | null)?.querySelector?.('.pic')?.getBoundingClientRect();
  const shown = r && r.width ? { w: Math.round(r.width), h: Math.round(r.height) } : { w: 300, h: 200 };
  // The width this picture prints at now, in mm, so a paper width starts there.
  const screenMm = a.w ? pxToMm(a.w) : ({ s: 28, m: 46, l: 70, full: 180 } as Record<string, number>)[a.size || 'm'] ?? 46;
  const pl = picWhere(editor, pos);
  const tags: PicTag[] = Array.isArray(a.tags) ? a.tags : [];
  const opts = <K extends string>(list: { k: K; label: string }[]) => list.map((o) => ({ value: o.k, label: o.label }));
  const joinPrev = () => {
    if (!pl?.canJoin) return;
    editor.view.dispatch(editor.state.tr.delete(pl.start, pl.end).insert(pl.joinAt, node));
  };
  const ownLine = () => {
    if (!pl?.canSplit) return;
    const para = editor.schema.nodes.paragraph.create(null, node);
    editor.view.dispatch(editor.state.tr.insert(pl.end, para).delete(pl.pos, pl.pos + node.nodeSize));
  };
  return (
    <ElementPanel
      look={
        <>
          <div className="el-field pic-size-preset"><span className="el-label">Size</span>{choice('Size')}</div>
          <PSeg label="Exact size" value={sizeFor} options={opts(SIZE_FOR)} set={setSizeFor} />
          {sizeFor === 'screen' ? (
            <span className="pic-dims" role="group" aria-label="Size on screen">
              <DimField label="Width" unit="px" value={a.w || shown.w} min={40} max={1200} onSet={(v) => update({ w: v ?? 0 })} />
              <DimField label="Height" unit="px" value={a.h || 0} auto={shown.h} min={20} max={1600} onSet={(v) => update({ h: v ?? 0 })} />
            </span>
          ) : (
            <>
              <PCheck on={!paper} set={(on) => update({ print: on ? null : { mm: screenMm, ...(a.h ? { hmm: pxToMm(a.h) } : {}) } })}>Same as screen</PCheck>
              {paper && (
                <span className="pic-dims" role="group" aria-label="Size on paper">
                  <DimField label="Width" unit="mm" value={paper.mm || screenMm} min={PIC_PAPER_MM.min} max={PIC_PAPER_MM.max} onSet={(v) => update({ print: { ...paper, mm: v ?? screenMm }, placement: null })} />
                  <DimField label="Height" unit="mm" value={paper.hmm || 0} auto={Math.round((paper.mm || screenMm) * (shown.h / (shown.w || 1)))} min={PIC_PAPER_MM.min} max={260} onSet={(v) => update({ print: { mm: paper.mm || screenMm, ...(v ? { hmm: v } : {}) }, placement: null })} />
                </span>
              )}
            </>
          )}
          <PHint>{sizeFor === 'paper' && !paper ? 'Prints at the same size as on screen.' : 'Leave the height empty to keep the picture’s shape. If you set a height, the picture is cropped but never stretched.'}</PHint>
          <div className="el-btns pic-replace">{choice('Replace')}</div>
          <PSeg label="Number or letter" value={a.mark || ''} options={opts(PIC_MARKS)} set={(k) => update({ mark: k })} />
          <div className="el-field">
            <span className="el-label">Words on the picture</span>
            <span className="el-row">
              <button type="button" className="btn" onClick={() => picAct(pos, 'place')}>Add words</button>
              {tags.length > 0 && <span className="el-hint">{tags.length} on the picture. Drag the words by their dot to move them.</span>}
            </span>
          </div>
          <PField label="Description for screen readers" value={a.alt ?? ''} placeholder="Describe the picture for people who can’t see it" set={(v) => update({ alt: v })} />
          <PField label="Picture credit" value={a.credit ?? ''} placeholder="Who made the picture, and the licence" set={(v) => update({ credit: v.trim() })} />
          {!!a.credit?.trim() && <PHint>The credit is with the picture credits at the end.</PHint>}
        </>
      }
      more={
        <>
          {(pl?.canJoin || pl?.canSplit) && (
            <div className="el-field">
              <span className="el-label">Place</span>
              <span className="el-row">
                {pl?.canJoin && <button type="button" className="btn" onClick={joinPrev}>Next to the previous picture</button>}
                {pl?.canSplit && <button type="button" className="btn" onClick={ownLine}>On its own line</button>}
              </span>
            </div>
          )}
          <PSeg label="Cover" value={a.cover || ''} options={opts(onPhone() ? COVERS.map((o) => (o.k === 'tap' ? { ...o, label: 'Until tapped' } : o)) : COVERS)} set={(k) => update({ cover: k, pid: a.pid || newId() })} />
          {a.cover === 'grid' && <PSeg label="Boxes" value={String(a.grid || 3)} options={opts(GRIDS)} set={(k) => update({ grid: Number(k) })} />}
          {a.cover && (
            <PSeg
              label="Who opens it"
              value={a.coverBy || 'teacher'}
              options={[{ value: 'teacher', label: 'Only you, on the teaching screen' }, { value: 'learner', label: 'Each learner' }]}
              set={(k) => update({ coverBy: k })}
            />
          )}
          <PrintVersionRow classId={classId} bw={String(a.bw ?? '')} activity={insideCommunicativeActivity(editor)} onChange={(bw) => update({ bw })} />
          <span className="el-row">
            <button type="button" className="btn" onClick={() => picAct(pos, 'crop')}>Crop and colour</button>
          </span>
        </>
      }
    />
  );
}

registerElement('picture', {
  name: 'Picture',
  within: true,
  choices: ({ node, update, pos }) => [
    { type: 'seg', label: 'Position', value: String(node.attrs.align || ''), options: ALIGNS.map((o) => ({ value: o.k, label: o.label })), set: (v) => update({ align: v }) },
    // A named size takes the place of a width and height typed or dragged.
    // One size: a named one, or “Custom” when the exact width and height are the teacher's own.
    { type: 'select', label: 'Size', quick: true, inPanel: true, value: picPreset(node.attrs), options: [...PIC_SIZES.map((o) => ({ value: o.k as string, label: o.label })), ...(picPreset(node.attrs) === 'custom' ? [{ value: 'custom', label: 'Custom' }] : [])], set: (v) => { if (v !== 'custom') update({ size: v, w: 0, h: 0 }); } },
    { type: 'button', label: 'Replace', quick: true, inPanel: true, tip: 'Choose another picture', run: () => window.dispatchEvent(new CustomEvent(PIC_ACT, { detail: { pos, act: 'replace' } })) },
  ],
  Panel: PicturePanel,
});

// A second picture for black-and-white printing: a line drawing or a high-contrast version that
// photocopies well. On screen and in colour prints the colour picture is used.
function PrintVersionRow({ classId, bw, activity, onChange }: { classId: string; bw: string; activity: boolean; onChange: (bw: string) => void }) {
  const url = useImageSrc(classId, bw);
  const [busy, setBusy] = useState('');
  const add = async (f?: File) => {
    if (!f) return;
    setBusy('Uploading…');
    try {
      const src = classId ? (activity ? await uploadActivityPicture(classId, f) : await uploadPicture(classId, f, 'standard')) : await imageToData(f, 1100);
      onChange(src);
      setBusy('');
    } catch (e) {
      setBusy(whyNotPicture(e, 'We couldn’t upload that picture. Try a smaller one. The colour picture is still here.'));
    }
  };
  const photos = usePhotos(([f]) => void add(f), { title: 'Black-and-white print' });
  return (
    <div className="el-field pic-bw-row">
      <span className="el-label">Black-and-white print</span>
      {bw ? (
        <span className="pic-bw">
          {url ? <img src={url} alt="" /> : <span className="pic-bw-wait" />}
          <span className="pic-bw-text">Used when you print in black and white.</span>
          <button type="button" className="btn" onClick={photos.open}>Change</button>
          <button type="button" className="btn" onClick={() => onChange('')}>Delete</button>
        </span>
      ) : (
        <span className="pic-bw">
          <button type="button" className="btn" onClick={photos.open} disabled={busy.endsWith('…')}>Add a black-and-white version</button>
          <span className="pic-bw-text">Optional. If you don’t add one, this picture prints in grey.</span>
        </span>
      )}
      {busy && <span className={busy.endsWith('…') ? 'el-hint' : 'error small'} role="status">{busy}</span>}
      {photos.fields}
    </div>
  );
}

export const Picture = Node.create({
  name: 'picture',
  group: 'inline',
  inline: true,
  content: 'inline*',
  isolating: true,
  draggable: true,
  addAttributes: () => ({
    src: { default: '' },
    // Keep the checked source while the class uses its own copy of the bytes.
    suiteRef: { default: '', renderHTML: () => ({}) },
    alt: { default: '' },
    // A picture only for decoration: screen readers skip it and the accessibility check accepts no description.
    decorative: { default: false, parseHTML: (element: HTMLElement) => element.hasAttribute('data-decorative'), renderHTML: (attrs: Record<string, unknown>) => (attrs.decorative ? { 'data-decorative': '' } : {}) },
    credit: { default: '' },
    size: { default: 'm' },
    mark: { default: '' },
    crop: { default: '' }, // "x y w h" fractions
    ar: { default: 0 }, // the cropped shape, width ÷ height
    filter: { default: '' },
    cover: { default: '' }, // '' | 'tap' | 'grid'
    grid: { default: 3 },
    coverBy: { default: 'teacher' },
    pid: { default: '' }, // keeps the class's opened boxes together while teaching
    placement: { default: null, renderHTML: () => ({}) },
    // Its own size on paper ({ size, mm? }); none means it prints at its screen size.
    print: { default: null, renderHTML: () => ({}) },
    generatedBrief: { default: null, renderHTML: () => ({}) },
    id: { default: null, renderHTML: () => ({}) },
    w: { default: 0 }, // a width set by dragging a corner or typed, in pixels
    h: { default: 0 }, // a height in pixels; the picture is cropped to it, never stretched
    tags: { default: [] }, // words placed on the picture: { id, x, y, text }
    bw: { default: '' }, // a black-and-white version, used when the worksheet prints in black and white
    // Where a picture on a line of its own sits: '' (left), 'center' or 'right'. Its line follows it.
    align: { default: '', parseHTML: (element: HTMLElement) => element.getAttribute('data-align') || '', renderHTML: (attrs: Record<string, unknown>) => attrs.align ? { 'data-align': attrs.align } : {} },
  }),
  // Pictures pasted or dropped from anywhere become pictures you can edit.
  parseHTML: () => [{ tag: 'span[data-picture]' }, { tag: 'img[src]', priority: 60, getAttrs: (el: HTMLElement | string) => (typeof el === 'string' ? {} : { src: el.getAttribute('src') ?? '', alt: el.getAttribute('alt') ?? '' }) }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-picture': '' }), 0],
  // Copying, cutting and dragging a picture are the editor's: left to the browser, only the bare picture was copied, without
  // its size, label or crop, and a drag left a line break in the middle of a word. Its corners and labels keep their own.
  addNodeView: () => ReactNodeViewRenderer(PictureView, { stopEvent: ({ event }) => {
    const at = event.target as HTMLElement | null;
    if (at?.closest?.('.pic-caption')) return false;
    if (at?.closest?.('.pic-corner, .pic-tag, button, input, select, textarea')) return true;
    return !/^(drag|drop|copy|cut|paste|mousedown)/.test(event.type);
  } }),
});

// Insert pictures at the cursor. Labels follow the picture before it in the task, if it has one.
// The task instruction holds pictures too (pasted with Ctrl+V), saved as in the task.
export const INSTR_PICTURES: InstrPictures = { node: Picture, upload: (classId, file) => uploadPicture(classId, file) };

type PicLook = { size?: PicSize; mark?: PicMark; alt?: string; caption?: string; credit?: string; /** One for each picture. */ credits?: string[] };
const pictureOf = (editor: Editor, src: string, opts: PicLook): JSONContent => {
  let mark: PicMark = opts.mark ?? '';
  if (opts.mark === undefined) editor.state.doc.descendants((n) => { if (n.type.name === 'picture') mark = (n.attrs.mark as PicMark) ?? ''; });
  return { type: 'picture', attrs: { src, alt: opts.alt ?? '', credit: opts.credit ?? '', size: opts.size ?? 'm', mark }, ...(opts.caption?.trim() ? { content: [{ type: 'text', text: opts.caption.trim() }] } : {}) };
};
/** Pictures pasted, dropped or chosen on this device: they go in as they arrive, and the teacher goes on writing. */
export const addPictureFiles = (editor: Editor, classId: string, files: File[], { quality, at, ...look }: PicLook & { quality?: PicQuality; at?: number } = {}) =>
  uploadPictures(editor, classId, files, (src) => pictureOf(editor, src, look), { quality, at });
export function insertPictures(editor: Editor, srcs: string[], opts: PicLook = {}) {
  leaveSelection(editor, 'image');
  editor
    .chain()
    .focus()
    .insertContent(srcs.map((src, i) => pictureOf(editor, src, opts.credits ? { ...opts, credit: opts.credits[i] } : opts)))
    .run();
}

/** The window that adds a picture: from My Files, a device, the web or AI. */
export const PictureDialog = later(() => import('./PictureDialog').then((m) => m.PictureDialog));
