// The middle value of a list, and a colour as it is written.
export const middleOf = (v: number[]) => (v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0);
export const hexOfRgb = (c: [number, number, number]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
// The same for a great many whole numbers from 0 to 255, and the value a share of them stay under.
export function shareOf(v: number[], share: number): number { const n = new Uint32Array(256); for (const x of v) n[x]++; let left = v.length * share; for (let k = 0; k < 256; k++) if ((left -= n[k]) < 0) return k; return 255; }
export const middleByte = (v: number[]) => (v.length ? shareOf(v, 0.5) : 0);
