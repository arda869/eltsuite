// A contact sheet to judge drawings by, and a check of their margins.
//   node scripts/emoji/look.mjs sheet.png                 everything, at 20, 32 and 96 px on white, grey and dark
//   node scripts/emoji/look.mjs sheet.png Faces,1f44d     only a group or some codes
//   node scripts/emoji/look.mjs sheet.png Faces 220       large, with their codes, to look for faults
import { chromium } from 'playwright';
import { all } from './make.mjs';

const [, , file, pick, large] = process.argv;
if (!file) throw new Error('Say where the sheet goes: node scripts/emoji/look.mjs sheet.png');
const list = (await all()).filter((e) => !pick || pick === 'all' || pick.split(',').some((p) => e.code === p || e.group === p));
const img = (e, size) => `<img width="${size}" height="${size}" src="data:image/svg+xml;base64,${Buffer.from(e.svg).toString('base64')}">`;
const row = (inner) => `<div style="display:flex;flex-wrap:wrap;gap:8px;padding:6px 10px">${inner}</div>`;
const html = large
  ? row(list.map((e) => `<div style="font:10px sans-serif;text-align:center">${img(e, Number(large))}<br>${e.code}</div>`).join(''))
  : ['#fff', '#f4f4f3', '#1f1d1b'].map((bg) => `<div style="background:${bg}">${[20, 32, 96].map((s) => row(list.map((e) => img(e, s)).join(''))).join('')}</div>`).join('');

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 400 }, deviceScaleFactor: 1.5 });
  await page.setContent(`<body style="margin:0;background:#fff">${html}`);
  await page.screenshot({ path: file, fullPage: true });
  // Where the ink really is, on a square with 4 px more all round, four dots to a px.
  const boxes = await page.evaluate(async (svgs) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 288, height: 288 }), c = canvas.getContext('2d', { willReadFrequently: true });
    const out = [];
    for (const svg of svgs) {
      const i = new Image();
      i.src = 'data:image/svg+xml;base64,' + btoa(svg.replace('viewBox="0 0 64 64"', 'width="288" height="288" viewBox="-4 -4 72 72"'));
      await i.decode();
      c.clearRect(0, 0, 288, 288); c.drawImage(i, 0, 0);
      const d = c.getImageData(0, 0, 288, 288).data, b = [288, 288, 0, 0];
      for (let y = 0; y < 288; y++) for (let x = 0; x < 288; x++) if (d[(y * 288 + x) * 4 + 3] > 40) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); }
      out.push(b.map((v) => v / 4 - 4));
    }
    return out;
  }, list.map((e) => e.svg));
  list.forEach((e, i) => {
    const [l, t, r, b] = boxes[i], say = [];
    if (l < 2 || t < 2 || r > 62 || b > 62) say.push('too near the edge');
    if (Math.max(r - l, b - t) < 52) say.push('small');
    if (Math.abs((l + r) / 2 - 32) > 2.5 || Math.abs((t + b) / 2 - 32) > 5) say.push('off centre');
    if (say.length) console.log(`${e.code} ${e.name}: ${say.join(', ')} (${boxes[i].join(', ')})`);
  });
} finally { await browser.close(); }
