// What the AI makes in a class: a lesson, or self-practice (stored as practice, and as homework when a
// saved plan says so). New exams can't be made: a plan, a job or an older app that asks for one gets
// self-practice, which keeps its tasks.
export const creationTypeOf = value => value === 'exam' ? 'practice' : ['homework', 'practice'].includes(value) ? value : 'lesson';
