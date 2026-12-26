import { strongAccent, type LessonStyle } from '../lib/lessonStyle';

// The opening of a downloaded lesson: its cover, drawn from plain HTML, CSS and SVG before any script has run,
// while the browser is still reading the rest of the file. It has nothing from the app's own styles (they come
// later in the file), so its classes are its own, every value is set here, and only opacity and transform move:
// those keep moving while the browser reads the lesson.

export type Cover = {
  title: string;
  /** Class and level. */
  kicker: string;
  /** Prepared by …: the first half of the note on whose work it is. */
  by: string;
  /** The class's cover as markup (coverMarkup in src/components/Covers.tsx). */
  art: string;
  style: LessonStyle;
  colour?: string;
  /** Exam Prep: what the paper has in it. */
  counts?: { parts: number; questions: number };
  /** What is opening. A game’s cover has the game’s own picture under it. */
  what?: 'lesson' | 'game';
};

export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const LAYERS = 8;
/** The cover's picture in layers, back to front, in the colours of this screen. An uploaded picture is one layer. */
export function layersOf(art: string): string[] {
  if (!/^<svg/.test(art.trim())) return [art];
  const svg = new DOMParser().parseFromString(art, 'image/svg+xml').documentElement;
  // The ground is the screen itself.
  const parts = [...svg.children].slice(1).map((x) => recolour(new XMLSerializer().serializeToString(x)));
  const each = Math.max(1, Math.ceil(parts.length / LAYERS));
  return Array.from({ length: Math.ceil(parts.length / each) }, (_, i) =>
    `<svg viewBox="0 0 600 200" preserveAspectRatio="xMidYMax slice" width="100%" height="100%">${parts.slice(i * each, (i + 1) * each).join('')}</svg>`);
}
const recolour = (s: string) => s
  .replace(/ xmlns="[^"]*"/g, '')
  .replace(/color-mix\(in srgb,\s*var\(--accent\) 45%,\s*white\)/g, 'var(--cv-soft)')
  .replace(/var\(--accent\)/g, 'var(--cv-main)')
  .replace(/#ecebe7/gi, 'var(--cv-ground)').replace(/#dedbd5/gi, 'var(--cv-far)').replace(/#c9c5be/gi, 'var(--cv-mid)')
  .replace(/#fff(?:fff)?\b/gi, 'var(--cv-light)');

// The class's owl, from the Young learner lessons (YoungBuddy in src/lessons/young.tsx), looking over the title.
const OWL = `<svg class="cv-owl" viewBox="0 0 64 70" aria-hidden="true"><path d="M14 30c0-14 8-24 18-24s18 10 18 24v14c0 12-8 20-18 20S14 56 14 44z" fill="#b98a5e" stroke="#4a3526" stroke-width="2.4"/><path d="M20 44c0-8 5-13 12-13s12 5 12 13-5 14-12 14-12-6-12-14z" fill="#f2dcbc"/><path d="M14 14l6 10M50 14l-6 10" stroke="#4a3526" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="26" r="7.5" fill="#fff" stroke="#4a3526" stroke-width="2"/><circle cx="40" cy="26" r="7.5" fill="#fff" stroke="#4a3526" stroke-width="2"/><circle cx="25" cy="28" r="3.4" fill="#2a1d14"/><circle cx="39" cy="28" r="3.4" fill="#2a1d14"/><path d="M29 33l3 4 3-4z" fill="#f0a63a" stroke="#4a3526" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 38c-6 2-9 8-8 13 5 0 9-4 10-9zM49 38c6 2 9 8 8 13-5 0-9-4-10-9z" fill="#9c7049" stroke="#4a3526" stroke-width="2" stroke-linejoin="round"/></svg>`;

// Our mark (public/favicon.svg) and name, first on every downloaded cover.
const LOGO = `<div class="cv-logo"><svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="12" fill="#d98f63"/><g fill="#fff"><rect x="14" y="12" width="5.5" height="24" rx="2.75"/><rect x="14" y="12" width="21" height="5.5" rx="2.75"/><rect x="14" y="21.25" width="15" height="5.5" rx="2.75"/><rect x="14" y="30.5" width="21" height="5.5" rx="2.75"/></g></svg><span>ELT Suite</span></div>`;

const sizeOf = (title: string) => (title.length <= 16 ? 1 : title.length <= 36 ? 2 : title.length <= 64 ? 3 : 4);

export function coverHtml(c: Cover): string {
  const e = escapeHtml, picture = !/^<svg/.test(c.art.trim());
  const art = `<div class="cv-art${picture ? ' is-photo' : ''}" aria-hidden="true">${layersOf(c.art).map((l, i) => `<div class="cv-l" style="--i:${i}">${l}</div>`).join('')}</div>`;
  const n = c.counts, count = n ? [`${n.parts} ${n.parts === 1 ? 'part' : 'parts'}`, n.questions ? `${n.questions} ${n.questions === 1 ? 'question' : 'questions'}` : ''].filter(Boolean).join(' · ') : '';
  const words = `<div class="cv-words">${c.kicker ? `<div class="cv-k">${e(c.kicker)}</div>` : ''}<div class="cv-t" data-size="${sizeOf(c.title)}"><span id="offline-cover-title">${e(c.title)}</span></div>${c.style === 'exam' && count ? `<div class="cv-n">${count}</div>` : ''}${c.by ? `<div class="cv-by">${e(c.by)}</div>` : ''}</div>`;
  const inside = c.style === 'exam' ? `<div class="cv-paper">${art}${LOGO}${words}</div>` : c.style === 'young' ? `${art}<div class="cv-plate">${OWL}${words}</div>` : art + words;
  return `<div id="offline-loading" class="cv cv-${c.style}" style="--cv-a:${/^#[0-9a-f]{6}$/i.test(c.colour ?? '') ? c.colour : '#d98f63'};--cv-s:${strongAccent(c.colour ?? '#d98f63')}"><div class="cv-ground"></div>${c.style === 'exam' ? '' : LOGO}${inside}<div class="cv-foot"><span id="offline-loading-message" class="cv-say" role="status">Opening your ${c.what ?? 'lesson'}…</span><span class="cv-line" aria-hidden="true"><i id="offline-loading-bar"></i></span></div></div>`;
}

const EASE = 'cubic-bezier(.22,.8,.3,1)';
export const COVER_CSS = `
html{background:#faf8f4;overflow:hidden!important;scrollbar-gutter:auto!important}html[data-theme=dark]{background:#1a1714}body{margin:0}
#root{visibility:hidden}
.cv,.cv *{box-sizing:border-box}
.cv{position:fixed;inset:0;z-index:99999;overflow:hidden;cursor:default;-webkit-user-select:none;user-select:none;text-align:left;font:500 16px/1.4 Karla,system-ui,sans-serif;color:var(--cv-ink);
--cv-ground:color-mix(in srgb,var(--cv-s) 88%,#1d1712);--cv-far:color-mix(in srgb,var(--cv-ground) 90%,#fff);--cv-mid:color-mix(in srgb,var(--cv-ground) 80%,#fff);--cv-soft:color-mix(in srgb,var(--cv-ground) 62%,#fff);--cv-main:color-mix(in srgb,var(--cv-ground) 42%,#fff);--cv-light:#fffaf2;--cv-ink:#fff}
[data-theme=dark] .cv{--cv-ground:color-mix(in srgb,var(--cv-s) 42%,#15120f);--cv-far:color-mix(in srgb,var(--cv-ground) 93%,#fff);--cv-mid:color-mix(in srgb,var(--cv-ground) 86%,#fff);--cv-soft:color-mix(in srgb,var(--cv-ground) 72%,var(--cv-a));--cv-main:color-mix(in srgb,var(--cv-ground) 40%,var(--cv-a));--cv-light:#f1e8db;--cv-ink:#f6efe5}
.cv-ground{position:absolute;inset:0;background:var(--cv-ground);transform-origin:0 0}
.cv-art{position:absolute;left:0;right:0;bottom:0;height:max(33.34vw,46vh);transform-origin:50% 100%;animation:cv-near 7s ${EASE} both}
.cv-l{position:absolute;inset:0;opacity:0;animation:cv-rise 1.15s ${EASE} calc(.1s + var(--i)*.11s) both}
.cv-l svg,.cv-l img{position:absolute;inset:0;width:100%;height:100%;display:block;overflow:visible}
.cv-art.is-photo{height:64%;-webkit-mask-image:linear-gradient(transparent,#000 46%);mask-image:linear-gradient(transparent,#000 46%)}
.cv-l img{object-fit:cover}
.cv-logo{position:absolute;z-index:1;left:max(24px,7.5vw);top:max(20px,5vh);display:flex;align-items:center;gap:10px;font-family:Karla,system-ui,sans-serif;font-weight:700;font-size:clamp(16px,1.5vw,22px);line-height:1;opacity:0;animation:cv-in .6s ${EASE} both}
.cv-logo svg{width:clamp(28px,2.7vw,38px);height:auto;display:block;border-radius:26%;box-shadow:0 0 0 1px rgba(255,255,255,.28)}
.cv-words{position:absolute;left:max(24px,7.5vw);right:max(24px,7.5vw);top:max(76px,15vh)}
.cv-k{font-size:clamp(15px,1.65vw,25px);font-weight:600;opacity:0;animation:cv-in .6s ${EASE} .1s both}
.cv-t{margin-top:max(.12em,8px);font-family:Fraunces,Georgia,serif;font-weight:600;line-height:1.04;letter-spacing:-.022em;overflow-wrap:break-word;text-wrap:balance;opacity:0;animation:cv-up .85s ${EASE} .22s both}
.cv-t[data-size="1"]{font-size:clamp(46px,min(8vw,14.5vh),136px)}.cv-t[data-size="2"]{font-size:clamp(38px,min(6vw,11.5vh),104px);max-width:12.5em}.cv-t[data-size="3"]{font-size:clamp(32px,min(4.4vw,8.4vh),78px);max-width:17em}.cv-t[data-size="4"]{font-size:clamp(26px,min(3.4vw,6.6vh),60px);max-width:22em}
.cv-by{margin-top:1.1em;font-size:clamp(14px,1.35vw,20px);font-weight:500;opacity:0;animation:cv-in .7s ${EASE} .55s both}
.cv-foot{position:absolute;left:0;right:0;bottom:0}
.cv-line{display:block;height:4px;background:rgba(0,0,0,.14);overflow:hidden}
.cv-line i{display:block;height:100%;background:#fff;transform:scaleX(.03);transform-origin:0 0;transition:transform .35s ease-out}
.cv-say{position:absolute;right:16px;bottom:16px;padding:7px 14px;border-radius:999px;background:#fffdf9;color:#262420;font:600 14px/1.4 Karla,system-ui,sans-serif;opacity:0;animation:cv-in .5s ease-out 4.5s both}
.cv.has-failed .cv-say{left:16px;right:auto;max-width:min(520px,calc(100vw - 32px));border-radius:14px;padding:12px 16px;animation:none;opacity:1}.cv.has-failed .cv-line i{transition:none;transform:none;opacity:.35}
.cv-young{font-family:'Playpen Sans','Atkinson Hyperlegible',system-ui,sans-serif;--cv-ground:color-mix(in srgb,var(--cv-a) 30%,#fff8ec);--cv-far:color-mix(in srgb,var(--cv-a) 46%,#fff8ec);--cv-mid:color-mix(in srgb,var(--cv-a) 66%,#fff8ec);--cv-soft:color-mix(in srgb,var(--cv-a) 82%,#fff);--cv-main:var(--cv-s);--cv-light:#fffaf2}
[data-theme=dark] .cv-young{--cv-ground:color-mix(in srgb,var(--cv-a) 26%,#1c1814);--cv-far:color-mix(in srgb,var(--cv-a) 40%,#1c1814);--cv-mid:color-mix(in srgb,var(--cv-a) 54%,#1c1814);--cv-soft:color-mix(in srgb,var(--cv-a) 74%,#1c1814);--cv-main:var(--cv-a);--cv-light:#f1e8db}
.cv-young .cv-art{height:max(33.34vw,60vh)}
.cv-young .cv-logo{left:max(20px,7vw);color:#262420}[data-theme=dark] .cv-young .cv-logo{color:#f3ece2}
.cv-plate{position:absolute;left:max(20px,7vw);top:max(108px,21vh);max-width:min(900px,calc(100vw - 2*max(20px,7vw)));padding:clamp(20px,2.6vw,36px) clamp(24px,3.4vw,52px) clamp(22px,2.8vw,40px);border-radius:clamp(22px,2.6vw,34px);background:#fffdf9;color:#2a2521;opacity:0;animation:cv-pop .7s cubic-bezier(.3,1.35,.5,1) .12s both}
.cv-young .cv-words{position:relative;inset:auto}
.cv-owl{position:absolute;right:clamp(28px,4vw,60px);bottom:calc(100% - 20px);width:clamp(76px,9vw,132px);height:auto;z-index:-1;transform:translateY(60%);animation:cv-peek .8s cubic-bezier(.3,1.4,.5,1) .75s both}
.cv-young .cv-k{color:var(--cv-s);font-weight:700}
.cv-young .cv-t{font-family:'Playpen Sans','Atkinson Hyperlegible',system-ui,sans-serif;font-weight:700;letter-spacing:-.015em;line-height:1.1}
.cv-young .cv-t[data-size="1"]{font-size:clamp(42px,min(6.6vw,12vh),108px)}.cv-young .cv-t[data-size="2"]{font-size:clamp(34px,min(4.9vw,9.4vh),82px)}.cv-young .cv-t[data-size="3"]{font-size:clamp(28px,min(3.7vw,7.4vh),62px)}
.cv-young .cv-t[data-size="2"]{max-width:9.6em}.cv-young .cv-t[data-size="3"]{max-width:13em}
.cv-young .cv-by{color:#625a52}
[data-theme=dark] .cv-plate{background:#26211c;color:#f3ece2}[data-theme=dark] .cv-young .cv-k{color:color-mix(in srgb,var(--cv-a) 82%,#fff)}[data-theme=dark] .cv-young .cv-by{color:#c9bfb3}
.cv-young .cv-line{height:10px;background:rgba(0,0,0,.1)}.cv-young .cv-line i{background:var(--cv-s);border-radius:0 5px 5px 0}
.cv-exam{font-family:Arial,'Liberation Sans',Arimo,sans-serif;--cv-ink:#1f1e1c}
.cv-exam .cv-ground{background:color-mix(in srgb,var(--cv-s) 26%,#e9e7e2)}[data-theme=dark] .cv-exam .cv-ground{background:#171513}
.cv-paper{position:absolute;left:50%;top:max(28px,8vh);bottom:-12px;width:min(860px,calc(100vw - 40px));margin-left:calc(min(860px,calc(100vw - 40px))/-2);background:#fff;border-radius:3px;box-shadow:0 1px 2px rgba(30,24,18,.14),0 24px 60px rgba(30,24,18,.2);overflow:hidden;opacity:0;animation:cv-paper .8s ${EASE} .05s both}
[data-theme=dark] .cv-paper{background:#24211e;--cv-rule:#efe9e0}
.cv-exam .cv-art{top:0;bottom:auto;height:clamp(110px,24vh,220px);background:var(--cv-ground);overflow:hidden;animation:none}
.cv-exam .cv-logo{left:clamp(24px,7%,64px);top:clamp(16px,3vh,28px);color:#fff}
.cv-exam .cv-words{left:clamp(24px,7%,64px);right:clamp(24px,7%,64px);top:calc(clamp(110px,24vh,220px) + clamp(24px,5vh,48px));color:#1f1e1c}[data-theme=dark] .cv-exam .cv-words{color:#f1ece4}
.cv-exam .cv-k{font-size:clamp(14px,1.4vw,19px);font-weight:700;color:var(--cv-s)}
.cv-exam .cv-t{margin-top:.25em;font-family:Arial,'Liberation Sans',Arimo,sans-serif;font-weight:700;letter-spacing:-.015em;line-height:1.12}
.cv-exam .cv-t[data-size]{font-size:clamp(30px,min(4.4vw,8vh),62px);max-width:none}.cv-exam .cv-t[data-size="3"]{font-size:clamp(26px,min(3.4vw,6.4vh),48px)}.cv-exam .cv-t[data-size="4"]{font-size:clamp(22px,min(2.7vw,5vh),38px)}
.cv-n{margin-top:clamp(18px,3vh,30px);padding-top:clamp(14px,2.2vh,22px);border-top:2px solid var(--cv-rule,#1f1e1c);font-size:clamp(15px,1.5vw,20px);opacity:0;animation:cv-in .6s ${EASE} .45s both}
.cv-exam .cv-by{margin-top:.5em;color:#5c5852}[data-theme=dark] .cv-exam .cv-k{color:color-mix(in srgb,var(--cv-a) 82%,#fff)}[data-theme=dark] .cv-exam .cv-by{color:#c0b8ad}
.cv-exam .cv-line i{background:var(--cv-s)}
@keyframes cv-rise{from{opacity:0;transform:translateY(9%)}to{opacity:1;transform:none}}
@keyframes cv-near{from{transform:scale(1.045)}to{transform:none}}
@keyframes cv-in{from{opacity:0}to{opacity:1}}
@keyframes cv-up{from{opacity:0;transform:translateY(.22em)}to{opacity:1;transform:none}}
@keyframes cv-pop{from{opacity:0;transform:translateY(24px) scale(.96)}to{opacity:1;transform:none}}
@keyframes cv-peek{from{transform:translateY(60%)}to{transform:none}}
@keyframes cv-paper{from{opacity:0;transform:translateY(9%)}to{opacity:1;transform:none}}
@media(max-width:600px){.cv-art{height:52vh}.cv-words{top:max(76px,14vh)}}
@media(max-height:460px){.cv-by{margin-top:.6em}}
@media(prefers-reduced-motion:reduce){.cv *{animation:none!important;opacity:1;transform:none}.cv .cv-line i{transform:scaleX(.03);transition:none}.cv .cv-say{opacity:0;animation:cv-in 0s 4.5s both!important}.cv.has-failed .cv-say{opacity:1}}
@media print{.cv{display:none}}
`;
