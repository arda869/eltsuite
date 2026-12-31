import { useLayoutEffect, useRef, useState } from 'react';
import type { DashProps, LookParts, PageProps, PicProps } from './look';
import { Scene, tones } from './scenes';
import { Way } from './ways';
import './look-paper.css';

// Cut paper: every survey has a paper place of its own. The cover shows it, the way across it is the progress, and the end is
// where the way was going.

function Page({ motif, tone, at, n }: PageProps) {
  const el = useRef<HTMLDivElement>(null), [wide, setWide] = useState(false), t = tones(tone);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setWide(e.contentRect.width >= 900 && e.contentRect.height >= 520)); o.observe(el.current!); return () => o.disconnect(); }, []);
  return <div ref={el} className="lka-back" aria-hidden="true" style={{ background: t.sky }}>{at !== 'step' && <Scene key={at} className="lka-scene" motif={motif} tone={tone} n={Math.min(n, 12)} done={0} end={at === 'end'} box={wide ? '0 60 1600 940' : at === 'end' ? '80 -180 860 1180' : '-40 150 1120 850'} fit={wide ? 'xMinYMax slice' : 'xMidYMax slice'} />}</div>;
}
const Strip = ({ motif, tone, i, n }: PageProps) => <div className="lka-strip"><Way motif={motif} tone={tone} i={i} n={n} /></div>;
/** The place on a sheet of its own with a cut edge, turned round so its subject stands on the right. */
const Dash = ({ motif, tone, end }: DashProps) => <div className="lka-dash" aria-hidden="true"><div><Scene motif={motif} tone={tone} n={8} done={end ? 8 : 5} end={end} box="0 170 1600 830" fit="xMinYMax slice" /></div></div>;
const Pic = ({ motif, tone }: PicProps) => <Scene motif={motif} tone={tone} n={7} done={4} box="-20 170 1080 810" />;
export const LOOK_PARTS: LookParts = { Page, Strip, Dash, Pic, names: { mountain: 'Mountain', signpost: 'Signpost', boat: 'Boat', houses: 'Houses', birds: 'Birds', tools: 'Tools', hills: 'Hills' } };
