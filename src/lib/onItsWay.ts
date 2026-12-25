// Something written without a connection is kept in this browser and sent when the connection is back.
// Until then its promise waits, and nobody should have to wait with it: without a connection (or after a
// few seconds with no answer; ms Infinity: only without one) it counts as on its way, and the teacher goes on. If it is refused after
// that, `late` hears about it.
export function onItsWay(write: Promise<unknown>, late: (e: unknown) => void = () => {}, ms = 5000): Promise<void> {
  return new Promise((done, fail) => {
    let free = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => {
      free = true;
      clearTimeout(timer);
      globalThis.removeEventListener?.('offline', go);
    };
    const go = () => { if (!free) (stop(), done()); };
    write.then(go, (e) => (free ? late(e) : (stop(), fail(e))));
    if (globalThis.navigator?.onLine === false) return go();
    if (ms !== Infinity) timer = setTimeout(go, ms);
    globalThis.addEventListener?.('offline', go);
  });
}
