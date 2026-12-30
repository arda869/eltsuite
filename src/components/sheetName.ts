// What a menu's sheet on a phone is called, from words that are on the page already.

const said = (el: Element | null | undefined) => (el?.getAttribute('aria-label') || el?.textContent || '').replace(/\s+/g, ' ').trim();
/** “More for Unit 2” and “Unit 2: more” are about Unit 2. */
const about = (s: string) => /^More for (.+)$/i.exec(s)?.[1] ?? /^(.+): more$/i.exec(s)?.[1];
const field = (el: HTMLElement) => said((el as HTMLInputElement).labels?.[0]) || el.getAttribute('aria-label') || (el as HTMLInputElement).placeholder || '';

/** `el`: the button that opened it, or what a finger was held on. */
export function sheetName(el: Element | null): string {
  if (!el) return '';
  const called = el.closest<HTMLElement>('[data-called]')?.dataset.called; // a row that also shows other things
  if (called) return called;
  const page = said((el.closest('.chat-head') ?? document.querySelector('.suite-mark'))?.querySelector('b'));
  const written = el.closest<HTMLElement>('input, textarea, [contenteditable=true]');
  if (written) return field(written).slice(0, 80) || page;
  const button = el.closest('button, [role=button]'), own = button ? said(button) : '';
  if (about(own)) return about(own)!;
  // Held on a row, or its “More options”: the row says what it is in its own •••.
  for (let n: Element | null = el, up = 0; n && n !== document.body && up < 8; n = n.parentElement, up++) {
    const of = new Set([...n.querySelectorAll('button[aria-label]')].map((b) => about(said(b))).filter(Boolean));
    if (of.size === 1) return [...of][0]!;
    if (of.size) break;
  }
  if (!own || /^More( options)?$/i.test(own)) return page;
  // “Task 2 of 5, Reading. Choose a task”: what pressing it does is said last.
  return own.split(/\. (?=\S)/).at(-1)!;
}
