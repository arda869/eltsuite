import type { LessonCode } from './worksheet';

export async function drawCode(url: string): Promise<LessonCode> {
  const QR = await import('qrcode');
  // Plain and black, so any phone reads it, also from a poor copy.
  const look = { margin: 0, errorCorrectionLevel: 'M' as const, color: { dark: '#000000', light: '#ffffff' } };
  const [svg, png] = await Promise.all([QR.toString(url, { ...look, type: 'svg' }), QR.toDataURL(url, { ...look, margin: 1, width: 400 })]);
  return { url, svg, png };
}
