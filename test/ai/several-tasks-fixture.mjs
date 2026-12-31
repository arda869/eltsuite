import { importElements, importLesson } from './import-types-fixture.mjs';

// A page with three numbered exercises; the first has three lettered steps.
const [task] = importLesson([importElements.radio]).tasks;
const part = (instructions, element) => ({ ...Object.fromEntries(['input', 'structures', 'blocks', 'definitions', 'visuals', 'questions'].filter(k => k in task).map(k => [k, k === 'input' ? '' : []])), instructions, inlineElements: [element] });
const one = (stageId, title, more) => ({ ...structuredClone(task), stageId, title, instructions: title + '.', ...more });
export const severalTasks = { ...importLesson([importElements.radio]), title: 'Page 24', tasks: [
  one('source1', 'The night market', { instructions: '', inlineElements: [], subTasks: [part('Look at the picture. What can you buy here?', importElements.shortAnswer), part('Read the text and choose the best title.', importElements.radio), part('Complete the sentences with the past simple.', importElements.gap)] }),
  one('source2', 'Choose the correct word', { inlineElements: [importElements.radio], subTasks: [] }),
  one('source3', 'Complete the sentences', { inlineElements: [importElements.gap], subTasks: [] }),
] };
