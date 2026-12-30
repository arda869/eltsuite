import { isActivityPicture, resolveActivityPicture } from '../communicative/privatePictures';
import { learnOrigin } from './site';
import { collectMedia, collectPictures, mediaNumbers, type MediaInfo, type MediaMap, type WsItem } from './worksheet';
import { loadTeacherManifest } from './archive';
import { linesIn, placeOfKey } from './recordingPart';
import { audioUrl } from './media';
import { shapeInner } from '../pdf/shapeDraw';
import type { Art } from '../pdf/Art';
import { shortLink } from '../pdf/shortLink';
import { bakePicture } from '../editor/PicEdit';

// Pictures and QR codes for a printed worksheet, used by the PDF export and the worksheet view in the
// lesson editor, so both print the same thing.

// A shape, a picture or a QR code on a PDF page, drawn on the page's picture for paper.
const onPage = async (ctx: CanvasRenderingContext2D,src: string,x: number,y: number,w: number,h: number) => {
  const im = new Image(); im.src = src;
  await im.decode().then(() => ctx.drawImage(im,x,y,w,h),() => {}); // one that can't be read leaves the page as it is
};
async function shapeOnPage(ctx: CanvasRenderingContext2D,a: Parameters<typeof shapeInner>[0] & {color?: string},k: number,colour: string) {
  const {width:w,height:h} = ctx.canvas, thick = shapeInner(a,h/w,colour).replace(/stroke-width="([\d.]+)"/g,(_,n)=>`stroke-width="${Number(n)*k*.7}"`);
  await onPage(ctx,'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 1 ${h/w}" preserveAspectRatio="none">${thick}</svg>`),0,0,w,h);
}
// The same sizes as on the PDF itself (.pdf-art in styles.css): a code is 20 mm, with its title beside it.
async function artOnPage(ctx: CanvasRenderingContext2D,box: {x:number;y:number;w:number;art:Art},k: number) {
  const {width:W,height:H} = ctx.canvas, x = box.x*W, y = box.y*H, w = box.w*W, a = box.art, mm = 2.8346*k;
  if (a.kind === 'pic') return onPage(ctx,a.src,x,y,w,w/(a.ar || 1));
  const {drawCode} = await import('./drawCode');
  ctx.fillStyle = '#fff'; ctx.fillRect(x,y,20*mm,20*mm);
  await onPage(ctx,(await drawCode(a.url)).png,x+mm,y+mm,18*mm,18*mm);
  ctx.textBaseline = 'top'; ctx.fillStyle = '#8a3a2f'; ctx.font = `700 ${2.26*mm}px Karla, sans-serif`;
  const left = x+23.2*mm, room = Math.max(20*mm,w-23.2*mm);
  ctx.fillText(a.video ? 'SCAN TO WATCH' : 'SCAN TO LISTEN',left,y+5*mm,room);
  ctx.fillStyle = '#2b2a28'; ctx.font = `600 ${3.7*mm}px Fraunces, Georgia, serif`; ctx.fillText(a.title,left,y+8.6*mm,room);
  ctx.fillStyle = '#66615b'; ctx.font = `${2.47*mm}px Karla, sans-serif`; ctx.fillText(shortLink(a.url),left,y+13.4*mm,room);
}
// Uploaded pictures are read from the class first, with their sizes (the Word file needs them).
export async function sheetPictures(classId: string, items: WsItem[]): Promise<MediaMap> {
  const map: MediaMap = {};
  const pictures = collectPictures(items);
  // Draw the selected pages in order, keeping only one source PDF open at a time.
  const documents = new Map<string, {page:number;key:string;src:string}[]>();
  for (const {key,src} of pictures) {
    const match = /^pdf-page:(\d+):((?:media|file):.+)$/.exec(src);
    if (!match) continue;
    const pages = documents.get(match[2]) || [];
    pages.push({page:Number(match[1]),key,src});
    documents.set(match[2],pages);
  }
  for (const [src,pages] of documents) {
    const {loadPdf,openPdf} = await import('../pdf/pdfData');
    const pdf = await openPdf(await loadPdf(src,classId));
    try {
      for(const {page,key,src:pageRef} of pages) {
        const source = await pdf.getPage(page);
        const natural = source.getViewport({scale:1});
        const viewport = source.getViewport({scale:Math.min(2,1600/Math.max(natural.width,natural.height))});
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext('2d')!;
        await source.render({canvasContext:ctx,viewport}).promise;
        if (key !== pageRef) {
          const {MARK_COLORS,inkColor} = await import('../pdf/colours');
          for (const mark of JSON.parse(key.slice(pageRef.length+1))) {
            if (mark.type === 'pdfMark') {
              ctx.fillStyle = (MARK_COLORS.find(c => c.k === mark.color) || MARK_COLORS[0]).bg;
              ctx.fillRect(mark.x*canvas.width,mark.y*canvas.height,mark.w*canvas.width,mark.h*canvas.height);
            } else if (mark.type === 'pdfShape') {
              await shapeOnPage(ctx,mark,viewport.scale,inkColor(String(mark.color || 'ink')));
            } else if (mark.type === 'pdfAnswer') {
              // A piece of writing gets its outline. A gap is printed on the page already, so only its number is added.
              const [x, y, w, h] = [mark.x * canvas.width, mark.y * canvas.height, mark.w * canvas.width, mark.h * canvas.height], pt = viewport.scale;
              if (mark.writing) { ctx.strokeStyle = '#a9a49d'; ctx.lineWidth = 0.6 * pt; ctx.beginPath(); ctx.roundRect(x, y, w, h, 3 * pt); ctx.stroke(); }
              if (mark.n) { ctx.fillStyle = '#66615b'; ctx.font = `700 ${7 * pt}px Karla, sans-serif`; ctx.textBaseline = 'top'; ctx.fillText(String(mark.n), x + (mark.writing ? 3 * pt : 0), y + (mark.writing ? 3 * pt : 0)); }
            } else if (mark.type === 'pdfBox') {
              await artOnPage(ctx,mark,viewport.scale);
            } else if (Array.isArray(mark.pts) && mark.pts.length) {
              ctx.strokeStyle = inkColor(String(mark.color || 'ink'));
              ctx.lineWidth = 2*viewport.scale*(Number(mark.t) || 1);
              ctx.lineCap = 'round'; ctx.lineJoin = 'round';
              ctx.beginPath();
              mark.pts.forEach(([x,y]:number[],i:number) => i ? ctx.lineTo(x*canvas.width,y*canvas.height) : ctx.moveTo(x*canvas.width,y*canvas.height));
              ctx.stroke();
            }
          }
        }
        map[key] = {data:canvas.toDataURL('image/jpeg',0.92),w:canvas.width,h:canvas.height};
        source.cleanup();
      }
    } finally {await pdf.destroy();}
  }
  await Promise.all(
    pictures.filter(({src})=>!src.startsWith('pdf-page:')).map(async ({ key, src, crop, filter }) => {
      const data = isActivityPicture(src) ? await resolveActivityPicture(classId,src) : src.startsWith('media:') ? await audioUrl(classId, src.slice(6)).catch(() => '') : src;
      if (!data) return;
      // A cropped or recoloured picture, or one from the web: a copy made here.
      if (crop || filter || !src.startsWith('media:')) {
        const baked = await bakePicture(data, crop, filter);
        if (baked) map[key] = baked;
        if (baked || !src.startsWith('media:')) return;
      }
      const dims = await new Promise<{ w: number; h: number }>((res) => {
        const im = new Image();
        im.onload = () => res({ w: im.naturalWidth || 400, h: im.naturalHeight || 300 });
        im.onerror = () => res({ w: 400, h: 300 });
        im.src = data;
      });
      map[key] = { data, ...dims };
    }),
  );
  return map;
}

// Sounds and videos: their titles, and their scripts for the answer key. A printed lesson has one QR code for all
// of them (lessonCode.ts). A Collab document asks for a code for each instead (`codes`).
export async function sheetSounds(classId: string, items: WsItem[], accentHex = '', codes = false): Promise<Record<string, MediaInfo>> {
  const games = new Set(Object.values(mediaNumbers(items)).filter((m) => m.mini).map((m) => m.id)), list = collectMedia(items).filter((m) => !games.has(m.id));
  if (!list.length) return {};
  const accent = accentHex.replace('#', '');
  const out: Record<string, MediaInfo> = {};
  await Promise.all(
    list.map(async ({ id, mode }) => {
      const { media, part } = placeOfKey(id), m = await loadTeacherManifest(classId, media).catch(() => null);
      if (!m) return;
      const info: MediaInfo = { url: '', svg: '', png: '', title: m.title || 'Listening', video: !!m.video, script: linesIn(m.script ?? [], part, m.duration).filter(l => l.text.trim()).map(l => l.who?.trim() ? `${l.who.trim()}: ${l.text.trim()}` : l.text.trim()) };
      if (codes) {
        const QR = await import('qrcode');
        const params = new URLSearchParams({c:accent,...(mode !== 'karaoke'?{s:mode}:{}),...(part?{p:`${part.a}-${part.b}`}:{})});
        info.url = `${learnOrigin()}/play/${classId}/${media}?${params}`;
        const look = { margin: 0, errorCorrectionLevel: 'M' as const, color: { dark: '#000000', light: '#ffffff' } };
        [info.svg, info.png] = await Promise.all([QR.toString(info.url, { ...look, type: 'svg' }), QR.toDataURL(info.url, { ...look, margin: 1, width: 320 })]);
      }
      out[id] = info;
    }),
  );
  return out;
}
