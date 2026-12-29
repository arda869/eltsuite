/** Back to a recording’s player, which may only now be coming onto the page: it is brought into view, with Play in focus. */
export function goToPlayer(mediaId: string) {
  const until = performance.now() + 3000;
  const look = () => {
    const el = document.querySelector<HTMLElement>(`[data-sound="${CSS.escape(mediaId)}"]`);
    if (!el) { if (performance.now() < until) requestAnimationFrame(look); return; }
    el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    el.querySelector<HTMLElement>('.mp-play')?.focus({ preventScroll: true });
  };
  requestAnimationFrame(look);
}
