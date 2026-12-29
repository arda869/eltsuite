// The icons of the two apps, drawn from one list of colours: node ios-app/scripts/icons.mjs (it needs Playwright's Chromium).
// They are for the App Store and the iPhone only. The ELT Suite logo on the website and inside the apps is not these.
// Each app has two kinds. AppIcon.icon and LearnerIcon.icon are layered (a tile, and the E over it), for the glass icons of
// iOS 26 and later. The pictures in Assets.xcassets are for older phones: light, dark and tinted.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const app = path.resolve(import.meta.dirname, '../ios/App/App');
// [the tile, from its top to its bottom, the E]. Dark, tinted and clear keep the two apps apart: one is always the other turned round.
// `tinted` is in greys: the phone adds its owner's colour, and makes the clear icon from it too.
export const LOOKS = {
  AppIcon: { light: ['#d98f63', '#d98f63', '#ffffff'], dark: ['#b8683d', '#8f4a28', '#ffffff'], tinted: ['#3a3a3a', '#161616', '#ffffff'] },
  LearnerIcon: { light: ['#ffffff', '#ffffff', '#d98f63'], dark: ['#33302d', '#1b1917', '#e79a6b'], tinted: ['#ffffff', '#d4d4d4', '#1c1c1c'] },
};
const E = (fill) => `<g fill="${fill}"><rect x="14" y="12" width="5.5" height="24" rx="2.75"/><rect x="14" y="12" width="21" height="5.5" rx="2.75"/><rect x="14" y="21.25" width="15" height="5.5" rx="2.75"/><rect x="14" y="30.5" width="21" height="5.5" rx="2.75"/></g>`;
const svg = (inside) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 48 48">${inside}</svg>`;
const solid = (a, b = a) => ({ solid: 'srgb:' + [1, 3, 5].map((i) => ((parseInt(a.slice(i, i + 2), 16) + parseInt(b.slice(i, i + 2), 16)) / 510).toFixed(5)).join(',') + ',1.00000' });
const looks = (of) => [{ value: of('light') }, { appearance: 'dark', value: of('dark') }, { appearance: 'tinted', value: of('tinted') }];

const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
for (const [name, look] of Object.entries(LOOKS)) {
  const set = path.join(app, 'Assets.xcassets', name + '.appiconset'), layered = path.join(app, name + '.icon');
  mkdirSync(set, { recursive: true });
  mkdirSync(path.join(layered, 'Assets'), { recursive: true });
  for (const [k, [top, foot, e]] of Object.entries(look)) {
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>` + svg(`<defs><linearGradient id="t" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${foot}"/></linearGradient></defs><rect width="48" height="48" fill="url(#t)"/>` + E(e)));
    await page.screenshot({ path: path.join(set, `icon-${k}.png`) });
  }
  const picture = (k) => ({ ...(k === 'light' ? {} : { appearances: [{ appearance: 'luminosity', value: k }] }), filename: `icon-${k}.png`, idiom: 'universal', platform: 'ios', size: '1024x1024' });
  writeFileSync(path.join(set, 'Contents.json'), JSON.stringify({ images: ['light', 'dark', 'tinted'].map(picture), info: { author: 'xcode', version: 1 } }, null, 2) + '\n');
  writeFileSync(path.join(layered, 'Assets', 'E.svg'), svg(E('#ffffff')) + '\n');
  writeFileSync(path.join(layered, 'icon.json'), JSON.stringify({
    'fill-specializations': looks((k) => solid(look[k][0], look[k][1])),
    groups: [{ layers: [{ 'fill-specializations': looks((k) => solid(look[k][2])), 'image-name': 'E.svg', name: 'E' }], shadow: { kind: 'neutral', opacity: 0.5 }, translucency: { enabled: false, value: 0.5 } }],
    'supported-platforms': { squares: ['iOS'] },
  }, null, 2) + '\n');
}
await browser.close();
