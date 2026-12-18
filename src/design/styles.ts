import type { DMeta, DPage, El, TStyle } from './model';

// Text styles and team templates (D06), with no drawing or saving: shared by the editor and checked in
// Node. A text box that uses a style keeps its key (`style`); changing the style changes every box
// that uses it, on every page, as one change (so one Undo puts them all back). Things a template's
// owner has fixed are never changed by a style, and stay locked in every copy.

export const STYLE_KEYS = ['font', 'size', 'bold', 'italic', 'underline', 'color', 'lh', 'ls', 'upper', 'align'] as const;

// The styles every design starts with: the same as the Text drawer's title, heading, body and
// instruction, so a box added from there already has its style.
export const BASE_STYLES: Record<string, TStyle> = {
  title: { name: 'Title', font: 'Fraunces', size: 64, bold: true, lh: 1.1, color: '#262420' },
  heading: { name: 'Heading', font: 'Karla', size: 34, bold: true, lh: 1.2, color: '#262420' },
  body: { name: 'Body', font: 'Fraunces', size: 20, lh: 1.5, color: '#262420' },
  instruction: { name: 'Instruction', font: 'Karla', size: 22, bold: true, lh: 1.35, color: '#262420' },
};

export const stylesOf = (meta: Pick<DMeta, 'styles'>): Record<string, TStyle> => ({ ...BASE_STYLES, ...(meta.styles ?? {}) });

export const hasText = (e: El) => e.t === 'text' || e.t === 'label' || (e.t === 'shape' && !!e.text);

// What a style sets on a text box. Things the style leaves out go back to the box's usual look.
export function styleProps(s: TStyle): Partial<El> {
  const out: Partial<El> = {};
  for (const k of STYLE_KEYS) (out as Record<string, unknown>)[k] = s[k];
  return out;
}

// A style taken from a text box, to save under a name.
export function styleFrom(e: El, name: string): TStyle {
  const out: TStyle = { name };
  for (const k of STYLE_KEYS) if (e[k] !== undefined) (out as Record<string, unknown>)[k] = e[k];
  return out;
}

// Whether a box looks the way its style says.
export function matchesStyle(e: El, s: TStyle): boolean {
  return STYLE_KEYS.every((k) => (e[k] ?? undefined) === (s[k] ?? undefined) || (k === 'color' && (e.color ?? '#262420') === (s.color ?? '#262420')));
}

// The changes that give every box using `key` the style's look, on every page. Fixed things are left
// as they are. `height` gives a text box's new height for its new words' size (the editor measures it).
export function restyle(els: El[], key: string, s: TStyle, height?: (e: El) => number): Record<string, Partial<El>> {
  const out: Record<string, Partial<El>> = {};
  for (const e of els) {
    if (e.style !== key || e.fixed || !hasText(e)) continue;
    const p = styleProps(s);
    if (e.t === 'text' && height) p.h = height({ ...e, ...p } as El);
    out[e.id] = p;
  }
  return out;
}

// A type pair on a page or a design: headings and titles take the heading font, everything else the
// body font. Fixed things stay as they are.
export function applyPair(els: El[], pair: { heading: string; body: string }, height?: (e: El) => number): Record<string, Partial<El>> {
  const out: Record<string, Partial<El>> = {};
  for (const e of els) {
    if (e.fixed || !hasText(e)) continue;
    const head = e.style === 'title' || e.style === 'heading' || (!e.style && (e.size ?? 22) >= 30);
    const p: Partial<El> = { font: head ? pair.heading : pair.body };
    if (e.t === 'text' && height) p.h = height({ ...e, ...p } as El);
    out[e.id] = p;
  }
  return out;
}

// A new key for a style saved by the teacher.
export const styleKey = (name: string, taken: Record<string, unknown>) => {
  const base = 'st-' + (name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'style');
  let k = base;
  for (let n = 2; k in taken; n++) k = `${base}-${n}`;
  return k;
};

// ------------------------------------------------------------------ team templates

// A fixed thing stays where the template's owner put it in a copy (a design that remembers the
// template it came from). In the template itself it can be changed, and so it can once its owner stops
// sharing it as a template.
export const canUnlock = (e: El, meta: Pick<DMeta, 'template' | 'from'>) => !e.fixed || !!meta.template || !meta.from;

// A template's pages, copied for a teacher: new ids for every page, thing and group, fixed things
// locked, and the pictures they use listed so they can be copied into the teacher's own file.
export function copyTemplate(pages: DPage[], els: El[], o: { newId: () => string; order?: number }): { pages: DPage[]; els: El[]; media: string[] } {
  const ids = new Map<string, string>();
  const groups = new Map<string, string>();
  const media = new Set<string>();
  const outPages = pages.map((p, i) => {
    const id = o.newId();
    ids.set(p.id, id);
    const { bulk: _bulk, ...rest } = structuredClone(p);
    return { ...rest, id, order: (o.order ?? 0) + i } as DPage;
  });
  const outEls: El[] = [];
  for (const e of els) {
    const page = ids.get(e.page);
    if (!page) continue;
    const c = structuredClone(e);
    c.id = o.newId();
    c.page = page;
    if (c.group) {
      if (!groups.has(c.group)) groups.set(c.group, o.newId());
      c.group = groups.get(c.group);
    }
    if (c.fixed) c.locked = true;
    for (const m of mediaOf(c)) media.add(m);
    outEls.push(c);
  }
  return { pages: outPages, els: outEls, media: [...media] };
}

// Every picture a thing uses from its file's media.
export function mediaOf(e: El): string[] {
  const out: string[] = [];
  if (e.t === 'image' && e.img) out.push(e.img);
  if (e.cut?.src) out.push(e.cut.src);
  if (e.cut?.mask) out.push(e.cut.mask);
  if (e.t === 'figure' && e.figure?.kind === 'map' && e.figure.backgroundImage) out.push(e.figure.backgroundImage);
  return out;
}

// Whether the template has been changed since a copy was made from it.
export const templateChanged = (from: DMeta['from'], tpl: DMeta['template'] | undefined) => !!from && !!tpl && tpl.at > from.at;
