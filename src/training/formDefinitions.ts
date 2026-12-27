import { tr } from '../lib/terms';
import { DEVELOPMENT_FORMS, OBSERVE_CRITERIA, type TTField, type TTFormDef, type TTKind } from './developmentForms';
export { DEVELOPMENT_FORMS, type TTField, type TTFormDef, type TTKind };
export const TT_KINDS: { k: TTKind; label: string; about: string }[] = [
  { k: 'analysis', label: 'Language analysis', about: tr('Meaning, form and pronunciation, concept-checking questions, and problems learners may have with solutions') },
  { k: 'plan', label: 'Lesson plan', about: 'Aims, assumptions and the stages with aims, procedure, interaction and timing' },
  { k: 'observe', label: 'Observation form', about: tr('Strengths and action points against criteria for planning, language, teaching and learners') },
  { k:'rehearsal',label:'Microteaching rehearsal',about:'Plan a short teaching move, rehearse it, collect evidence and try again' },
  { k:'exam',label:'Exam practice debrief',about:'Analyse task demands, timing, evidence and the next practice target' },
  { k:'reflection',label:'Reflective inquiry',about:'Connect classroom evidence to a specific change and a follow-up check' },
  { k: 'loop', label: 'Loop input: step back', about: 'After you model a technique, trainees open this to see what you did and why' },
];

export const CRITERIA = OBSERVE_CRITERIA.map((g) => ({ ...g, items: g.items.map((c) => ({ ...c, t: tr(c.t) })) }));
export const RATINGS = ['Not yet', 'Achieved', 'Strong'];
/** In an observation, what the lesson gave no chance to see. Kept last: a rating is saved as its place here. */
export const OBSERVED = [...RATINGS, 'Not seen'];
