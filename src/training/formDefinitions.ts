import { tr } from '../lib/terms';
import { DEVELOPMENT_FORMS, OBSERVE_CRITERIA, type TTField, type TTFormDef, type TTKind } from './developmentForms';
export { DEVELOPMENT_FORMS, type TTField, type TTFormDef, type TTKind };
export const TT_KINDS: { k: TTKind; label: string; about: string }[] = [
  { k: 'analysis', label: 'Language analysis', about: tr('Meaning, form and pronunciation, concept-checking questions, and possible problems with solutions') },
  { k: 'plan', label: 'Lesson plan', about: 'Aims, assumptions and the stages with aims, procedure, interaction and timing' },
  { k: 'observe', label: 'Observation form', about: tr('Strengths and action points against criteria for planning, language, teaching and learners') },
  { k:'rehearsal',label:'Microteaching rehearsal',about:'Plan a short teaching technique, rehearse it, collect evidence and try again' },
  { k:'exam',label:'Exam practice debrief',about:'Look at the demands of a task, timing and evidence, and choose what to practise next' },
  { k:'reflection',label:'Reflective inquiry',about:'Use evidence from your classroom to plan a change, then check if it worked' },
  { k: 'loop', label: 'Loop input: step back', about: 'After you model a technique, trainees open this to see what you did and why' },
];

export const CRITERIA = OBSERVE_CRITERIA.map((g) => ({ ...g, items: g.items.map((c) => ({ ...c, t: tr(c.t) })) }));
export const RATINGS = ['Not yet', 'Achieved', 'Strong'];
/** In an observation, what the lesson gave no chance to see. Kept last: a rating is saved as its place here. */
export const OBSERVED = [...RATINGS, 'Not seen'];
