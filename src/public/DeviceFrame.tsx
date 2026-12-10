import type { ReactNode } from 'react';
import './device-frame.css';

// One frame for every product picture on the public pages: a phone, a laptop or an A4 page.
// The picture is a real screenshot (WebP, with a PNG fallback when one is given). It fills the
// screen exactly: phone shots are taken at 390 × 797, the screen under the status bar; laptop shots
// at 1440 × 900; paper at A4. Sizes are set by the parent: the frame fills its width.
export type DeviceKind = 'phone' | 'laptop' | 'paper';

type Props = {
  kind: DeviceKind;
  src: string;
  alt: string;
  fallback?: string;
  className?: string;
  /** Load straight away (the hero); others wait until they are near the screen. */
  eager?: boolean;
  children?: ReactNode;
};

function Shot({ src, alt, fallback, eager }: Pick<Props, 'src' | 'alt' | 'fallback' | 'eager'>) {
  const img = <img src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />;
  if (!fallback) return img;
  return (
    <picture>
      <source srcSet={src} type="image/webp" />
      <img src={fallback} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" draggable={false} />
    </picture>
  );
}

function StatusBar() {
  return (
    <div className="df-status" aria-hidden="true">
      <span className="df-time">9:41</span>
      <span className="df-icons">
        <svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" /><rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg viewBox="0 0 16 12"><path d="M8 2.2c2.4 0 4.6.9 6.2 2.5l1.3-1.4A10.6 10.6 0 0 0 8 .3 10.6 10.6 0 0 0 .5 3.3l1.3 1.4A8.7 8.7 0 0 1 8 2.2Zm0 3.7c1.4 0 2.7.5 3.6 1.4l1.3-1.4A7 7 0 0 0 8 4a7 7 0 0 0-4.9 1.9l1.3 1.4c.9-.9 2.2-1.4 3.6-1.4Zm0 3.6c-.5 0-1 .2-1.3.6L8 11.7l1.3-1.6c-.3-.4-.8-.6-1.3-.6Z" /></svg>
        <svg viewBox="0 0 27 12"><rect x=".5" y=".5" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="17" height="8" rx="2" /><path d="M24 4v4c.8-.3 1.4-1.1 1.4-2S24.8 4.3 24 4Z" opacity=".4" /></svg>
      </span>
    </div>
  );
}

export function DeviceFrame({ kind, src, alt, fallback, className = '', eager, children }: Props) {
  return (
    <figure className={`df df-${kind} ${className}`.trim()}>
      {kind === 'phone' && (
        <div className="df-body">
          <div className="df-screen">
            <StatusBar />
            <span className="df-island" aria-hidden="true" />
            <div className="df-view"><Shot src={src} alt={alt} fallback={fallback} eager={eager} /></div>
          </div>
        </div>
      )}
      {kind === 'laptop' && (
        <>
          <div className="df-lid"><div className="df-screen"><Shot src={src} alt={alt} fallback={fallback} eager={eager} /></div></div>
          <div className="df-base" aria-hidden="true"><span /></div>
        </>
      )}
      {kind === 'paper' && <div className="df-sheet"><Shot src={src} alt={alt} fallback={fallback} eager={eager} /></div>}
      {children}
    </figure>
  );
}
