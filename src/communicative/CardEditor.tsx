import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Editor, JSONContent } from '@tiptap/react';
import { InstrEditor } from '../editor/InstrEditor';
import { PictureDialog } from '../editor/Picture';
import { preparePicture, useImageSrc } from '../editor/PackNode';
import { useEditorClass } from '../editor/context';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { tell } from '../lib/ask';
import { savePrivateActivityPicture } from './privatePictures';
import { PICTURE_LAYOUTS, type PictureLayout } from './richFields';
import { RichInline } from './richText';
import type { ActivityPicture } from './model';
import './card-editor.css';

// One editor for every card, square and cell of an activity: words with their marks (bold, colour,
// highlight, a definition, IPA, word stress, the pronunciation marks) and, where the field can hold one,
// a picture. Its bar is the instruction bar (InstrEditor), floating above the field while you write.
// A picture is pasted with Ctrl+V straight into the field, chosen in the picture window, or dropped.

export type CardFieldProps = {
  /** 'card' can hold a picture; 'words' holds words and marks only; 'marks' has no definition and no link. */
  tools: 'card' | 'words' | 'marks';
  doc: JSONContent | null; text: string;
  onChange: (doc: JSONContent | null, text: string) => void;
  label: string; placeholder?: string;
  /** What the field is called in messages: “square 6”, “card 2”. */
  name: string;
  picture?: ActivityPicture;
  onPicture?: (picture: ActivityPicture | undefined) => void;
  /** A table cell: a small picture beside the words. */
  compact?: boolean;
  fieldAttrs?: Record<string, string>;
  onKey?: (e: KeyboardEvent, editor: Editor) => boolean;
  onFocus?: () => void;
  className?: string;
  /** Many fields at once (a table): the editor is made only when the field comes near the screen. */
  lazy?: boolean;
  /** Undo in the field takes back its own typing only: words put in from outside are undone by whoever put them there. */
  ownUndo?: boolean;
};

// Until a lazy field comes near the screen it shows its words as they are, in the same place and size.
function useNear(lazy: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(!lazy || typeof IntersectionObserver === 'undefined');
  // Focused before it was made (from the keyboard): the editor takes the focus, with its words chosen.
  const [focusNow, setFocusNow] = useState<false | 'all' | 'end'>(false);
  useEffect(() => {
    if (near || !ref.current) return;
    const watch = new IntersectionObserver(seen => { if (seen.some(x => x.isIntersecting)) setNear(true); }, { rootMargin: '600px 0px' });
    watch.observe(ref.current);
    return () => watch.disconnect();
  }, [near]);
  return { ref, near, focusNow, wake: () => { setFocusNow('end'); setNear(true); }, wakeFocused: () => { setFocusNow(f => f || 'all'); setNear(true); } };
}
// Presses that woke a resting field. Its words are replaced at once, so a check of where the press landed would find them gone.
const woke = new WeakSet<Event>();
export const wokeCardField = (e: Event) => woke.has(e);
function StillWords({ doc, text, label, placeholder, fieldAttrs, classId, boxRef, wake, wakeFocused }: { doc: JSONContent | null; text: string; label: string; placeholder: string; fieldAttrs?: Record<string, string>; classId: string; boxRef: React.RefObject<HTMLDivElement>; wake: () => void; wakeFocused: () => void }) {
  const paragraphs = doc?.content?.length ? doc.content : [{ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] }];
  const empty = !text.trim() && !doc;
  return <div ref={boxRef} className="instr-wrap" onMouseDown={e => { e.preventDefault(); woke.add(e.nativeEvent); wake(); }}><div className="task-instr input cf-words"><div className="tiptap ProseMirror instr-editor cf-still" role="textbox" aria-label={label} {...fieldAttrs} contentEditable suppressContentEditableWarning onFocus={wakeFocused}>
    {paragraphs.map((p, n) => <p key={n} className={empty && n === 0 ? 'is-empty is-editor-empty' : undefined} data-placeholder={empty ? placeholder : undefined}>{p.content?.length ? <RichInline nodes={p.content} classId={classId} /> : <br />}</p>)}
  </div></div></div>;
}

const LAYOUT_FACE: Record<PictureLayout, JSX.Element> = {
  above: <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><rect x=".75" y=".75" width="16.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><rect x="2.5" y="2.5" width="13" height="5" rx="1" fill="currentColor" opacity=".55" /><path d="M3 10h9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>,
  beside: <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><rect x=".75" y=".75" width="16.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><rect x="2.5" y="2.5" width="5.5" height="9" rx="1" fill="currentColor" opacity=".55" /><path d="M10 5h5M10 8.5h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>,
  only: <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><rect x=".75" y=".75" width="16.5" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><rect x="2.5" y="2.5" width="13" height="9" rx="1" fill="currentColor" opacity=".55" /></svg>,
};

/** Where the picture goes, in the picture window and in the picture's own small bar. */
function LayoutChoice({ value, onChange }: { value: PictureLayout; onChange: (v: PictureLayout) => void }) {
  return <div className="field cf-where"><span>Where it goes</span><span className="seg small-seg cf-where-seg" role="radiogroup" aria-label="Where the picture goes">{PICTURE_LAYOUTS.map(o => <button key={o.k} type="button" role="radio" aria-checked={value === o.k} className={value === o.k ? 'on' : ''} onClick={() => onChange(o.k)}>{LAYOUT_FACE[o.k]}{o.label}</button>)}</span></div>;
}

export function CardField({ tools, doc, text, onChange, label, placeholder, name, picture, onPicture, compact = false, fieldAttrs, onKey, onFocus, className = '', lazy = false, ownUndo }: CardFieldProps) {
  const { classId } = useEditorClass();
  const { ref: nearRef, near, wake, wakeFocused, focusNow } = useNear(lazy);
  const [windowOpen, setWindowOpen] = useState(false);
  const [layout, setLayout] = useState<PictureLayout>(picture?.layout ?? 'above');
  const [busy, setBusy] = useState(false);
  const canPicture = tools === 'card' && !!onPicture;
  const src = useImageSrc(classId, picture?.src ?? '');
  const pictureRef = useRef(picture), onPictureRef = useRef(onPicture), textRef = useRef(text);
  pictureRef.current = picture; onPictureRef.current = onPicture; textRef.current = text;
  useEffect(() => { if (picture?.layout) setLayout(picture.layout); }, [picture?.layout]);
  const at = picture?.layout ?? 'above';
  const describe = () => textRef.current.trim() || `Picture for ${name}`;
  // Puts a picture in the card, and offers it back (Undo) for a paste, which happens without a window.
  const put = (next: ActivityPicture | undefined, undo?: string) => {
    const before = pictureRef.current;
    onPictureRef.current?.(next);
    if (undo) showUndo(undo, () => onPictureRef.current?.(before));
  };
  const pastePictures = async (files: File[]) => {
    if (!canPicture || !files[0]) return;
    if (!classId) { void tell('Save the lesson in a class before adding a picture. Your words are still here.'); return; }
    setBusy(true);
    try {
      const saved = await savePrivateActivityPicture(classId, await preparePicture(files[0]));
      put({ src: saved, alt: pictureRef.current?.alt || describe(), fit: 'cover', layout: pictureRef.current?.layout ?? layout }, `Picture pasted into ${name}`);
    } catch {
      void tell('We couldn’t add that picture. Try a smaller one. Your words are still here.');
    } finally { setBusy(false); }
  };
  // The bar floats above the field; near the right edge of the activity it moves left to stay in view.
  const box = useRef<HTMLDivElement>(null);
  const keepBarInView = () => requestAnimationFrame(() => {
    const bar = box.current?.querySelector<HTMLElement>('.instr-bar'), frame = box.current?.closest<HTMLElement>('.ca-editor-node, .pick-node, .ig') ?? document.body;
    if (!bar) return;
    bar.style.left = '';
    const over = bar.getBoundingClientRect().right - Math.min(frame.getBoundingClientRect().right, window.innerWidth - 8);
    if (over > 0) bar.style.left = `${-Math.ceil(over)}px`;
  });
  // Woken by a click or the keyboard: the new editor takes the focus at once. From the keyboard its words are
  // chosen, so typing goes straight in; from a click the caret goes to the end.
  useLayoutEffect(() => {
    if (!near || !focusNow) return;
    const take = () => {
      const field = box.current?.querySelector<HTMLElement>('.ProseMirror[contenteditable=true]'); if (!field) return;
      field.focus();
      const range = document.createRange(); range.selectNodeContents(field);
      if (focusNow === 'end') range.collapse(false);
      const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
    };
    if (focusNow === 'all') take();
    // React's development checks set the editor up twice; if the focus is lost, take it back; never from another field, where somebody may already be typing.
    for (const wait of [0, 60]) setTimeout(() => { const at = document.activeElement; if (!at || at === document.body) take(); }, wait);
  }, [near]); // eslint-disable-line react-hooks/exhaustive-deps
  const words = !near ? <StillWords doc={doc} text={text} label={label} placeholder={placeholder ?? ''} fieldAttrs={fieldAttrs} classId={classId} boxRef={nearRef} wake={wake} wakeFocused={wakeFocused} /> : <InstrEditor tools={tools} ownUndo={ownUndo} bar="above" autoFocus={focusNow} label={label} doc={doc} text={text} placeholder={placeholder ?? ''} className="cf-words"
    onChange={onChange} fieldAttrs={fieldAttrs} onKey={onKey} onFocus={() => { keepBarInView(); onFocus?.(); }}
    onPicture={canPicture ? () => setWindowOpen(true) : undefined} pictureOn={windowOpen}
    onPastePictures={canPicture ? files => void pastePictures(files) : undefined} />;
  return <div ref={box} className={`cf ${compact ? 'cf-compact' : ''} ${picture?.src ? 'cf-has-pic cf-' + at : ''} ${busy ? 'cf-busy' : ''} ${className}`}
    onDragOver={canPicture ? e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); } : undefined}
    onDrop={canPicture ? e => { const files = Array.from(e.dataTransfer.files).filter(f => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); e.stopPropagation(); void pastePictures(files); } } : undefined}>
    {picture?.src && <figure className="cf-pic">
      {src ? <img src={src} alt={picture.alt} style={{ objectFit: picture.fit ?? 'cover', objectPosition: picture.position ?? '50% 50%' }} /> : <span className="cf-pic-wait" />}
      {canPicture && <span className="cf-pic-bar" role="toolbar" aria-label={`Picture in ${name}`}>
        {PICTURE_LAYOUTS.map(o => <button key={o.k} type="button" className={'cf-pb' + (at === o.k ? ' on' : '')} aria-pressed={at === o.k} aria-label={o.label} data-tip={o.label} onMouseDown={e => e.preventDefault()} onClick={() => put({ ...picture, layout: o.k })}>{LAYOUT_FACE[o.k]}</button>)}
        <span className="cf-pb-sep" aria-hidden="true" />
        <button type="button" className="cf-pb cf-pb-text" onMouseDown={e => e.preventDefault()} onClick={() => setWindowOpen(true)}>Replace</button>
        <button type="button" className="cf-pb" aria-label="Delete the picture" data-tip="Delete the picture" onMouseDown={e => e.preventDefault()} onClick={() => put(undefined, `Picture deleted from ${name}`)}><UiIcon name="trash" size={15} /></button>
      </span>}
    </figure>}
    {canPicture && !picture?.src && !compact && <button type="button" className="cf-slot" tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => setWindowOpen(true)}><UiIcon name="picture" size={16} /><b>{busy ? 'Adding your picture…' : 'Add a picture'}</b><small>Drop one here, or paste</small></button>}
    {words}
    {canPicture && !picture?.src && compact && <button type="button" className="cf-addpic" tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => setWindowOpen(true)}><UiIcon name="picture" size={14} />{busy ? 'Adding…' : 'Add a picture'}</button>}
    {windowOpen && <PictureDialog classId={classId} onClose={() => setWindowOpen(false)} pick={{
      title: `${picture?.src ? 'Replace the picture in' : 'Add a picture to'} ${name}`,
      options: <LayoutChoice value={layout} onChange={setLayout} />,
      onPick: (saved, about) => { put({ src: saved, alt: about.alt || picture?.alt || describe(), fit: 'cover', layout }); setWindowOpen(false); },
    }} />}
  </div>;
}
