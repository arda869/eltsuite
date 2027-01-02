import { forwardRef, useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer } from 'react';
import { flushSync } from 'react-dom';
import type { Editor } from '@tiptap/react';
import { colorOf } from '../collab/people';
import { tell } from '../lib/ask';
import { usePictureUrl, keepPicture } from './media';
import { downloadFile, FILE_MAX, fileIcon, keepFile } from './files';
import { fileKindName, sizeText } from '../lib/fileStore';
import { withoutPlace } from '../lib/picturePrepare';
import { UiIcon } from '../components/UiIcon';
import { XmlElement } from 'yjs';
import type { Picked } from '../media/MediaDialog';
import { arrowHead, boxOf, inkPath, inLoop, touches, type Box } from './ink';
import { blankText, useItems, useLook, usePeople, type Item, type PageDoc, type Person, type FileItem, type InkItem, type NoteItem, type PicItem, type ShapeItem } from './pageDoc';
import { NoteBox } from './NoteBox';
import { Laser } from './Laser';
import { showNames } from './cursors';
import { firstLine, onRow, ROW, rowAt } from './rows';
import { inkColour, inkName, type Tool } from './tools';
import type { Me, Page } from './data';
import { isMac } from '../lib/keys';
import { pinch } from '../lib/touch';
import { within } from '../lib/buzz';
import { isProgram, PROGRAM_WHY } from '../lib/programFile';

const sizeKeys = isMac ? 'Command and Shift' : 'Ctrl and Shift';

export const TOP = 128; // the first note goes under the title and the date
export const LEFT = 56;
const WIDTH = 380;
const PHONE = 640; // narrower than this the page is no wider than what is on it
export type CanvasHandle = { /** The cursor at the end of the last note, or in a new one. */ write: () => void; newNote: () => void; addPicture: (file: Blob, alt?: string, credit?: string) => Promise<void>; addFile: (f: File) => Promise<void>; addSound: (p: Picked) => void; removeSelected: () => void; fit: () => void };

const dateLine = (at: number) => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

export const PageCanvas = forwardRef<CanvasHandle, {
  classId: string; page: PageDoc; meta: Page; me: Me; writes: boolean; tool: Tool; zoom: number; setZoom: (z: number) => void; mayTitle: boolean;
  onTitle: (t: string) => void; onEditor: (e: Editor | null) => void; onLink: () => void; onUploading: (d: 1 | -1) => void; onTool: (t: Tool) => void; /** A sound or video dropped on the page, to be added like any other. */ onSound?: (f: File) => void;
}>(function PageCanvas({ classId, page, meta, me, writes, tool, zoom, setZoom, mayTitle, onTitle, onEditor, onLink, onUploading, onTool, onSound }, handle) {
  const items = useItems(page), look = useLook(page), people = usePeople(page);
  const scroller = useRef<HTMLDivElement>(null), sheet = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [sel, setSel] = useState<string[]>([]);
  const [drag, setDrag] = useState<{ ids: string[]; dx: number; dy: number } | null>(null);
  const [widen, setWiden] = useState<{ id: string; w: number; h?: number } | null>(null);
  const [draw, setDraw] = useState<{ p: number[] } | null>(null); // what is being drawn now, or the loop round things
  const heights = useRef(new Map<string, number>());
  const [, grown] = useState(0);
  const [view, setView] = useState({ w: 800, h: 600 });
  const user = useMemo(() => ({ name: me.name || 'Someone', color: colorOf(me.uid), uid: me.uid }), [me.name, me.uid]);
  const box = useCallback((i: Item) => boxOf(i, heights.current.get(i.id)), []);
  const lined = !!look.lines;
  const [headEnd, setHeadEnd] = useState(0);
  const now = useRef({ items, active, sel, zoom, tool, onEditor, lined });
  now.current = { items, active, sel, zoom, tool, onEditor, lined };

  // Things that have gone (deleted by someone else, or undone) are no longer chosen.
  useEffect(() => { setSel((s) => { const n = s.filter((id) => page.get(id)); return n.length === s.length ? s : n; }); }, [items, page]);
  const chosen = useMemo(() => (sel.length ? sel : active ? [active] : []), [sel, active]);
  useEffect(() => {
    const aw = page.provider.awareness, was = (aw.getLocalState()?.cnb ?? {}) as { sel?: string[] };
    if (!same(was.sel ?? [], chosen)) aw.setLocalStateField('cnb', { sel: chosen });
  }, [chosen, page]);
  useEffect(() => { page.provider.awareness.setLocalStateField('user', user); }, [page, user]);

  useEffect(() => (sheet.current ? showNames(page.provider.awareness, sheet.current) : undefined), [page]);

  /** Leaves the note being written in. One with nothing in it goes. */
  const leave = useCallback((next: string | null = null) => {
    const was = now.current.active;
    if (was === next) return;
    const f = was ? page.text(was) : undefined;
    if (was && f && blankText(f)) page.remove([was], true);
    now.current.active = next;
    setActive(next);
    if (!next) { now.current.onEditor(null); (document.activeElement as HTMLElement | null)?.closest('.cnb-note') && (document.activeElement as HTMLElement).blur(); }
  }, [page]);
  useEffect(() => () => leave(null), [leave]);
  const editing = useCallback((id: string, e: Editor) => { leave(id); setSel([]); now.current.onEditor(e); }, [leave]);
  useEffect(() => { if (tool.k !== 'type') leave(null); if (tool.k !== 'type' && tool.k !== 'lasso') setSel([]); }, [tool, leave]);

  const at = (e: { clientX: number; clientY: number }) => { const r = sheet.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / now.current.zoom, y: (e.clientY - r.top) / now.current.zoom }; };
  const makeNote = useCallback((x: number, y: number) => {
    if (!writes) return;
    leave(null);
    const el = scroller.current, room = el ? el.clientWidth / now.current.zoom : 800, w = Math.min(WIDTH, Math.max(220, Math.round(room - 32)));
    // On a phone it goes where the whole of it is on the screen.
    if (el && el.clientWidth < PHONE) { const left = el.scrollLeft / now.current.zoom + 16; x = Math.max(left, Math.min(x, left + room - 32 - w)); }
// At once, so the first letter typed after the click lands in it.
    flushSync(() => {
      const id = page.add({ k: 'note', x: Math.max(8, Math.round(x)), y: Math.max(8, Math.round(y)), w }, { quiet: true });
      setFresh(id); setSel([]);
    });
  }, [leave, page, writes]);

  // ------------------------------------------------------------------ moving and widening
  const dragged = useRef(false); // the click that ends a drag is not a click
  const track = (e: RPointer, move: (dx: number, dy: number) => void, end: (dx: number, dy: number, moved: boolean) => void) => {
    const x0 = e.clientX, y0 = e.clientY, z = now.current.zoom;
    let far = false;
    const d = (ev: PointerEvent) => [(ev.clientX - x0) / z, (ev.clientY - y0) / z] as const;
    const on = (ev: PointerEvent) => { if (!far && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; far = true; move(...d(ev)); };
    const off = (ev: PointerEvent) => { window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); if (far) { dragged.current = true; window.setTimeout(() => { dragged.current = false; }, 0); } end(...d(ev), far && ev.type === 'pointerup'); };
    window.addEventListener('pointermove', on); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
  };
  /** On a ruled page, notes go up and down by whole rows, and take what is moved with them along. */
  const byRows = useCallback((ids: string[], dy: number) => {
    const note = now.current.lined && ids.map((id) => page.get(id)).filter((i): i is NoteItem => i?.k === 'note').sort((a, b) => a.y - b.y)[0];
    return note ? onRow(note.y + dy) - note.y : dy;
  }, [page]);
  const moveBy = useCallback((ids: string[], dx: number, dy: number) => {
    const list = ids.map((id) => page.get(id)).filter((i): i is Item => !!i && page.mayChange(i));
    if (!list.length) return;
    // Never off the top or the left of the page.
    const left = Math.min(...list.map((i) => box(i).x)), top = Math.min(...list.map((i) => box(i).y)), x = Math.max(dx, 4 - left), y = byRows(list.map((i) => i.id), Math.max(dy, 4 - top));
    page.patch(Object.fromEntries(list.map((i) => [i.id, { x: Math.round(i.x + x), y: Math.round(i.y + y) }])));
  }, [box, byRows, page]);
  const startMove = useCallback((e: RPointer, id: string) => {
    if (e.button || !writes) return;
    e.stopPropagation(); e.preventDefault();
    (e.currentTarget as HTMLElement).focus?.({ preventScroll: true });
    const s = now.current.sel, ids = s.includes(id) ? s : e.shiftKey ? [...s, id] : [id];
    leave(null); setSel(ids);
    const mine = ids.filter((x) => { const i = page.get(x); return i && page.mayChange(i); });
    track(e, (dx, dy) => setDrag({ ids: mine, dx, dy: byRows(mine, dy) }), (dx, dy, moved) => { setDrag(null); if (moved) moveBy(mine, dx, dy); });
  }, [byRows, leave, moveBy, page, writes]);
  const startWiden = useCallback((e: RPointer, id: string) => {
    if (e.button) return;
    e.stopPropagation(); e.preventDefault();
    const i = page.get(id);
    if (!i || i.k === 'ink') return;
    // A picture keeps its shape; a shape is pulled either way; a note only gets wider.
    const to = (dx: number, dy: number) => i.k === 'note' ? { id, w: Math.max(120, Math.round(i.w + dx)) }
      : i.k === 'pic' ? (() => { const w = Math.max(48, Math.round(i.w + Math.max(dx, (dy * i.w) / i.h))); return { id, w, h: Math.round((w * i.h) / i.w) }; })()
      : { id, w: Math.round(i.w + dx), h: Math.round(i.h + dy) };
    track(e, (dx, dy) => setWiden(to(dx, dy)), (dx, dy, moved) => { setWiden(null); if (moved) { const { w, h } = to(dx, dy) as { w: number; h?: number }; page.patch({ [id]: h === undefined ? { w } : { w, h } }); } });
  }, [page]);
  const removeItems = useCallback((ids: string[]) => {
    const mine = ids.filter((id) => { const i = page.get(id); return i && page.mayChange(i); });
    if (mine.length < ids.length) void tell('You can remove what you added. Ask your teacher about the rest.');
    if (mine.length) page.remove(mine);
    setSel([]);
  }, [page]);
  const itemKey = useCallback((e: React.KeyboardEvent, id: string) => {
    // Not Alt with an arrow: browsers go back and forward with it.
    const sizing = e.shiftKey && (isMac ? e.metaKey : e.ctrlKey), step = e.shiftKey && !sizing ? 40 : 10, go = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, [number, number]>)[e.key];
    const ids = now.current.sel.includes(id) ? now.current.sel : [id];
    const only = page.get(id);
    if (sizing && go && go[0] && ids.length === 1 && only && (only.k === 'note' || only.k === 'pic') && page.mayChange(only)) {
      e.preventDefault(); e.stopPropagation();
      const w = Math.max(only.k === 'note' ? 120 : 48, only.w + go[0]);
      page.patch({ [id]: only.k === 'pic' ? { w, h: Math.round((w * only.h) / only.w) } : { w } });
    } else if (sizing && go && ids.length === 1 && only?.k === 'shape' && page.mayChange(only)) {
      e.preventDefault(); e.stopPropagation();
      page.patch({ [id]: { w: only.w + go[0], h: only.h + go[1] } });
    } else if (go) {
      e.preventDefault(); e.stopPropagation(); setSel(ids);
      moveBy(ids, go[0], now.current.lined && ids.some((x) => page.get(x)?.k === 'note') ? Math.sign(go[1]) * ROW * (e.shiftKey ? 3 : 1) : go[1]);
    }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); removeItems(ids); sheet.current?.focus({ preventScroll: true }); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); (sheet.current?.querySelector(`[data-note="${id}"] .cnb-text`) as HTMLElement | null)?.focus(); }
  }, [moveBy, page, removeItems]);

  /** Where something new goes: at the top of what is showing, under anything already there, and into view. */
  const nextSpot = useCallback((w: number, h: number) => {
    const s = scroller.current!, z = now.current.zoom, x = Math.round(Math.max(LEFT, s.scrollLeft / z + LEFT));
    let y = Math.round(Math.max(TOP, s.scrollTop / z + 96));
    for (let under: Box | undefined, n = 0; n < 500; n++) {
      under = page.all().filter((i) => i.k !== 'ink').map(box).find((b) => b.x < x + w && b.x + b.w > x && b.y < y + h && b.y + b.h > y - 8);
      if (!under) break;
      y = Math.round(under.y + under.h + 16);
    }
    window.setTimeout(() => { if ((y + h) * z > s.scrollTop + s.clientHeight) s.scrollTo({ top: (y + h + 24) * z - s.clientHeight, behavior: 'smooth' }); }, 60);
    return { x, y };
  }, [box, page]);
  // ------------------------------------------------------------------ pictures
  const addPicture = useCallback(async (file: Blob, alt = '', credit = '', to?: { x: number; y: number }) => {
    if (!writes) return;
    onUploading(1);
    try {
      const pic = await keepPicture(classId, me.uid, page.pid, file);
      const w = Math.min(420, pic.w), spot = to ?? nextSpot(w, (w * pic.h) / pic.w);
      const id = page.add({ k: 'pic', x: Math.round(spot.x), y: Math.round(spot.y), w, h: Math.round((w * pic.h) / pic.w), src: pic.src, alt, credit });
      onTool({ k: 'type' }); setSel([id]);
      await pic.saved;
    } catch (e) {
      console.error('notebook picture', e);
      void tell('We couldn’t add that picture. Check your connection and try again.');
    } finally { onUploading(-1); }
  }, [classId, me.uid, nextSpot, onTool, onUploading, page, writes]);
  // ------------------------------------------------------------------ sound, video and files (teachers)
  const addFile = useCallback(async (f: File, to?: { x: number; y: number }) => {
    if (!writes || !me.teacher) return;
    if (f.size > FILE_MAX) return void tell(`“${f.name}” is ${sizeText(f.size)}. Files in a notebook can be up to ${sizeText(FILE_MAX)}. Put it in My Files and share it with your class instead.`);
    if (await isProgram(f)) return void tell(`We can’t add “${f.name}”: ${PROGRAM_WHY}`);
    const spot = to ?? nextSpot(320, 56);
    onUploading(1);
    try {
      const kept = await keepFile(classId, me.uid, page.pid, await withoutPlace(f));
      onTool({ k: 'type' }); setSel([page.add({ k: 'file', ...kept, x: Math.round(spot.x), y: Math.round(spot.y), w: 320, h: 56 })]);
    } catch (e) { console.error('notebook file', e); void tell(`We couldn’t add “${f.name}”. Check your connection and your storage, then try again.`); }
    finally { onUploading(-1); }
  }, [classId, me, nextSpot, onTool, onUploading, page, writes]);
  /** A sound or video stands in a note of its own, played by the same player as in a lesson. */
  const addSound = useCallback((p: Picked) => {
    const spot = nextSpot(p.kind === 'video' ? 480 : WIDTH, p.kind === 'video' ? 320 : 120), y = now.current.lined ? onRow(spot.y, true) : spot.y;
    const id = page.add({ k: 'note', x: spot.x, y, w: p.kind === 'video' ? 480 : WIDTH }, { fill: (f) => {
      const m = new XmlElement('media');
      for (const [k, v] of Object.entries({ media: p.mediaId, archiveId: p.archiveId, kind: p.kind, title: p.title, scriptMode: 'none', plays: 0 })) m.setAttribute(k, v as string);
      f.insert(0, [m, new XmlElement('paragraph')]);
    } });
    onTool({ k: 'type' }); setSel([id]);
  }, [nextSpot, onTool, page]);
  const pictureBy = useCallback((files: File[], id: string) => {
    const i = page.get(id);
    files.forEach((f, n) => void addPicture(f, '', '', i ? { x: i.x + n * 24, y: i.y + box(i).h + 16 + n * 24 } : undefined));
  }, [addPicture, box, page]);

  // ------------------------------------------------------------------ the page itself
  const extent = items.reduce((m, i) => { const b = box(i); return { w: Math.max(m.w, b.x + b.w), h: Math.max(m.h, b.y + b.h) }; }, { w: 0, h: 0 });
  const w = Math.max(view.w / zoom, extent.w + (view.w < PHONE ? 16 : 160)), h = Math.max(view.h / zoom, extent.h + 360);
  const onHeight = useCallback((id: string, n: number) => { if (heights.current.get(id) !== n) { heights.current.set(id, n); grown((x) => x + 1); } }, []);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const f = () => setView({ w: el.clientWidth, h: el.clientHeight });
    f();
    const o = new ResizeObserver(f);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  // On a small screen the page opens as wide as what is on it.
  const widest = useRef(0);
  widest.current = extent.w;
  const fit = useCallback((least = 0.3) => { const el = scroller.current; if (el) setZoom(Math.max(least, Math.min(1, el.clientWidth / Math.max(320, widest.current + 24)))); }, [setZoom]);
  // A page chosen while its list is showing has no size yet: it is fitted when it is seen.
  const seen = view.w > 0;
  useEffect(() => { if (seen) page.provider.whenSynced(() => { if ((scroller.current?.clientWidth || 999) < PHONE) window.setTimeout(() => fit(0.6), 60); }); }, [page, fit, seen]);

  const newNote = useCallback(() => {
    const low = page.all().filter((i) => i.k !== 'ink').reduce((m, i) => { const b = box(i); return Math.max(m, b.y + b.h); }, 0);
    const y = low ? low + 20 : TOP;
    makeNote(LEFT, now.current.lined ? onRow(y, true) : y);
  }, [box, makeNote, page]);
  const write = useCallback(() => {
    const last = page.all().filter((i): i is NoteItem => i.k === 'note').map((i) => ({ i, end: box(i).y + box(i).h })).sort((a, b) => b.end - a.end)[0];
    const e = last && (sheet.current?.querySelector(`[data-note="${last.i.id}"] .cnb-text`) as unknown as { editor?: Editor } | null)?.editor;
    if (!e) return newNote();
    e.commands.setTextSelection(e.state.doc.content.size); e.view.focus(); // at once: the keyboard only opens for a press
    requestAnimationFrame(() => { if (!e.isDestroyed) e.commands.scrollIntoView(); });
  }, [box, newNote, page]);
  useImperativeHandle(handle, () => ({ write, newNote, addPicture, addFile, addSound, removeSelected: () => removeItems(now.current.sel), fit: () => fit() }), [write, newNote, addPicture, addFile, addSound, removeItems, fit]);

  // Zoom with Ctrl and the wheel, or two fingers, towards the pointer.
  const zoomAt = useCallback((z: number, cx: number, cy: number) => {
    const el = scroller.current!, r = el.getBoundingClientRect(), old = now.current.zoom, next = within(old, z, 0.3, 3);
    const px = (el.scrollLeft + cx - r.left) / old, py = (el.scrollTop + cy - r.top) / old;
    now.current.zoom = next; setZoom(next);
    requestAnimationFrame(() => { el.scrollLeft = px * next - (cx - r.left); el.scrollTop = py * next - (cy - r.top); });
  }, [setZoom]);
  useEffect(() => {
    const el = scroller.current!;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); zoomAt(now.current.zoom * Math.exp(-e.deltaY / 300), e.clientX, e.clientY); };
    el.addEventListener('wheel', wheel, { passive: false });
    // While drawing, the drawing layer has its own two fingers.
    const apart = pinch(el, { may: () => ['type', 'laser'].includes(now.current.tool.k), move: (p) => { el.scrollLeft -= p.dx; el.scrollTop -= p.dy; if (Math.abs(p.scale - 1) > .002) zoomAt(now.current.zoom * p.scale, p.x, p.y); } });
    return () => { el.removeEventListener('wheel', wheel); apart(); };
  }, [zoomAt]);

  // ------------------------------------------------------------------ drawing
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const penSeen = useRef(false);
  const sent = useRef(0);
  const live = (ink: Person['ink'], force = false) => {
    if (!force && Date.now() - sent.current < 160) return;
    sent.current = Date.now();
    page.provider.awareness.setLocalStateField('cnb', { ...(page.provider.awareness.getLocalState()?.cnb as object), ink });
  };
  const layerDown = (e: RPointer) => {
    const t = now.current.tool;
    if (e.pointerType === 'pen') penSeen.current = true;
    if (e.pointerType === 'touch') {
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // Two fingers, or one while there is a pen, move the page.
      if (fingers.current.size > 1 || penSeen.current) { setDraw(null); live(null, true); return pan(); }
    }
    if (e.button) return;
    e.preventDefault();
    const start = at(e), reach = (e.pointerType === 'touch' ? 14 : 7) / now.current.zoom;
    if (t.k === 'lasso') {
      const s = now.current.sel, b = around(s);
      if (b && start.x > b.x - 8 && start.x < b.x + b.w + 8 && start.y > b.y - 8 && start.y < b.y + b.h + 8) return startMove(e, s[0]);
    }
    const hits = new Set<string>();
    const rub = (p: { x: number; y: number }) => { const ids = now.current.items.filter((i) => (i.k === 'ink' || i.k === 'shape') && !hits.has(i.id) && page.mayChange(i) && touches(i, p.x, p.y, reach)).map((i) => i.id); ids.forEach((i) => hits.add(i)); if (ids.length) page.doc.transact(() => ids.forEach((i) => page.items.delete(i)), 'notebook'); };
    if (t.k === 'eraser') { page.undo.stopCapturing(); rub(start); }
    let p = [round(start.x), round(start.y), press(e)];
    setDraw({ p });
    const id = e.pointerId;
    const stop = () => { window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); setDraw(null); };
    const on = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      if (ev.pointerType === 'touch' && fingers.current.size > 1) return stop();
      for (const c of ev.getCoalescedEvents?.() ?? [ev]) {
        const q = at(c);
        if (t.k === 'eraser') { rub(q); p = [q.x, q.y, 50]; continue; }
        if (t.k === 'shape') { p = [...p.slice(0, 3), ...squareUp(t.f, p[0], p[1], q.x, q.y, ev.shiftKey), 50]; continue; }
        if (Math.hypot(q.x - p[p.length - 3], q.y - p[p.length - 2]) < 1.2) continue;
        p = [...p, round(q.x), round(q.y), press(c)];
      }
      setDraw({ p });
      if (t.k === 'pen' || t.k === 'marker') live({ p: thin(p, 120), c: t.c, s: t.s, m: t.k === 'marker' });
    };
    const off = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      stop();
      if (t.k === 'pen' || t.k === 'marker') {
        live(null, true);
        if (ev.type === 'pointercancel') return;
        const [x, y] = p, rel = p.map((n, i) => (i % 3 === 0 ? round(n - x) : i % 3 === 1 ? round(n - y) : n));
        page.undo.stopCapturing();
        page.add({ k: 'ink', x, y, p: rel, c: t.c, s: t.s, m: t.k === 'marker' || undefined });
      } else if (t.k === 'shape' && p.length > 3) {
        const [x, y, , x2, y2] = p;
        if (Math.hypot(x2 - x, y2 - y) < 6) return;
        page.undo.stopCapturing();
        setSel([page.add({ k: 'shape', f: t.f, x: round(x), y: round(y), w: round(x2 - x), h: round(y2 - y), c: t.c, s: t.s })]);
      } else if (t.k === 'lasso') {
        const loop = chunk(p);
        if (loop.length < 4) { const hit = [...now.current.items].reverse().find((i) => hitAt(i, p[0], p[1], reach)); setSel(hit ? [hit.id] : []); }
        else setSel(now.current.items.filter((i) => inLoop(box(i), loop)).map((i) => i.id));
      }
    };
    window.addEventListener('pointermove', on); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
  };
  // Two fingers on a drawing layer, where the browser doesn't scroll by itself.
  const panning = useRef(false);
  const pan = () => {
    if (panning.current) return;
    panning.current = true;
    const el = scroller.current!, mid = () => { const f = [...fingers.current.values()]; return { x: f.reduce((s, p) => s + p.x, 0) / f.length, y: f.reduce((s, p) => s + p.y, 0) / f.length, d: f.length > 1 ? Math.hypot(f[0].x - f[1].x, f[0].y - f[1].y) : 0 }; };
    let was = mid();
    const on = (ev: PointerEvent) => {
      if (!fingers.current.has(ev.pointerId)) return;
      fingers.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const m = mid();
      el.scrollLeft -= m.x - was.x; el.scrollTop -= m.y - was.y;
      if (was.d && m.d && Math.abs(m.d - was.d) > 1) zoomAt((now.current.zoom * m.d) / was.d, m.x, m.y);
      was = m;
    };
    const off = (ev: PointerEvent) => { fingers.current.delete(ev.pointerId); if (fingers.current.size) { was = mid(); return; } panning.current = false; window.removeEventListener('pointermove', on); window.removeEventListener('pointerup', off); window.removeEventListener('pointercancel', off); };
    window.addEventListener('pointermove', on); window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
  };
  useEffect(() => { const up = (e: PointerEvent) => { if (!panning.current) fingers.current.delete(e.pointerId); }; window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up); return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); }; }, []);

  // ------------------------------------------------------------------ clicks on the page while writing
  const hitAt = (i: Item, x: number, y: number, reach: number) => { if (i.k === 'ink' || i.k === 'shape') return touches(i, x, y, reach); const b = box(i); return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; };
  const around = (ids: string[]): Box | null => {
    const b = ids.map((id) => page.get(id)).filter((i): i is Item => !!i).map(box);
    if (!b.length) return null;
    const x = Math.min(...b.map((k) => k.x)), y = Math.min(...b.map((k) => k.y));
    return { x, y, w: Math.max(...b.map((k) => k.x + k.w)) - x, h: Math.max(...b.map((k) => k.y + k.h)) - y };
  };
  const pageDown = (e: RPointer) => {
    if (e.button || (e.target as Element).closest('.cnb-note, .cnb-head, .cnb-chosen, .cnb-layer')) return;
    const start = at(e), hit = [...now.current.items].reverse().find((i) => i.k === 'shape' && touches(i, start.x, start.y, 5 / zoom));
    if (hit) return startMove(e, hit.id);
    if (e.pointerType !== 'mouse') return;
    // Dragging over an empty place chooses what is in it.
    track(e, (dx, dy) => { window.getSelection()?.removeAllRanges(); setDraw({ p: [start.x, start.y, 50, start.x + dx, start.y + dy, 50] }); }, (dx, dy, moved) => {
      setDraw(null);
      if (!moved) return;
      const r = { x: Math.min(start.x, start.x + dx), y: Math.min(start.y, start.y + dy), w: Math.abs(dx), h: Math.abs(dy) };
      leave(null);
      setSel(now.current.items.filter((i) => { const b = box(i); return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y; }).map((i) => i.id));
    });
  };
  const pageClick = (e: React.MouseEvent) => {
    if (dragged.current || (e.target as Element).closest('.cnb-note, .cnb-head, .cnb-chosen, .cnb-pic, .cnb-layer')) return;
    const p = at(e);
    if (now.current.items.some((i) => i.k === 'shape' && touches(i, p.x, p.y, 5 / zoom))) return;
    if (now.current.sel.length || (now.current.active && !writes)) { setSel([]); leave(null); return; }
    if (!writes) return leave(null);
    makeNote(p.x - 12, now.current.lined ? rowAt(p.y) : p.y - 22);
  };
  const pageKey = (e: React.KeyboardEvent) => {
    if (e.target !== sheet.current) return;
    if (e.key === 'Enter') { e.preventDefault(); newNote(); }
    else if (now.current.sel.length) itemKey(e, now.current.sel[0]);
    // Typing with no note open starts one, and the letter goes into it.
    else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey && writes && tool.k === 'type') newNote();
  };
  // Escape: out of a note, then nothing chosen.
  const escape = (e: React.KeyboardEvent) => {
    // The text itself always marks Escape as dealt with. An open list or window of its own stops it before it gets here.
    if (e.key !== 'Escape' || (e.defaultPrevented && !(e.target as Element).closest('.cnb-text'))) return;
    if (now.current.active) { const id = now.current.active; e.stopPropagation(); leave(null); if (page.get(id)) setSel([id]); sheet.current?.focus({ preventScroll: true }); }
    else if (now.current.sel.length) { e.stopPropagation(); setSel([]); }
  };
  useEffect(() => {
    if (!writes) return;
    const paste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || (e.target as Element | null)?.closest?.('input, textarea, [contenteditable=true]') || document.querySelector('[role=dialog]')) return;
      if (!sheet.current?.offsetParent) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      const words = e.clipboardData?.getData('text/plain').trim();
      if (files.length) { e.preventDefault(); files.forEach((f) => void addPicture(f)); }
      else if (words && document.activeElement === sheet.current) { e.preventDefault(); newNote(); window.setTimeout(() => { const ed = now.current.active; if (ed) (sheet.current?.querySelector(`[data-note="${ed}"] .cnb-text`) as unknown as { editor?: Editor } | null)?.editor?.commands.insertContent(words.split(/\n+/).map((t) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] }))); }, 60); }
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, [addPicture, newNote, writes]);

  const off = (id: string) => (drag?.ids.includes(id) ? drag : { dx: 0, dy: 0 });
  const others = useMemo(() => { const m = new Map<string, Person[]>(); for (const p of people) for (const id of p.sel ?? []) { const l = m.get(id) ?? []; if (!l.some((x) => x.uid === p.uid)) m.set(id, [...l, p]); } return m; }, [people]);
  const NONE = useRef<Person[]>([]).current;
  const chosenBox = sel.length ? around(sel) : null;
  const one = sel.length === 1 ? page.get(sel[0]) : undefined;
  const mine = sel.length > 0 && writes && sel.some((id) => { const i = page.get(id); return i && page.mayChange(i); });
  const layer = tool.k !== 'type' && tool.k !== 'laser' && writes;
  // The Tab key and a screen reader go down the page as it is seen. The order waits while something is being
  // written in or moved, so the focus is never taken away.
  const order = useRef<string[]>([]), hint = useId();
  const boxes = items.filter((i): i is PicItem | NoteItem | FileItem => i.k === 'pic' || i.k === 'note' || i.k === 'file');
  if (!active && !sel.length && !drag) order.current = [...boxes].sort((a, b) => (Math.abs(a.y - b.y) > 24 ? a.y - b.y : a.x - b.x)).map((i) => i.id);
  const rank = (id: string) => { const n = order.current.indexOf(id); return n < 0 ? 1e6 : n; };
  const inOrder = [...boxes].sort((a, b) => rank(a.id) - rank(b.id)), drawn = items.filter((i): i is InkItem | ShapeItem => i.k === 'ink' || i.k === 'shape');
  return (
    <div className="cnb-view">
    <div ref={scroller} className={'cnb-scroll' + (tool.k === 'laser' ? ' is-pointing' : '') + (look.colour ? ' has-colour' : '')} style={{ ['--cnb-page' as string]: look.colour || undefined }} onKeyDown={escape}
      onDragOver={(e) => { if (writes && e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDrop={(e) => {
        const all = [...e.dataTransfer.files];
        if (!all.length || !writes) return;
        e.preventDefault();
        const p = at(e), files = all.filter((f) => f.type.startsWith('image/')), rest = all.filter((f) => !files.includes(f)), sound = rest.find((f) => /^(audio|video)\//.test(f.type));
        files.forEach((f, n) => void addPicture(f, '', '', { x: p.x + n * 24, y: p.y + n * 24 }));
        if (rest.length && !me.teacher) return void tell('You can add pictures to the notebook. Ask your teacher to add other files.');
        rest.filter((f) => f !== sound).forEach((f, n) => void addFile(f, { x: p.x, y: p.y + n * 72 }));
        if (sound) onSound?.(sound);
      }}>
      <div className="cnb-room" style={{ width: w * zoom, height: h * zoom }}>
        <div ref={sheet} className={'cnb-sheet' + (look.lines ? ` is-lined is-${look.lines}` : '')} style={{ width: w, height: h, transform: `scale(${zoom})` }} tabIndex={0} role="group"
          aria-label={`${meta.title || 'Untitled page'}.${writes ? ' Press Enter to write a note.' : ''}`} onPointerDown={pageDown} onClick={pageClick} onKeyDown={pageKey}>
          {lined && <div className="cnb-rules" style={{ top: firstLine(headEnd) }} />}
          <PageHead onEnd={setHeadEnd} meta={meta} may={mayTitle && writes} onTitle={onTitle} onDone={() => { if (!page.all().length) newNote(); }} />
          {inOrder.map((i) => (i.k === 'pic' ? <PicBox key={i.id} classId={classId} item={i} off={off(i.id)} size={widen?.id === i.id ? widen : i} chosen={sel.includes(i.id)} who={others.get(i.id)?.[0]} onDown={(e) => startMove(e, i.id)} hint={writes ? hint : undefined} onKey={(e) => itemKey(e, i.id)} />
            : i.k === 'file' ? <FileBox key={i.id} classId={classId} item={i} off={off(i.id)} chosen={sel.includes(i.id)} who={others.get(i.id)?.[0]} onDown={(e) => startMove(e, i.id)} hint={writes ? hint : undefined} onKey={(e) => itemKey(e, i.id)} />
            : <NoteBox key={i.id} page={page} item={i} user={user} writes={writes} mayMove={writes && page.mayChange(i)} active={active === i.id} selected={sel.includes(i.id)} others={others.get(i.id) ?? NONE}
            dx={off(i.id).dx} dy={off(i.id).dy} w={widen?.id === i.id ? widen.w : i.w} fresh={fresh === i.id} space={classId} teacher={me.teacher} lined={lined} onEditor={editing} onHeight={onHeight} onMove={startMove} onWiden={startWiden} hint={hint} onKey={itemKey} onLink={onLink} onPictures={pictureBy} />))}
          <span id={hint} hidden>Press the arrow keys to move the item, with Shift for bigger steps. Press {sizeKeys} with the left or right arrow to change the width. Press Delete to remove the item.</span>
          {drawn.length > 0 && <Drawings list={drawn} box={box} off={off} writes={writes} onChoose={setSel} onKey={itemKey} />}
          {/* The highlighter's strokes are apart, so the words under them stay as dark as they were. */}
          <svg className="cnb-ink is-marks" width={w} height={h} aria-hidden="true">
            {items.map((i) => (i.k === 'ink' && i.m ? <g key={i.id} data-ink={i.id} transform={`translate(${off(i.id).dx + i.x} ${off(i.id).dy + i.y})`}><Stroke p={i.p} c={i.c} s={i.s} m /></g> : null))}
            {people.map((p) => p.ink?.m && <g key={p.id}><Stroke {...p.ink} /></g>)}
            {draw && tool.k === 'marker' && <Stroke p={draw.p} c={tool.c} s={tool.s} m />}
          </svg>
          <svg className="cnb-ink" width={w} height={h} aria-hidden="true">
            {items.map((i) => {
              if ((i.k !== 'ink' && i.k !== 'shape') || (i.k === 'ink' && i.m)) return null;
              const o = off(i.id), s = widen?.id === i.id && i.k === 'shape' ? { ...i, w: widen.w, h: widen.h! } : i;
              return <g key={i.id} data-ink={i.id} transform={`translate(${o.dx + (i.k === 'ink' ? i.x : 0)} ${o.dy + (i.k === 'ink' ? i.y : 0)})`}>{s.k === 'ink' ? <Stroke p={s.p} c={s.c} s={s.s} m={s.m} /> : <Shape s={s} />}</g>;
            })}
            {people.map((p) => p.ink && !p.ink.m && <g key={p.id}><Stroke {...p.ink} /></g>)}
            {draw && tool.k === 'pen' && <Stroke p={draw.p} c={tool.c} s={tool.s} />}
            {draw && tool.k === 'shape' && draw.p.length > 3 && <Shape s={{ k: 'shape', id: '', by: '', t: 0, f: tool.f, x: draw.p[0], y: draw.p[1], w: draw.p[3] - draw.p[0], h: draw.p[4] - draw.p[1], c: tool.c, s: tool.s }} />}
            {draw && tool.k === 'lasso' && <polyline className="cnb-loop" points={chunk(draw.p).map((q) => q.join()).join(' ')} />}
            {draw && tool.k === 'type' && <rect className="cnb-loop" x={Math.min(draw.p[0], draw.p[3])} y={Math.min(draw.p[1], draw.p[4])} width={Math.abs(draw.p[3] - draw.p[0])} height={Math.abs(draw.p[4] - draw.p[1])} />}
            {draw && tool.k === 'eraser' && <circle className="cnb-rubber" cx={draw.p[0]} cy={draw.p[1]} r={8 / zoom} />}
          </svg>
          {tool.k === 'laser' && <div className="cnb-layer is-laser" />}
          {layer && <div className={`cnb-layer is-${tool.k}`} onPointerDown={layerDown} />}
          {chosenBox && !(one?.k === 'note') && (
            <div className="cnb-chosen" style={{ left: chosenBox.x - 6, top: chosenBox.y - 6, width: (widen?.id === one?.id && widen?.h !== undefined ? Math.abs(widen.w) : chosenBox.w) + 12, height: (widen?.id === one?.id && widen?.h !== undefined ? Math.abs(widen.h) : chosenBox.h) + 12, transform: drag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined }}
              onPointerDown={(e) => sel.length && startMove(e, sel[0])}>
              {mine && one && (one.k === 'pic' || (one.k === 'shape' && one.w > 0 && one.h > 0)) && <span className="cnb-corner" onPointerDown={(e) => startWiden(e, one.id)} aria-hidden="true" />}
            </div>
          )}
        </div>
      </div>
    </div>
    {!page.old && <Laser classId={classId} pid={page.pid} me={me} on={tool.k === 'laser'} scroller={scroller} sheet={sheet} zoom={zoom} onDone={() => onTool({ k: 'type' })} />}
    </div>
  );
});

const round = (n: number) => Math.round(n * 10) / 10;
const press = (e: { pointerType: string; pressure: number }) => (e.pointerType === 'pen' && e.pressure ? Math.round(e.pressure * 100) : 50);
const chunk = (p: number[]) => { const out: number[][] = []; for (let i = 0; i + 1 < p.length; i += 3) out.push([p[i], p[i + 1]]); return out; };
const thin = (p: number[], most: number) => { const n = p.length / 3, step = Math.ceil(n / most); if (step < 2) return p; const out: number[] = []; for (let i = 0; i < n; i += step) out.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); return [...out, ...p.slice(-3)]; };
/** Shift: a square, a circle, or a line that is level, upright or halfway. */
function squareUp(f: ShapeItem['f'], x: number, y: number, x2: number, y2: number, on: boolean): [number, number] {
  if (!on) return [x2, y2];
  const dx = x2 - x, dy = y2 - y;
  if (f === 'rect' || f === 'ellipse') { const s = Math.max(Math.abs(dx), Math.abs(dy)); return [x + Math.sign(dx || 1) * s, y + Math.sign(dy || 1) * s]; }
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), l = Math.hypot(dx, dy);
  return [x + l * Math.cos(a), y + l * Math.sin(a)];
}

function Stroke({ p, c, s, m }: { p: number[]; c: string; s: number; m?: boolean }) {
  const d = useMemo(() => inkPath(p, s, m), [p, s, m]);
  return <path d={d} fill={inkColour(c)} />;
}
function Shape({ s }: { s: ShapeItem }) {
  const look = { stroke: inkColour(s.c), strokeWidth: s.s, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }, b = boxOf(s);
  if (s.f === 'rect') return <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={4} {...look} />;
  if (s.f === 'ellipse') return <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} {...look} />;
  return <path d={`M${s.x} ${s.y}L${s.x + s.w} ${s.y + s.h}${s.f === 'arrow' ? arrowHead(s) : ''}`} {...look} />;
}
function PicBox({ classId, item, off, size, chosen, who, hint, onDown, onKey }: { hint?: string; classId: string; item: PicItem; off: { dx: number; dy: number }; size: { w: number; h?: number }; chosen: boolean; who?: Person; onDown: (e: RPointer) => void; onKey: (e: React.KeyboardEvent) => void }) {
  const url = usePictureUrl(classId, item.src);
  return (
    <div className={'cnb-pic' + (chosen ? ' is-selected' : '') + (who ? ' is-others' : '')} style={{ left: item.x, top: item.y, width: size.w, height: size.h, transform: off.dx || off.dy ? `translate(${off.dx}px, ${off.dy}px)` : undefined, ['--who' as string]: who?.color }}
      tabIndex={0} role="img" aria-label={item.alt ? `Picture: ${item.alt}` : 'Picture'} aria-describedby={hint} onPointerDown={onDown} onKeyDown={onKey}>
      {who && <span className="cnb-who">{who.name.split(' ')[0]}</span>}
      {url ? <img src={url} alt="" draggable={false} /> : <span className="cnb-pic-wait">{url === null ? 'We couldn’t load this picture.' : ''}</span>}
      {item.credit && <span className="cnb-credit">{item.credit}</span>}
    </div>
  );
}

/** The drawings by keyboard: one stop for the Tab key, however many strokes there are, and Page Up and Page Down from one to the next. */
function Drawings({ list, box, off, writes, onChoose, onKey }: { list: (InkItem | ShapeItem)[]; box: (i: Item) => Box; off: (id: string) => { dx: number; dy: number }; writes: boolean; onChoose: React.Dispatch<React.SetStateAction<string[]>>; onKey: (e: React.KeyboardEvent, id: string) => void }) {
  const [at, setAt] = useState(''), [here, setHere] = useState(false), last = useRef(0), hint = useId();
  const down = [...list].sort((a, b) => { const p = box(a), q = box(b); return Math.abs(p.y - q.y) > 24 ? p.y - q.y : p.x - q.x; });
  let n = down.findIndex((i) => i.id === at);
  if (n < 0) n = Math.min(last.current, down.length - 1); // the one that was here has gone
  last.current = n;
  const now = down[n], b = box(now), o = off(now.id), said = `${now.k === 'shape' ? { line: 'Line', arrow: 'Arrow', rect: 'Rectangle', ellipse: 'Ellipse' }[now.f] : now.m ? 'Highlighter' : 'Pen stroke'}, ${inkName(now.c)}. Drawing ${n + 1} of ${down.length}`;
  useEffect(() => { if (here) onChoose([now.id]); }, [here, now.id, onChoose]);
  const key = (e: React.KeyboardEvent) => {
    const to = e.key === 'PageDown' ? n + 1 : e.key === 'PageUp' ? n - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? down.length - 1 : null;
    if (to !== null) { e.preventDefault(); e.stopPropagation(); setAt(down[Math.max(0, Math.min(down.length - 1, to))].id); }
    else if (writes && e.key !== 'Enter') { setAt(now.id); onKey(e, now.id); }
  };
  return <>
    <div className="cnb-drawn" tabIndex={0} role="group" aria-roledescription="drawing" aria-label={said} aria-describedby={hint} style={{ left: b.x + o.dx, top: b.y + o.dy, width: b.w, height: b.h }}
      onFocus={() => { setAt(now.id); setHere(true); }} onBlur={() => { setHere(false); onChoose((s) => (s.length === 1 && s[0] === now.id ? [] : s)); }} onKeyDown={key} />
    <span id={hint} hidden>Press Page Up and Page Down to see the other drawings.{writes ? ' Press the arrow keys to move a drawing, with Shift for bigger steps. Press ' + sizeKeys + ' with an arrow key to make a shape bigger or smaller. Press Delete to remove the drawing.' : ''}</span>
    <span className="sr-only" role="status">{here ? said : ''}</span>
  </>;
}

function FileBox({ classId, item, off, chosen, who, hint, onDown, onKey }: { classId: string; item: FileItem; off: { dx: number; dy: number }; chosen: boolean; who?: Person; hint?: string; onDown: (e: RPointer) => void; onKey: (e: React.KeyboardEvent) => void }) {
  const [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    try { await downloadFile(classId, item); } catch (e) { console.error('notebook file', e); void tell('We couldn’t download that file. Check your connection and try again.'); } finally { setBusy(false); }
  };
  return (
    <div className={'cnb-pic cnb-file' + (chosen ? ' is-selected' : '') + (who ? ' is-others' : '')} style={{ left: item.x, top: item.y, width: item.w, height: item.h, transform: off.dx || off.dy ? `translate(${off.dx}px, ${off.dy}px)` : undefined, ['--who' as string]: who?.color }}
      tabIndex={0} role="group" aria-label={`File: ${item.name}`} aria-describedby={hint} onPointerDown={onDown} onKeyDown={(e) => { if (e.target === e.currentTarget) onKey(e); }}>
      {who && <span className="cnb-who">{who.name.split(' ')[0]}</span>}
      <UiIcon name={fileIcon(item.name)} size={24} />
      <span className="cnb-file-name"><b>{item.name}</b><small>{fileKindName(item.name)} · {sizeText(item.bytes)}</small></span>
      <button type="button" className="icon-btn" aria-label={`Download ${item.name}`} data-tip="Download" disabled={busy} onPointerDown={(e) => e.stopPropagation()} onClick={() => void get()}><UiIcon name="download" size={18} /></button>
    </div>
  );
}

function PageHead({ meta, may, onTitle, onDone, onEnd }: { onEnd: (y: number) => void; meta: Page; may: boolean; onTitle: (t: string) => void; onDone: () => void }) {
  const [text, setText] = useState(meta.title);
  const mine = useRef(false), timer = useRef(0), save = useRef(onTitle), ref = useRef<HTMLTextAreaElement>(null);
  save.current = onTitle;
  useEffect(() => { if (!mine.current) setText(meta.title); }, [meta.title]);
  const send = (t: string) => { window.clearTimeout(timer.current); timer.current = 0; save.current(t.trim()); };
  const last = useRef(text);
  last.current = text;
  useEffect(() => () => { if (timer.current) send(last.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { const el = ref.current; if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; } }, [text]);
  const head = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = head.current!, o = new ResizeObserver(() => onEnd(el.offsetTop + el.offsetHeight));
    onEnd(el.offsetTop + el.offsetHeight);
    o.observe(el);
    return () => o.disconnect();
  }, [onEnd]);
  return (
    <header ref={head} className="cnb-head">
      {may ? (
        <textarea ref={ref} rows={1} value={text} placeholder="Untitled page" aria-label="Page title" maxLength={200} onFocus={() => { mine.current = true; }}
          onChange={(e) => { const t = e.target.value.replace(/\n/g, ' '); setText(t); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => send(t), 500); }}
          onBlur={() => { mine.current = false; if (timer.current) send(text); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); onDone(); } }} />
      ) : <h2>{meta.title || 'Untitled page'}</h2>}
      <p>{dateLine(meta.at)}</p>
    </header>
  );
}
