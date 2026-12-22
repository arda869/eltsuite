import { useLayoutEffect, useMemo, useRef } from 'react';

// A piece of a printed page on screen: shared by the Paper view (SheetView) and the template previews.

// The print styles, for a shadow root: our own copies of the two typefaces under their own names, so
// the app's own fonts stay as they are.
let fontsIn = false;
export function useShadowCss(css: string) {
  return useMemo(() => {
    const faces = css.match(/@font-face[^}]*}/g) ?? [];
    if (!fontsIn && faces.length) {
      const st = document.createElement('style');
      st.textContent = faces.map((f) => f.replace(/Fraunces/, 'WsFraunces').replace(/Karla/, 'WsKarla')).join('\n');
      document.head.appendChild(st);
      fontsIn = true;
    }
    return (
      ':host { display: block; color: var(--ink); font: 10.2pt/1.5 WsFraunces, Georgia, serif; }\n' +
      css
        .replace(/@font-face[^}]*}/g, '')
        .replace(/:root/g, ':host')
        .replace(/@page[^}]*}/g, '')
        .replace(/\bFraunces\b/g, 'WsFraunces')
        .replace(/\bKarla\b/g, 'WsKarla')
        // The body's type (Dense sets it smaller) is the page's: the shadow root has no body.
        .replace(/(^|\n)body \{/g, '$1:host {') + '\n.unit:last-child:not(.section) { padding-bottom: 0; }'
    );
  }, [css]);
}

// A piece of the printed page, drawn by the print engine in its own shadow root.
export function Piece({ css, html, className }: { css: string; html: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = el.shadowRoot ?? el.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${css}</style>${html}`;
  }, [css, html]);
  return <div ref={ref} className={className} />;
}
