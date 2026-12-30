// The backgrounds of video calls: what there is, what a choice from before is called now, and the picture itself.
// Add one here, with its picture in public/backgrounds/<k>.jpg (1280 × 720, the size a camera sends, or more) and a
// small one in public/backgrounds/small/<k>.jpg (320 × 180). Those in rooms/ are photos of rooms, a group of their own. The older pictures still there
// (study, evening, harbour, paper, sage) are only for pages opened before the newer ones came.
export const isRoom = (b: Background) => b.k.startsWith('rooms/');
export type Background = { k: string; label: string; /** Drawn here, in the class's colour: classBackgrounds.ts. */ drawn?: true };
export const BACKGROUNDS: Background[] = [
  { k: 'reading-corner', label: 'Reading corner' },
  { k: 'terraced-street', label: 'Terraced street' },
  { k: 'garden-window', label: 'Garden window' },
  { k: 'hills-and-sun', label: 'Hills and sun' },
  { k: 'evening-in', label: 'Evening in' },
  { k: 'classroom', label: 'Classroom' },
  { k: 'sunrise', label: 'Sunrise', drawn: true },
  { k: 'valley', label: 'Valley', drawn: true },
  { k: 'waves', label: 'Waves', drawn: true },
  { k: 'rooms/study-books', label: 'Study' },
  { k: 'rooms/bright-classroom', label: 'Bright classroom' },
  { k: 'rooms/quiet-library', label: 'Quiet library' },
  { k: 'rooms/sunny-kitchen', label: 'Sunny kitchen' },
  { k: 'rooms/living-room', label: 'Living room' },
  { k: 'rooms/garden-room', label: 'Garden room' },
];
/** What a choice is called. */
export const backgroundName = (k: string) => (k === 'none' ? 'None' : k === 'blur' ? 'Blur' : k === 'own' ? 'Your own picture' : BACKGROUNDS.find((b) => b.k === k)?.label);
const BEFORE = new Map([['study', 'reading-corner'], ['evening', 'evening-in'], ['harbour', 'waves'], ['sage', 'sunrise'], ['paper', 'valley']]);
/** What to draw for a remembered choice. One nobody knows any more is blurred: a room that was hidden stays hidden. */
export const backgroundNow = (k: string) => (k === 'none' || k === 'blur' || BACKGROUNDS.some((b) => b.k === k) ? k : BEFORE.get(k) ?? 'blur');

// Outside a class each drawing has a calm colour of its own. Flame and clay are close to many people's skin, so
// they are only used when somebody chose the drawing while it was in that colour, never because a class has it.
const CALM: Record<string, string> = { sunrise: 'teal', valley: 'slate', waves: 'plum' };
export const nearSkin = (theme?: string) => theme === 'flame' || theme === 'clay';
export const drawnIn = (k: string, theme?: string) => theme ?? CALM[k];
export const drawnUnasked = (k: string, theme?: string) => (nearSkin(theme) ? CALM[k] : drawnIn(k, theme));

/** The picture, ready for the call. It throws when it can't be had, so that nobody's room is shown by mistake. */
export async function backgroundPicture(k: string, theme: string): Promise<ArrayBuffer> {
  if (BACKGROUNDS.find((b) => b.k === k)?.drawn) {
    const { drawBackground } = await import('./classBackgrounds');
    const c = drawBackground(k, theme, 1280, 720);
    const file = await new Promise<Blob | null>((yes) => c.toBlob(yes, 'image/jpeg', 0.88));
    if (!file) throw new Error('The background wasn’t drawn');
    return file.arrayBuffer();
  }
  const r = await fetch(`/backgrounds/${k}.jpg`);
  if (!r.ok || !/^image\//.test(r.headers.get('content-type') ?? '')) throw new Error('The background isn’t there');
  return r.arrayBuffer();
}
/** A person's own picture, cut to the shape of a camera's. */
export async function ownPicture(file: Blob): Promise<ArrayBuffer> {
  const bmp = await createImageBitmap(file), c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = c.getContext('2d')!;
  const z = Math.max(1280 / bmp.width, 720 / bmp.height), w = bmp.width * z, h = bmp.height * z;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 1280, 720);
  g.drawImage(bmp, (1280 - w) / 2, (720 - h) / 2, w, h);
  const out = await new Promise<Blob | null>((yes) => c.toBlob(yes, 'image/jpeg', 0.88));
  if (!out) throw new Error('The picture wasn’t made');
  return out.arrayBuffer();
}
