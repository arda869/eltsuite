import { lazy, Suspense, type ComponentType } from 'react';
import { READY_SURVEYS } from './readyMade';
import type { Step } from './Answering';

// TEMPORARY: three looks for Surveys, to choose from in pictures. ?look=a|b|c turns one on for this browser tab; without it
// nothing here is loaded and every screen is as it was. The one that is chosen stays and this marker goes.

export type LookKey = 'a' | 'b' | 'c';
export type Motif = 'needs' | 'end' | 'lesson' | 'parents' | 'observation' | 'workshop' | 'plain';
export type PageProps = { motif: Motif; tone: string; at: 'cover' | 'step' | 'end'; /** The page they are on, from 0, and how many. */ i: number; n: number };
export type CoverProps = { motif: Motif; tone: string; mins: number; org: string };
export type DashProps = { motif: Motif; tone: string; title: string };
export type CardProps = { motif: Motif; tone: string; mins: number };
export type LookParts = { Page: ComponentType<PageProps>; Strip: ComponentType<PageProps>; Cover: ComponentType<CoverProps>; Dash: ComponentType<DashProps>; Card: ComponentType<CardProps> };

function read(): LookKey | null {
  try {
    const q = new URLSearchParams(location.search).get('look');
    if (q !== null) sessionStorage.setItem('svLook', q);
    const k = sessionStorage.getItem('svLook');
    return k === 'a' || k === 'b' || k === 'c' ? k : null;
  } catch { return null; }
}
export const LOOK = read();
if (LOOK) document.documentElement.dataset.svLook = LOOK;

// The same colours as the rest of the app, with more life in them: each is at least 5 to 1 against white.
export const RICH: Record<string, string> = { flame: '#b4502c', ochre: '#8c630f', clay: '#99503a', plum: '#75529b', slate: '#3f609c', teal: '#1d7478', graphite: '#4d4d4d' };

const parts = { a: () => import('./lookA'), b: () => import('./lookB'), c: () => import('./lookC') };
const part = <K extends keyof LookParts>(k: K) => (LOOK ? lazy(() => parts[LOOK!]().then((m) => ({ default: m.LOOK_PARTS[k] as ComponentType<object> }))) : null);
const Page = part('Page'), Strip = part('Strip'), Cover = part('Cover'), Dash = part('Dash'), Card = part('Card');
const show = (C: ComponentType<object> | null, p: object) => (C ? <Suspense fallback={null}><C {...p} /></Suspense> : null);

/** A survey made from a ready-made one keeps its picture. */
export const motifOf = (title: string): Motif => (sessionStorage.getItem('svMotif') as Motif) || ((READY_SURVEYS.find((r) => r.name === title.trim())?.id as Motif) ?? 'plain');
export const lookPage = (p: PageProps) => show(Page, p);
export const lookStrip = (p: PageProps) => show(Strip, p);
export const lookCover = (p: CoverProps) => show(Cover, p);
export const lookDash = (p: DashProps) => show(Dash, p);
export const lookCard = (p: CardProps) => show(Card, p);
/** How large a question can be written. */
export const sizeOf = (step?: Step) => { const n = Math.max(0, ...(step?.questions ?? []).map((q) => q.prompt.length)), k = Math.max(0, ...(step?.questions ?? []).map((q) => q.options?.length ?? 0)); return n > 84 || k > 6 ? 'long' : n > 46 || k > 4 ? 'mid' : 'short'; };

// ------------------------------------------------------------------ colours

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** a with this much of b in it. */
export const mix = (a: string, b: string, k: number) => { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
