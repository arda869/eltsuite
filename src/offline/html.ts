import { COVER_CSS, coverHtml, escapeHtml, type Cover } from './cover';
import { ASSET, type GamePackage, type OfflinePackage } from './package';

// The downloaded file, in the order the browser reads it: the cover first, with nothing before it but its own
// few styles and letters, so it is on screen at once however large the file is. Then the lesson's styles, its
// pictures and recordings one by one (the line at the foot of the cover follows them), the lesson, and last the
// player. JSON is data, never markup that runs: anything that could close its element is written as text, even in
// a teacher's pasted words. The policy at the top blocks all network use after the download.
const POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src data: blob:; worker-src blob:";

// How long the cover stays at least, unless someone clicks or presses a key, is in the player (MIN_COVER).
const BOOT = `window.__eltOfflineStarted=performance.now();(function(){var c=document.getElementById('offline-loading'),b=document.getElementById('offline-loading-bar'),m=document.getElementById('offline-loading-message');
window.__eltOffline={skip:false,open:false,step:function(n){if(b)b.style.transform='scaleX('+n+')'},go:null};
function go(e){if(e&&e.type==='keydown'&&/^(Shift|Control|Alt|Meta|Tab)$/.test(e.key))return;window.__eltOffline.skip=true;if(window.__eltOffline.go)window.__eltOffline.go()}
window.__eltOffline.stop=function(){removeEventListener('keydown',go,true);removeEventListener('pointerdown',go,true)};
addEventListener('keydown',go,true);addEventListener('pointerdown',go,true);
addEventListener('error',function(e){if(window.__eltOffline.open||!e.message)return;if(m)m.textContent='This WHAT couldn’t open. Close this page and open the file again, or download it again from ELT Suite.';if(c)c.classList.add('has-failed')});})();`;

const script = (body: string, attrs = '') => `<script${attrs}>${body.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script>`;
const style = (css: string) => `<style>${css.replace(/<\/style/gi, '<\\/style')}</style>`;

export function offlineHtml({ data, cover, assets, js, css, faces, moreFaces }: {
  data: OfflinePackage | GamePackage;
  cover: Cover;
  /** Pictures and recordings, as data addresses, by the name the lesson uses for them. */
  assets: [name: string, dataUrl: string][];
  js: string;
  css: string;
  /** The letters of the cover, before it; and all the others, after it. */
  faces: string;
  moreFaces: string;
}): string {
  const total = assets.reduce((n, [, d]) => n + d.length, 0) || 1;
  let read = 0;
  const step = (n: number) => script(`__eltOffline.step(${n.toFixed(3)})`);
  const dark = 'displayTheme' in data && data.displayTheme === 'dark', what = cover.what ?? 'lesson';
  const who = data.credit.by, about = `${who}. ${data.credit.note}`;
  return [
    `<!doctype html><html lang="en" data-theme="${dark ? 'dark' : 'light'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><meta name="color-scheme" content="${dark ? 'dark' : 'light'}">`,
    `<title>${escapeHtml(data.title)} · ELT Suite</title><meta name="author" content="${escapeHtml(cover.by.replace(/^Prepared by /, ''))}"><meta name="description" content="${escapeHtml(about)}"><meta name="generator" content="ELT Suite">`,
    style(faces + COVER_CSS), '</head><body>',
    coverHtml(cover),
    `<noscript><style>.cv{display:none}</style><p style="font:18px/1.5 system-ui,sans-serif;max-width:32em;margin:48px auto;padding:0 24px">This ${what} needs JavaScript. Turn it on in your browser’s settings, then open the file again.</p></noscript>`,
    script(BOOT.replace('WHAT', what)),
    style(css + moreFaces), step(0.12),
    ...assets.flatMap(([name, url]) => { read += url.length; return [`<script type="text/plain" id="${ASSET}${name}">${url}</script>`, step(0.12 + 0.62 * (read / total))]; }),
    '<div id="root" inert></div>',
    script(JSON.stringify(data).replace(/</g, '\\u003c'), ' id="offline-data" type="application/json"'), step(0.8),
    script(js), '</body></html>',
  ].join('');
}
