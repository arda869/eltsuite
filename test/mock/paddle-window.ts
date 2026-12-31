// Loaded with the page, so Paddle's real script is never asked for (src/lib/payments.ts, loadPaddle).
// Paddle's window. Nobody types a card here: the test clicks.
(window as any).Paddle ??= (() => {
  let hear: (e: { name: string }) => void = () => {};
  return {
    Environment: { set: (e: string) => { (window as any).__paddleEnv = e; } },
    Initialize: (o: any) => { hear = o.eventCallback; (window as any).__paddleToken = o.token; },
    Checkout: { open: (o: any) => {
      (window as any).__paddleOpened = o;
      const box = document.createElement('div'); box.id = 'fake-paddle'; box.style.cssText = 'position:fixed;inset:0;z-index:99999;display:grid;place-content:center;gap:8px;background:#0008';
      const b = (t: string, f: () => void) => { const x = document.createElement('button'); x.textContent = t; x.onclick = f; box.append(x); };
      b('Pay (stand-in)', () => { hear({ name: 'checkout.completed' }); box.remove(); hear({ name: 'checkout.closed' }); void (window as any).__paddle('pay', o.transactionId); });
      b('Close (stand-in)', () => { box.remove(); hear({ name: 'checkout.closed' }); });
      document.body.append(box);
    } },
  };
})();
export {};
