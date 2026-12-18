// Page sizes are kept in page pixels, 96 to the inch, so 1 mm is 96 / 25.4 of them. Print settings
// (guides, margins, bleed) can be given in mm; these turn one into the other.
export const MM = 96 / 25.4;
export const PT = 0.75; // PDF points per page pixel
export const mmToPx = (mm: number) => mm * MM;
export const pxToMm = (px: number) => px / MM;
// "210" or "297.5": a size in mm, rounded to half a millimetre, without trailing zeros.
export const fmtMm = (px: number) => String(Math.round(pxToMm(px) * 2) / 2);

// Page sizes a teacher can pick, in page pixels.
export type SizeKey = 'a4' | 'a4l' | 'a5' | 'a3' | 'letter' | 'slide' | 'square' | 'story' | 'card' | 'banner';
export const SIZES: { k: SizeKey; name: string; about: string; w: number; h: number }[] = [
  { k: 'a4', name: 'Portrait (A4)', about: '210 × 297 mm', w: 794, h: 1123 },
  { k: 'a4l', name: 'A4 landscape', about: '297 × 210 mm', w: 1123, h: 794 },
  { k: 'a5', name: 'Small portrait (A5)', about: '148 × 210 mm', w: 559, h: 794 },
  { k: 'a3', name: 'A3 poster', about: '297 × 420 mm', w: 1123, h: 1587 },
  { k: 'letter', name: 'US Letter', about: '8.5 × 11 in', w: 816, h: 1056 },
  { k: 'slide', name: 'Slide', about: '16:9, for the board', w: 1280, h: 720 },
  { k: 'square', name: 'Square post', about: '1080 × 1080', w: 1080, h: 1080 },
  { k: 'story', name: 'Phone story', about: '1080 × 1920', w: 1080, h: 1920 },
  { k: 'card', name: 'Flashcard', about: 'A6, 148 × 105 mm', w: 559, h: 397 },
  { k: 'banner', name: 'Classroom banner', about: '3:1, for the wall', w: 1500, h: 500 },
];
// Paper sizes are A4 (and A3 for posters); Letter and A5 stay listed only so older pages keep their name.
export const PICK_SIZES = SIZES.filter((s) => s.k !== 'letter' && s.k !== 'a5');
// Paper sizes in mm. Their pixel sizes above are rounded, so a printed A4 page uses these to trim at
// exactly 210 × 297 mm.
export const PAPER_MM: Partial<Record<SizeKey, [number, number]>> = { a4: [210, 297], a4l: [297, 210], a5: [148, 210], a3: [297, 420], letter: [215.9, 279.4], card: [148, 105] };
export function paperMm(page: { w: number; h: number }): [number, number] {
  const s = SIZES.find((x) => x.w === page.w && x.h === page.h);
  const mm = s && PAPER_MM[s.k];
  return mm ? [mm[0], mm[1]] : [Math.round(pxToMm(page.w) * 100) / 100, Math.round(pxToMm(page.h) * 100) / 100];
}
