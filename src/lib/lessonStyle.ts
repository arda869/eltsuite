// Presentation only. Missing or unrecognised values (including the old Teenagers style) use the Adult view.
export type LessonStyle = 'adult' | 'young' | 'exam';
export const lessonStyleOf = (c?: { lessonStyle?: unknown } | null): LessonStyle =>
  c?.lessonStyle === 'young' || c?.lessonStyle === 'exam' ? c.lessonStyle : 'adult';

/** The look of a class's minigames: a toy world for Young learner, a grown-up one for the others. */
export const miniLookOf = (c?: { lessonStyle?: unknown } | null) => (lessonStyleOf(c) === 'young' ? 'young' as const : 'adult' as const);

// Local files also work inside print windows and the PDF capture frame. Exam Sans is Liberation Sans
// (SIL Open Font Licence, public/fonts/liberation/OFL.txt): the plain exam-paper look, close to Arial.
export const EXAM_FACE = `'Exam Sans', 'Liberation Sans', Arimo, sans-serif`;
export function lessonFonts(origin = '') {
  return `@font-face { font-family: 'Lesson IPA'; src: url('${origin}/fonts/noto/noto-sans-latin-ext-400-normal.woff2') format('woff2'); unicode-range: U+0100-02FF,U+1D00-1DBF,U+1E00-1EFF; font-display: block; }
@font-face { font-family: 'Lesson IPA'; src: url('${origin}/fonts/noto/noto-sans-latin-400-normal.woff2') format('woff2'); unicode-range: U+0000-00FF; font-display: block; }
@font-face { font-family: 'Atkinson Hyperlegible'; src: url('${origin}/fonts/atkinson/Regular.ttf') format('truetype'); font-weight: 400; font-display: block; }
@font-face { font-family: 'Atkinson Hyperlegible'; src: url('${origin}/fonts/atkinson/Bold.ttf') format('truetype'); font-weight: 700; font-display: block; }
@font-face { font-family: 'Atkinson Hyperlegible'; src: url('${origin}/fonts/atkinson/Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: block; }
@font-face { font-family: 'Exam Sans'; src: url('${origin}/fonts/liberation/LiberationSans-Regular.ttf') format('truetype'); font-weight: 400; font-display: block; }
@font-face { font-family: 'Exam Sans'; src: url('${origin}/fonts/liberation/LiberationSans-Bold.ttf') format('truetype'); font-weight: 700 900; font-display: block; }
@font-face { font-family: 'Exam Sans'; src: url('${origin}/fonts/liberation/LiberationSans-Italic.ttf') format('truetype'); font-weight: 400; font-style: italic; font-display: block; }
@font-face { font-family: 'Exam Sans'; src: url('${origin}/fonts/liberation/LiberationSans-BoldItalic.ttf') format('truetype'); font-weight: 700 900; font-style: italic; font-display: block; }
@font-face { font-family: 'Playpen Sans'; src: url('${origin}/fonts/playpen/latin-ext-400.woff2') format('woff2'); unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF; font-weight: 400; font-display: block; }
@font-face { font-family: 'Playpen Sans'; src: url('${origin}/fonts/playpen/latin-ext-700.woff2') format('woff2'); unicode-range: U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF; font-weight: 700; font-display: block; }
@font-face { font-family: 'Playpen Sans'; src: url('${origin}/fonts/playpen/latin-400.woff2') format('woff2'); unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD; font-weight: 400; font-display: block; }
@font-face { font-family: 'Playpen Sans'; src: url('${origin}/fonts/playpen/latin-700.woff2') format('woff2'); unicode-range: U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD; font-weight: 700; font-display: block; }
@font-face { font-family: 'Playpen Sans'; src: url('${origin}/fonts/playpen/vietnamese-400.woff2') format('woff2'); unicode-range: U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB; font-weight: 400; font-display: block; }
@font-face { font-family: 'Playpen Sans'; src: url('${origin}/fonts/playpen/vietnamese-700.woff2') format('woff2'); unicode-range: U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB; font-weight: 700; font-display: block; }
@font-face { font-family: Kalam; src: url('${origin}/fonts/kalam/kalam-latin-400-normal.woff2') format('woff2'); font-weight: 400; font-display: block; }`;
}

// White text on the class colour (number discs, page chips, the paper label, the timer) must reach 4.5:1.
// A light class colour is made darker, step by step, until it does. Used on screen and on paper.
const lum = (hex: string) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0;
  const n = parseInt(m[1], 16);
  const ch = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
};
export const contrastWithWhite = (hex: string) => 1.05 / (lum(hex) + 0.05);
export function strongAccent(hex: string | undefined | null): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? '').trim());
  if (!m) return '#975f40';
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  for (let k = 0; k <= 100; k += 2) {
    const out = '#' + rgb.map((v) => Math.round(v * (1 - k / 100)).toString(16).padStart(2, '0')).join('');
    // A little more than 4.5, so rounding in print and on screen never takes it under.
    if (contrastWithWhite(out) >= 4.6) return out;
  }
  return '#000000';
}
