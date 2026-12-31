import type { CoverProps, DashProps, LookParts, Art, PageProps, PicProps } from './look';
import { mix } from './look';
import './look-bold.css';

// Look B, “In one colour”: the survey's colour fills the page and the words are as large as they can be. Each ready-made
// survey has a mark of its own, a piece of punctuation. A deeper tide of the colour rises as the pages go by.

/** The marks, each in a square of 400: drawn, so they load with nothing and are the same everywhere. */
const MARK: Record<Art, string> = {
  mountain: 'M200 20A180 180 0 1 1 199.9 20Z',
  signpost: 'M70 148C70 58 132 0 212 0 300 0 356 52 356 126 356 190 318 222 278 250 248 272 238 286 238 312H150C150 252 178 224 216 196 244 176 258 160 258 130 258 102 240 84 212 84 184 84 166 106 164 148ZM194 330A48 48 0 1 1 193.9 330Z',
  boat: 'M206 60C280 60 326 112 326 188 326 290 246 362 134 386L116 340C176 322 214 292 222 254 212 260 198 262 184 262 126 262 84 220 84 162 84 104 134 60 206 60Z',
  houses: 'M396 400H262L224 360C194 388 154 404 114 404 46 404 2 364 2 306 2 256 32 224 86 196 62 166 52 142 52 110 52 46 100 2 172 2 238 2 280 40 280 96 280 144 250 178 194 206L262 278C278 252 286 222 288 186H372C368 246 350 296 318 336ZM142 146C174 130 190 116 190 94 190 80 182 72 168 72 152 72 142 84 142 104 142 118 144 130 142 146ZM168 302 124 254C106 266 98 278 98 294 98 312 110 324 130 324 144 324 156 316 168 302Z',
  birds: 'M200 24A84 84 0 1 1 199.9 24ZM200 216A84 84 0 1 1 199.9 216Z',
  tools: 'M150 20H250V150H380V250H250V380H150V250H20V150H150Z',
  hills: 'M20 150H380V250H20Z',
};
/** The deeper tide and the light mark of each colour. */
const TIDE: Record<string, [string, string]> = { '#b4502c': ['#93360f', '#f8b88a'], '#8c630f': ['#6d4a00', '#f5cf6b'], '#99503a': ['#7a3520', '#f0b8a0'], '#75529b': ['#5a3a80', '#d0b9ea'], '#3f609c': ['#28477f', '#aac6f4'], '#1d7478': ['#075a5e', '#8fd3cf'] };
const tide = (tone: string) => TIDE[tone] ?? [mix(tone, '#000000', .25), mix(tone, '#ffffff', .6)];
const vars = (tone: string) => ({ ['--tide' as string]: tide(tone)[0], ['--lift' as string]: tide(tone)[1] });
const Mark = ({ motif, className, fill }: { motif: Art; className?: string; fill?: string }) => <svg className={className} viewBox="0 0 400 428" aria-hidden="true"><path d={MARK[motif]} fill={fill ?? 'currentColor'} fillRule="evenodd" /></svg>;

const Page = ({ tone, at, i, n }: PageProps) => <div className="lkb-back" aria-hidden="true" style={vars(tone)}>{at !== 'cover' && <i className={'lkb-tide' + (at === 'end' ? ' is-full' : '')} style={{ height: at === 'end' ? '100%' : `${((i + 1) / n) * 100}%` }} />}</div>;
const Cover = ({ motif, tone }: CoverProps) => <span className="lkb-mark" style={{ color: tide(tone)[1] }}><Mark motif={motif} /></span>;
const Dash = ({ motif, tone, title }: DashProps) => <div className="lkb-dash" aria-hidden="true" style={{ ...vars(tone), background: tone }}><b>{title}</b><Mark motif={motif} /></div>;
const Pic = ({ motif, tone }: PicProps) => <span className="lkb-pic" style={{ background: tone }}><Mark motif={motif} fill={tide(tone)[1]} /></span>;
export const LOOK_PARTS: LookParts = { Page, Cover, Dash, Pic, names: { mountain: 'Full stop', signpost: 'Question mark', boat: 'Comma', houses: 'And', birds: 'Colon', tools: 'Plus', hills: 'Dash' } };
