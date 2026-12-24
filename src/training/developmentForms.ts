// The forms with lines of their own, in order. Nothing else is imported here, so the plain form of a task
// (src/lib/plain) can read and write them.
export type TTKind = 'analysis' | 'plan' | 'observe' | 'loop' | 'rehearsal' | 'exam' | 'reflection' | 'custom';
// An organisation's own form: its fields, in order. A copy goes into each form placed in a lesson,
// so it stays as it was even if the admins change the form later.
export type TTField = { id: string; label: string; kind: 'short' | 'long' | 'rating' | 'check'; hint?: string };
export type TTFormDef = { id: string; name: string; about?: string; fields: TTField[] };

export const DEVELOPMENT_FORMS: Partial<Record<TTKind, TTFormDef>> = {
 rehearsal:{id:'rehearsal',name:'Microteaching rehearsal',fields:[
  {id:'focus',label:'Teaching move and intended learner outcome',kind:'long'},
  {id:'script',label:'Your instructions, model and checking questions',kind:'long'},
  {id:'criteria',label:'What will your observer look for?',kind:'long'},
  {id:'evidence',label:'What actually happened? Record words or actions',kind:'long'},
  {id:'feedback',label:'Peer feedback: evidence and its effect',kind:'long'},
  {id:'retry',label:'What will you change in the second rehearsal?',kind:'long'}]},
 exam:{id:'exam',name:'Exam practice debrief',fields:[
  {id:'demand',label:'What did the task require?',kind:'long'},
  {id:'timing',label:'Time planned, time used and pacing decision',kind:'short'},
  {id:'evidence',label:'Evidence supporting your answer',kind:'long'},
  {id:'review',label:'Compare with the key or criteria: what explains the difference?',kind:'long'},
  {id:'strategy',label:'Separate a knowledge gap from an exam-technique issue',kind:'long'},
  {id:'next',label:'Your next focused practice task',kind:'long'}]},
 reflection:{id:'reflection',name:'Reflective inquiry',fields:[
  {id:'question',label:'A focused question about your practice',kind:'long'},
  {id:'evidence',label:'Observed evidence, including a counter-example if available',kind:'long'},
  {id:'interpretation',label:'Possible explanations and what remains uncertain',kind:'long'},
  {id:'change',label:'One feasible change and your rationale',kind:'long'},
  {id:'check',label:'How and when will you check its effect?',kind:'long'},
  {id:'followup',label:'Follow-up evidence and next decision',kind:'long'}]},
};
