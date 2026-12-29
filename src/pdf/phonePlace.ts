// Where somebody was in a PDF on a phone, and how large its pages were, kept on this device: opening it again goes on
// from there. The last thirty PDFs. `size` is times the screen's width; none is as it opens.
export type PhonePlace = { x: number; y: number; size?: number };
const KEY = 'pdf.places', MOST = 30;
type Kept = PhonePlace & { id: string };
const all = (): Kept[] => { try { const l: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
export function phonePlace(id: string): PhonePlace | null {
  const p = id ? all().find((k) => k.id === id) : null;
  return p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : null;
}
export function keepPhonePlace(id: string, p: PhonePlace) {
  if (!id) return;
  try { localStorage.setItem(KEY, JSON.stringify([{ id, ...p }, ...all().filter((k) => k.id !== id)].slice(0, MOST))); } catch { /* the PDF opens at its start */ }
}
