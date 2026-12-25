import type { CSSProperties } from 'react';
import { Clip } from './Clip';
import type { Part, Picture } from './homeShots';
import './pic.css';

// A picture of the app on a public page, or the part of it that matters. A phone can show a smaller part, so it
// stays readable.
const vars = (p: Picture, [x, y, w, h]: Part, k: string) => ({
  [`--${k}r`]: `${w} / ${h}`, [`--${k}w`]: `${(p.w / w) * 100}%`, [`--${k}x`]: `${(-x / w) * 100}%`, [`--${k}y`]: `${(-y / h) * 100}%`,
});
const parts = (of: Picture, part: Part = [0, 0, of.w, of.h], phone: Part = part) => ({ ...vars(of, part, 'c'), ...vars(of, phone, 'p') });

export function Pic({ of, part, phone, eager, className = '' }: { of: Picture; part?: Part; phone?: Part; eager?: boolean; className?: string }) {
  return <span className={('hp-pic ' + className).trim()} style={parts(of, part, phone) as CSSProperties}><img src={of.src} alt={of.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />{of.clip && <Clip src={of.clip} />}</span>;
}

/** A picture on a soft panel of colour, as on the home page. */
export type Panel = { of: Picture; part?: Part; phone?: Part; tone?: 'peach' | 'sage' | 'sand' | 'rose' | 'blue' };
export const PicPanel = ({ of, part, phone, tone }: Panel) => <figure className="pic-panel" data-tone={tone}><Pic of={of} part={part} phone={phone} /></figure>;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
/** The same panel as text, for the pages written in HTML (DesignPage). */
export const panelHtml = ({ of, part, phone, tone }: Panel) =>
  `<figure class="pic-panel" data-tone="${tone ?? ''}"><span class="hp-pic" style="${Object.entries(parts(of, part, phone)).map(([k, v]) => `${k}:${v}`).join(';')}"><img src="${of.src}" alt="${esc(of.alt)}" loading="lazy" decoding="async"/></span></figure>`;
