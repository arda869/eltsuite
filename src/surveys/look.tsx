import { useEffect, useLayoutEffect, useState, type ComponentType, type RefObject } from 'react';
import type { SurveyArt, SurveyForm, SurveyLook } from '../../functions/surveys/model.js';

// How a survey looks: Professional unless its maker chose another. A look only changes what is seen, never a question, an
// answer or what a button does. Each is a file of its own and loads only for a survey that has it.

export type Art = SurveyArt;
export type PageProps = { motif: Art; tone: string; at: 'cover' | 'step' | 'end'; /** The page they are on, from 0, and how many. */ i: number; n: number };
export type CoverProps = { motif: Art; tone: string; mins: number };
export type DashProps = { motif: Art; tone: string; /** The survey is closed: the way is walked to its end. */ end?: boolean; /** How many of those asked have answered, 0 to 1, where that is known. */ part?: number };
export type PicProps = { motif: Art; tone: string };
export type LookParts = { /** Its pictures, for choosing one: small, and what each is called. */ Pic?: ComponentType<PicProps>; names?: Record<Art, string>; /** Behind or over the page. */ Page?: ComponentType<PageProps>; /** Under the questions. */ Strip?: ComponentType<PageProps>; /** On the cover. */ Cover?: ComponentType<CoverProps>; /** Over a dashboard. */ Dash?: ComponentType<DashProps> };

const FILES: Record<SurveyLook, () => Promise<{ LOOK_PARTS: LookParts }>> = { professional: () => import('./lookProfessional'), paper: () => import('./lookPaper'), bold: () => import('./lookBold'), letter: () => import('./lookLetter') };
const have = new Map<SurveyLook, LookParts>();
const PLAIN: LookParts = {};
export const lookOf = (s: Pick<SurveyForm, 'look'>): SurveyLook => s.look ?? 'professional';

/** The look, when it has loaded; the last one until then, and null at first. If it can't load, the survey still works without it. */
export function useLook(k: SurveyLook): { k: SurveyLook; parts: LookParts } | null {
  const [got, set] = useState<{ k: SurveyLook; parts: LookParts } | null>(() => { const parts = have.get(k); return parts ? { k, parts } : null; });
  useEffect(() => {
    let on = true;
    const show = (parts: LookParts) => { if (on) set((g) => (g?.k === k && g.parts === parts ? g : { k, parts })); }, held = have.get(k);
    if (held) { show(held); return () => void (on = false); }
    const late = window.setTimeout(() => show(PLAIN), 5000);
    FILES[k]().then((m) => { have.set(k, m.LOOK_PARTS); show(m.LOOK_PARTS); }, () => show(PLAIN)).finally(() => clearTimeout(late));
    return () => { on = false; clearTimeout(late); };
  }, [k]);
  return got;
}

/** Where something on the page starts, from the top, and whether the page is wide: for a picture that goes with it. `el` is the look's own Page. */
export function useBeside(el: RefObject<HTMLElement>, what: string, at: string) {
  const [got, set] = useState({ top: -1, wide: false });
  useLayoutEffect(() => {
    const back = el.current!, page = back.parentElement!, it = page.querySelector<HTMLElement>(what);
    const o = new ResizeObserver(() => { const top = it ? it.offsetTop + ((it.offsetParent as HTMLElement | null)?.offsetTop ?? 0) : 0, wide = back.clientWidth >= 900 && back.clientHeight >= 520; set((g) => (g.top === top && g.wide === wide ? g : { top, wide })); });
    [back, it, page.querySelector('.svy-open')].forEach((x) => x && o.observe(x));
    return () => o.disconnect();
  }, [el, what, at]);
  return got;
}

/** How large a question can be written. */
export const sizeOf = (questions: SurveyForm['sections'][number]['questions'] = []) => {
  const n = Math.max(0, ...questions.map((q) => q.prompt.length)), k = Math.max(0, ...questions.map((q) => q.options?.length ?? 0));
  return n > 180 ? 'most' : n > 84 || k > 6 ? 'long' : n > 46 || k > 4 ? 'mid' : 'short';
};
/** How large a title can be written. */
export const titleSize = (t: string) => (t.length > 90 ? 'most' : t.length > 44 ? 'long' : t.length > 22 || t.split(/\s+/).some((w) => w.length > 13) ? 'mid' : 'short');

// ------------------------------------------------------------------ colours

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** a with this much of b in it. */
export const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
