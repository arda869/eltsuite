import { createPortal } from 'react-dom';
import { NSelect } from '../components/Select';
import { AiMark } from '../components/AiMark';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPE } from 'react';
import { doc, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { isLearnerEmail } from '../lib/learners';
import { newId } from '../lib/tasks';
import { ask, tell } from '../lib/ask';
import type { SharedDoc } from '../lib/sharedDocs';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { UiIcon } from '../components/UiIcon';
import { clean, elsCol, ensureFont, loadPicture, pagesCol, saveMeta, storePicture, useDesign, VIEWS, type ArtView, type DMeta, type DPage, type El, type PrintSettings } from './model';
import { artKey, bounds, corners, drawPage, hit, isLine, labelEnd, layoutText, sceneKey, textBox, textHeight, type View } from './render';
import { artImage, qrImage, sceneImage } from './assets';
import { useEdits, type Side } from './useHistory';
import type { Tpl } from './templates';
import { Drawer, type DrawerKey } from './Drawers';
import { Props } from './Panels';
import { StartScreen } from './Start';
import { eraseFrom, pagePointToImage } from './tools';
import { DownloadMenu } from './Download';
import { bubbleFor, settle, standAt, standsOnGround } from './scene';
import { dragging, isOurs, type Payload } from './dnd';
import { FACES, POSES, THINGS } from './art/art';
import { CharacterBar } from './CharacterBar';
import { ResizeDialog } from './ResizeDialog';
import { ExportDialog } from './ExportDialog';
import { BulkDialog } from './BulkDialog';
import { pageDescription, safeArea, SAFE_MM } from './checks';
import type { Measure } from './textFit';
import { fmtMm } from './units';
import { canUnlock } from './styles';
import { PagesWindow } from './PagesWindow';
import { PdfImportDialog } from './PdfImportDialog';
import { CutoutDialog } from './CutoutDialog';
import { CommentPins, useDesignComments } from './Comments';
import { anchorFor, type Anchor } from './versions';
import './design.css';
import './reuse.css';

export type Tool = 'select' | 'hand' | 'pen' | 'marker' | 'highlighter' | 'eraser' | 'label' | 'magic' | 'crop';

export type Ctx = {
  d: SharedDoc;
  canEdit: boolean;
  page: DPage;
  pages: DPage[];
  els: El[]; // everything, with changes being made
  here: El[]; // on this page
  sel: El[];
  select: (ids: string[]) => void;
  accent: string;
  setAccent: (c: string) => void;
  add: (list: Partial<El>[], o?: { select?: boolean; edit?: boolean }) => string[];
  // `side` undoes and redoes with the change, for what is kept outside the things (a style).
  patch: (patches: Record<string, Partial<El>>, key?: string, side?: Side) => void;
  setLive: (patches: Record<string, Partial<El>>, saveAfter?: number, key?: string) => void;
  remove: (ids: string[]) => void;
  tool: Tool;
  setTool: (t: Tool) => void;
  pen: { color: string; size: number };
  setPen: (p: { color: string; size: number }) => void;
  addPicture: (f: Blob, o?: PictureOpts) => Promise<void>;
  imgs: Map<string, CanvasImageSource>;
  setPage: (p: Partial<DPage>) => void;
  addPages: (tpl: Tpl, replace?: boolean) => Promise<void>;
  editText: (id: string) => void;
  view: View;
  zIndex: (dir: 'up' | 'down' | 'top' | 'bottom') => void;
  align: (how: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'hdist' | 'vdist') => void;
  duplicate: () => void;
  goPage: (id: string) => void;
  spot: (w: number, h: number) => { x: number; y: number; w: number; h: number };
  learnerUser: boolean;
  // scenes and stories
  mode: 'design' | 'storyboard';
  // Puts a person or thing on the page: at a point (its feet there, sized for how far away that is),
  // or in a free spot in the middle.
  place: (el: Partial<El>, at?: { x: number; y: number }) => string[];
  setScene: (key: string) => void;
  group: () => void;
  ungroup: () => void;
  // Something dragged from a drawer and dropped on the page.
  drop: (p: Payload, at: { x: number; y: number }) => Promise<void>;
  speak: (who: El, kind?: 'speech' | 'thought') => void;
  // print and checks (5.02)
  print: PrintSettings;
  setPrint: (p: Partial<PrintSettings>) => void;
  openWin: (w: Win) => void;
  // Goes to a thing: its page, selected, in view, and said aloud.
  reveal: (id: string) => void;
  failed: Set<string>; // pictures that couldn't load
  retryPictures: () => void;
  measure: Measure;
  grey: boolean;
  setGrey: (on: boolean) => void;
  // styles, templates, versions and comments (5.02 D06–D10)
  meta: DMeta;
  setMeta: (m: Partial<DMeta>) => Promise<void>;
  owner: boolean; // the file is the signed-in teacher's own
  canComment: boolean;
  say: (words: string) => void;
  heightOf: (e: El) => number; // a text box's height for its words
  placing: boolean; // the next click on the page places a comment
  setPlacing: (on: boolean) => void;
  draft: Anchor | null; // where a new comment is being written
  setDraft: (a: Anchor | null) => void;
  openThread: string;
  setOpenThread: (id: string) => void;
  openDrawer: (k: DrawerKey | null) => void;
  cutOf: string;
  setCutOf: (id: string) => void;
};
export type Win = '' | 'resize' | 'export' | 'bulk' | 'pages' | 'pdf' | 'cutout';
export type PictureOpts = {
  into?: string; // the frame (on any page) to fill
  credit?: string;
  name?: string;
  throwOnError?: boolean;
  at?: { x: number; y: number }; // where it was dropped: its middle, or its feet if it stands
  el?: Partial<El>; // more to set on the new picture (a character's id, that it stands on the ground…)
};

const SNAP = 6;
const HANDLES: [number, number][] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
const keepRatio = (e: El) => e.t === 'image' || e.t === 'art' || e.t === 'qr' || e.t === 'figure' || (e.t === 'shape' && (e.shape === 'star' || e.shape === 'heart'));

export function DesignFile({ d, canEdit, canComment = canEdit, toolSlot }: { d: SharedDoc; canEdit: boolean; canComment?: boolean; toolSlot?: HTMLElement | null }) {
  const { pages, els: server, meta } = useDesign(d.id);
  const edits = useEdits(d.id, server);
  const { live, setLive, flush, commit } = edits;
  // Things a team template's owner fixed stay locked in a copy (D06): nothing here unlocks them.
  const guard = useCallback((patches: Record<string, Partial<El>>) => {
    if (meta.template) return patches;
    const out: Record<string, Partial<El>> = {};
    for (const [id, p] of Object.entries(patches)) {
      const e = server.find((x) => x.id === id);
      if (e && !canUnlock(e, meta) && 'locked' in p && !p.locked) {
        const { locked: _locked, ...rest } = p;
        if (Object.keys(rest).length) out[id] = rest;
      } else out[id] = p;
    }
    return out;
  }, [meta, server]);
  const patch = useCallback((patches: Record<string, Partial<El>>, key?: string, side?: Side) => edits.patch(guard(patches), key, side), [edits.patch, guard]); // eslint-disable-line react-hooks/exhaustive-deps
  const els = useMemo(() => {
    const merged = new Map(server.map(e => [e.id, e]));
    for (const [id, value] of Object.entries(edits.recovery)) {
      if (value) merged.set(id, value);
      else merged.delete(id);
    }
    return [...merged.values()].map(e => live[e.id] ? { ...e, ...live[e.id] } : e);
  }, [server, live, edits.recovery]);
  const [pageId, setPageId] = useState('');
  const page = pages?.find((p) => p.id === pageId) ?? pages?.[0];
  const here = useMemo(() => els.filter((e) => e.page === page?.id).sort((a, b) => a.z - b.z || a.id.localeCompare(b.id)), [els, page?.id]);
  const [selIds, setSelIds] = useState<string[]>([]);
  const sel = useMemo(() => selIds.map((id) => here.find((e) => e.id === id)).filter((e): e is El => !!e), [selIds, here]);
  const [tool, setTool] = useState<Tool>('select');
  const [pen, setPen] = useState({ color: '#262420', size: 6 });
  // On a phone the tools sit along the bottom and open as sheets over the page.
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches);
  useEffect(() => {
    const m = window.matchMedia('(max-width: 860px)');
    const f = () => setPhone(m.matches);
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, []);
  const [drawer, setDrawer] = useState<DrawerKey | null>(() => (!canEdit || (typeof window !== 'undefined' && window.matchMedia('(max-width: 860px)').matches) ? null : 'templates'));
  // Scenes, charts and maps are no longer made in Designer (charts and maps are inline elements in lessons
  // now). Older designs that have them still open and draw them.
  const [propsOpen, setPropsOpen] = useState(false);
  const [hover, setHover] = useState('');
  const frameIn = useRef<HTMLInputElement>(null);
  const frameFor = useRef('');
  const view: View = 'all';
  const learner = false;
  const [editing, setEditing] = useState('');
  const [zoom, setZoom] = useState(0.6);
  const [guides, setGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [stroke, setStroke] = useState<number[] | null>(null);
  const [cropOf, setCropOf] = useState('');
  // Dragging something from a drawer over the page: the stage lights up and a ghost shows where it lands.
  const [over, setOver] = useState(false);
  const overDepth = useRef(0);
  const [ghost, setGhost] = useState<{ x: number; y: number; w: number; h: number; scene: boolean } | null>(null);
  const accent = meta.accent ?? '#c8764a';
  const [fontTick, setFontTick] = useState(0);
  // Print tools (5.02): the window open, greyscale, the guides and safe area, pictures that failed.
  const [win, setWin] = useState<Win>('');
  const [grey, setGrey] = useState(false);
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [picTry, setPicTry] = useState(0);
  const [said, setSaid] = useState('');
  const print = useMemo(() => meta.print ?? {}, [meta.print]);
  const setPrint = useCallback((p: Partial<PrintSettings>) => void saveMeta(d.id, { print: { ...print, ...p } }).catch(() => {}), [d.id, print]);
  // Comments (D08): placing one, the one being written, the thread open in the drawer.
  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<Anchor | null>(null);
  const [openThread, setOpenThread] = useState('');
  const [cutOf, setCutOf] = useState('');
  const comments = useDesignComments(d.id);
  const openComments = comments.filter((c) => !c.parent && !c.done).length;
  const owner = !!auth.currentUser && d.owner === auth.currentUser.uid;
  const setMeta = useCallback((m: Partial<DMeta>) => saveMeta(d.id, m as DMeta), [d.id]);
  // A team template that its owner changes says so (D06), so copies made before can tell the teacher.
  // The copies themselves are never changed.
  useEffect(() => {
    if (!meta.template || !owner || !edits.canUndo) return;
    const t = window.setTimeout(() => void saveMeta(d.id, { template: { ...meta.template!, at: Date.now() } }).catch(() => {}), 4000);
    return () => window.clearTimeout(t);
  }, [server, pages]); // eslint-disable-line react-hooks/exhaustive-deps
  const measure = useCallback<Measure>((e, w) => {
    const r = layoutText(e, w);
    return { lines: r.lines, lh: r.lh };
  }, [fontTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pictures, people and things, and QR codes, loaded as they're needed.
  const [imgs, setImgs] = useState<Map<string, CanvasImageSource>>(() => new Map());
  useEffect(() => {
    const need: [string, () => Promise<CanvasImageSource>][] = [];
    for (const e of els) {
      if (e.t === 'image' && e.img && !imgs.has(e.img)) need.push([e.img, () => loadPicture(d.id, e.img!)]);
      if (e.t === 'figure' && e.figure?.kind === 'map' && e.figure.backgroundImage && !imgs.has(e.figure.backgroundImage)) { const id = e.figure.backgroundImage; need.push([id, () => loadPicture(d.id, id)]); }
      if (e.t === 'art') {
        const k = artKey(e, accent);
        if (!imgs.has(k)) need.push([k, () => artImage(e, accent)]);
      }
      if (e.t === 'qr' && e.url && !imgs.has('qr:' + e.url)) need.push(['qr:' + e.url, () => qrImage(e.url!)]);
    }
    for (const p of pages ?? []) {
      if (p.scene && p.scene !== 'plain' && !imgs.has(sceneKey(p, accent))) need.push([sceneKey(p, accent), () => sceneImage(p.scene!, accent)]);
    }
    const uniq = [...new Map(need).entries()];
    if (!uniq.length) return;
    let on = true;
    void Promise.all(uniq.map(([k, f]) => f().then((im) => [k, im] as const, () => [k, null] as const))).then((got) => {
      if (!on) return;
      setImgs((m) => {
        const n = new Map(m);
        for (const [k, im] of got) if (im) n.set(k, im);
        return n;
      });
      // Pictures that couldn't load: downloads and the checks say so, and can try again.
      setFailed((f) => {
        const n = new Set(f);
        for (const [k, im] of got) im ? n.delete(k) : n.add(k);
        return n.size === f.size && [...n].every((k) => f.has(k)) ? f : n;
      });
    });
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [els, pages, accent, d.id, picTry]);
  // Fonts on the page, before drawing with them.
  const fonts = useMemo(() => [...new Set(els.map((e) => e.font).filter(Boolean) as string[])].sort().join('|'), [els]);
  useEffect(() => {
    void Promise.all(fonts.split('|').filter(Boolean).map(ensureFont)).then(() => setFontTick((n) => n + 1));
  }, [fonts]);

  // ------------------------------------------------------------------ changes

  const add = useCallback(
    (list: Partial<El>[], o: { select?: boolean; edit?: boolean } = {}) => {
      if (!page) return [];
      let z = Math.max(0, ...here.map((e) => e.z)) + 1;
      const after: Record<string, El> = {};
      const ids: string[] = [];
      for (const p of list) {
        const id = newId() + newId();
        ids.push(id);
        const e = { x: 100, y: 100, w: 200, h: 120, ...p, id, page: p.page ?? page.id, z: z++ } as El;
        // Something new never lands exactly on top of something else: it steps down and right.
        if (list.length === 1 && e.t !== 'label')
          for (let k = 0; k < 30 && here.some((o) => Math.abs(o.x - e.x) < 3 && Math.abs(o.y - e.y) < 3); k++) (e.x += 24), (e.y += 24);
        after[id] = clean(e);
      }
      commit(after);
      if (o.select !== false) setSelIds(ids);
      if (o.edit && ids.length === 1) setTimeout(() => setEditing(ids[0]), 30);
      setTool('select');
      return ids;
    },
    [page, here, commit],
  );
  const remove = useCallback(
    (all: string[]) => {
      const ids = all.filter((id) => { const e = server.find((x) => x.id === id); return !e || canUnlock(e, meta); });
      if (!ids.length) return;
      const after: Record<string, null> = {};
      for (const id of ids) after[id] = null;
      commit(after);
      setSelIds((s) => s.filter((x) => !ids.includes(x)));
    },
    [commit, server, meta],
  );

  // A picture added: stored in the file, and put in the frame chosen, the frame selected, or the middle.
  const addPicture = useCallback(
    async (f: Blob, o: PictureOpts = {}) => {
      if (!page) return;
      try {
        const { id, w, h } = await storePicture(d.id, f);
        // The frame asked for may be on another page by now (an AI result that took a while): the
        // picture still goes where it was meant to, and the page it is on opens.
        const asked = o.into ? els.find((e) => e.id === o.into) : undefined;
        if (o.into && !asked) throw Object.assign(new Error('frame-gone'), { frameGone: true });
        const frame = asked ?? (sel.length === 1 && sel[0].t === 'image' && !sel[0].img ? sel[0] : undefined);
        if (frame) {
          // Fill the frame, cut to its shape from the middle.
          const fr = frame.w / frame.h;
          const ir = w / h;
          const crop = ir > fr ? { x: (1 - fr / ir) / 2, y: 0, w: fr / ir, h: 1 } : { x: 0, y: (1 - ir / fr) / 2, w: 1, h: ir / fr };
          await commit({ [frame.id]: clean({ ...frame, img: id, iw: w, ih: h, crop, credit: o.credit, name: o.name ?? frame.name, ...(o.el ?? {}) }) });
          if (frame.page !== page.id) setPageId(frame.page);
          setSelIds([frame.id]);
          return;
        }
        const ground = !!o.el?.ground;
        let box: { x: number; y: number; w: number; h: number };
        if (o.at) {
          // Dropped at a point: a character stands with its feet there; anything else is centred on it.
          box = ground ? standAt({ t: 'image', iw: w, ih: h, char: o.el?.char }, page, o.at.x, o.at.y, true) : (() => {
            const s = Math.min(1, (page.w * 0.5) / w, (page.h * 0.5) / h);
            return { w: Math.round(w * s), h: Math.round(h * s), x: Math.round(o.at!.x - (w * s) / 2), y: Math.round(o.at!.y - (h * s) / 2) };
          })();
        } else if (ground) box = standAt({ t: 'image', iw: w, ih: h, char: o.el?.char }, page, page.w / 2, page.h * 0.86, true);
        else {
          const s = Math.min(1, (page.w * 0.7) / w, (page.h * 0.6) / h);
          box = { w: Math.round(w * s), h: Math.round(h * s), x: Math.round((page.w - w * s) / 2), y: Math.round((page.h - h * s) / 2) };
        }
        const elementId = newId() + newId();
        await commit({ [elementId]: clean({ id: elementId, page: page.id, z: Math.max(0, ...here.map((e) => e.z)) + 1, t: 'image', img: id, iw: w, ih: h, ...box, credit: o.credit, name: o.name, ...(o.el ?? {}) }) });
        setSelIds([elementId]);
      } catch (error) {
        if (o.throwOnError) throw error;
        if ((error as { frameGone?: boolean }).frameGone) void tell('The frame that picture was for has gone, so we couldn’t put it there. Make it again and it will go in a new frame.');
        else void tell('We couldn’t add that picture. Try a smaller one, or a different kind of file.');
      }
    },
    [page, here, els, sel, d.id, commit],
  );

  const setPageP = useCallback((p: Partial<DPage>) => page && void updateDoc(doc(pagesCol(d.id), page.id), clean(p)).catch(() => {}), [page, d.id]);

  const addPages = useCallback(
    async (tpl: Tpl, replace = false) => {
      const at = replace ? 0 : (page?.order ?? (pages?.length ?? 0) - 1) + 0.5;
      const b = writeBatch(db);
      const made: string[] = [];
      tpl.pages.forEach((tp, i) => {
        const pid = newId() + newId();
        made.push(pid);
        b.set(doc(pagesCol(d.id), pid), clean({ ...tp.p, order: at + i * 0.01 }));
        tp.els.forEach((e, k) => b.set(doc(elsCol(d.id), newId() + newId()), clean({ ...e, page: pid, z: k + 1 })));
      });
      const gone = replace && pages?.length === 1 && !server.some((e) => e.page === pages[0].id) ? pages[0].id : '';
      if (gone) b.delete(doc(pagesCol(d.id), gone));
      await b.commit();
      // Pages numbered in order again.
      const all = [...(pages ?? []).filter((x) => x.id !== gone), ...made.map((id, i) => ({ id, order: at + i * 0.01 }) as DPage)].sort((x, y) => x.order - y.order);
      const b2 = writeBatch(db);
      all.forEach((p, i) => b2.update(doc(pagesCol(d.id), p.id), { order: i }));
      await b2.commit().catch(() => {});
      setPageId(made[0]);
      setSelIds([]);
    },
    [page, pages, server, d.id],
  );

  const zIndex = useCallback(
    (dir: 'up' | 'down' | 'top' | 'bottom') => {
      if (!sel.length) return;
      const ids = new Set(sel.map((e) => e.id));
      const rest = here.filter((e) => !ids.has(e.id));
      const mine = here.filter((e) => ids.has(e.id));
      let order: El[];
      if (dir === 'top') order = [...rest, ...mine];
      else if (dir === 'bottom') order = [...mine, ...rest];
      else {
        order = [...here];
        const idx = order.map((e, i) => (ids.has(e.id) ? i : -1)).filter((i) => i >= 0);
        if (dir === 'up') for (const i of idx.reverse()) i < order.length - 1 && !ids.has(order[i + 1].id) && ([order[i], order[i + 1]] = [order[i + 1], order[i]]);
        else for (const i of idx) i > 0 && !ids.has(order[i - 1].id) && ([order[i], order[i - 1]] = [order[i - 1], order[i]]);
      }
      const p: Record<string, Partial<El>> = {};
      order.forEach((e, i) => e.z !== i + 1 && (p[e.id] = { z: i + 1 }));
      patch(p);
    },
    [sel, here, patch],
  );

  const align = useCallback(
    (how: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' | 'hdist' | 'vdist') => {
      if (!page || !sel.length) return;
      const box = sel.length === 1 ? { x: 0, y: 0, w: page.w, h: page.h } : bounds(sel);
      const p: Record<string, Partial<El>> = {};
      if (how === 'hdist' || how === 'vdist') {
        const h = how === 'hdist';
        const list = [...sel].sort((a, b) => (h ? a.x - b.x : a.y - b.y));
        const total = list.reduce((s, e) => s + (h ? e.w : e.h), 0);
        const gap = ((h ? box.w : box.h) - total) / Math.max(1, list.length - 1);
        let at = h ? box.x : box.y;
        for (const e of list) (p[e.id] = h ? { x: Math.round(at) } : { y: Math.round(at) }), (at += (h ? e.w : e.h) + gap);
      } else
        for (const e of sel) {
          const b = bounds([e]);
          const dx = how === 'left' ? box.x - b.x : how === 'center' ? box.x + box.w / 2 - (b.x + b.w / 2) : how === 'right' ? box.x + box.w - (b.x + b.w) : 0;
          const dy = how === 'top' ? box.y - b.y : how === 'middle' ? box.y + box.h / 2 - (b.y + b.h / 2) : how === 'bottom' ? box.y + box.h - (b.y + b.h) : 0;
          p[e.id] = { x: Math.round(e.x + dx), y: Math.round(e.y + dy), ...(e.t === 'label' ? { ax: (e.ax ?? 0) + dx, ay: (e.ay ?? 0) + dy } : {}) };
        }
      patch(p);
    },
    [page, sel, patch],
  );

  const clip = useRef<El[]>([]);
  // Copying writes a marker to the clipboard, so pasting knows whether to paste things from here or
  // text from somewhere else.
  const MARK = '\u2063eltsuite-design\u2063';
  const copy = (list: El[]) => {
    clip.current = list;
    void navigator.clipboard?.writeText(MARK).catch(() => {});
  };
  const pasteClip = () => {
    if (!clip.current.length) return;
    add(clip.current.map(({ id: _i, z: _z, ...x }) => ({ ...x, page: undefined, x: x.x + 24, y: x.y + 24, ...(x.t === 'label' ? { ax: (x.ax ?? 0) + 24, ay: (x.ay ?? 0) + 24 } : {}) })));
  };
  const duplicate = useCallback(() => {
    if (!sel.length) return;
    add(sel.map(({ id: _id, z: _z, ...e }) => ({ ...e, x: e.x + 24, y: e.y + 24, ...(e.t === 'label' ? { ax: (e.ax ?? 0) + 24, ay: (e.ay ?? 0) + 24 } : {}) })));
  }, [sel, add]);

  // ------------------------------------------------------------------ the stage

  const scroller = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const PAD = phone ? 16 : 56;
  const fit = useCallback(() => {
    const s = scroller.current;
    if (!s || !page) return;
    setZoom(Math.max(0.08, Math.min(2, Math.min((s.clientWidth - PAD * 2) / page.w, (s.clientHeight - PAD * 2) / page.h))));
  }, [page, PAD]);
  useLayoutEffect(() => fit(), [page?.id, page?.w, page?.h, phone ? 0 : drawer === null, phone]); // eslint-disable-line react-hooks/exhaustive-deps
  // Where something new goes: the middle of the part of the page you can see.
  const spot = useCallback(
    (w: number, h: number) => {
      const s = scroller.current;
      const c = canvas.current;
      if (!page) return { x: 0, y: 0, w, h };
      let cx = page.w / 2;
      let cy = page.h / 2;
      if (s && c) {
        const r = c.getBoundingClientRect();
        const sr = s.getBoundingClientRect();
        cx = (sr.left + sr.width / 2 - r.left) / zoom;
        cy = (sr.top + sr.height / 2 - r.top) / zoom;
      }
      const x = Math.round(Math.max(0, Math.min(page.w - w, cx - w / 2)));
      const y = Math.round(Math.max(0, Math.min(page.h - h, cy - h / 2)));
      return { x, y, w, h };
    },
    [page, zoom],
  );
  useEffect(() => {
    const f = () => fit();
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, [fit]);

  // ------------------------------------------------------------------ scenes

  // Storyboards were removed: the Designer is always a design (the panel wording goes with the redesign).
  const mode = 'design' as 'design' | 'storyboard';

  // A person or thing from the library, standing where it is put.
  const place = useCallback(
    (el: Partial<El>, at?: { x: number; y: number }) => {
      if (!page) return [];
      const ground = el.ground ?? standsOnGround(el as El);
      let box: { x: number; y: number; w: number; h: number };
      if (at) box = standAt(el as El, page, at.x, at.y, ground);
      else {
        // The middle of the page, a little in front of the horizon, so it is a sensible size.
        const b = standAt(el as El, page, page.w / 2, page.h * 0.86, ground);
        const free = spot(b.w, b.h);
        box = ground ? { ...b, x: free.x } : free;
      }
      return add([{ ...el, ...box, ground }]);
    },
    [page, add, spot],
  );
  const setScene = useCallback(
    (key: string) => {
      if (!page) return;
      void updateDoc(doc(pagesCol(d.id), page.id), clean({ scene: key === 'plain' ? null : key, horizon: null })).catch(() => void tell('We couldn’t change the backdrop just now. Check your connection and try again.'));
    },
    [page, d.id],
  );

  // Things grouped together are picked, moved, sized and turned as one.
  const group = useCallback(() => {
    if (sel.length < 2) return;
    const gid = newId();
    patch(Object.fromEntries(sel.map((e) => [e.id, { group: gid }])));
  }, [sel, patch]);
  const ungroup = useCallback(() => {
    const grouped = sel.filter((e) => e.group);
    if (!grouped.length) return;
    patch(Object.fromEntries(grouped.map((e) => [e.id, { group: undefined }])));
  }, [sel, patch]);
  // The whole group of everything in `ids`, so a group is always picked together.
  const withGroups = useCallback(
    (ids: string[]) => {
      const gs = new Set(here.filter((e) => ids.includes(e.id) && e.group).map((e) => e.group));
      return gs.size ? [...new Set([...ids, ...here.filter((e) => e.group && gs.has(e.group)).map((e) => e.id)])] : ids;
    },
    [here],
  );

  // A speech or thought bubble for someone on the page, beside their head.
  const speak = useCallback(
    (who: El, kind: 'speech' | 'thought' = 'speech') => {
      if (!page) return;
      const b = bubbleFor(who, page, kind === 'thought' ? 'Hmm…' : 'Hello.');
      add([{ ...b, shape: kind, name: kind === 'thought' ? 'Thought bubble' : 'Speech bubble' }], { edit: true });
    },
    [page, add],
  );

  // Something dragged from a drawer and dropped at a point on the page.
  const drop = useCallback(
    async (p: Payload, at: { x: number; y: number }) => {
      if (!page || !canEdit) return;
      const frameAt = () => [...here].reverse().find((x) => x.t === 'image' && !x.img && !x.hidden && hit(x, at.x, at.y));
      switch (p.kind) {
        case 'el':
          place(p.el, at);
          return;
        case 'scene':
          setScene(p.key);
          return;
        case 'media': {
          // Already in this file's media: no copy needed.
          const frame = frameAt();
          if (frame) {
            const fr = frame.w / frame.h;
            const ir = (p.w ?? 1) / (p.h ?? 1);
            const crop = ir > fr ? { x: (1 - fr / ir) / 2, y: 0, w: fr / ir, h: 1 } : { x: 0, y: (1 - ir / fr) / 2, w: 1, h: ir / fr };
            patch({ [frame.id]: { img: p.img, iw: p.w, ih: p.h, crop, name: p.name } });
            setSelIds([frame.id]);
            return;
          }
          const w = p.w ?? 800;
          const h = p.h ?? 600;
          const s = Math.min(1, (page.w * 0.5) / w, (page.h * 0.5) / h);
          add([{ t: 'image', img: p.img, iw: w, ih: h, w: Math.round(w * s), h: Math.round(h * s), x: Math.round(at.x - (w * s) / 2), y: Math.round(at.y - (h * s) / 2), name: p.name }]);
          return;
        }
        case 'url':
        case 'blob':
        case 'char': {
          const frame = frameAt();
          try {
            const src = p.kind === 'url' ? (typeof p.url === 'string' ? p.url : await p.url()) : p.kind === 'char' ? p.src : '';
            const blob = p.kind === 'blob' ? p.blob : await fetch(src, { mode: 'cors' }).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('fetch'))));
            await addPicture(blob, { into: frame?.id, at, credit: p.kind === 'url' ? p.credit : undefined, name: p.name, throwOnError: true, el: p.kind === 'char' ? { char: p.id, variant: 'ref', ground: true } : undefined });
            if (p.kind === 'blob') p.onApplied?.();
          } catch {
            void tell('We couldn’t add that picture. Check your connection and try again.');
          }
          return;
        }
      }
    },
    [page, canEdit, here, place, setScene, patch, add, addPicture],
  );

  const tmpStroke = useMemo<El | null>(() => {
    if (!stroke || !page || stroke.length < 3) return null;
    return { id: '_stroke', page: page.id, t: 'path', z: 1e9, x: 0, y: 0, w: page.w, h: page.h, pts: stroke.map((v, i) => (i % 3 === 0 ? v / page.w : i % 3 === 1 ? v / page.h : v)), sw: pen.size, color: pen.color, pen: tool === 'highlighter' ? 'highlighter' : tool === 'marker' ? 'marker' : 'pen' };
  }, [stroke, page, pen, tool]);

  // Drawn again whenever anything changes, once a frame.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !page) return;
    const id = requestAnimationFrame(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      let k = zoom * dpr;
      if (page.w * k * page.h * k > 14e6) k = Math.sqrt(14e6 / (page.w * page.h));
      const W = Math.round(page.w * k);
      const H = Math.round(page.h * k);
      if (c.width !== W || c.height !== H) (c.width = W), (c.height = H);
      const g = c.getContext('2d')!;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      const list = tmpStroke ? [...here, tmpStroke] : here;
      drawPage(g, page, cropOf ? list.map((e) => (e.id === cropOf ? { ...e, hidden: true } : e)) : list, { imgs, view, learner, accent, editing: true, skip: editing }, k);
    });
    return () => cancelAnimationFrame(id);
  }, [page, here, imgs, view, learner, accent, editing, zoom, tmpStroke, fontTick, cropOf]);

  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
  };
  const shown = useMemo(() => here.filter((e) => !e.hidden), [here, view]);
  useEffect(() => setSelIds((ids) => ids.filter((id) => shown.some((e) => e.id === id))), [view]); // eslint-disable-line react-hooks/exhaustive-deps
  const topAt = (x: number, y: number) => [...shown].reverse().find((e) => hit(e, x, y, 3 / zoom));

  // Going to a thing from a warning (D04): its page, selected, scrolled into view and said aloud.
  const [revealing, setRevealing] = useState('');
  const reveal = useCallback((id: string) => {
    const e = els.find((x) => x.id === id);
    if (!e) return;
    setPageId(e.page);
    setSelIds([id]);
    setRevealing(id);
    if (phone) setDrawer(null); // on a phone the sheet would cover it
    const n = (pages ?? []).findIndex((p) => p.id === e.page) + 1;
    const words = (e.text ?? '').trim().replace(/\s+/g, ' ');
    setSaid(`Selected ${words ? `“${words.slice(0, 40)}”` : e.name || 'it'}, on page ${n}.`);
  }, [els, pages, phone]);
  useEffect(() => {
    if (!revealing) return;
    const e = here.find((x) => x.id === revealing);
    const s = scroller.current;
    const c = canvas.current;
    if (!e || !s || !c) return;
    const r = c.getBoundingClientRect();
    const sr = s.getBoundingClientRect();
    const b = bounds([e]);
    s.scrollTo({ left: Math.max(0, r.left - sr.left + s.scrollLeft + (b.x + b.w / 2) * zoom - s.clientWidth / 2), top: Math.max(0, r.top - sr.top + s.scrollTop + (b.y + b.h / 2) * zoom - s.clientHeight / 2), behavior: 'smooth' });
    setRevealing('');
  }, [revealing, here, zoom]);

  // The page's guides (D02): dragged to move, dragged off the page to remove. Locked guides stay put.
  const [guideAt, setGuideAt] = useState<{ axis: 'x' | 'y'; i: number; at: number } | null>(null);
  const saveGuides = (axis: 'x' | 'y', list: number[]) => page && setPageP({ guides: { x: page.guides?.x ?? [], y: page.guides?.y ?? [], [axis]: list } });
  const startGuide = (ev: RPE<HTMLElement>, axis: 'x' | 'y', i: number) => {
    if (!page || !canEdit || print.guidesLocked) return;
    ev.stopPropagation();
    ev.preventDefault();
    const move = (m: PointerEvent) => {
      const p = toPage(m);
      setGuideAt({ axis, i, at: Math.round((axis === 'x' ? p.x : p.y) * 10) / 10 });
    };
    const up = (m: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const p = toPage(m);
      const at = Math.round((axis === 'x' ? p.x : p.y) * 10) / 10;
      const list = [...(page.guides?.[axis] ?? [])];
      if (at < 0 || at > (axis === 'x' ? page.w : page.h)) list.splice(i, 1);
      else list[i] = at;
      saveGuides(axis, list);
      setGuideAt(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const guideKey = (ev: React.KeyboardEvent<HTMLElement>, axis: 'x' | 'y', i: number) => {
    if (!page || !canEdit || print.guidesLocked) return;
    const list = [...(page.guides?.[axis] ?? [])];
    const step = ev.shiftKey ? 10 : 1;
    if (ev.key === 'Delete' || ev.key === 'Backspace') list.splice(i, 1);
    else if ((axis === 'x' && ev.key === 'ArrowLeft') || (axis === 'y' && ev.key === 'ArrowUp')) list[i] = Math.max(0, list[i] - step);
    else if ((axis === 'x' && ev.key === 'ArrowRight') || (axis === 'y' && ev.key === 'ArrowDown')) list[i] = Math.min(axis === 'x' ? page.w : page.h, list[i] + step);
    else return;
    ev.preventDefault();
    ev.stopPropagation();
    saveGuides(axis, list);
  };
  const guideText = (px: number) => ((print.unit ?? 'mm') === 'mm' ? `${fmtMm(px)} mm` : `${Math.round(px)} px`);

  // Snapping to the page's edges and middle, and to other things' edges and middles.
  const snap = (b: { x: number; y: number; w: number; h: number }, skip: Set<string>, alt: boolean) => {
    if (!page || alt) return { dx: 0, dy: 0, gx: [] as number[], gy: [] as number[] };
    const xs = [0, page.w / 2, page.w];
    const ys = [0, page.h / 2, page.h];
    // The page's own guides, and the safe area's edges when it shows.
    if (!print.guidesHidden) (xs.push(...(page.guides?.x ?? [])), ys.push(...(page.guides?.y ?? [])));
    if (print.showSafe) {
      const sa = safeArea(page, print.safe ?? SAFE_MM);
      xs.push(sa.x, sa.x + sa.w);
      ys.push(sa.y, sa.y + sa.h);
    }
    for (const e of shown)
      if (!skip.has(e.id)) {
        const o = bounds([e]);
        xs.push(o.x, o.x + o.w / 2, o.x + o.w);
        ys.push(o.y, o.y + o.h / 2, o.y + o.h);
      }
    const t = SNAP / zoom;
    const best = (vals: number[], cands: number[]) => {
      let d = Infinity;
      let at = 0;
      for (const v of vals) for (const c of cands) if (Math.abs(c - v) < Math.abs(d)) (d = c - v), (at = c);
      return Math.abs(d) <= t ? { d, at } : null;
    };
    const bx = best([b.x, b.x + b.w / 2, b.x + b.w], xs);
    const by = best([b.y, b.y + b.h / 2, b.y + b.h], ys);
    return { dx: bx?.d ?? 0, dy: by?.d ?? 0, gx: bx ? [bx.at] : [], gy: by ? [by.at] : [] };
  };

  type Drag =
    | { k: 'move'; x0: number; y0: number; start: El[]; alt: boolean }
    | { k: 'resize'; hx: number; hy: number; start: El; group?: { start: El[]; box: { x: number; y: number; w: number; h: number } } }
    | { k: 'rotate'; start: El; cx: number; cy: number }
    | { k: 'anchor'; start: El }
    | { k: 'marquee'; x0: number; y0: number; add: string[] }
    | { k: 'pan'; sx: number; sy: number; l: number; t: number }
    | { k: 'draw' }
    | { k: 'erase' }
    | { k: 'crop'; mode: 'pan' | 'size'; hx: number; hy: number; start: El; x0: number; y0: number };
  const drag = useRef<Drag | null>(null);
  const space = useRef(false);
  // Two fingers: pinch to zoom and move around, on a phone or a tablet.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; z: number; mx: number; my: number; l: number; t: number } | null>(null);
  const touchDown = (ev: RPE<HTMLDivElement>) => {
    if (ev.pointerType !== 'touch') return false;
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (touches.current.size === 2) {
      const [a, b] = [...touches.current.values()];
      const s = scroller.current!;
      // A second finger stops whatever the first one began.
      if (drag.current?.k === 'move' || drag.current?.k === 'resize' || drag.current?.k === 'rotate') setLive(Object.fromEntries(sel.map((e) => [e.id, { x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot }])));
      drag.current = null;
      setStroke(null);
      setMarquee(null);
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z: zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, l: s.scrollLeft, t: s.scrollTop };
      return true;
    }
    return false;
  };
  const touchMove = (ev: RPE<HTMLDivElement>) => {
    if (ev.pointerType !== 'touch' || !touches.current.has(ev.pointerId)) return false;
    touches.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    const pc = pinch.current;
    if (!pc || touches.current.size < 2) return false;
    const [a, b] = [...touches.current.values()];
    const z = Math.max(0.08, Math.min(5, (pc.z * Math.hypot(a.x - b.x, a.y - b.y)) / pc.d));
    setZoom(z);
    const s = scroller.current!;
    s.scrollLeft = pc.l * (z / pc.z) - ((a.x + b.x) / 2 - pc.mx);
    s.scrollTop = pc.t * (z / pc.z) - ((a.y + b.y) / 2 - pc.my);
    return true;
  };
  const touchUp = (ev: RPE<HTMLDivElement>) => {
    touches.current.delete(ev.pointerId);
    if (touches.current.size < 2 && pinch.current) {
      pinch.current = null;
      return true;
    }
    return false;
  };

  const begin = (ev: RPE<HTMLDivElement>, k: Drag) => {
    drag.current = k;
    (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
  };

  const onDown = (ev: RPE<HTMLDivElement>) => {
    if (!page || ev.button === 2) return;
    if (touchDown(ev)) return;
    if (editing) {
      setEditing('');
      flush('text');
    }
    const p = toPage(ev);
    if (ev.button === 1 || tool === 'hand' || space.current) {
      const s = scroller.current!;
      return begin(ev, { k: 'pan', sx: ev.clientX, sy: ev.clientY, l: s.scrollLeft, t: s.scrollTop });
    }
    // A comment goes on the thing clicked, or on the page there (D08).
    if (placing) {
      const t = topAt(p.x, p.y);
      setDraft(anchorFor(page.id, p, t, (pages ?? []).indexOf(page) + 1));
      setPlacing(false);
      setOpenThread('');
      setDrawer('comments');
      setSaid(t ? `Comment on ${t.name || (t.text ?? '').slice(0, 40) || 'the thing you chose'}.` : 'Comment on the page.');
      return;
    }
    if (!canEdit) return;
    if (tool === 'pen' || tool === 'marker' || tool === 'highlighter') {
      setStroke([p.x, p.y, ev.pressure || 0.5]);
      return begin(ev, { k: 'draw' });
    }
    if (tool === 'eraser') {
      const t = [...shown].reverse().find((e) => e.t === 'path' && hit(e, p.x, p.y, 6));
      if (t) remove([t.id]);
      return begin(ev, { k: 'erase' });
    }
    if (tool === 'label') {
      const right = p.x < page.w - 220;
      add([{ t: 'label', text: 'word', ax: p.x, ay: p.y, x: right ? p.x + 70 : p.x - 230, y: p.y - 20, w: 160, h: 40, font: 'Fraunces', size: 18 }], { edit: true });
      return;
    }
    if (tool === 'magic') {
      const t = [...shown].reverse().find((e) => e.t === 'image' && e.img && hit(e, p.x, p.y));
      if (!t) return void tell('Click on a picture to take away the colour you click on.');
      void (async () => {
        const im = imgs.get(t.img!) as HTMLImageElement | undefined;
        if (!im) return;
        const at = pagePointToImage(t, p.x, p.y, im.naturalWidth, im.naturalHeight);
        const out = eraseFrom(im, at.x, at.y, 34, ev.shiftKey);
        const blob = await new Promise<Blob>((r) => out.toBlob((b) => r(b!), 'image/png'));
        try {
          const s = await storePicture(d.id, blob);
          // The first original is kept, so the picture can always be put back (D10).
          patch({ [t.id]: { img: s.id, iw: s.w, ih: s.h, cut: t.cut?.src ? { src: t.cut.src, iw: t.cut.iw, ih: t.cut.ih } : { src: t.img!, iw: t.iw ?? im.naturalWidth, ih: t.ih ?? im.naturalHeight } } });
        } catch {
          void tell('We couldn’t change that picture. Try a smaller one.');
        }
      })();
      return;
    }
    if (tool === 'crop') return;
    const t = topAt(p.x, p.y);
    if (!t) {
      setSelIds(ev.shiftKey ? selIds : []);
      // A finger on an empty part of the page moves around; a mouse draws a box to select.
      if (ev.pointerType === 'touch') {
        const sc = scroller.current!;
        return begin(ev, { k: 'pan', sx: ev.clientX, sy: ev.clientY, l: sc.scrollLeft, t: sc.scrollTop });
      }
      return begin(ev, { k: 'marquee', x0: p.x, y0: p.y, add: ev.shiftKey ? selIds : [] });
    }
    let ids = selIds;
    if (ev.shiftKey) ids = selIds.includes(t.id) ? selIds.filter((x) => x !== t.id) : withGroups([...selIds, t.id]);
    else if (!selIds.includes(t.id)) ids = withGroups([t.id]);
    setSelIds(ids);
    const start = here.filter((e) => ids.includes(e.id) && !e.locked);
    if (ev.altKey && start.length && !ev.shiftKey) {
      // Alt-drag leaves a copy behind.
      add(start.map(({ id: _i, z: _z, ...e }) => e), { select: false });
    }
    if (start.length) begin(ev, { k: 'move', x0: p.x, y0: p.y, start, alt: false });
  };

  const onMove = (ev: RPE<HTMLDivElement>) => {
    if (touchMove(ev)) return;
    const g = drag.current;
    if (!g && page && ev.pointerType === 'mouse' && tool === 'select') {
      const p = toPage(ev);
      const t = topAt(p.x, p.y);
      if ((t?.id ?? '') !== hover) setHover(t?.id ?? '');
    }
    if (!g || !page) return;
    if (g.k === 'pan') {
      const s = scroller.current!;
      s.scrollLeft = g.l - (ev.clientX - g.sx);
      s.scrollTop = g.t - (ev.clientY - g.sy);
      return;
    }
    const p = toPage(ev);
    if (g.k === 'draw') return setStroke((s) => (s ? [...s, p.x, p.y, ev.pressure || 0.5] : s));
    if (g.k === 'erase') {
      const t = [...shown].reverse().find((e) => e.t === 'path' && hit(e, p.x, p.y, 6));
      if (t) remove([t.id]);
      return;
    }
    if (g.k === 'marquee') {
      const r = { x: Math.min(g.x0, p.x), y: Math.min(g.y0, p.y), w: Math.abs(p.x - g.x0), h: Math.abs(p.y - g.y0) };
      setMarquee(r);
      const inside = shown.filter((e) => {
        const b = bounds([e]);
        return b.x < r.x + r.w && b.x + b.w > r.x && b.y < r.y + r.h && b.y + b.h > r.y;
      });
      setSelIds(withGroups([...new Set([...g.add, ...inside.map((e) => e.id)])]));
      return;
    }
    if (g.k === 'move') {
      let dx = p.x - g.x0;
      let dy = p.y - g.y0;
      if (ev.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      const b = bounds(g.start);
      const s = snap({ ...b, x: b.x + dx, y: b.y + dy }, new Set(g.start.map((e) => e.id)), ev.altKey && ev.metaKey);
      dx += s.dx;
      dy += s.dy;
      setGuides({ x: s.gx, y: s.gy });
      const ps: Record<string, Partial<El>> = {};
      for (const e of g.start) ps[e.id] = { x: Math.round(e.x + dx), y: Math.round(e.y + dy), ...(e.t === 'label' ? { ax: (e.ax ?? 0) + dx, ay: (e.ay ?? 0) + dy } : {}) };
      setLive(ps);
      return;
    }
    if (g.k === 'anchor') return setLive({ [g.start.id]: { ax: Math.round(p.x), ay: Math.round(p.y) } });
    if (g.k === 'rotate') {
      let a = (Math.atan2(p.y - g.cy, p.x - g.cx) * 180) / Math.PI + 90;
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      else for (const q of [0, 90, 180, 270, 360, -90]) if (Math.abs(a - q) < 4) a = q;
      a = ((a % 360) + 360) % 360;
      return setLive({ [g.start.id]: { rot: Math.round(a * 10) / 10 } });
    }
    if (g.k === 'resize' && g.group) {
      const { box, start } = g.group;
      const fx = g.hx < 0 ? box.x + box.w : box.x;
      const fy = g.hy < 0 ? box.y + box.h : box.y;
      let sx = g.hx ? Math.max(0.05, (g.hx * (p.x - fx)) / box.w) : 1;
      let sy = g.hy ? Math.max(0.05, (g.hy * (p.y - fy)) / box.h) : 1;
      if (g.hx && g.hy) sx = sy = Math.max(sx, sy);
      const ps: Record<string, Partial<El>> = {};
      for (const e of start) {
        const nx = fx + (e.x - fx) * sx;
        const ny = fy + (e.y - fy) * sy;
        ps[e.id] = { x: Math.round(nx), y: Math.round(ny), w: Math.max(4, Math.round(e.w * sx)), h: Math.max(4, Math.round(e.h * sy)), ...(e.t === 'text' && g.hx && g.hy ? { size: Math.round((e.size ?? 22) * sx * 10) / 10 } : {}), ...(e.t === 'label' ? { ax: fx + ((e.ax ?? 0) - fx) * sx, ay: fy + ((e.ay ?? 0) - fy) * sy } : {}) };
      }
      return setLive(ps);
    }
    if (g.k === 'resize') {
      const e = g.start;
      const a = ((e.t === 'label' ? 0 : e.rot ?? 0) * Math.PI) / 180;
      const u = [Math.cos(a), Math.sin(a)];
      const v = [-Math.sin(a), Math.cos(a)];
      const cx = e.x + e.w / 2;
      const cy = e.y + e.h / 2;
      const F = [cx - u[0] * (g.hx * e.w) / 2 - v[0] * (g.hy * e.h) / 2, cy - u[1] * (g.hx * e.w) / 2 - v[1] * (g.hy * e.h) / 2];
      const d0 = [p.x - F[0], p.y - F[1]];
      const lu = d0[0] * u[0] + d0[1] * u[1];
      const lv = d0[0] * v[0] + d0[1] * v[1];
      const min = 8;
      let w = g.hx ? Math.max(min, g.hx * lu) : e.w;
      let h = g.hy ? Math.max(min, g.hy * lv) : e.h;
      const corner = g.hx && g.hy;
      const textLike = e.t === 'text';
      if (corner && (keepRatio(e) !== ev.shiftKey || textLike)) {
        const k = Math.max(w / e.w, h / e.h);
        w = e.w * k;
        h = e.h * k;
      }
      let extra: Partial<El> = {};
      if (textLike) {
        if (corner) extra = { size: Math.max(4, Math.round((e.size ?? 22) * (w / e.w) * 10) / 10) };
        h = textHeight({ ...e, ...extra }, w);
      }
      const ncx = F[0] + u[0] * (g.hx * w) / 2 + v[0] * (g.hy * (textLike ? e.h : h)) / 2;
      const ncy = F[1] + u[1] * (g.hx * w) / 2 + v[1] * (g.hy * (textLike ? e.h : h)) / 2;
      const top = textLike ? e.y : ncy - h / 2;
      return setLive({ [e.id]: { x: Math.round(ncx - w / 2), y: Math.round(top), w: Math.round(w), h: Math.round(h), ...extra } });
    }
    if (g.k === 'crop') {
      const e = g.start;
      const im = imgs.get(e.img ?? '') as HTMLImageElement | undefined;
      if (!im) return;
      const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
      const k = e.w / (c.w * im.naturalWidth);
      const full = { x: e.x - c.x * im.naturalWidth * k, y: e.y - c.y * im.naturalHeight * k, w: im.naturalWidth * k, h: im.naturalHeight * k };
      const dx = p.x - g.x0;
      const dy = p.y - g.y0;
      if (g.mode === 'pan') {
        // The picture moves under the frame, and always covers it.
        const nx = Math.min(e.x, Math.max(e.x + e.w - full.w, full.x + dx));
        const ny = Math.min(e.y, Math.max(e.y + e.h - full.h, full.y + dy));
        return setLive({ [e.id]: { crop: { x: (e.x - nx) / full.w, y: (e.y - ny) / full.h, w: e.w / full.w, h: e.h / full.h } } });
      }
      let x0 = e.x;
      let y0 = e.y;
      let x1 = e.x + e.w;
      let y1 = e.y + e.h;
      if (g.hx < 0) x0 = Math.max(full.x, Math.min(x1 - 20, e.x + dx));
      if (g.hx > 0) x1 = Math.min(full.x + full.w, Math.max(x0 + 20, x1 + dx));
      if (g.hy < 0) y0 = Math.max(full.y, Math.min(y1 - 20, e.y + dy));
      if (g.hy > 0) y1 = Math.min(full.y + full.h, Math.max(y0 + 20, y1 + dy));
      return setLive({ [e.id]: { x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0), crop: { x: (x0 - full.x) / full.w, y: (y0 - full.y) / full.h, w: (x1 - x0) / full.w, h: (y1 - y0) / full.h } } });
    }
  };

  const onUp = (ev?: RPE<HTMLDivElement>) => {
    if (ev && touchUp(ev)) return;
    const g = drag.current;
    drag.current = null;
    setGuides({ x: [], y: [] });
    setMarquee(null);
    if (!g || !page) return;
    if (g.k === 'draw' && stroke) {
      const s = stroke;
      setStroke(null);
      if (s.length < 6) return;
      const xs = s.filter((_, i) => i % 3 === 0);
      const ys = s.filter((_, i) => i % 3 === 1);
      const pad = pen.size;
      const x = Math.min(...xs) - pad;
      const y = Math.min(...ys) - pad;
      const w = Math.max(...xs) + pad - x;
      const h = Math.max(...ys) + pad - y;
      const pts = s.map((v, i) => Math.round((i % 3 === 0 ? (v - x) / w : i % 3 === 1 ? (v - y) / h : v) * 10000) / 10000);
      add([{ t: 'path', x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), pts, sw: pen.size, color: pen.color, pen: tool === 'highlighter' ? 'highlighter' : tool === 'marker' ? 'marker' : 'pen' }], { select: false });
      setTool(tool);
      return;
    }
    if (g.k === 'move') {
      // Standing things keep their real size for where they now stand, and nearer ones come in front.
      const moved = here.filter((e) => g.start.some((s) => s.id === e.id));
      const fix = settle(moved, here, page);
      if (Object.keys(fix).length) setLive(fix);
    }
    if (g.k === 'resize') {
      // Sized by hand: a move no longer changes its size.
      const list = g.group ? g.group.start : [g.start];
      const fix: Record<string, Partial<El>> = {};
      for (const e of list) if (e.ground && !e.fit) fix[e.id] = { fit: true };
      if (Object.keys(fix).length) setLive(fix);
    }
    if (g.k === 'move' || g.k === 'resize' || g.k === 'rotate' || g.k === 'anchor' || g.k === 'crop') flush();
  };

  const startHandle = (ev: RPE<HTMLElement>, hx: number, hy: number) => {
    ev.stopPropagation();
    if (!canEdit) return;
    const box = ev.currentTarget.closest('.dz-over') as HTMLDivElement;
    drag.current = sel.length > 1 ? { k: 'resize', hx, hy, start: sel[0], group: { start: sel, box: bounds(sel) } } : { k: 'resize', hx, hy, start: sel[0] };
    box.setPointerCapture?.(ev.pointerId);
  };
  const startRotate = (ev: RPE<HTMLElement>) => {
    ev.stopPropagation();
    const e = sel[0];
    drag.current = { k: 'rotate', start: e, cx: e.x + e.w / 2, cy: e.y + e.h / 2 };
    (ev.currentTarget.closest('.dz-over') as HTMLDivElement).setPointerCapture?.(ev.pointerId);
  };
  const rotateByKey = (degrees: number) => {
    const e = sel[0];
    if (!canEdit || !e || e.locked) return;
    setLive({ [e.id]: { rot: ((e.rot ?? 0) + degrees + 360) % 360 } });
    flush();
  };
  const startAnchor = (ev: RPE<HTMLElement>, e: El) => {
    ev.stopPropagation();
    drag.current = { k: 'anchor', start: e };
    (ev.currentTarget.closest('.dz-over') as HTMLDivElement).setPointerCapture?.(ev.pointerId);
  };
  const startCrop = (ev: RPE<HTMLElement>, mode: 'pan' | 'size', hx = 0, hy = 0) => {
    ev.stopPropagation();
    const e = here.find((x) => x.id === cropOf);
    if (!e) return;
    const p = toPage(ev);
    drag.current = { k: 'crop', mode, hx, hy, start: e, x0: p.x, y0: p.y };
    (ev.currentTarget.closest('.dz-over') as HTMLDivElement).setPointerCapture?.(ev.pointerId);
  };

  const onDouble = (ev: React.MouseEvent) => {
    if (!canEdit) return;
    const p = toPage(ev);
    const t = topAt(p.x, p.y);
    if (!t || t.locked) return;
    if (t.t === 'text' || t.t === 'label' || (t.t === 'shape' && !isLine(t.shape)) || t.t === 'wordbank' || t.t === 'qr') setEditing(t.id);
    else if (t.t === 'image' && t.img) setCropOf(t.id);
    else if (t.t === 'image') (frameFor.current = t.id), frameIn.current?.click();
  };

  // Right-click: what you can do with the thing under the pointer, or with the page.
  const onMenu = (ev: React.MouseEvent) => {
    ev.preventDefault();
    if (!page) return;
    const p = toPage(ev);
    const t = topAt(p.x, p.y);
    const commentHere = { label: t ? 'Comment on this' : 'Comment here', icon: 'message', onClick: () => (setDraft(anchorFor(page.id, p, t, (pages ?? []).indexOf(page) + 1)), setOpenThread(''), setDrawer('comments')) } as MenuItem;
    if (!canEdit) return canComment ? openMenu(ev, [commentHere]) : undefined;
    const paste = { label: 'Paste', icon: 'copyall', hint: 'Ctrl+V', disabled: !clip.current.length, onClick: () => pasteClip() } as MenuItem;
    if (!t) {
      setSelIds([]);
      return openMenu(ev, [
        paste,
        { label: 'Select everything', icon: 'check', hint: 'Ctrl+A', onClick: () => setSelIds(shown.filter((x) => !x.locked).map((x) => x.id)) },
        'sep',
        { label: 'Add text here', icon: 'edit', hint: 'T', onClick: () => void add([{ t: 'text', text: 'Add some text', font: 'Fraunces', size: 28, color: '#262420', lh: 1.4, x: Math.round(p.x), y: Math.round(p.y), w: 360, h: textHeight({ text: 'Add some text', font: 'Fraunces', size: 28, lh: 1.4 }, 360) }], { edit: true }) },
        { label: 'Add a label pointing here', icon: 'tag', onClick: () => void add([{ t: 'label', text: 'word', ax: p.x, ay: p.y, x: p.x < page.w - 220 ? p.x + 70 : p.x - 230, y: p.y - 20, w: 160, h: 40, font: 'Fraunces', size: 18 }], { edit: true }) },
        commentHere,
      ]);
    }
    const ids = selIds.includes(t.id) ? selIds : withGroups([t.id]);
    setSelIds(ids);
    const list = here.filter((e) => ids.includes(e.id));
    const all = (f: (e: El) => Partial<El>) => patch(Object.fromEntries(list.map((e) => [e.id, f(e)])));
    const one = list.length === 1 ? list[0] : null;
    const person = one && ((one.t === 'art' && one.art === 'person') || one.char);
    openMenu(ev, [
      ...(one && (one.t === 'text' || one.t === 'label' || (one.t === 'shape' && !isLine(one.shape))) ? [{ label: 'Type', icon: 'pen', hint: 'Enter', onClick: () => setEditing(one.id) } as MenuItem] : []),
      ...(one?.t === 'image' && one.img ? [{ label: 'Crop', icon: 'edit', onClick: () => setCropOf(one.id) } as MenuItem] : []),
      ...(one?.t === 'image' ? [{ label: one.img ? 'Change the picture…' : 'Add a picture…', icon: 'picture', onClick: () => ((frameFor.current = one.id), frameIn.current?.click()) } as MenuItem] : []),
      ...(one?.t === 'image' && one.img && !one.locked ? [{ label: 'Cut out the subject…', icon: 'cut', onClick: () => (setCutOf(one.id), setWin('cutout')) } as MenuItem] : []),
      ...(person ? [{ label: 'Add a speech bubble', icon: 'discuss', onClick: () => speak(one) } as MenuItem, { label: 'Add a thought bubble', icon: 'message', onClick: () => speak(one, 'thought') } as MenuItem] : []),
      ...(one && (one.t === 'art' || one.char) ? [{ label: one.ground ? 'Let it float' : 'Stand it on the ground', icon: one.ground ? 'check' : 'ground', hint: 'sized by how far away it is', onClick: () => patch({ [one.id]: { ground: !one.ground, fit: false } }) } as MenuItem] : []),
      { label: 'Cut', icon: 'cut', hint: 'Ctrl+X', disabled:!list.some(x=>!x.locked), onClick: () => {const movable=list.filter(x=>!x.locked);copy(movable);remove(movable.map(x=>x.id));} },
      { label: 'Copy', icon: 'copyall', hint: 'Ctrl+C', onClick: () => copy(list) },
      paste,
      { label: 'Duplicate', icon: 'duplicate', hint: 'Ctrl+D', onClick: duplicate },
      ...(one ? [commentHere] : []),
      ...(list.length > 1 && !list.every((e) => e.group && e.group === list[0].group) ? [{ label: 'Group', icon: 'groups', hint: 'Ctrl+G', onClick: group } as MenuItem] : []),
      ...(list.some((e) => e.group) ? [{ label: 'Ungroup', icon: 'ungroup', hint: 'Ctrl+Shift+G', onClick: ungroup } as MenuItem] : []),
      'sep',
      { label: 'Bring to front', icon: 'layerUp', hint: 'Ctrl+]', onClick: () => zIndex('top') },
      { label: 'Bring forward', icon: 'next', hint: ']', onClick: () => zIndex('up') },
      { label: 'Send backward', icon: 'prev', hint: '[', onClick: () => zIndex('down') },
      { label: 'Send to back', icon: 'layerDown', hint: 'Ctrl+[', onClick: () => zIndex('bottom') },
      'sep',
      { label: list.every((e) => e.locked) ? 'Unlock' : 'Lock in place', icon: list.every((e) => e.locked) ? 'unlock' : 'lock', hint: list.some((e) => !canUnlock(e, meta)) ? 'fixed by the template' : undefined, disabled: list.every((e) => e.locked) && list.some((e) => !canUnlock(e, meta)), onClick: () => all(() => ({ locked: !list.every((x) => x.locked) || undefined })) },
      { label: 'Hide', icon: 'hide', onClick: () => all(() => ({ hidden: true })) },
      { label: 'Only learner A sees it', icon: list.every((e) => e.ver === 'A') ? 'check' : 'learnerA', onClick: () => all(() => ({ ver: 'A' })) },
      { label: 'Only learner B sees it', icon: list.every((e) => e.ver === 'B') ? 'check' : 'learnerB', onClick: () => all(() => ({ ver: 'B' })) },
      ...(list.some((e) => e.ver) ? [{ label: 'Both learners see it', icon: 'bothSides', onClick: () => all(() => ({ ver: undefined })) } as MenuItem] : []),
      'sep',
      { label: 'Delete', icon: 'trash', hint: 'Delete', danger: true, onClick: () => remove(list.filter((e) => !e.locked).map((e) => e.id)) },
    ]);
  };

  // Zooming with Ctrl and the wheel, around the pointer.
  useEffect(() => {
    const s = scroller.current;
    if (!s) return;
    const f = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      setZoom((z) => Math.max(0.08, Math.min(5, z * Math.exp(-e.deltaY * 0.0022))));
    };
    s.addEventListener('wheel', f, { passive: false });
    return () => s.removeEventListener('wheel', f);
  }, []);

  // ------------------------------------------------------------------ keys

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e: KeyboardEvent) => {
    if (win) return; // a window is open over the page
    if (placing && e.key === 'Escape') return setPlacing(false);
    const t = e.target as HTMLElement;
    if (t.closest('input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable="true"], [role=menu], .scrim')) {
      if (e.key === 'Escape' && editing) setEditing('');
      return;
    }
    if (t.closest('button, [role=button], input') && (e.key === 'Enter' || e.key === ' ' || e.key.startsWith('Arrow'))) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === ' ') {
      space.current = true;
      return;
    }
    if (!canEdit) return;
    if (mod && e.key.toLowerCase() === 'z') return e.preventDefault(), e.shiftKey ? edits.redo() : edits.undo();
    if (mod && e.key.toLowerCase() === 'y') return e.preventDefault(), edits.redo();
    if (mod && e.key.toLowerCase() === 'a') return e.preventDefault(), setSelIds(shown.filter((x) => !x.locked).map((x) => x.id));
    if (mod && e.key.toLowerCase() === 'd') return e.preventDefault(), duplicate();
    if (mod && e.key.toLowerCase() === 'g') return e.preventDefault(), e.shiftKey ? ungroup() : group();
    if (mod && e.key.toLowerCase() === 'c' && sel.length) return void copy(sel);
    if (mod && e.key.toLowerCase() === 'x' && sel.length) return void (copy(sel), remove(sel.filter((x) => !x.locked).map((x) => x.id)));
    if (mod && e.key === '0') return e.preventDefault(), fit();
    if (mod && (e.key === '=' || e.key === '+')) return e.preventDefault(), setZoom((z) => Math.min(5, z * 1.25));
    if (mod && e.key === '-') return e.preventDefault(), setZoom((z) => Math.max(0.08, z / 1.25));
    if (e.key === 'Escape') return setSelIds([]), setTool('select'), setCropOf('');
    if (cropOf && e.key === 'Enter') return setCropOf('');
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length) return e.preventDefault(), remove(sel.filter((x) => !x.locked).map((x) => x.id));
    if (e.key === 'Enter' && sel.length === 1 && sel[0].t !== 'image') return e.preventDefault(), setEditing(sel[0].id);
    if (e.key === ']') return zIndex(mod ? 'top' : 'up');
    if (e.key === '[') return zIndex(mod ? 'bottom' : 'down');
    if (e.key.startsWith('Arrow') && sel.length) {
      e.preventDefault();
      const n = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -n : e.key === 'ArrowRight' ? n : 0;
      const dy = e.key === 'ArrowUp' ? -n : e.key === 'ArrowDown' ? n : 0;
      const ps: Record<string, Partial<El>> = {};
      for (const x of sel) if (!x.locked) ps[x.id] = { x: x.x + dx, y: x.y + dy, ...(x.t === 'label' ? { ax: (x.ax ?? 0) + dx, ay: (x.ay ?? 0) + dy } : {}) };
      return setLive(ps, 500, 'nudge');
    }
    if (!mod && !e.altKey) {
      const k = e.key.toLowerCase();
      const map: Record<string, Tool> = { v: 'select', h: 'hand', p: 'pen', m: 'marker', l: 'label', e: 'eraser' };
      if (map[k]) return setTool(map[k]);
      if (k === 't' && page) return void add([{ t: 'text', text: 'Add some text', font: 'Fraunces', size: 28, color: '#262420', lh: 1.4, x: Math.round(page.w / 2 - 180), y: Math.round(page.h / 2 - 20), w: 360, h: textHeight({ text: 'Add some text', font: 'Fraunces', size: 28, lh: 1.4 }, 360) }], { edit: true });
    }
  };
  useEffect(() => {
    const dn = (e: KeyboardEvent) => keys.current(e);
    const upk = (e: KeyboardEvent) => e.key === ' ' && (space.current = false);
    window.addEventListener('keydown', dn);
    window.addEventListener('keyup', upk);
    return () => (window.removeEventListener('keydown', dn), window.removeEventListener('keyup', upk));
  }, []);
  // Pasting: things copied here, or a picture from anywhere.
  useEffect(() => {
    const f = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, [contenteditable="true"]') || !canEdit) return;
      const pic = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
      if (pic) return e.preventDefault(), void addPicture(pic);
      const txt = e.clipboardData?.getData('text/plain') ?? '';
      if (clip.current.length && (!txt || txt === MARK)) return pasteClip();
      if (txt.trim() && txt !== MARK) add([{ t: 'text', text: txt.trim(), font: 'Fraunces', size: 22, lh: 1.4, color: '#262420', x: 100, y: 100, w: 500, h: textHeight({ text: txt.trim(), font: 'Fraunces', size: 22, lh: 1.4 }, 500) }]);
    };
    document.addEventListener('paste', f);
    return () => document.removeEventListener('paste', f);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [add, addPicture, canEdit]);

  // ------------------------------------------------------------------ pages

  const pageMenu = (p: DPage, i: number): MenuItem[] => [
    { label: mode === 'storyboard' ? 'Duplicate the panel' : 'Duplicate the page', icon: 'copyall', hint: mode === 'storyboard' ? 'the same scene, for the next moment' : undefined, onClick: () => void dupPage(p) },
    { label: 'Make a spot-the-difference copy', icon: 'storyboard', hint: 'the same page, to change', onClick: () => void dupPage(p, 'Picture B') },
    { label: 'Move up', icon: 'prev', disabled: i === 0, onClick: () => void movePage(p, -1) },
    { label: 'Move down', icon: 'next', disabled: i === (pages?.length ?? 1) - 1, onClick: () => void movePage(p, 1) },
    { label: 'See all pages…', icon: 'board', hint: 'choose several to move or copy', onClick: () => setWin('pages') },
    'sep',
    // A resized copy is a new file, and only teachers make files.
    ...(isLearnerEmail(auth.currentUser?.email) ? [] : [{ label: 'Make a resized copy…', icon: 'copyall', hint: 'a new file', onClick: () => (setPageId(p.id), setWin('resize')) } as MenuItem]),
    { label: 'Make in bulk…', icon: 'table', hint: 'one page for each row', onClick: () => (setPageId(p.id), setWin('bulk')) },
    // On a phone the page's settings (size, margins and guides) open as a sheet from here.
    ...(phone ? [{ label: mode === 'storyboard' ? 'Panel settings' : 'Page settings', icon: 'settings', hint: 'size, margins and guides', onClick: () => (setPageId(p.id), setSelIds([]), setDrawer(null), setPropsOpen(true)) } as MenuItem] : []),
    'sep',
    { label: mode === 'storyboard' ? 'Delete the panel' : 'Delete the page', icon: 'trash', danger: true, disabled: (pages?.length ?? 0) < 2, onClick: () => void delPage(p) },
  ];
  const dupPage = async (p: DPage, name?: string) => {
    const pid = newId() + newId();
    const b = writeBatch(db);
    b.set(doc(pagesCol(d.id), pid), clean({ w: p.w, h: p.h, bg: p.bg, name: name ?? p.name, order: p.order + 0.5, scene: p.scene, horizon: p.horizon, caption: p.caption }));
    const groups = new Map<string, string>();
    for (const e of els.filter((x) => x.page === p.id)) {
      if (e.group && !groups.has(e.group)) groups.set(e.group, newId());
      b.set(doc(elsCol(d.id), newId() + newId()), clean({ ...e, id: undefined, page: pid, group: e.group ? groups.get(e.group) : undefined }));
    }
    await b.commit();
    const all = [...(pages ?? []), { id: pid, order: p.order + 0.5 } as DPage].sort((a, x) => a.order - x.order);
    const b2 = writeBatch(db);
    all.forEach((x, k) => b2.update(doc(pagesCol(d.id), x.id), { order: k }));
    await b2.commit().catch(() => {});
    setPageId(pid);
  };
  const movePage = async (p: DPage, dir: number) => {
    const list = [...(pages ?? [])];
    const i = list.findIndex((x) => x.id === p.id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const b = writeBatch(db);
    list.forEach((x, k) => b.update(doc(pagesCol(d.id), x.id), { order: k }));
    await b.commit();
  };
  const delPage = async (p: DPage) => {
    if (!(await ask(mode === 'storyboard' ? 'Delete this panel? Everything in it goes too. You can’t undo this.' : 'Delete this page? Everything on it goes too. You can’t undo this.', { ok: mode === 'storyboard' ? 'Delete the panel' : 'Delete the page' }))) return;
    const b = writeBatch(db);
    els.filter((x) => x.page === p.id).forEach((x) => b.delete(doc(elsCol(d.id), x.id)));
    b.delete(doc(pagesCol(d.id), p.id));
    await b.commit();
    setPageId('');
  };
  const newPage = async () => {
    if (!page) return;
    const pid = newId() + newId();
    await setDoc(doc(pagesCol(d.id), pid), clean({ w: page.w, h: page.h, bg: '#ffffff', order: (pages?.length ?? 0) + 1, name: mode === 'storyboard' ? `Panel ${(pages?.length ?? 0) + 1}` : undefined, scene: mode === 'storyboard' ? page.scene : undefined }));
    setPageId(pid);
  };

  // ------------------------------------------------------------------ text being typed

  const ed = here.find((e) => e.id === editing);
  const typed = (v: string) => {
    if (!ed) return;
    const p: Partial<El> = { text: v };
    if (ed.t === 'text') p.h = textHeight({ ...ed, text: v }, ed.w);
    setLive({ [ed.id]: p }, 700, 'text');
  };
  useEffect(() => {
    if (!editing) flush('text');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const cx: Ctx | null = page
    ? {
        d,
        canEdit,
        page,
        pages: pages ?? [],
        els,
        here,
        sel,
        select: setSelIds,
        accent,
        setAccent: (c) => void saveMeta(d.id, { accent: c }),
        add,
        patch,
        setLive,
        remove,
        tool,
        setTool,
        pen,
        setPen,
        addPicture,
        imgs,
        setPage: setPageP,
        addPages,
        editText: setEditing,
        view,
        zIndex,
        align,
        duplicate,
        goPage: setPageId,
        spot,
        learnerUser: isLearnerEmail(auth.currentUser?.email),
        mode,
        place,
        setScene,
        group,
        ungroup,
        drop,
        speak,
        print,
        setPrint,
        openWin: setWin,
        reveal,
        failed,
        retryPictures: () => (setFailed(new Set()), setPicTry((n) => n + 1)),
        measure,
        grey,
        setGrey,
        meta,
        setMeta,
        owner,
        canComment,
        say: setSaid,
        heightOf: (e: El) => textHeight(e, e.w),
        placing,
        setPlacing,
        draft,
        setDraft,
        openThread,
        setOpenThread,
        openDrawer: setDrawer,
        cutOf,
        setCutOf,
      }
    : null;

  if (pages === null) return <div className="dz-msg">One moment…</div>;
  if (!pages.length || !page || !cx)
    return canEdit ? <StartScreen onPick={(t) => void addPages(t, true)} /> : <div className="dz-msg">This design is empty.</div>;

  const z = zoom;
  const one = sel.length === 1 ? sel[0] : null;
  const box = sel.length ? (one ? null : bounds(sel)) : null;
  const cropEl = cropOf ? here.find((e) => e.id === cropOf) : undefined;
  const cropIm = cropEl ? (imgs.get(cropEl.img ?? '') as HTMLImageElement | undefined) : undefined;
  const cursor = tool === 'hand' ? 'grab' : tool === 'pen' || tool === 'marker' || tool === 'highlighter' ? 'crosshair' : tool === 'eraser' ? 'cell' : tool === 'label' ? 'copy' : tool === 'magic' ? 'crosshair' : 'default';

  return (
    <div className="dz" data-tool={tool}>
      {(() => {
        // In the page's own bar, one shape for every file: Saved by the title, then undo, comments, •••
        // (version history) and Download; Share follows in the bar.
        const saved = canEdit ? <span className={'dz-saved' + (edits.failed ? ' bad' : '')} role="status">{edits.failed ? <>Not saved. <button type="button" className="btn small-btn" onClick={() => void edits.retry()}>Retry save</button></> : edits.saving ? 'Saving…' : 'Saved'}</span> : <span className="dz-saved">{canComment ? 'You can look at this design, comment on it and download it' : 'You can look at this design and download it'}</span>;
        const tools = <>
        {saved}
        <span className="dz-grow" />
        <div className="dz-group">
          <button type="button" className="dz-ib" onClick={edits.undo} disabled={!edits.canUndo} data-tip="Undo (Ctrl+Z)" aria-label="Undo">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></svg>
          </button>
          <button type="button" className="dz-ib" onClick={edits.redo} disabled={!edits.canRedo} data-tip="Redo (Ctrl+Shift+Z)" aria-label="Redo">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m15 14 5-5-5-5" /><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" /></svg>
          </button>
        </div>
        <button type="button" className={'dz-ib dz-topb' + (drawer === 'comments' ? ' on' : '')} aria-pressed={drawer === 'comments'} onClick={() => (setPropsOpen(false), setDrawer(drawer === 'comments' ? null : 'comments'))} data-tip="Comments" aria-label={`Comments${openComments ? `, ${openComments} open` : ''}`}>
          <UiIcon name="discuss" size={18} />
          {openComments > 0 && <span className="dz-count" aria-hidden="true">{openComments}</span>}
        </button>
        {canEdit && (
          <button type="button" className={'dz-ib dz-topb dz-more' + (drawer === 'versions' ? ' on' : '')} aria-haspopup="menu" data-tip="More" aria-label="More" onClick={(e) => openMenuAt(e.currentTarget, [{ label: 'Version history', icon: 'history', hint: drawer === 'versions' ? 'Open' : undefined, onClick: () => (setPropsOpen(false), setDrawer(drawer === 'versions' ? null : 'versions')) }])}>
            <UiIcon name="more" size={18} />
          </button>
        )}
        <DownloadMenu cx={cx} beforeReturn={async () => { edits.flush(); return edits.retry(); }} onChoose={() => setWin('export')} />
      </>;
        return toolSlot ? createPortal(<div className="dz-top dz-top-in">{tools}</div>, toolSlot) : <div className="dz-top">{tools}</div>;
      })()}
      <div className="dz-body">
        {canEdit && <nav className="dz-rail" aria-label="Tools">
          {(
            [
              ['templates', 'Templates', <path key="t" d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />],
              ['elements', 'Elements', <path key="e" d="M7 3.5 11 10H3zM17 7a3.5 3.5 0 1 1 0 .01M4 14h7v7H4zM17 14l3.5 3.5L17 21l-3.5-3.5z" />],
              ['text', 'Text', <path key="x" d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6" />],
              ['ai', 'AI images', <path key="ai" d="M4 5h16v14H4zM4 15l5-5 6 6M16 7v4M14 9h4" />],
              ['pictures', 'Pictures', <path key="p" d="M4 5.5h16v13H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9.5h.01" />],
              ['draw', 'Draw', <path key="d" d="M4 20l4-1L19 8a2.1 2.1 0 0 0-3-3L5 16zM14 7l3 3" />],
              ['styles', 'Styles', <path key="s" d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1.2-1.6-1.2-2.7 0-.9.7-1.6 1.6-1.6h2.3A4 4 0 0 0 20.5 10.5C20.5 6.6 16.7 3.5 12 3.5zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01" />],
              ['layers', 'Layers', <path key="l" d="M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5" />],
              ['check', 'Check', <path key="c" d="M12 3.5 4.5 6.5v5c0 4.3 3.1 7.9 7.5 9 4.4-1.1 7.5-4.7 7.5-9v-5zM8.6 12.2l2.4 2.4 4.6-4.8" />],
            ] as [DrawerKey, string, JSX.Element][]
          ).sort((a, b) => (mode === 'storyboard' ? Number(b[0] === 'people') - Number(a[0] === 'people') : 0)).map(([k, label, icon]) => (
            <button key={k} type="button" className={'dz-railb' + (drawer === k ? ' on' : '')} onClick={() => (setPropsOpen(false), setDrawer(drawer === k ? null : k), k === 'draw' ? setTool('pen') : tool !== 'select' && k !== 'teach' && setTool('select'))} aria-pressed={drawer === k}>
              {k==='ai'?<AiMark size={22}/>:<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {icon}
              </svg>}
              <span>{label}</span>
            </button>
          ))}
        </nav>}
        {(canEdit || drawer === 'comments') && (
          <aside className="dz-drawer" aria-label={drawer === 'check' ? 'Check before printing' : drawer === 'comments' ? 'Comments' : drawer === 'versions' ? 'Versions' : drawer === 'styles' ? 'Styles' : 'Add to the page'} hidden={!drawer}>
            <Drawer k={drawer} cx={cx} onClose={() => setDrawer(null)} onAiOpen={()=>setDrawer('ai')}/>
            {phone && <button type="button" className="dz-sheet-scrim" aria-label="Close" onClick={() => setDrawer(null)} />}
          </aside>
        )}
        <main
          className={'dz-stage' + (over ? ' drop-on' : '') + (grey ? ' grey' : '')}
          onDragEnter={(e) => {
            if (!canEdit || !(isOurs(e) || e.dataTransfer.types.includes('Files'))) return;
            e.preventDefault();
            overDepth.current++;
            setOver(true);
          }}
          onDragLeave={() => {
            overDepth.current = Math.max(0, overDepth.current - 1);
            if (!overDepth.current) (setOver(false), setGhost(null));
          }}
          onDragOver={(e) => {
            if (!canEdit || !(isOurs(e) || e.dataTransfer.types.includes('Files'))) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (!canvas.current) return;
            const p = toPage(e);
            const inside = p.x >= 0 && p.y >= 0 && p.x <= page.w && p.y <= page.h;
            const d0 = dragging();
            // A ghost of what will land: where it will stand, and how big.
            if (inside && d0?.kind === 'el') setGhost({ ...standAt(d0.el as El, page, p.x, p.y, d0.el.ground ?? standsOnGround(d0.el as El)), scene: false });
            else if (inside && d0?.kind === 'scene') setGhost({ x: 0, y: 0, w: page.w, h: page.h, scene: true });
            else if (inside) {
              const frame = [...shown].reverse().find((x) => x.t === 'image' && !x.img && hit(x, p.x, p.y));
              const s = Math.min(page.w, page.h) * 0.3;
              setGhost(frame ? { x: frame.x, y: frame.y, w: frame.w, h: frame.h, scene: false } : { x: p.x - s / 2, y: p.y - s / 2, w: s, h: s, scene: false });
            } else setGhost(null);
          }}
          onDrop={(e) => {
            overDepth.current = 0;
            setOver(false);
            setGhost(null);
            if (!canEdit || !canvas.current) return;
            const p = toPage(e);
            const inside = p.x >= -40 && p.y >= -40 && p.x <= page.w + 40 && p.y <= page.h + 40;
            const ours = dragging();
            if (ours) {
              e.preventDefault();
              if (inside) void drop(ours, { x: Math.max(0, Math.min(page.w, p.x)), y: Math.max(0, Math.min(page.h, p.y)) });
              return;
            }
            const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith('image/'));
            if (!files.length) return;
            e.preventDefault();
            const frame = [...shown].reverse().find((x) => x.t === 'image' && hit(x, p.x, p.y));
            void (async () => {
              for (const [i, f] of files.entries()) await addPicture(f, { into: i === 0 && frame ? frame.id : undefined, at: inside && !frame ? { x: p.x + i * 24, y: p.y + i * 24 } : undefined, name: f.name.replace(/\.[a-z0-9]+$/i, '') });
            })();
          }}
        >
          <div className="dz-viewport">
          <div className="dz-scroll" ref={scroller}>
            {/* The page sits in the middle of the stage at every zoom; scrolling starts once it's bigger than the stage. */}
            <div className="dz-board" style={{ ['--bw' as string]: `${page.w * z + PAD * 2}px`, ['--bh' as string]: `${page.h * z + PAD * 2}px`, padding: PAD }}>
              <div className="dz-paper" style={{ width: page.w * z, height: page.h * z }}>
                <canvas ref={canvas} style={{ width: page.w * z, height: page.h * z }} aria-label={`${mode === 'storyboard' ? 'Panel' : 'Page'} ${pages.indexOf(page) + 1}`} aria-describedby="dz-page-words" role="img" />
                <p id="dz-page-words" className="sr-only">{pageDescription(page, els) || 'Nothing on this page yet.'}</p>
                <div className="dz-over" style={{ cursor }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover('')} onContextMenu={onMenu} onDoubleClick={onDouble}>
                  {/* Guides while moving. */}
                  {guides.x.map((g) => (
                    <span key={'gx' + g} className="dz-guide v" style={{ left: g * z }} />
                  ))}
                  {guides.y.map((g) => (
                    <span key={'gy' + g} className="dz-guide h" style={{ top: g * z }} />
                  ))}
                  {/* The safe area: things outside it may be cut off by a printer. */}
                  {print.showSafe && (() => {
                    const sa = safeArea(page, print.safe ?? SAFE_MM);
                    return <span className="dz-safe" style={{ left: sa.x * z, top: sa.y * z, width: sa.w * z, height: sa.h * z }} aria-hidden="true" />;
                  })()}
                  {/* The page's own guides, kept with the page. */}
                  {!print.guidesHidden && (['x', 'y'] as const).flatMap((axis) => (page.guides?.[axis] ?? []).map((g, i) => {
                    const at = guideAt && guideAt.axis === axis && guideAt.i === i ? guideAt.at : g;
                    const off = at < 0 || at > (axis === 'x' ? page.w : page.h);
                    return (
                      <span
                        key={axis + i}
                        className={'dz-pguide ' + (axis === 'x' ? 'v' : 'h') + (print.guidesLocked || !canEdit ? ' locked' : '') + (off ? ' off' : '')}
                        style={axis === 'x' ? { left: at * z } : { top: at * z }}
                        role="separator"
                        aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
                        aria-label={`Guide ${axis === 'x' ? 'down the page' : 'across the page'} at ${guideText(at)}`}
                        aria-valuenow={Math.round(at)}
                        aria-valuemin={0}
                        aria-valuemax={Math.round(axis === 'x' ? page.w : page.h)}
                        aria-valuetext={guideText(at)}
                        tabIndex={print.guidesLocked || !canEdit ? -1 : 0}
                        data-tip={print.guidesLocked ? undefined : off ? 'Let go to remove the guide' : `${guideText(at)}. Drag it off the page to remove it`}
                        onPointerDown={(ev) => startGuide(ev, axis, i)}
                        onKeyDown={(ev) => guideKey(ev, axis, i)}
                      />
                    );
                  }))}
                  {hover && !selIds.includes(hover) && !drag.current && (() => {
                    const h = here.find((e) => e.id === hover);
                    return h ? <span className="dz-hover" style={{ left: h.x * z, top: h.y * z, width: h.w * z, height: h.h * z, transform: `rotate(${h.t === 'label' ? 0 : h.rot ?? 0}deg)` }} /> : null;
                  })()}
                  <CommentPins cx={cx} comments={comments} z={z} />
                  {canEdit && !here.length && !page.scene && (
                    <div className="dz-empty">
                      <strong>{mode === 'storyboard' ? 'This panel is empty' : 'This page is empty'}</strong>
                      <span>{mode === 'storyboard' ? (phone ? 'Add a backdrop, people and things from the bar below.' : 'Drag a backdrop, people and things here from Scene on the left.') : phone ? 'Add text, pictures and shapes from the bar below.' : 'Add text, pictures and shapes from the left, or drop a picture here.'}</span>
                    </div>
                  )}
                  {marquee && <span className="dz-marquee" style={{ left: marquee.x * z, top: marquee.y * z, width: marquee.w * z, height: marquee.h * z }} />}
                  {ghost && <span className={'dz-ghost' + (ghost.scene ? ' scene' : '')} style={{ left: ghost.x * z, top: ghost.y * z, width: ghost.w * z, height: ghost.h * z }} aria-hidden="true" />}
                  {/* Outlines of everything selected. */}
                  {sel.length > 1 &&
                    sel.map((e) => {
                      const c = corners(e);
                      return <svg key={e.id} className="dz-outline" style={{ left: 0, top: 0 }} width={page.w * z} height={page.h * z}><polygon points={c.map(([x, y]) => `${x * z},${y * z}`).join(' ')} /></svg>;
                    })}
                  {box && (
                    <div className="dz-sel" style={{ left: box.x * z, top: box.y * z, width: box.w * z, height: box.h * z }}>
                      {canEdit && HANDLES.map(([hx, hy]) => (hx && hy ? <span key={hx + ',' + hy} className="dz-h" style={{ left: `${((hx + 1) / 2) * 100}%`, top: `${((hy + 1) / 2) * 100}%` }} onPointerDown={(ev) => startHandle(ev, hx, hy)} /> : null))}
                    </div>
                  )}
                  {one && !cropOf && <SelBox e={one} z={z} canEdit={canEdit && !one.locked} onHandle={startHandle} onRotate={startRotate} onRotateKey={rotateByKey} onAnchor={startAnchor} />}
                  {cropEl && cropIm && (
                    <CropBox e={cropEl} im={cropIm} z={z} onStart={startCrop} onDone={() => (setCropOf(''), flush())} />
                  )}
                  {ed && <TextEdit e={ed} z={z} onChange={typed} onDone={() => setEditing('')} accent={accent} />}
                </div>
              </div>
            </div>
          </div>
            <div className="dz-zoombar" role="group" aria-label="Zoom">
              <button type="button" className="dz-zb" onClick={() => setZoom((v) => Math.max(0.08, v / 1.25))} aria-label="Zoom out" data-tip="Zoom out (Ctrl −)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12" /></svg></button>
              <input type="range" className="dz-zr" min={0} max={100} step={1} value={Math.round((Math.log(z / 0.08) / Math.log(5 / 0.08)) * 100)} onChange={(e) => setZoom(+(0.08 * Math.pow(5 / 0.08, +e.target.value / 100)).toFixed(3))} aria-label="Zoom" aria-valuetext={`${Math.round(z * 100)}%`} style={{ ['--zp' as string]: `${(Math.log(z / 0.08) / Math.log(5 / 0.08)) * 100}%` }} />
              <button type="button" className="dz-zb" onClick={() => setZoom((v) => Math.min(5, v * 1.25))} aria-label="Zoom in" data-tip="Zoom in (Ctrl +)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 12h12M12 6v12" /></svg></button>
              <button type="button" className="dz-zpct" onClick={(e) => openMenuAt(e.currentTarget, [{ label: 'Fit the page', icon: 'fitPage', hint: 'Ctrl+0', onClick: fit }, 'sep', ...[0.5, 1, 1.5, 2].map((v) => ({ label: `${v * 100}%`, onClick: () => setZoom(v) }))])} aria-label={`Zoom: ${Math.round(z * 100)}%. Choose a size`}>{Math.round(z * 100)}%</button>
              <span className="dz-zsep" aria-hidden="true" />
              <button type="button" className="dz-zb dz-zfit" onClick={fit} aria-label="Fit the page" data-tip="Fit the page (Ctrl 0)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15" /></svg></button>
            </div>
          </div>
          {one && !editing && !cropOf && canEdit && (
            <div className="dz-float" role="toolbar" aria-label="Quick changes">
              {one.t === 'art' && one.art === 'person' && (
                <>
                  <span className="dz-views" role="group" aria-label="Seen from">
                    {VIEWS.map((v) => (
                      <button key={v.k} type="button" className={(one.view ?? 'front') === v.k ? 'on' : ''} aria-pressed={(one.view ?? 'front') === v.k} aria-label={v.name} data-tip={v.name} onClick={() => patch({ [one.id]: { view: v.k } })}>
                        {v.short}
                      </button>
                    ))}
                  </span>
                  <NSelect className="dz-float-sel" value={one.pose ?? 'stand'} aria-label="Pose" onChange={(e) => patch({ [one.id]: { pose: e.target.value } })}>
                    {Object.entries(POSES).map(([k, p]) => (
                      <option key={k} value={k}>{p.name}</option>
                    ))}
                  </NSelect>
                  <NSelect className="dz-float-sel" value={one.face ?? 'happy'} aria-label="Expression" onChange={(e) => patch({ [one.id]: { face: e.target.value } })}>
                    {Object.entries(FACES).map(([k, f]) => (
                      <option key={k} value={k}>{f.name}</option>
                    ))}
                  </NSelect>
                </>
              )}
              {one.t === 'art' && one.art === 'thing' && (THINGS[one.ref ?? '']?.views?.length ?? 0) > 1 && (
                <span className="dz-views" role="group" aria-label="Seen from">
                  {VIEWS.filter((v) => THINGS[one.ref ?? '']!.views!.includes(v.k)).map((v) => (
                    <button key={v.k} type="button" className={(one.view ?? THINGS[one.ref ?? '']!.views![0]) === v.k ? 'on' : ''} aria-pressed={(one.view ?? THINGS[one.ref ?? '']!.views![0]) === v.k} aria-label={v.name} data-tip={v.name} onClick={() => patch({ [one.id]: { view: v.k as ArtView } })}>
                      {v.short}
                    </button>
                  ))}
                </span>
              )}
              {one.char && <CharacterBar cx={cx} e={one} />}
              {((one.t === 'art' && one.art === 'person') || one.char) && (
                <button type="button" onClick={() => speak(one)} aria-label="Add a speech bubble" data-tip="Add a speech bubble">
                  <UiIcon name="discuss" size={15} /> Say
                </button>
              )}
              {one.t === 'image' && one.img && (
                <button type="button" onClick={() => setCropOf(one.id)} data-tip="Crop (double-click)">
                  <UiIcon name="edit" size={15} /> Crop
                </button>
              )}
              {(one.t === 'text' || one.t === 'shape' || one.t === 'label') && (
                <button type="button" onClick={() => setEditing(one.id)} data-tip="Type (Enter)">
                  <UiIcon name="pen" size={15} /> Type
                </button>
              )}
              {(one.t === 'text' || (one.t === 'shape' && one.text) || one.t === 'label') && (
                <span className="dz-fsize">
                  <button type="button" aria-label="Smaller text" data-tip="Smaller text" onClick={() => { const size = Math.max(6, Math.round((one.size ?? 22) / 1.12)); patch({ [one.id]: { size, ...(one.t === 'text' ? { h: textHeight({ ...one, size }, one.w) } : {}) } }, 'fsize'); }}>A−</button>
                  <em>{Math.round(one.size ?? 22)}</em>
                  <button type="button" aria-label="Bigger text" data-tip="Bigger text" onClick={() => { const size = Math.round((one.size ?? 22) * 1.12); patch({ [one.id]: { size, ...(one.t === 'text' ? { h: textHeight({ ...one, size }, one.w) } : {}) } }, 'fsize'); }}>A+</button>
                  <button type="button" className={one.bold ? 'on' : ''} aria-label="Bold" aria-pressed={!!one.bold} onClick={() => patch({ [one.id]: { bold: !one.bold, ...(one.t === 'text' ? { h: textHeight({ ...one, bold: !one.bold }, one.w) } : {}) } })}><b>B</b></button>
                </span>
              )}
              {phone && (
                <button type="button" onClick={() => (setDrawer(null), setPropsOpen(true))} aria-label="Settings">
                  <UiIcon name="settings" size={15} />
                </button>
              )}
              <button type="button" onClick={duplicate} data-tip="Duplicate (Ctrl+D)" aria-label="Duplicate">
                <UiIcon name="copyall" size={15} />
              </button>
              <button type="button" onClick={() => patch({ [one.id]: { locked: !one.locked } })} data-tip={one.locked ? 'Unlock' : 'Lock in place'} aria-label={one.locked ? 'Unlock' : 'Lock'}>
                <UiIcon name={one.locked ? 'unlock' : 'lock'} size={15} />
              </button>
              <button type="button" onClick={(e) => openMenu(e, [{ label: 'Bring forward', icon: 'next', hint: ']', onClick: () => zIndex('up') }, { label: 'Bring to front', icon: 'layerUp', hint: 'Ctrl+]', onClick: () => zIndex('top') }, { label: 'Send backward', icon: 'prev', hint: '[', onClick: () => zIndex('down') }, { label: 'Send to back', icon: 'layerDown', hint: 'Ctrl+[', onClick: () => zIndex('bottom') }])} data-tip="Order" aria-label="Order">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M12 3 3 8l9 5 9-5zM3 13l9 5 9-5" /></svg>
              </button>
              <button type="button" className="danger" onClick={() => remove([one.id])} data-tip="Delete (Delete)" aria-label="Delete">
                <UiIcon name="trash" size={15} />
              </button>
            </div>
          )}
          {cropOf && (
            <div className="dz-float">
              <span className="dz-float-t">Drag the picture to move it. Drag the corners to crop.</span>
              <button type="button" className="primary" onClick={() => (setCropOf(''), flush())}>
                Done
              </button>
            </div>
          )}
          {placing && (
            <div className="dz-toolnote" role="status">
              Click the thing or the place on the page to comment on.
              <button type="button" onClick={() => setPlacing(false)}>Cancel</button>
            </div>
          )}
          {tool !== 'select' && tool !== 'hand' && (
            <div className="dz-toolnote" role="status">
              {tool === 'label' ? 'Click on the picture where the label should point.' : tool === 'magic' ? 'Click the colour to take away. Hold Shift to take it away everywhere in the picture.' : tool === 'eraser' ? 'Click or drag over drawings to rub them out.' : 'Draw on the page. Hold the pen down and move.'}
              <button type="button" onClick={() => setTool('select')}>Done</button>
            </div>
          )}
          <Pages cx={cx} onMenu={pageMenu} onNew={() => void newPage()} onGrid={() => setWin('pages')} />
          <input ref={frameIn} type="file" accept="image/*" hidden onChange={(e) => (e.target.files?.[0] && void addPicture(e.target.files[0], { into: frameFor.current, name: e.target.files[0].name.replace(/\.[a-z0-9]+$/i, '') }), (e.target.value = ''))} />
        </main>
        {canEdit && (
          <aside className={'dz-props' + (phone ? propsOpen ? ' sheet' : ' is-closed' : '')} aria-label="Settings">
            {phone && propsOpen && (
              <div className="dz-sheet-head">
                <strong>Settings</strong>
                <button type="button" className="dz-ib" onClick={() => setPropsOpen(false)} aria-label="Close">×</button>
              </div>
            )}
            <Props cx={cx} />
          </aside>
        )}
      </div>
      <div className="dz-figure-modal-root" />
      <p className="sr-only" role="status" aria-live="polite">{said}</p>
      {win === 'resize' && <ResizeDialog cx={cx} measure={measure} onClose={() => setWin('')} />}
      {win === 'export' && <ExportDialog cx={cx} onClose={() => setWin('')} />}
      {win === 'bulk' && <BulkDialog cx={cx} onClose={() => setWin('')} />}
      {win === 'pages' && <PagesWindow cx={cx} onClose={() => setWin('')} />}
      {win === 'pdf' && <PdfImportDialog cx={cx} onClose={() => setWin('')} onDone={(first) => (setWin(''), setPageId(first), setSelIds([]))} />}
      {win === 'cutout' && cutOf && <CutoutDialog cx={cx} id={cutOf} onClose={() => (setWin(''), setCutOf(''))} />}
    </div>
  );
}

// The box round one thing: handles to size it, and one to turn it.
function SelBox({ e, z, canEdit, onHandle, onRotate, onRotateKey, onAnchor }: { e: El; z: number; canEdit: boolean; onHandle: (ev: RPE<HTMLElement>, hx: number, hy: number) => void; onRotate: (ev: RPE<HTMLElement>) => void; onRotateKey: (degrees: number) => void; onAnchor: (ev: RPE<HTMLElement>, e: El) => void }) {
  const rot = e.t === 'label' ? 0 : e.rot ?? 0;
  const line = e.t === 'shape' && isLine(e.shape);
  const text = e.t === 'text';
  const hs = HANDLES.filter(([hx, hy]) => (line ? hy === 0 : text ? hy === 0 || hx !== 0 : true));
  const end = e.t === 'label' ? labelEnd(e) : null;
  return (
    <>
      <div className={'dz-sel one' + (e.locked ? ' locked' : '')} style={{ left: e.x * z, top: e.y * z, width: e.w * z, height: e.h * z, transform: `rotate(${rot}deg)` }}>
        {canEdit &&
          hs.map(([hx, hy]) => (
            <span key={hx + ',' + hy} className={'dz-h' + (hx && hy ? '' : hx ? ' side-v' : ' side-h')} style={{ left: `${((hx + 1) / 2) * 100}%`, top: `${((hy + 1) / 2) * 100}%` }} onPointerDown={(ev) => onHandle(ev, hx, hy)} />
          ))}
        {canEdit && e.t !== 'label' && (
          <button type="button" className="dz-rot" onPointerDown={onRotate} onKeyDown={(ev) => { if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft' || ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onRotateKey(ev.key === 'ArrowLeft' ? -15 : 15); } }} aria-label="Turn" data-tip="Drag to turn. Arrow keys: steps of 15°">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.6M20 4v4h-4" /></svg>
          </button>
        )}
        {e.locked && <span className="dz-lockb"><UiIcon name="lock" size={11} /></span>}
      </div>
      {end && canEdit && <span className="dz-anchor" style={{ left: end.ax * z, top: end.ay * z }} onPointerDown={(ev) => onAnchor(ev, e)} data-tip="Drag to the thing the label names" />}
    </>
  );
}

function CropBox({ e, im, z, onStart, onDone }: { e: El; im: HTMLImageElement; z: number; onStart: (ev: RPE<HTMLElement>, mode: 'pan' | 'size', hx?: number, hy?: number) => void; onDone: () => void }) {
  const c = e.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const k = e.w / (c.w * im.naturalWidth);
  const full = { x: e.x - c.x * im.naturalWidth * k, y: e.y - c.y * im.naturalHeight * k, w: im.naturalWidth * k, h: im.naturalHeight * k };
  return (
    <>
      <img className="dz-cropghost" src={im.src} alt="" style={{ left: full.x * z, top: full.y * z, width: full.w * z, height: full.h * z }} draggable={false} onPointerDown={(ev) => onStart(ev, 'pan')} />
      <div className="dz-cropbox" style={{ left: e.x * z, top: e.y * z, width: e.w * z, height: e.h * z }} onPointerDown={(ev) => onStart(ev, 'pan')} onDoubleClick={onDone}>
        <img src={im.src} alt="" draggable={false} style={{ left: (full.x - e.x) * z, top: (full.y - e.y) * z, width: full.w * z, height: full.h * z }} />
        {HANDLES.map(([hx, hy]) => (
          <span key={hx + ',' + hy} className={'dz-ch' + (hx && hy ? '' : hx ? ' side-v' : ' side-h')} style={{ left: `${((hx + 1) / 2) * 100}%`, top: `${((hy + 1) / 2) * 100}%` }} onPointerDown={(ev) => onStart(ev, 'size', hx, hy)} />
        ))}
      </div>
    </>
  );
}

// Typing straight onto the page, in the thing's own font and size.
function TextEdit({ e, z, onChange, onDone, accent }: { e: El; z: number; onChange: (v: string) => void; onDone: () => void; accent: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus();
    t.select();
  }, [e.id]);
  let b = { x: 0, y: 0, w: e.w, h: e.h };
  if (e.t === 'shape') b = textBox(e);
  const chip = Math.min(e.h - 10, 24);
  if (e.t === 'label') b = (e.pin ?? 'number') === 'number' ? { x: chip + 12, y: 0, w: e.w - chip - 20, h: e.h } : { x: 10, y: 0, w: e.w - 20, h: e.h };
  const multi = e.t === 'wordbank';
  const size = (e.t === 'wordbank' ? 16 : e.size ?? 22) * z;
  const v = e.t === 'qr' ? e.url ?? '' : e.text ?? '';
  return (
    <div className="dz-typing" style={{ left: e.x * z, top: e.y * z, width: e.w * z, height: e.h * z, transform: `rotate(${e.t === 'label' ? 0 : e.rot ?? 0}deg)` }}>
      <textarea
        ref={ref}
        value={v}
        aria-label={e.t === 'qr' ? 'The link' : e.t === 'wordbank' ? 'More words, with commas between them' : 'Text'}
        placeholder={e.t === 'qr' ? 'Paste a link' : e.t === 'wordbank' ? 'Extra words, with commas' : ''}
        onChange={(ev) => onChange(ev.target.value)}
        onKeyDown={(ev) => {
          if (ev.key === 'Escape' || (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey))) ev.preventDefault(), onDone();
          if (ev.key === 'Enter' && e.t === 'label') ev.preventDefault(), onDone();
        }}
        onBlur={onDone}
        spellCheck
        style={{
          left: b.x * z,
          top: b.y * z,
          width: b.w * z,
          height: e.t === 'text' ? '100%' : b.h * z,
          font: multi || e.t === 'qr' ? `600 ${14 * Math.max(1, z)}px Karla` : `${e.italic ? 'italic ' : ''}${e.bold ? 700 : 400} ${size}px "${e.font ?? 'Fraunces'}"`,
          lineHeight: e.lh ?? 1.4,
          letterSpacing: `${(e.ls ?? 0) * ((e.size ?? 22) / 22) * z}px`,
          textAlign: e.align ?? 'left',
          color: multi || e.t === 'qr' ? '#262420' : e.color ?? '#262420',
          textTransform: e.upper ? 'uppercase' : 'none',
          caretColor: accent,
          background: multi || e.t === 'qr' ? '#fff' : 'transparent',
          paddingTop: e.t === 'label' || (e.t === 'shape' && e.valign === 'middle') ? Math.max(0, (b.h * z - size * (e.lh ?? 1.4) * Math.max(1, v.split('\n').length)) / 2) : 0,
        }}
      />
    </div>
  );
}

function Pages({ cx, onMenu, onNew, onGrid }: { cx: Ctx; onMenu: (p: DPage, i: number) => MenuItem[]; onNew: () => void; onGrid: () => void }) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    const t = setTimeout(() => {
      const out: Record<string, string> = {};
      for (const p of cx.pages) {
        const s = 92 / Math.max(p.w, p.h);
        const c = document.createElement('canvas');
        c.width = Math.round(p.w * s * 2);
        c.height = Math.round(p.h * s * 2);
        drawPage(c.getContext('2d')!, p, cx.els, { imgs: cx.imgs, view: cx.view, accent: cx.accent }, s * 2);
        out[p.id] = c.toDataURL('image/jpeg', 0.8);
      }
      setThumbs(out);
    }, 400);
    return () => clearTimeout(t);
  }, [cx.pages, cx.els, cx.imgs, cx.view, cx.accent]);
  return (
    <div className="dz-pages" aria-label={cx.mode === 'storyboard' ? 'Panels' : 'Pages'}>
      {cx.pages.map((p, i) => (
        <div key={p.id} className="dz-pg-wrap">
          <button
            type="button"
            className={'dz-pg' + (p.id === cx.page.id ? ' on' : '')}
            onClick={() => (cx.goPage(p.id), cx.select([]))}
            onContextMenu={(e) => (e.preventDefault(), cx.canEdit && openMenu(e, onMenu(p, i)))}
            aria-label={`${cx.mode === 'storyboard' ? 'Panel' : 'Page'} ${i + 1}${p.name ? ', ' + p.name : ''}`}
            aria-current={p.id === cx.page.id}
          >
            {thumbs[p.id] ? <img src={thumbs[p.id]} alt="" style={{ aspectRatio: `${p.w} / ${p.h}` }} /> : <span className="dz-pg-blank" style={{ aspectRatio: `${p.w} / ${p.h}` }} />}
            <span className="dz-pg-n">{p.name || i + 1}</span>
          </button>
          {cx.canEdit && p.id === cx.page.id && (
            <button type="button" className="dz-pg-more" aria-label="Page options" onClick={(e) => openMenu(e, onMenu(p, i))}>
              ⋯
            </button>
          )}
        </div>
      ))}
      {cx.canEdit && cx.pages.length > 1 && (
        <button type="button" className="dz-pg grid" onClick={onGrid} aria-label="See all pages" data-tip="See all pages">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
        </button>
      )}
      {cx.canEdit && (
        <button type="button" className="dz-pg add" onClick={onNew} aria-label={cx.mode === 'storyboard' ? 'Add a panel' : 'Add a page'} data-tip={cx.mode === 'storyboard' ? 'Add a panel' : 'Add a page'}>
          <span>+</span>
        </button>
      )}
    </div>
  );
}

