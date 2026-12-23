import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { EngineState } from '../../lib/callEngine';
import { Chevron } from '../Chevron';
import './class-video.css';

// The people in the call, above every tab of the pane beside a lesson being taught (LessonCall), under one
// header that folds them away. Folding only hides the pictures: the call, its sound, the microphone and the
// camera are in lib/callEngine and don't know about it, and the pictures themselves stay in the page.

const KEY = 'll.classVideoFolded'; // kept on this device
export function useVideoFolded(): [boolean, (v: boolean) => void] {
  const [folded, set] = useState(() => {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch {
      return false;
    }
  });
  return [folded, (v) => {
    set(v);
    try {
      localStorage.setItem(KEY, v ? '1' : '0');
    } catch {
      /* this time only */
    }
  }];
}

/** Who is speaking, else how many are here. */
export function whoNow(s: EngineState, first: (name: string) => string) {
  const t = s.tiles.find((x) => x.id === s.speaker && x.audio && !x.local);
  return t ? `${first(t.name)} is speaking` : `${s.tiles.length} here`;
}

export function ClassVideo({ line, now, controls, tools, folded, onFold, children }: { line: string; /** The line while folded. */ now: string; controls?: ReactNode; /** Shown while folded. */ tools?: ReactNode; folded: boolean; onFold: (v: boolean) => void; children: ReactNode }) {
  return (
    <section className={'cv' + (folded ? ' is-folded' : '')} aria-label="Class video">
      <div className="cv-head">
        <button type="button" className="cv-fold" aria-expanded={!folded} onClick={() => onFold(!folded)}>
          <b>Class video</b>
          <Chevron open={!folded} />
          <span className="cv-line">{folded ? now : line}</span>
        </button>
        {controls ?? (folded && tools)}
      </div>
      <div className="cv-body" hidden={folded}>{children}</div>
    </section>
  );
}

// The pictures are drawn once, in an element of their own (useVideoHost), and whichever pane is showing
// holds that element. Moving it in one step doesn't stop a video, so nothing blinks when the pane changes.
export function useVideoHost(own: boolean) {
  const host = useRef<{ el: HTMLElement; own: boolean } | null>(null);
  // Another window's page needs an element of its own.
  if (!host.current || host.current.own !== own) {
    const el = document.createElement('div');
    el.className = 'cv-host';
    host.current = { el, own };
  }
  return host.current.el;
}
export function VideoSlot({ host }: { host: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    ref.current?.append(host);
    host.querySelectorAll('video').forEach((v) => void (v.paused && v.play().catch(() => {})));
  }, [host]);
  return <div className="cv-slot" ref={ref} />;
}

/** The same fold on the learner's strip, which already stands over the task and the board. */
export function FoldPictures({ folded, onFold }: { folded: boolean; onFold: (v: boolean) => void }) {
  const label = folded ? 'Show the pictures' : 'Hide the pictures';
  return (
    <button type="button" className="cv-pictures" aria-expanded={!folded} aria-label={label} data-tip={label} onClick={() => onFold(!folded)}>
      <Chevron open={!folded} size={14} />
    </button>
  );
}
