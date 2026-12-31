import { memo, useDeferredValue, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { SurveyArt, SurveyForm, SurveyLook } from '../../functions/surveys/model.js';
import { ARTS, LOOKS, questionsOf } from '../../functions/surveys/model.js';
import { Answering } from './Answering';
import { surveyColour } from './colour';
import { lookOf, useLook } from './look';
import type { About } from './store';

// Choosing how a survey looks: its own first page, small, in each of the four looks. One press changes it.

export type PreviewAbout = Omit<About, 'round' | 'young'>;
const NAMES: Record<SurveyLook, string> = { professional: 'Professional', paper: 'Cut paper', bold: 'Bold colour', letter: 'Letter' };
/** A survey with nothing in it yet is shown as it will be with a question. */
const ONE: SurveyForm['sections'] = [{ id: 's', title: '', text: '', questions: [{ id: 'q', type: 'yesno', prompt: 'Yes?' }] }];
const WIDE = 390, HIGH = 640, nothing = async () => '', never = async () => ({ saved: true as const, result: null });

/** The first page as people get it on a phone, drawn small. It is a picture here: nothing in it can be pressed or read out. */
const Small = memo(function Small({ look, survey, about }: { look: SurveyLook; survey: SurveyForm; about: PreviewAbout }) {
  const box = useRef<HTMLSpanElement>(null), [w, setW] = useState(0);
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(box.current!); return () => o.disconnect(); }, []);
  return <span ref={box} className="svs-small" style={{ aspectRatio: `${WIDE} / ${HIGH}` }} aria-hidden="true" {...{ inert: '' }}>{w > 0 && <span style={{ width: WIDE, height: HIGH, transform: `scale(${w / WIDE})` }}><Answering survey={{ ...survey, look, ...(questionsOf(survey).length ? {} : { sections: ONE }) }} about={about} load={nothing} onSend={never} /></span>}</span>;
});

/** The arrow keys go through a list of choices and choose, as they do for radio buttons. */
const arrows = <T,>(e: KeyboardEvent<HTMLElement>, all: readonly T[], now: T, set: (t: T) => void) => {
  const way = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
  if (!way) return;
  e.preventDefault();
  const i = (all.indexOf(now) + way + all.length) % all.length;
  set(all[i]); e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus();
};

export function LookPicker({ survey, about, set, setArt }: { survey: SurveyForm; about: PreviewAbout; set: (l: SurveyLook) => void; setArt: (a: SurveyArt) => void }) {
  // The pictures of the look before stay until the new look's are here, so the pane doesn't close up and open again.
  // The small pages follow the words a moment later, so typing stays quick.
  const later = useDeferredValue(survey), now = lookOf(survey), art = survey.art ?? 'hills', worn = useLook(now), { Pic, names } = worn?.parts ?? {}, tone = surveyColour(survey.colour, survey.look);
  return <>
    <div className="el-field"><span className="el-label" id="svs-look">Look</span>
      <div className="svs-looks" role="radiogroup" aria-labelledby="svs-look" onKeyDown={(e) => arrows(e, LOOKS, now, set)}>
        {LOOKS.map((l) => <div key={l} className="svs-look"><Small look={l} survey={later} about={about} /><button type="button" role="radio" aria-checked={now === l} tabIndex={now === l ? 0 : -1} onClick={() => set(l)}>{NAMES[l]}</button></div>)}
      </div>
    </div>
    {Pic && names && <div className="el-field"><span className="el-label" id="svs-art">Picture</span>
      <div className="svs-arts" data-sv-look={worn!.k} role="radiogroup" aria-labelledby="svs-art" onKeyDown={(e) => arrows(e, ARTS, art, setArt)}>
        {ARTS.map((a) => <button key={a} type="button" role="radio" aria-checked={art === a} aria-label={names[a]} data-tip={names[a]} tabIndex={art === a ? 0 : -1} onClick={() => setArt(a)}><Pic motif={a} tone={tone} /></button>)}
      </div>
    </div>}
  </>;
}
