import type { CSSProperties, ReactNode } from 'react';
import { Clip } from './Clip';
import './device-frame.css';

// One frame for every product picture on the public pages: a phone, an app window ('laptop') or an
// A4 page. The picture is a real screenshot (WebP, with a PNG fallback when one is given). Phone shots
// are taken at 390 × 797, the screen under the status bar; window shots at 1440 × 900; paper at A4.
// A shot can carry a crop (in the image's own pixels), so the part that matters shows large and
// readable, at its true proportions. Sizes are set by the parent: the frame fills its width.
export type DeviceKind = 'phone' | 'laptop' | 'paper';

export type Crop = readonly [x: number, y: number, w: number, h: number];

type Props = {
  kind: DeviceKind;
  src: string;
  alt: string;
  /** The part of the picture to show, in its own pixels, and the picture's full size. */
  crop?: Crop;
  size?: readonly [number, number];
  fallback?: string;
  className?: string;
  /** Load straight away (the hero); others wait until they are near the screen. */
  eager?: boolean;
  /** A short silent film of the same screen (Clip.tsx). Phone only. */
  clip?: string;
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

// A crop: the box takes the crop's proportions and the picture is placed so only that part shows.
export function Cropped({ src, alt, fallback, eager, crop, size }: Pick<Props, 'src' | 'alt' | 'fallback' | 'eager' | 'crop' | 'size'>) {
  const shot = <Shot src={src} alt={alt} fallback={fallback} eager={eager} />;
  if (!crop || !size) return shot;
  const [x, y, w, h] = crop, [W] = size;
  const style = {
    aspectRatio: `${w} / ${h}`,
    '--cw': `${(W / w) * 100}%`, '--cx': `${(-x / w) * 100}%`, '--cy': `${(-y / h) * 100}%`,
  } as CSSProperties;
  return <span className="df-crop" style={style}>{shot}</span>;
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

export function DeviceFrame({ kind, src, alt, fallback, className = '', eager, crop, size, clip, children }: Props) {
  const pic = { src, alt, fallback, eager, crop, size };
  return (
    <figure className={`df df-${kind}${crop ? ' df-cropped' : ''} ${className}`.trim()}>
      {kind === 'phone' && (
        <div className="df-body">
          {[1, 2, 3, 4].map((n) => <span key={n} className="df-key" aria-hidden="true" />)}
          <div className="df-screen">
            <StatusBar />
            <span className="df-island" aria-hidden="true" />
            <div className="df-view"><Cropped {...pic} />{clip && <Clip src={clip} />}</div>
            <span className="df-homebar" aria-hidden="true" />
          </div>
        </div>
      )}
      {kind === 'laptop' && (
        <>
          <div className="df-lid">
            <div className="df-bar" aria-hidden="true"><i /><i /><i /></div>
            <div className="df-screen"><Cropped {...pic} /></div>
          </div>
        </>
      )}
      {kind === 'paper' && <div className="df-sheet"><Cropped {...pic} /></div>}
      {children}
    </figure>
  );
}
