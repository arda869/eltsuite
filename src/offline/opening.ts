// From the cover to the lesson. The cover is in the file itself (cover.ts); the lesson is ready behind it. It stays
// long enough to be seen, or goes at once with a click or any key, and then settles: it lifts into the bar, its title
// travels to its place there, and the first task rises.

declare global { interface Window { __eltOffline?: { skip: boolean; open: boolean; step: (n: number) => void; go: (() => void) | null; stop: () => void }; __eltOfflineStarted?: number } }

const MIN_COVER = 2500;
const SETTLE = 'cubic-bezier(.45,.05,.2,1)', RISE = 'cubic-bezier(.22,.8,.3,1)';
const frames = (n: number) => new Promise<void>((done) => { const next = () => (n-- > 0 ? requestAnimationFrame(next) : done()); next(); });

export async function openLesson() {
  const boot = window.__eltOffline, started = window.__eltOfflineStarted ?? performance.now();
  await Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 4000))]);
  // A few frames, so that nothing is still arriving as the cover goes.
  await frames(3);
  boot?.step(1);
  if (boot && !boot.skip) await new Promise<void>((done) => {
    const wait = setTimeout(done, Math.max(0, MIN_COVER - (performance.now() - started)));
    boot.go = () => { clearTimeout(wait); done(); };
  });
  if (boot) { boot.open = true; boot.stop(); }
  const root = document.getElementById('root')!, cover = document.getElementById('offline-loading');
  root.style.visibility = 'visible';
  root.removeAttribute('inert');
  // The note about whose work it is comes in once the lesson stands still (player.css).
  const settled = () => { cover?.remove(); document.documentElement.dataset.open = ''; };
  if (!cover) return settled();
  cover.style.pointerEvents = 'none';
  cover.setAttribute('aria-hidden', 'true');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !cover.animate) {
    await cover.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' }).finished.catch(() => undefined);
    return settled();
  }
  // A game has no bar for the title to go to: its cover lifts a little and lets the game’s own picture through.
  await (root.querySelector('.suite-topbar') ? settle(cover, root) : dissolve(cover)).catch(() => undefined);
  settled();
}

async function dissolve(cover: HTMLElement) {
  for (const el of cover.querySelectorAll<HTMLElement>('.cv-logo,.cv-words,.cv-plate,.cv-foot')) el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
  await cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 620, delay: 120, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }).finished;
}

/** Each line of a title as it stands: its words, and where they are. */
function linesOf(el: HTMLElement) {
  const text = el.firstChild, lines: { from: number; to: number; box: DOMRect }[] = [];
  if (!(text instanceof Text)) return lines;
  const at = (from: number, to: number) => { const r = document.createRange(); r.setStart(text, from); r.setEnd(text, to); return r.getBoundingClientRect(); };
  for (const word of text.data.matchAll(/\S+/g)) {
    const from = word.index, to = from + word[0].length, box = at(from, to), line = lines.at(-1);
    if (line && Math.abs(line.box.top - box.top) < box.height / 3) { line.to = to; line.box = at(line.from, to); } else lines.push({ from, to, box });
  }
  return lines;
}

async function settle(cover: HTMLElement, root: HTMLElement) {
  const title = cover.querySelector<HTMLElement>('#offline-cover-title'), place = root.querySelector<HTMLElement>('.suite-title'), bar = root.querySelector<HTMLElement>('.suite-topbar');
  const up = innerHeight - (bar?.offsetHeight ?? 64), last = { opacity: 0, easing: 'linear' };
  const runs: Animation[] = [];

  // The title, line by line, to where its words stand in the bar: two lines on the cover become one.
  const end = place?.firstChild;
  if (title && end instanceof Text && end.data === title.textContent) {
    const look = getComputedStyle(title), size = parseFloat(getComputedStyle(place!).fontSize) / parseFloat(look.fontSize), edge = place!.getBoundingClientRect().right;
    for (const line of linesOf(title)) {
      const r = document.createRange();
      r.setStart(end, line.from); r.setEnd(end, line.to);
      const to = r.getBoundingClientRect(), fly = document.createElement('span');
      fly.textContent = title.textContent!.slice(line.from, line.to);
      fly.setAttribute('aria-hidden', 'true');
      fly.style.cssText = `position:fixed;left:${line.box.left}px;top:${line.box.top}px;z-index:100000;white-space:nowrap;pointer-events:none;transform-origin:0 50%;font:${look.fontStyle} ${look.fontWeight} ${look.fontSize}/${line.box.height}px ${look.fontFamily};letter-spacing:${look.letterSpacing};color:${look.color}`;
      document.body.append(fly);
      const there = `translate(${to.left - line.box.left}px,${to.top + to.height / 2 - line.box.top - line.box.height / 2}px) scale(${size})`;
      // Past the end of a long title’s place the words have nowhere to go.
      const run = fly.animate([{ transform: 'none', opacity: 1 }, { transform: there, opacity: to.left < edge ? 1 : 0, offset: 0.76 }, { transform: there, ...last }], { duration: 860, easing: SETTLE, fill: 'forwards' });
      runs.push(run);
      void run.finished.finally(() => fly.remove());
    }
    title.style.visibility = 'hidden';
  }
  // The cover lifts as one sheet, its picture and other words fading as it goes, until only the bar is covered.
  for (const el of cover.querySelectorAll<HTMLElement>('.cv-logo,.cv-k,.cv-by,.cv-n,.cv-foot')) el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
  for (const el of cover.querySelectorAll<HTMLElement>('.cv-art,.cv-plate,.cv-paper')) el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' });
  runs.push(cover.animate([{ transform: 'none', opacity: 1 }, { transform: `translateY(${-up}px)`, opacity: 1, offset: 0.76 }, { transform: `translateY(${-up}px)`, ...last }], { duration: 860, easing: SETTLE, fill: 'forwards' }));
  root.querySelector('.task-frame')?.animate([{ transform: 'translateY(96px)' }, { transform: 'none' }], { duration: 760, delay: 60, easing: RISE, fill: 'backwards' });
  root.querySelector('.task-list')?.animate([{ transform: 'translateY(48px)' }, { transform: 'none' }], { duration: 760, delay: 60, easing: RISE, fill: 'backwards' });
  await Promise.all(runs.map((r) => r.finished));
}
