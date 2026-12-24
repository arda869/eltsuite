// A light page nobody sees, with the lesson's own style sheets: the slides read the look of the task card from it
// (look.ts), and pieces that can't be text are drawn in it as they look in the lesson (inLesson.tsx).
import type { LessonStyle } from '../lib/lessonStyle';
import type { CardLook } from './look';

export type LessonPage = { doc: Document; frame: HTMLElement; close: () => void };
const loaded = (el: HTMLLinkElement | HTMLImageElement) => new Promise<void>((done) => { el.addEventListener('load', () => done(), { once: true }); el.addEventListener('error', () => done(), { once: true }); window.setTimeout(done, 6000); });

/** width: of the task card, in pixels. The page is always the light one: a slide is white. */
export async function lessonPage(look: Pick<CardLook, 'accent' | 'label' | 'strong'>, style: LessonStyle, width: number): Promise<LessonPage> {
  // The style sheets a lesson has, whatever page this is asked from.
  await Promise.all([import('../lessons/youngLesson.css'), import('../lessons/examLesson.css'), import('../lessons/themeLayers.css'), import('../lessons/density.css')]);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-20000px;top:0;width:${width + 80}px;height:1600px;border:0`;
  document.body.append(frame);
  const doc = frame.contentDocument!;
  try {
    doc.open();
    doc.write('<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body></body></html>');
    doc.close();
    const base = doc.createElement('base');
    base.href = document.baseURI;
    doc.head.append(base);
    const waits: Promise<void>[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('link[rel="stylesheet"], style')) {
      if (el instanceof HTMLStyleElement && el.sheet && !el.textContent) { const own = doc.createElement('style'); own.textContent = [...el.sheet.cssRules].map((r) => r.cssText).join('\n'); doc.head.append(own); continue; }
      const own = doc.importNode(el, true);
      if (own.tagName === 'LINK') waits.push(loaded(own as HTMLLinkElement));
      doc.head.append(own);
    }
    const still = doc.createElement('style');
    still.textContent = 'html, body { height: auto !important; overflow: visible !important; background: #fff; } *, *::before, *::after { animation: none !important; transition: none !important; }';
    doc.head.append(still);
    const shell = doc.createElement('div'), card = doc.createElement('section');
    shell.className = 'shell wide classes-shell';
    shell.style.cssText = `--accent:${look.accent};--accent-text:${look.label};--accent-strong:${look.strong};width:${width}px;height:auto;padding:20px`;
    card.className = 'task-frame'; card.dataset.lessonStyle = style;
    card.style.cssText = `width:${width}px;min-height:0;flex:none`;
    shell.append(card); doc.body.append(shell);
    await Promise.all(waits);
    return { doc, frame: card, close: () => frame.remove() };
  } catch (e) { frame.remove(); throw e; }
}
