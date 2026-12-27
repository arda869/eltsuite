import { BriefDialog } from './MediaBrief';
import { briefOf } from '../lib/mediaBrief';
import {insideCommunicativeActivity} from '../communicative/pictureContext';
import {copyPrivateActivityPicture} from '../communicative/privatePictures';
import { MakePicture } from './MakePicture';
import { isProxyTab } from '../lib/proxy';
import { COMMONS, PictureSearch } from './PictureSearch';
import { STOCK, useStockOn } from '../lib/stock';
import { zoomOf } from '../lib/zoom';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, type Editor, type JSONContent, type NodeViewProps } from '@tiptap/react';
import { RichAttrField } from './RichAttrField';
import { withRichWords } from './richWords';
import { AttrWords } from '../communicative/richText';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useEditorClass } from './context';
import { PIC_QUALITY, type PicQuality } from '../lib/picturePrepare';
import { uploadActivityPicture, uploadPicture } from '../lib/uploadPicture';
import { useImageSrc } from '../lib/imageSrc';
import { listLabel } from '../lib/listLabel';
import { PIC_PAPER_MM } from '../lib/paperPlacement';
import { cropStyles, filterCss, PicCover, PictureEditor, type CoverMode, type CoverProps } from './PicEdit';
import { useAuth } from '../lib/auth';
import { mediaIn, type ArchiveItem } from '../lib/archive';
import { newId } from '../lib/tasks';
import { imageToData } from '../lib/flash';
import { audioUrl as mediaUrl } from '../lib/media';
import { UiIcon } from '../components/UiIcon';
import { AddWindow } from '../components/AddWindow';
import { PictureViewer } from '../components/PictureViewer';
import { byTouch } from '../lib/touch';
import { FileBrowser } from '../components/FileBrowser';
import { leaveSelection } from './fromWords';
import { uploadPictures } from './uploadPictures';
import { NodeSelection } from '@tiptap/pm/state';
import { registerElement, useElementChoice, type ElementProps } from './elementKinds';
import { ElementPanel, PCheck, PField, PHint, PSeg } from './ElementPanel';
import type { InstrPictures } from './instrPictures';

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
  const img = url ? <img src={url} alt={alt ?? ''} draggable={false} style={{ ...cs.img, filter: filterCss(filter) }} /> : <span className="pic-wait" />;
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
    <span ref={opener} className={'pic pic-' + (w ? 'w' : size || 'm') + (h ? ' pic-fixed-h' : '') + (cover ? ' has-cover' : '') + (tagged ? ' has-tags' : '') + (canEnlarge ? ' can-enlarge' : '')} style={w || h ? { ...(w ? { width: w } : {}), ...(h ? { height: h } : {}) } : undefined} role={canEnlarge ? 'button' : undefined} tabIndex={canEnlarge ? 0 : undefined} aria-label={canEnlarge ? `View ${alt || 'picture'} larger` : undefined} title={canEnlarge ? 'View picture larger' : undefined} onClick={canEnlarge ? (e) => { if ((e.target as HTMLElement).closest('a, button, input')) return; setViewerOpen(true); } : undefined} onKeyDown={canEnlarge ? (e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setViewerOpen(true); } } : undefined}>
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
        <RichAttrField className="pic-tag-in" attrs={edit.attrs} field={`tags.${t.id}`} update={() => {}} text={t.text} label="Label on the picture" placeholder="Label"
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
  const replacementFile = useRef<HTMLInputElement>(null);
  const [replacementError, setReplacementError] = useState('');
  // “Replace” (its small bar and its tab): the one picture window, and the new picture takes this one's place.
  const [replacing, setReplacing] = useState(false);
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  // Labels on the picture: "Add a label", then click where it goes.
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
      <span className={placing ? 'pic-placing' : ''} contentEditable={false} onClick={(e) => place(e) || select()} title={placing ? 'Click where the label goes' : undefined}>
        <PicFrame src={a.src} alt={a.alt} size={a.size} w={dragW ?? a.w} h={a.h} label={label} classId={classId} crop={a.crop} ar={a.ar} filter={a.filter} coverHint={hint} tags={tags} tagEdit={tagEdit} tagAttrs={node.attrs}>
          {editor.isEditable && (['nw', 'ne', 'sw', 'se'] as const).map((c) => <i key={c} className={'pic-corner c-' + c} onPointerDown={(e) => resize(e, c)} onClick={(e) => e.stopPropagation()} aria-hidden="true" />)}
        </PicFrame>
      </span>
      <NodeViewContent as="span" contentEditable={editor.isEditable} role="textbox" aria-label="Picture description" className={'pic-caption' + (node.content.size ? ' has-text' : '')} data-placeholder={editor.isEditable ? 'Add description…' : undefined} />
      {editor.isEditable && a.generatedBrief && <span className="pic-brief-actions" contentEditable={false}><button type="button" className="btn ghost small" onClick={() => replacementFile.current?.click()}>Replace</button><button type="button" className="btn ghost small" onClick={() => setBriefOpen(true)}>Brief</button><small>Teachers only</small></span>}
      {editor.isEditable && a.generatedBrief && <input type="file" accept="image/*" hidden ref={replacementFile} onChange={async event => { const file = event.target.files?.[0]; event.target.value = ''; if (!file) return; try { if (!file.type.startsWith('image/')) throw new Error('Choose a picture file.'); const src = await uploadPicture(classId, file, 'standard', a.alt); updateAttributes({ src }); setReplacementError(''); } catch (cause) { setReplacementError((cause as Error).message || 'The picture could not be replaced.'); } }} />}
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
          <PSeg label="Exact size for" value={sizeFor} options={opts(SIZE_FOR)} set={setSizeFor} />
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
          <PHint>{sizeFor === 'paper' && !paper ? 'Prints at the same size as on screen.' : 'Leave the height empty to keep the picture’s shape. A set height crops the picture. It never stretches.'}</PHint>
          <div className="el-btns pic-replace">{choice('Replace')}</div>
          <PSeg label="Label" value={a.mark || ''} options={opts(PIC_MARKS)} set={(k) => update({ mark: k })} />
          <div className="el-field">
            <span className="el-label">Words on it</span>
            <span className="el-row">
              <button type="button" className="btn" onClick={() => picAct(pos, 'place')}>Add a label</button>
              {tags.length > 0 && <span className="el-hint">{tags.length} on the picture. Drag one by its dot to move it.</span>}
            </span>
          </div>
          <PField label="Description for screen readers" value={a.alt ?? ''} placeholder="Describe the picture for screen readers" set={(v) => update({ alt: v })} />
          <PField label="Picture credit" value={a.credit ?? ''} placeholder="Who made it, and its licence" set={(v) => update({ credit: v.trim() })} />
          {!!a.credit?.trim() && <PHint>It is with the picture credits at the end.</PHint>}
        </>
      }
      more={
        <>
          {(pl?.canJoin || pl?.canSplit) && (
            <div className="el-field">
              <span className="el-label">Place</span>
              <span className="el-row">
                {pl?.canJoin && <button type="button" className="btn" onClick={joinPrev}>Next to the picture before</button>}
                {pl?.canSplit && <button type="button" className="btn" onClick={ownLine}>On a line of its own</button>}
              </span>
            </div>
          )}
          <PSeg label="Cover" value={a.cover || ''} options={opts(COVERS)} set={(k) => update({ cover: k, pid: a.pid || newId() })} />
          {a.cover === 'grid' && <PSeg label="Boxes" value={String(a.grid || 3)} options={opts(GRIDS)} set={(k) => update({ grid: Number(k) })} />}
          {a.cover && (
            <PSeg
              label="Who opens it"
              value={a.coverBy || 'teacher'}
              options={[{ value: 'teacher', label: 'You, on the teaching screen' }, { value: 'learner', label: 'Each learner' }]}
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
    { type: 'button', label: 'Replace', quick: true, inPanel: true, tip: 'Put another picture here', run: () => window.dispatchEvent(new CustomEvent(PIC_ACT, { detail: { pos, act: 'replace' } })) },
  ],
  Panel: PicturePanel,
});

// A second picture for black-and-white printing: a line drawing or a high-contrast version that
// photocopies well. On screen and in colour prints the colour picture is used.
function PrintVersionRow({ classId, bw, activity, onChange }: { classId: string; bw: string; activity: boolean; onChange: (bw: string) => void }) {
  const url = useImageSrc(classId, bw);
  const [busy, setBusy] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const add = async (f?: File) => {
    if (!f) return;
    setBusy('Uploading…');
    try {
      const src = classId ? (activity ? await uploadActivityPicture(classId, f) : await uploadPicture(classId, f, 'standard')) : await imageToData(f, 1100);
      onChange(src);
      setBusy('');
    } catch {
      setBusy('We couldn’t upload that picture. Try a smaller one. The colour picture is still here.');
    }
  };
  return (
    <div className="el-field pic-bw-row">
      <span className="el-label">Black-and-white print</span>
      {bw ? (
        <span className="pic-bw">
          {url ? <img src={url} alt="" /> : <span className="pic-bw-wait" />}
          <span className="pic-bw-text">Used when you print in black and white.</span>
          <button type="button" className="btn" onClick={() => file.current?.click()}>Change</button>
          <button type="button" className="btn" onClick={() => onChange('')}>Delete</button>
        </span>
      ) : (
        <span className="pic-bw">
          <button type="button" className="btn" onClick={() => file.current?.click()} disabled={busy.endsWith('…')}>Add a black-and-white version</button>
          <span className="pic-bw-text">Optional. Without one, black-and-white prints use this picture in grey.</span>
        </span>
      )}
      {busy && <span className={busy.endsWith('…') ? 'el-hint' : 'error small'} role="status">{busy}</span>}
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => (void add(e.target.files?.[0]), (e.target.value = ''))} />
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

// "Image" from + Add or /: upload pictures, choose them from the resources library, or use a web address.
const segOf = <K extends string>(list: { k: K; label: string }[], cur: K, set: (k: K) => void, aria: string) => (
  <span className="seg small-seg" role="radiogroup" aria-label={aria}>
    {list.map((o) => (
      <button key={o.k || 'none'} type="button" role="radio" aria-checked={cur === o.k} className={cur === o.k ? 'on' : ''} onClick={() => set(o.k)}>
        {o.label}
      </button>
    ))}
  </span>
);
const savedQuality = (): PicQuality => {
  try {
    const q = localStorage.getItem('ll.picQuality');
    return q === 'high' || q === 'small' ? q : 'standard';
  } catch {
    return 'standard';
  }
};

// pick: the window for one card's picture (src/communicative/CardEditor.tsx). The picture goes to
// onPick in place of the task, kept private to the activity, and the card's own options (where the
// picture goes) take the place of size and label.
// find: words to look for first, so the window opens on Wikimedia Commons with them typed in.
// `open`: an ordinary picture of the lesson, kept with its others, for a photo learners simply see.
export type PicturePick = { title: string; find?: string; options: ReactNode; /** A picture of the task itself (not a card's): kept with the class, like any other. */ task?: boolean; open?: boolean; onPick: (src: string, about: { alt: string; credit: string }) => void };
export function PictureDialog({ editor, classId, onClose, pick }: { editor?: Editor; classId: string; onClose: () => void; pick?: PicturePick }) {
  const { user, profile } = useAuth();
  // Learners can add pictures to a document they may edit, but AI is for teachers.
  const canMake = profile?.role === 'teacher' && !isProxyTab();
  const [tab, setTab] = useState<'new' | 'archive' | 'commons' | 'stock' | 'ai'>(pick?.find ? 'commons' : 'archive');
  // Stock pictures show only when a stock library has a key and the teacher's organisation allows it.
  const stockOn = useStockOn(canMake);
  if (tab === 'stock' && !stockOn) setTab('archive');
  const [alt, setAlt] = useState('');
  const [size, setSize] = useState<PicSize>('m');
  const [quality, setQualityState] = useState<PicQuality>(savedQuality);
  const setQuality = (q: PicQuality) => {
    setQualityState(q);
    try {
      localStorage.setItem('ll.picQuality', q);
    } catch {
      /* fine */
    }
  };
  const [mark, setMark] = useState<PicMark>(() => {
    let m: PicMark = '';
    editor?.state.doc.descendants((n) => {
      if (n.type.name === 'picture') m = (n.attrs.mark as PicMark) ?? '';
    });
    return m;
  });
  const [busy, setBusy] = useState('');
  const [over, setOver] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const inActivity = () => (!!pick && !pick.task && !pick.open) || (!!editor && insideCommunicativeActivity(editor));
  const place = (srcs: string[], opts: Parameters<typeof insertPictures>[2]) => {
    if (pick) { if (srcs[0]) pick.onPick(srcs[0], { alt: opts?.alt ?? '', credit: opts?.credits?.[0] ?? opts?.credit ?? '' }); }
    else if (editor) insertPictures(editor, srcs, opts);
  };
  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    if (!pick && editor) { onClose(); addPictureFiles(editor, classId, list, { quality, size, mark, alt, caption: alt }); return; }
    setBusy(list.length > 1 ? `Uploading ${list.length} pictures…` : 'Uploading…');
    try {
      const srcs: string[] = [];
      // In a class the picture is stored with the class. Elsewhere (a document, notes) it sits in the
      // page itself; either way a copy is kept in My files.
      for (const f of list) {
        if (classId) srcs.push(inActivity()?await uploadActivityPicture(classId,f,quality):await uploadPicture(classId,f,quality));
        else {
          srcs.push(await imageToData(f, 1100));
          if (user) void uploadPicture('user:' + user.uid, f, quality).catch(() => {});
        }
      }
      place(srcs, { size, mark, alt, caption: alt });
      onClose();
    } catch {
      setBusy('We couldn’t upload the picture. Try a smaller one, or a lower quality.');
    }
  };
  const fromArchive = async (items: ArchiveItem[]) => {
    if (!user || !items.length) return;
    setBusy(items.length > 1 ? `Adding ${items.length} pictures…` : 'Adding…');
    try {
      const srcs: string[] = [], credits: string[] = [];
      for (const it of items) {
        let src = '';
        if (it.link) src = it.link;
        else if (classId) src = inActivity()?await copyPrivateActivityPicture(classId,it):'media:'+(await mediaIn(user.uid,it,classId));
        else if (it.home) src = await imageToData(await (await fetch(await mediaUrl(it.home.classId, it.home.mediaId))).blob(), 1100);
        if (src) { srcs.push(src); credits.push(it.credit ?? ''); }
      }
      place(srcs, { size, mark, alt, caption: alt, credits });
      onClose();
    } catch {
      setBusy('We couldn’t add that picture.');
    }
  };
  // From Wikimedia Commons or a stock library: kept as an uploaded picture is, with its credit, and a copy in My Files.
  const fromSearch = async (blob: Blob, title: string, credit: string) => {
    let src: string;
    if (classId) src = inActivity() ? await uploadActivityPicture(classId, blob, quality, title, credit) : await uploadPicture(classId, blob, quality, title, '', false, credit);
    else {
      src = await imageToData(blob, 1100);
      if (user) void uploadPicture('user:' + user.uid, blob, quality, title, '', false, credit).catch(() => {});
    }
    place([src], { size, mark, alt: alt || title, caption: alt, credit });
    onClose();
  };
  // A picture made with AI is stored as an uploaded one is, with a copy in My Files; its description is its alt text.
  const useMade = async (blob: Blob, about: string) => {
    const name = about.length > 80 ? about.slice(0, 79) + '…' : about;
    let src: string;
    if (classId) src = inActivity() ? await uploadActivityPicture(classId, blob, quality, name) : await uploadPicture(classId, blob, quality, name);
    else {
      src = await imageToData(blob, 1100);
      if (user) void uploadPicture('user:' + user.uid, blob, quality, name).catch(() => {});
    }
    place([src], { size, mark, alt: about, caption: alt });
    onClose();
  };
  // A picture copied anywhere (a screenshot, a map, a page) can be pasted while this is open.
  const uploadRef = useRef(upload);
  uploadRef.current = upload;
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      void uploadRef.current(files);
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, []);
  // A picture in a message is only the picture: its size, label and caption belong to lessons and documents.
  const look = (
    <>
      <div className="field">
        <span>Size</span>
        {segOf(PIC_SIZES, size, setSize, 'Size')}
      </div>
      <div className="field">
        <span>Label</span>
        {segOf(PIC_MARKS, mark, setMark, 'Label in the corner')}
      </div>
      <label className="field aw-desc">
        <span>Caption</span>
        <input aria-label="Caption" value={alt} placeholder="Shown under the picture" onChange={(e) => setAlt(e.target.value)} />
      </label>
    </>
  );
  const SOURCES = [
    { k: 'archive' as const, label: 'My Files', icon: 'folder', about: 'Pictures you have used before, in your folders. Opens where you were last time.' },
    { k: 'new' as const, label: 'Upload', icon: 'upload', about: 'From your computer or phone. Each picture is kept in My Files too.' },
    ...(canMake ? [{ k: 'ai' as const, label: 'Make a picture with AI', icon: 'ai', about: 'Describe it, then check what we make.' }] : []),
    { k: 'commons' as const, label: 'Wikimedia Commons', icon: 'search', about: 'Free photos and drawings, with a credit line added for you.' },
    ...(stockOn ? [{ k: 'stock' as const, label: 'Stock pictures', icon: 'picture', about: 'Free photos and drawings from stock libraries, with a credit line added for you.' }] : []),
  ];
  return (
    <AddWindow title={pick?.title ?? 'Add pictures'} sources={SOURCES} source={tab} onSource={(k) => { setTab(k); setBusy(''); }} onClose={onClose} options={pick ? pick.options : classId.startsWith('chat:') ? undefined : look} status={busy} onDropFiles={(f) => void upload(Array.from(f).slice(0, pick ? 1 : undefined))} wide={SOURCES.some((s) => s.k === 'archive')}>
      {tab === 'new' ? (
        <>
          <div
            className={'pic-drop' + (over ? ' over' : '')}
            onDragOver={(e) => (e.preventDefault(), setOver(true))}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOver(false);
              upload(e.dataTransfer.files);
            }}
            onClick={() => file.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), file.current?.click())}
            role="button"
            tabIndex={0}
          >
            <UiIcon name="upload" size={26} />
            <strong>{pick ? 'Choose a picture' : 'Choose pictures'}</strong>
            <span className="hint">{pick ? 'or drop it here, or paste one you copied.' : 'or drop them here, or paste one you copied. Choose several and they sit side by side.'}</span>
          </div>
          <div className="field" style={{ gap: 6 }}>
            <span>Quality</span>
            {segOf(
              PIC_QUALITY.map((q) => ({ k: q.k, label: q.label })),
              quality,
              setQuality,
              'Quality',
            )}
            <span className="hint">{PIC_QUALITY.find((q) => q.k === quality)?.about}. Smaller pictures leave more space for the rest of your media.</span>
          </div>
        </>
      ) : tab === 'ai' ? null
        : tab === 'commons' ? <PictureSearch key="commons" source={COMMONS} onPick={fromSearch} find={pick?.find} />
        : tab === 'stock' ? <PictureSearch key="stock" source={STOCK} onPick={fromSearch} find={pick?.find} />
        : <ArchivePicker uid={user?.uid} kind="image" multiple={!pick} onPick={fromArchive} busy={!!busy} onUpload={() => file.current?.click()} />}
      {/* The chooser opens at once from every Upload in this window. */}
      <input ref={file} type="file" accept="image/*" multiple={!pick} hidden onChange={(e) => { if (e.target.files) void upload(e.target.files); e.target.value = ''; }} />
      {/* Kept while the window is open, so a description or a picture being made isn’t lost by looking elsewhere. */}
      {canMake && <div hidden={tab !== 'ai'}><MakePicture onUse={useMade} /></div>}
    </AddWindow>
  );
}

// Choose from My Files: folders, search, one or several at once (see FileBrowser).
export function ArchivePicker({ uid, kind, multiple, onPick, busy, onUpload }: { uid?: string; kind: ArchiveItem['kind'] | 'sound' | 'media'; multiple?: boolean; onPick: (items: ArchiveItem[]) => void; busy?: boolean; onUpload?: () => void }) {
  return <FileBrowser uid={uid} kind={kind} multiple={multiple} onPick={onPick} busy={busy} onUpload={onUpload} addLabel={(n) => (kind === 'image' ? (n > 1 ? `Add ${n} pictures` : 'Add picture') : kind === 'media' && n > 1 ? `Add ${n} files` : 'Add')} />;
}
