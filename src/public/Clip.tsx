import { useEffect, useRef, useState } from 'react';

// The film over a picture on the public pages. It plays once when most of it is on screen, then rests on
// its last moment; pointing at it plays it again. It has no sound and is five seconds at most. People who
// ask for less motion, or to save data, keep the still picture, and so does anyone whose browser can't play it.
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

export function Clip({ src }: { src: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = video.current;
    if (!el || calm()) return;
    let played = false;
    const play = () => { played = true; void el.play().catch(() => { /* The picture stays. */ }); };
    const load = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setNear(true); load.disconnect(); } }, { rootMargin: '400px' });
    const see = new IntersectionObserver(([e]) => { if (e.isIntersecting) { if (!played) play(); } else el.pause(); }, { threshold: 0.6 });
    const box = el.parentElement!;
    const again = (e: PointerEvent) => { if (e.pointerType === 'mouse' && (el.ended || el.paused)) play(); };
    load.observe(box); see.observe(box); box.addEventListener('pointerenter', again);
    return () => { load.disconnect(); see.disconnect(); box.removeEventListener('pointerenter', again); el.pause(); };
  }, [src]);
  return <video ref={video} className={'clip' + (shown ? ' on' : '')} src={near ? src : undefined} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} disablePictureInPicture onPlaying={() => setShown(true)} />;
}
