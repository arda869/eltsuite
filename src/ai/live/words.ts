import type { LiveStage } from './run';

/** What the live card says for a task job, the same in a class lesson and in a lesson in My Files. */
export function taskWork(mode: 'answers' | 'differentiate' | 'next' | 'edit', step: 'ideas' | 'generate' = 'generate') {
  const checked: LiveStage[] = ['read', 'write', 'check'], plain: LiveStage[] = ['read', 'write'];
  if (step === 'ideas') return { title: 'Thinking of two options…', doneTitle: 'Your options are ready', expected: plain, words: { write: 'Writing two options' }, draftWord: 'Options so far', waiting: 'Your options appear here as they’re written.' };
  if (mode === 'answers') return { title: 'Filling in the answers…', doneTitle: 'The answers are ready', expected: plain, words: { write: 'Solving each question' }, draftWord: 'Answers so far', waiting: 'The answers appear here as they’re found.' };
  if (mode === 'edit') return { title: 'Making your changes…', doneTitle: 'Your changes are ready', expected: plain, words: { read: 'Reading your task', write: 'Rewriting the task' }, draftWord: 'Your task, being changed', waiting: undefined };
  return { title: mode === 'differentiate' ? 'Making the new version…' : 'Making your task…', doneTitle: 'Your draft is ready', expected: checked, words: { write: 'Writing the task', check: 'Reading it through and solving the key' }, draftWord: 'First draft', waiting: undefined };
}
