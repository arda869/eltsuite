// ELT Suite's icons: every app and every kind of file, drawn as solid shapes in two tones of one colour
// (48 x 48). An app sits on a pale tile of its colour, a file on a pale page (AppLogo, FileIcon). Each part
// names its tone: `d` the colour, `l` the light tone, `w` white; the rest are the same tones as lines or with a
// thin edge in the colour behind, where one shape sits in front of another.
const SHAPES = {
  home: '<path d="M10 21h28v17a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4z" class="l"/><path d="M22 5.6a3.2 3.2 0 0 1 4 0L43 19.5c2.4 2 1 5.5-2 5.5H7c-3 0-4.4-3.5-2-5.5z" class="d"/><path d="M19.5 42V33a4.5 4.5 0 0 1 9 0v9z" class="d"/>',
  classes: '<path d="M15 31 10.5 42.5M33 31l4.5 11.5" class="sl"/><rect x="5" y="7" width="38" height="26" rx="5" class="d"/><rect x="12" y="14" width="17" height="3.8" rx="1.9" class="w"/><rect x="12" y="21.5" width="11" height="3.8" rx="1.9" class="w"/><circle cx="34.5" cy="25" r="4" class="l"/>',
  lessons: '<rect x="15" y="4" width="27" height="34" rx="5" class="l"/><rect x="6" y="10" width="28" height="34" rx="5" class="d"/><circle cx="12.7" cy="18" r="2.2" class="w"/><rect x="17.5" y="16.1" width="11" height="3.8" rx="1.9" class="w"/><circle cx="12.7" cy="26" r="2.2" class="w"/><rect x="17.5" y="24.1" width="11" height="3.8" rx="1.9" class="w"/><circle cx="12.7" cy="34" r="2.2" class="w"/><rect x="17.5" y="32.1" width="7" height="3.8" rx="1.9" class="w"/>',
  timetable: '<path d="M4 18h36v16a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6z" class="l"/><path d="M10 7h24a6 6 0 0 1 6 6v6H4v-6a6 6 0 0 1 6-6z" class="d"/><rect x="11.5" y="3" width="4.5" height="9" rx="2.25" class="d"/><rect x="28" y="3" width="4.5" height="9" rx="2.25" class="d"/><rect x="9.5" y="24" width="6.5" height="5" rx="1.6" class="w"/><rect x="18.5" y="24" width="6.5" height="5" rx="1.6" class="w"/><rect x="9.5" y="32" width="6.5" height="5" rx="1.6" class="w"/><path d="M23.5 27h12a4 4 0 0 1 4 4v1.8l4.2-3.1a1.5 1.5 0 0 1 2.300 1.2v10.2a1.5 1.5 0 0 1-2.300 1.2L39.5 39.2V41a4 4 0 0 1-4 4h-12a4 4 0 0 1-4-4V31a4 4 0 0 1 4-4z" class="do"/>',
  files: '<path d="M5 12a5 5 0 0 1 5-5h9.5a4 4 0 0 1 3 1.4L25 11.5h13a5 5 0 0 1 5 5V30H5z" class="l"/><rect x="10" y="14" width="28" height="18" rx="2.5" class="w"/><path d="M5 21.5h38V36a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z" class="d"/><rect x="12" y="32" width="11" height="3.6" rx="1.8" class="w"/>',
  collab: '<rect x="5" y="5" width="29" height="37" rx="5" class="d"/><rect x="11" y="13" width="17" height="3.8" rx="1.9" class="w"/><rect x="11" y="20.5" width="11" height="3.8" rx="1.9" class="w"/><path d="M22.5 45a11 11 0 0 1 22 0z" class="lo"/><circle cx="33.5" cy="27" r="6.3" class="lo"/>',
  pdf: '<path d="M12 4h16.5L40 15.5V39a5 5 0 0 1-5 5H12a5 5 0 0 1-5-5V9a5 5 0 0 1 5-5z" class="d"/><path d="M28.5 4 40 15.5h-8a3.5 3.5 0 0 1-3.5-3.5z" class="l"/><rect x="13" y="18" width="12" height="3.8" rx="1.9" class="w"/><rect x="11.5" y="25" width="24" height="8" rx="2.5" class="l"/><rect x="14" y="27.1" width="17" height="3.8" rx="1.9" class="w"/><rect x="13" y="36" width="9" height="3" rx="1.5" class="w"/>',
  media: '<rect x="4" y="8" width="40" height="32" rx="7" class="d"/><rect x="10.5" y="21" width="4" height="7" rx="2" class="l"/><rect x="17" y="15.5" width="4" height="18" rx="2" class="l"/><rect x="23.5" y="19" width="4" height="11" rx="2" class="l"/><path d="M30.5 18.3c0-1.3 1.4-2.1 2.5-1.4l7 5.4a1.9 1.9 0 0 1 0 3l-7 5.4c-1.1.7-2.5-.1-2.5-1.4z" class="w"/>',
  resourcehub: '<g transform="rotate(-9 15 15)"><rect x="9" y="5" width="17" height="22" rx="3" class="l"/></g><g transform="rotate(8 32 14)"><rect x="22" y="4" width="17" height="22" rx="3" class="lw"/></g><path d="M7.6 21h32.8a3.6 3.6 0 0 1 3.5 4.3l-2.7 13.9A5 5 0 0 1 36.3 43H11.7a5 5 0 0 1-4.9-3.8L4.1 25.3A3.6 3.6 0 0 1 7.6 21z" class="d"/><rect x="17" y="29" width="14" height="4" rx="2" class="w"/>',
  people: '<path d="M23 42a11 11 0 0 1 22 0z" class="l"/><circle cx="34" cy="22" r="6.8" class="l"/><path d="M3 43a14.5 14.5 0 0 1 29 0z" class="do"/><circle cx="17.5" cy="16.5" r="9" class="do"/>',
  messages: '<path d="M19 17h20a5 5 0 0 1 5 5v12a5 5 0 0 1-5 5h-1.5v5.5L31 39H19a5 5 0 0 1-5-5V22a5 5 0 0 1 5-5z" class="l"/><path d="M9 5h22a5.5 5.5 0 0 1 5.5 5.5v12A5.5 5.5 0 0 1 31 28H18.5L10 35v-7H9a5.5 5.5 0 0 1-5.5-5.5v-12A5.5 5.5 0 0 1 9 5z" class="do"/><circle cx="12.5" cy="16.5" r="2.3" class="w"/><circle cx="20" cy="16.5" r="2.3" class="w"/><circle cx="27.5" cy="16.5" r="2.3" class="w"/>',
  colleagues: '<path d="M22 42a11.5 11.5 0 0 1 23 0z" class="l"/><circle cx="33.5" cy="20" r="7.3" class="l"/><path d="M3 42a11.5 11.5 0 0 1 23 0z" class="do"/><circle cx="14.5" cy="20" r="7.3" class="do"/>',
  superadmin: '<path d="M24 4l16.5 6.5v12C40.5 33 33.5 41 24 44.5 14.5 41 7.5 33 7.5 22.5v-12z" class="d"/><path d="M24 4l16.5 6.5v12C40.5 33 33.5 41 24 44.5z" class="l"/><path d="M16.5 24l5.5 5.5 10-11" class="sw"/>',
  orgadmin: '<rect x="25" y="17" width="18" height="27" rx="3" class="l"/><rect x="5" y="5" width="24" height="39" rx="4" class="d"/><rect x="11" y="12" width="4.5" height="4.5" rx="1.4" class="w"/><rect x="19" y="12" width="4.5" height="4.5" rx="1.4" class="w"/><rect x="11" y="20" width="4.5" height="4.5" rx="1.4" class="w"/><rect x="19" y="20" width="4.5" height="4.5" rx="1.4" class="w"/><path d="M13 44v-9a4 4 0 0 1 8 0v9z" class="w"/><rect x="33.5" y="24" width="4.5" height="4.5" rx="1.4" class="w"/><rect x="33.5" y="32" width="4.5" height="4.5" rx="1.4" class="w"/>',
  money: '<rect x="10" y="8" width="34" height="23" rx="5" class="l"/><rect x="4" y="15" width="34" height="24" rx="5" class="do"/><circle cx="21" cy="27" r="5.5" class="w"/><rect x="9.5" y="25" width="3.5" height="4" rx="1.7" class="l"/><rect x="29" y="25" width="3.5" height="4" rx="1.7" class="l"/>',
  devices: '<rect x="5" y="5" width="27" height="37" rx="5" class="d"/><rect x="12" y="13" width="13" height="3.8" rx="1.9" class="w"/><rect x="12" y="20.5" width="8" height="3.8" rx="1.9" class="w"/><rect x="25" y="17" width="18" height="28" rx="5" class="lo"/><rect x="31" y="38" width="6" height="2.8" rx="1.4" class="w"/>',
  exam: '<rect x="20" y="3" width="8" height="6" rx="2" class="l"/><circle cx="24" cy="27" r="17.5" class="d"/><path d="M24 17.5V27l6.5 4" class="sw"/>',
  minigames: '<rect x="8" y="5" width="32" height="38" rx="7" class="d"/><rect x="13" y="10" width="22" height="14" rx="3" class="l"/><rect x="15.5" y="28" width="3.6" height="10" rx="1.5" class="w"/><rect x="12.3" y="31.2" width="10" height="3.6" rx="1.5" class="w"/><circle cx="29" cy="35" r="2.6" class="w"/><circle cx="34" cy="30.5" r="2.6" class="w"/>',
  surveys: '<rect x="7" y="6" width="34" height="38" rx="7" class="d"/><rect x="16" y="2.5" width="16" height="8" rx="3" class="l"/><circle cx="15.5" cy="19" r="3.4" class="w"/><circle cx="15.5" cy="28" r="3.4" class="l"/><circle cx="15.5" cy="37" r="3.4" class="w"/><rect x="22.5" y="17.1" width="13" height="3.8" rx="1.9" class="w"/><rect x="22.5" y="26.1" width="13" height="3.8" rx="1.9" class="w"/><rect x="22.5" y="35.1" width="13" height="3.8" rx="1.9" class="w"/>',
  game: '<rect x="6" y="6" width="36" height="36" rx="8" class="d"/><circle cx="15.5" cy="15.5" r="3.6" class="w"/><circle cx="32.5" cy="15.5" r="3.6" class="w"/><circle cx="24" cy="24" r="3.6" class="l"/><circle cx="15.5" cy="32.5" r="3.6" class="w"/><circle cx="32.5" cy="32.5" r="3.6" class="w"/>',
  writefeedback: '<rect x="6" y="4" width="28" height="37" rx="5" class="d"/><rect x="12.5" y="12" width="15" height="3.8" rx="1.9" class="w"/><rect x="12.5" y="19.5" width="15" height="3.8" rx="1.9" class="w"/><rect x="12.5" y="27" width="7" height="3.8" rx="1.9" class="w"/><circle cx="33" cy="33" r="11" class="lo"/><path d="M28.2 33.2l3.4 3.4 6.2-7" class="sw"/>',
  mapmaker: '<path d="M4 13.5 17 8v31L4 44.5z" class="d"/><path d="M17 8l14 5.5v31L17 39z" class="l"/><path d="M31 13.5 44 8v31l-13 5.5z" class="d"/><path d="M29 3.5a9.5 9.5 0 0 1 9.5 9.5c0 6.5-9.5 15-9.5 15s-9.5-8.5-9.5-15A9.5 9.5 0 0 1 29 3.5z" class="do"/><circle cx="29" cy="13" r="3.6" class="w"/>',
  chartmaker: '<rect x="5" y="24" width="10" height="18" rx="3" class="l"/><rect x="19" y="6" width="10" height="36" rx="3" class="d"/><rect x="33" y="15" width="10" height="27" rx="3" class="l"/>',
  aitalk: '<path d="M22 17h17a5 5 0 0 1 5 5v13a5 5 0 0 1-5 5h-2v5l-6.5-5H22a5 5 0 0 1-5-5V22a5 5 0 0 1 5-5z" class="l"/><path d="M9 4h22a5.5 5.5 0 0 1 5.5 5.5v14A5.5 5.5 0 0 1 31 29H19l-8 6.5V29H9a5.5 5.5 0 0 1-5.5-5.5v-14A5.5 5.5 0 0 1 9 4z" class="do"/><path d="M12.5 14v5M20 10.500v12M27.5 14v5" class="sw"/>',
  // A speech bubble with the melody of a voice in it.
  cantonese: '<path d="M24 5c11 0 19 7.500 19 16.500S35 38 24 38c-2.200 0-4.300-.300-6.200-.900L8.500 43l1.700-9.300C7 30.700 5 26.300 5 21.500 5 12.500 13 5 24 5z" class="d"/><path d="M12.500 15.500H21" class="sl"/><path d="M12.500 28C20 28.500 26 26.500 35.500 14.500" class="sw"/>',
  pronounce: '<path d="M24 5c11 0 19 7.500 19 16.500S35 38 24 38c-2.200 0-4.300-.300-6.200-.900L8.500 43l1.700-9.300C7 30.700 5 26.300 5 21.500 5 12.500 13 5 24 5z" class="d"/><rect x="11.500" y="18" width="4" height="7" rx="2" class="l"/><rect x="18" y="15" width="4" height="13" rx="2" class="l"/><rect x="24.500" y="9.500" width="4.500" height="24" rx="2.250" class="w"/><rect x="31.500" y="16" width="4" height="11" rx="2" class="l"/>',
  languagefeedback: '<rect x="4" y="4" width="28" height="36" rx="5" class="d"/><rect x="10" y="11" width="16" height="3.8" rx="1.9" class="w"/><rect x="10" y="18.5" width="7" height="3.8" rx="1.9" class="w"/><path d="M24 19h15a6 6 0 0 1 6 6v9a6 6 0 0 1-6 6h-1.500v5.500L30.500 40H24a6 6 0 0 1-6-6v-9a6 6 0 0 1 6-6z" class="lo"/><rect x="23.5" y="26.5" width="3.8" height="6" rx="1.9" class="d"/><rect x="29.6" y="23.5" width="3.8" height="12" rx="1.9" class="d"/><rect x="35.7" y="26" width="3.8" height="7" rx="1.9" class="d"/>',
  task: '<rect x="6" y="5" width="36" height="38" rx="6" class="d"/><path d="M12.5 16l3 3 5-6" class="sw"/><rect x="25" y="14" width="11" height="3.8" rx="1.9" class="w"/><path d="M12.5 31l3 3 5-6" class="sl2"/><rect x="25" y="29" width="11" height="3.8" rx="1.9" class="l"/>',
  slides: '<rect x="4" y="7" width="40" height="27" rx="5" class="d"/><rect x="11" y="14" width="15" height="3.8" rx="1.9" class="w"/><rect x="11" y="21.5" width="10" height="3.8" rx="1.9" class="w"/><rect x="31" y="14" width="7" height="13" rx="2" class="l"/><rect x="14" y="38" width="20" height="4" rx="2" class="l"/>',
  storyboard: '<rect x="4" y="6" width="19" height="16" rx="4" class="d"/><rect x="26" y="6" width="18" height="16" rx="4" class="l"/><rect x="4" y="26" width="19" height="16" rx="4" class="l"/><rect x="26" y="26" width="18" height="16" rx="4" class="d"/>',
  file: '<rect x="7" y="9" width="34" height="5.5" rx="2.75" class="d"/><rect x="7" y="21" width="34" height="5.5" rx="2.75" class="l"/><rect x="7" y="33" width="20" height="5.5" rx="2.75" class="d"/>',
  link: '<path d="M20 28.5l8-9" class="sd"/><path d="M21.5 14l4-4.2a8.8 8.8 0 0 1 12.6 12.4l-4 4.2" class="sl3"/><path d="M26.5 34l-4 4.2A8.8 8.8 0 0 1 9.9 25.8l4-4.2" class="sd"/>',
  folder: '<path d="M5 13a5 5 0 0 1 5-5h9a4 4 0 0 1 3 1.4L24.5 12.5H38a5 5 0 0 1 5 5V24H5z" class="l"/><path d="M5 20h38v15a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z" class="d"/>',
  note: '<path d="M11 5h26a5 5 0 0 1 5 5v21L30 43H11a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5z" class="d"/><path d="M42 31 30 43v-7a5 5 0 0 1 5-5z" class="l"/><rect x="13" y="14" width="21" height="3.8" rx="1.9" class="w"/><rect x="13" y="22" width="14" height="3.8" rx="1.9" class="w"/>',
  ask: '<rect x="5" y="6" width="38" height="10" rx="5" class="d"/><rect x="5" y="19" width="26" height="10" rx="5" class="l"/><rect x="5" y="32" width="33" height="10" rx="5" class="d"/><circle cx="10.5" cy="11" r="2.4" class="w"/><circle cx="10.5" cy="24" r="2.4" class="w"/><circle cx="10.5" cy="37" r="2.4" class="w"/>',
  flash: '<g transform="rotate(9 28 22)"><rect x="14" y="5" width="26" height="33" rx="5" class="l"/></g><g transform="rotate(-5 20 26)"><rect x="7" y="10" width="26" height="33" rx="5" class="do"/></g><path d="M13.5 33 19 18.5h2.6L27 33" class="sw"/><path d="M15.6 28.3h9" class="sw"/>',
  reading: '<path d="M24 12c-5-4-11-5.5-19-5.5V37c8 0 14 1.5 19 5.5z" class="d"/><path d="M24 12c5-4 11-5.5 19-5.5V37c-8 0-14 1.5-19 5.5z" class="l"/><rect x="10" y="16.5" width="9" height="3.4" rx="1.7" class="w"/><rect x="10" y="23.5" width="9" height="3.4" rx="1.7" class="w"/>',
  picture: '<rect x="5" y="8" width="38" height="32" rx="6" class="l"/><circle cx="16" cy="18.5" r="4.5" class="w"/><path d="M5 34l10.5-8.5a3 3 0 0 1 3.9.1L25 31l6-6.5a3 3 0 0 1 4.3-.1L43 32v2a6 6 0 0 1-6 6H11a6 6 0 0 1-6-6z" class="d"/>',
  video: '<rect x="4" y="9" width="40" height="30" rx="7" class="d"/><path d="M19.5 18.3c0-1.4 1.5-2.2 2.7-1.5l9.2 5.7a1.8 1.8 0 0 1 0 3l-9.2 5.7c-1.2.7-2.7-.1-2.7-1.5z" class="w"/>',
  audio: '<rect x="6" y="19" width="5" height="10" rx="2.5" class="d"/><rect x="14" y="11" width="5" height="26" rx="2.5" class="l"/><rect x="22" y="5" width="5" height="38" rx="2.5" class="d"/><rect x="30" y="14" width="5" height="20" rx="2.5" class="l"/><rect x="38" y="19" width="5" height="10" rx="2.5" class="d"/>',
  online: '<rect x="5" y="8" width="38" height="25" rx="5" class="d"/><rect x="16" y="37" width="16" height="4" rx="2" class="l"/><path d="M20.5 15.5v10l8.5-5z" class="w"/>',
  printouts: '<path d="M13 5h22v14H13z" class="l"/><rect x="5" y="16" width="38" height="19" rx="5" class="d"/><rect x="12" y="27" width="24" height="16" rx="2.5" class="w"/><rect x="16" y="31.5" width="16" height="3" rx="1.5" class="l"/><rect x="16" y="36.5" width="10" height="3" rx="1.5" class="l"/>',
  self: '<circle cx="24" cy="15" r="9" class="d"/><path d="M8 43a16 16 0 0 1 32 0z" class="l"/><path d="M17 35.5l5 4.5 9-9" class="sw"/>',
} as const;
export type IconName = keyof typeof SHAPES;
export const isIcon = (k: string): k is IconName => k in SHAPES;

export type Tones = { d: string; l: string; w: string; g: string };
const LINE = 'fill:none;stroke-linecap:round;stroke-linejoin:round';
const STYLE: Record<string, (t: Tones) => string> = {
  d: (t) => `fill:${t.d}`,
  l: (t) => `fill:${t.l}`,
  w: (t) => `fill:${t.w}`,
  lw: (t) => `fill:${t.l};opacity:.65`,
  lo: (t) => `fill:${t.l};stroke:${t.g};stroke-width:3;paint-order:stroke`,
  do: (t) => `fill:${t.d};stroke:${t.g};stroke-width:3;paint-order:stroke`,
  sl: (t) => `${LINE};stroke:${t.l};stroke-width:4.6`,
  sw: (t) => `${LINE};stroke:${t.w};stroke-width:3.4`,
  sl2: (t) => `${LINE};stroke:${t.l};stroke-width:3.4`,
  sl3: (t) => `${LINE};stroke:${t.l};stroke-width:5`,
  sd: (t) => `${LINE};stroke:${t.d};stroke-width:5`,
};
// On the page the tones follow the theme (src/icons.css); a tab's icon stands alone, so it takes real colours.
const PAGE_TONES: Tones = { d: 'var(--si-d)', l: 'var(--si-l)', w: 'var(--si-w)', g: 'var(--si-g)' };
export const iconMarkup = (k: IconName, t: Tones = PAGE_TONES) => SHAPES[k].replace(/class="(\w+)"/g, (_, c: string) => `style="${STYLE[c](t)}"`);

const onWhite = (hex: string, share: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * share + 255 * (1 - share)).toString(16).padStart(2, '0')).join('');
// A tab's icon. The shapes are a little larger than on the page: a tab shows 16 px.
export function tabIcon(k: IconName, colour: string, file = false) {
  const g = onWhite(colour, 0.15);
  const shape = iconMarkup(k, { d: colour, l: onWhite(colour, 0.5), w: '#fffdf9', g });
  return file
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><g transform="translate(4)"><path d="${PAGE}" fill="${g}" stroke="${onWhite(colour, 0.5)}" stroke-width="2"/><path d="${FOLD}" fill="${onWhite(colour, 0.5)}"/><g transform="translate(4.5 13) scale(.67)">${shape}</g></g></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" rx="13" fill="${g}"/><g transform="translate(7 7) scale(.708)">${shape}</g></svg>`;
}
// A file's page and its folded corner, 40 x 48.
export const PAGE = 'M7 1.5h19L38 13.5v29a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-37a4 4 0 0 1 4-4z';
export const FOLD = 'M26 1.5 38 13.5h-8.5a3.5 3.5 0 0 1-3.5-3.5z';

// Each app's colour, in one place: warm for teaching (Classes, Lessons, Timetable), blue and green for making
// (My Files, Collab, PDF, Media Editor), purple for finding, playing and people (Resource Hub, Minigames, People). It is on the
// app's tile, its files' icons, its bar and its main button.
export const APP_COLOURS = {
  home: '#8f4a35', classes: '#c8764a', lessons: '#a8553c', timetable: '#b98a24', files: '#2f6f9f', collab: '#3f63a8', pdf: '#1f7a7a', media: '#3f7a50',
  resourcehub: '#8b3d6b', minigames: '#5856a8', surveys: '#66752b', people: '#7a4fa3', superadmin: '#2f2e2d', orgadmin: '#5d6f80',
  cantonese: '#b4435c',
} as const;

// The Extra tools' colours. They are smaller things than apps, so they borrow an app's colour where it fits.
export const TOOL_COLOURS = { flashcards: '#8a4f9e', feedback: '#2f7d6b', maps: '#3f7a50', charts: '#8a6414' } as const;

// What a file looks like: its shape, in the colour of the app that makes it. Kinds no app owns have their own.
const A = APP_COLOURS;
export type FileLook = { icon: IconName; colour: string };
export const FILE_LOOK: Record<string, FileLook> = {
  lesson: { icon: 'lessons', colour: A.lessons },
  online: { icon: 'online', colour: A.lessons },
  devices: { icon: 'devices', colour: A.lessons },
  printouts: { icon: 'printouts', colour: A.lessons },
  self: { icon: 'self', colour: A.classes },
  homework: { icon: 'self', colour: A.classes },
  practice: { icon: 'self', colour: A.classes },
  exam: { icon: 'exam', colour: '#66615b' },
  test: { icon: 'exam', colour: '#66615b' },
  task: { icon: 'task', colour: A.lessons },
  doc: { icon: 'collab', colour: A.collab },
  pdf: { icon: 'pdf', colour: A.pdf },
  audio: { icon: 'audio', colour: A.media },
  video: { icon: 'video', colour: A.media },
  flash: { icon: 'flash', colour: TOOL_COLOURS.flashcards },
  pd: { icon: 'reading', colour: '#4d6b8a' },
  image: { icon: 'picture', colour: '#b7791f' },
  media: { icon: 'picture', colour: '#b7791f' },
  minigame: { icon: 'minigames', colour: A.minigames },
  survey: { icon: 'surveys', colour: A.surveys },
  map: { icon: 'mapmaker', colour: TOOL_COLOURS.maps },
  chart: { icon: 'chartmaker', colour: TOOL_COLOURS.charts },
  talk: { icon: 'aitalk', colour: TOOL_COLOURS.feedback },
  say: { icon: 'pronounce', colour: TOOL_COLOURS.feedback },
  write: { icon: 'writefeedback', colour: TOOL_COLOURS.feedback },
  game: { icon: 'game', colour: '#996525' },
  slides: { icon: 'slides', colour: '#b7791f' },
  storyboard: { icon: 'storyboard', colour: '#4f7a55' },
  link: { icon: 'link', colour: '#66615b' },
  file: { icon: 'file', colour: '#5d6b7a' },
  folder: { icon: 'folder', colour: A.files },
  note: { icon: 'note', colour: '#66615b' },
  ask: { icon: 'ask', colour: A.classes },
};
