/** Physical image geometry. Source text carries this as checked presentation metadata. */
export type PaperPlacement = {
  widthMm: number;
  heightMm: number;
  xMm?: number;
  yMm?: number;
  page?: number;
  fit: 'contain' | 'cover';
  lockAspect: boolean;
  clearanceMm: number;
  minDetailMm?: number;
};

const keys = new Set(['widthMm', 'heightMm', 'xMm', 'yMm', 'page', 'fit', 'lockAspect', 'clearanceMm', 'minDetailMm']);
export function paperPlacement(value: unknown): PaperPlacement | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) throw Error('Picture placement must be an object.');
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key => !keys.has(key))) throw Error('Unknown picture placement setting.');
  const number = (key: string, min: number, max: number, optional = false): number | undefined => {
    if (optional && v[key] == null) return undefined;
    if (typeof v[key] !== 'number' || !Number.isFinite(v[key]) || v[key] < min || v[key] > max) throw Error(`Picture ${key} must be between ${min} and ${max}.`);
    return Math.round(v[key] as number * 10) / 10;
  };
  const widthMm = number('widthMm', 9.2, 210)!;
  const heightMm = number('heightMm', 5, 297)!;
  const xMm = number('xMm', 0, 210, true), yMm = number('yMm', 0, 297, true);
  const page = number('page', 1, 50, true);
  if (page !== undefined && !Number.isInteger(page)) throw Error('Choose a whole page number.');
  if ((xMm === undefined) !== (yMm === undefined)) throw Error('Set both X and Y, or keep the picture in the text flow.');
  if (v.fit !== undefined && !['contain', 'cover'].includes(String(v.fit))) throw Error('Picture fit must be contain or cover.');
  if (v.lockAspect !== undefined && typeof v.lockAspect !== 'boolean') throw Error('Aspect lock must be true or false.');
  return { widthMm, heightMm, ...(xMm === undefined ? {} : { xMm, yMm }), ...(page === undefined ? {} : { page }), fit: v.fit === 'cover' ? 'cover' : 'contain', lockAspect: v.lockAspect !== false, clearanceMm: v.clearanceMm === undefined ? 2 : number('clearanceMm', 0, 20)!, ...(v.minDetailMm === undefined ? {} : { minDetailMm: number('minDetailMm', .1, 100)! }) };
}

// The narrowest and widest a picture can be set to print, in mm (A4 column is 180 mm).
export const PIC_PAPER_MM = { min: 10, max: 180 };
