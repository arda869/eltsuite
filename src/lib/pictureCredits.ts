import type { JSONContent } from '@tiptap/core';
import { creditsOf } from '../minigames/dress';
import type { MiniGame } from '../minigames/model';

/* The credits of a lesson's pictures. They are kept with each picture, as they came from the library, and shown together
 * once, in small print at the end of the lesson: on screen, on paper, in Word, on slides and in every copy. This is the only
 * place that gathers them and decides their words. Nothing saved is rewritten. */

/** A credit as it is saved, and what its picture shows. */
export type Credited = { name: string; credit: string };
/** Some words, or a link. An address is shortened to what a person can read and type. */
export type CreditPart = { t: string; url?: string };
export type CreditLine = CreditPart[];

const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const ADDRESS = /https?:\/\/[^\s<>"”)]+/g;
/** Credits from a library name where the picture is. One the teacher typed (“Photo by Ann”) doesn't have to. */
const FROM_LIBRARY = /https?:\/\/|\bvia (?:Wikimedia|Pixabay|Openverse|Unsplash|Pexels|Flickr)/i;
/** The line imported tasks have under their pictures: “Photo: Cat.jpg — Ann. CC BY 4.0. https://…”. */
const PHOTO_LINE = /^Photo:\s*(.+https?:\/\/commons\.wikimedia\.org\/\S+)$/;

const wordsIn = (n: JSONContent): string => n.text ?? (n.content ?? []).map(wordsIn).join('');
/** The credit in a line of its own under a picture, or nothing. It is shown at the end of the lesson, not where it stands. */
export function photoLine(n: JSONContent | null | undefined): string {
  if (n?.type !== 'paragraph' || !n.content?.length || n.content.some((c) => c.type !== 'text')) return '';
  return str(wordsIn(n)).match(PHOTO_LINE)?.[1] ?? '';
}
/** What stands beside a reading box's photo: only a credit the teacher typed, as an article has. One from a library goes to the end. */
export const besidePhoto = (credit: unknown): string => (FROM_LIBRARY.test(str(credit)) ? '' : str(credit));

/** Every credit in some content, in its order: pictures, reading boxes, cards and games.
 *  games: false on paper, where games don't print. lines: false in a Collab document, where such a line is the writer's own. */
export function creditsIn(content: unknown, { games = true, lines = true } = {}): Credited[] {
  const out: Credited[] = [];
  const add = (name: unknown, credit: unknown) => { const c = str(credit); if (c) out.push({ name: str(name), credit: c }); };
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown> & JSONContent;
    const line = lines ? photoLine(o) : '';
    if (line) return add('', line);
    if (o.type === 'picture') {
      if (o.attrs?.src) add(o.attrs.alt || wordsIn(o), o.attrs.credit);
      o.content?.forEach(walk);
      return;
    }
    for (const [key, x] of Object.entries(o)) {
      if (!x || typeof x !== 'object') continue;
      // A reading box's photo: its own credit stays beside it unless it came from a library.
      if (key === 'attrs' && (x as Record<string, unknown>).more && typeof (x as Record<string, unknown>).more === 'object') {
        const { more, ...rest } = x as { more: Record<string, unknown>; src?: string };
        if (rest.src && !besidePhoto(more.credit)) add(more.alt, more.credit);
        const { credit: _, ...others } = more;
        walk(others); walk(rest);
      } else if (key === 'mini') {
        if (!games) continue;
        const shown = new Set(creditsOf(x as MiniGame).map(str));
        const about = (y: unknown): void => {
          if (Array.isArray(y)) y.forEach(about);
          else if (y && typeof y === 'object') { const a = y as Record<string, unknown>; if (shown.has(str(a.credit))) add(a.alt, a.credit); Object.values(a).forEach(about); }
        };
        about((x as MiniGame).items);
      } else walk(x);
    }
    if (typeof o.credit === 'string' && (o.src || o.picture || o.image || o.alt)) add(o.alt || o.title, o.credit);
  };
  walk(content);
  return out;
}

/** What can have pictures in these tasks, for a list of credits. */
export const creditedIn = (tasks: readonly { instrDoc?: unknown; content?: unknown }[]): unknown[] => tasks.flatMap((t) => [t.instrDoc, t.content]);

/** An address people can read: no “https://www.”, and no ending that says nothing. */
export const shortAddress = (url: string): string => url.replace(/^https?:\/\/(?:www\.)?/, '').replace(/[?&](?:utm_[^&]*|uselang=[^&]*)/g, '').replace(/\/$/, '');

type Work = { name: string; by: string; licence: string; licenceUrl: string; site: string; url: string };
const MOST = 60;
/** A picture's name in few words: the name of a file, without its ending. */
const few = (name: string) => {
  const t = name.replace(/\.(?:jpe?g|png|gif|svg|webp|tiff?)$/i, '').replace(/_/g, ' ').trim();
  return t.length > MOST ? t.slice(0, MOST).replace(/\s+\S*$/, '') + '…' : t;
};
/** A credit from a library, in its parts. One in anybody's own words has none, and is shown as it was written. */
function read(credit: string): Work | null {
  // “Cat” by Ann, CC BY 4.0, via Wikimedia Commons. Source: https://… . Licence: https://…
  const a = credit.match(/^“(.+)”(?: by (.+))?, ([^,]+), via ([^.:]+?)\. Source: (https?:\/\/\S+?)(?:\.? Licence: (https?:\/\/\S+))?\.?$/);
  if (a) return { name: few(a[1]), by: a[2]?.trim() ?? '', licence: a[3].trim(), site: a[4].trim(), url: a[5], licenceUrl: a[6] ?? '' };
  // Cat.jpg — Ann. CC BY 4.0 (https://…). https://commons.wikimedia.org/…
  const b = credit.match(/^(.+?) — (.+?)\. ((?:CC|Public domain|PD|No restrictions|GFDL|FAL|Attribution)[^()]*?)(?: \((https?:\/\/[^)\s]+)\))?\. (https?:\/\/\S+?)\.?$/i);
  if (b) return { name: few(b[1]), by: b[2].trim(), licence: b[3].trim(), licenceUrl: b[4] ?? '', site: /wikimedia\.org/.test(b[5]) ? 'Wikimedia Commons' : '', url: b[5] };
  return null;
}
const and = (parts: CreditPart[][]): CreditPart[] => parts.flatMap((p, i) => [...(i ? [{ t: i === parts.length - 1 ? ' and ' : ', ' }] : []), ...p]);
/** Words with their addresses shortened, and made links. */
function linked(text: string): CreditPart[] {
  const out: CreditPart[] = [];
  let at = 0;
  for (const m of text.matchAll(ADDRESS)) {
    const url = m[0].replace(/[.,;:]+$/, '');
    if (m.index > at) out.push({ t: text.slice(at, m.index) });
    out.push({ t: shortAddress(url), url });
    at = m.index + url.length;
  }
  if (at < text.length) out.push({ t: text.slice(at) });
  return out;
}

/** The lines to show, each source once: “Cat” by Ann, CC BY 4.0, Wikimedia Commons, commons.wikimedia.org/?curid=1.
 *  Two pictures by one maker share a line. */
export function creditLines(all: readonly Credited[]): CreditLine[] {
  const makers = new Map<string, Work[]>(), own = new Map<string, { credit: string; names: string[] }>();
  const order: (() => CreditLine)[] = [];
  for (const { name, credit } of all) {
    const w = read(credit);
    if (w) {
      const key = w.by ? `${w.by.toLowerCase()}|${w.site}` : w.url, had = makers.get(key);
      if (!had) { const list = [w]; makers.set(key, list); order.push(() => byMaker(list)); }
      else if (!had.some((x) => x.url === w.url)) had.push(w);
      continue;
    }
    const key = credit.toLowerCase(), had = own.get(key), label = few(name);
    if (!had) { const one = { credit, names: label ? [label] : [] }; own.set(key, one); order.push(() => inOwnWords(one)); }
    else if (label && !had.names.includes(label)) had.names.push(label);
  }
  return order.map((line) => line().reduce<CreditLine>((out, p) => { const last = out[out.length - 1]; if (last && !last.url && !p.url) last.t += p.t; else out.push({ ...p }); return out; }, []));
}
function byMaker(works: Work[]): CreditLine {
  const [first] = works, licence = (w: Work): CreditPart => ({ t: w.licence, ...(w.licenceUrl ? { url: w.licenceUrl } : {}) }), source = (w: Work): CreditPart => ({ t: shortAddress(w.url), url: w.url });
  const by = first.by ? [{ t: ` by ${first.by}` }] : [], site = first.site ? [{ t: `, ${first.site}` }] : [];
  if (works.length === 1) return [{ t: `“${first.name}”` }, ...by, { t: ', ' }, licence(first), ...site, { t: ', ' }, source(first)];
  const same = works.every((w) => w.licence === first.licence);
  return [...and(works.map((w) => [{ t: `“${w.name}” (` }, ...(same ? [] : [licence(w), { t: ', ' }]), source(w), { t: ')' }])), ...by, ...(same ? [{ t: ', ' }, licence(first)] : []), ...site];
}
/** Its picture's name first, unless the words name it already. */
function inOwnWords({ credit, names }: { credit: string; names: string[] }): CreditLine {
  const said = names.filter((n) => !credit.toLowerCase().includes(n.toLowerCase()));
  return [...(said.length ? [...and(said.map((n) => [{ t: n }])), { t: ': ' }] : []), ...linked(credit)];
}
/** A line in plain words, for paper. */
export const creditText = (line: CreditLine): string => line.map((p) => p.t).join('');
export const CREDITS_TITLE = 'Picture credits';
