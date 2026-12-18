// Tracker 3.06: which of a teacher's classes a Resource Hub activity fits.
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/resourceHub/classFit.ts';", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, write: false, format: 'esm', platform: 'node' });
const { classFit, fitLine, classNames, cleanSuits, suitsSummary, sizeOf, classFacts } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));

const cls = (id, name, level, extra = {}) => ({ id, name, level, learnerCount: 12, learningProfile: { courseType: 'General English', ageGroup: 'Adults' }, ...extra });
const tuesday = cls('t', 'B1 Tuesday', 'B1');
const teens = cls('a', 'A2 Teens', 'A2', { learnerCount: 18, learningProfile: { courseType: 'General English', ageGroup: 'Teenagers' } });
const marta = cls('m', 'Marta', 'B2', { learnerCount: 1, learningProfile: { courseType: 'Business English', ageGroup: 'Adults' } });

test('the level fits when the class level is in the activity range, a step off is near, further is no', () => {
  assert.equal(classFit({ level: 'A2–B1' }, tuesday).fit, 'yes');
  assert.equal(classFit({ level: 'B1' }, tuesday).fit, 'yes');
  const low = classFit({ level: 'A2' }, tuesday);
  assert.deepEqual([low.fit, low.reason, low.adaptLevel], ['near', 'Level a little low', 'B1']);
  const high = classFit({ level: 'B2' }, tuesday);
  assert.deepEqual([high.fit, high.reason, high.adaptLevel], ['near', 'Level a little high', 'B1']);
  assert.equal(classFit({ level: 'C1' }, tuesday).reason, 'Level too high');
  assert.equal(classFit({ level: 'A1' }, tuesday).reason, 'Level too low');
  // A class without a level (or “Mixed”) isn't held back by the level.
  assert.equal(classFit({ level: 'C1' }, cls('x', 'Mixed group', 'Mixed')).fit, 'yes');
});

test('without suits an editor has not checked yet: only the level is matched, and it says so', () => {
  const fit = classFit({ level: 'B1' }, marta);
  assert.equal(fit.unchecked, true);
  assert.equal(classFit({ level: 'B1–B2' }, marta).fit, 'yes');
  assert.equal(classFit({ level: 'B1', suits: {} }, tuesday).unchecked, false);
});

test('learners, class size and course are matched where an editor checked them', () => {
  const mingle = { level: 'A2–B2', suits: { learners: ['adults', 'teens'], sizes: ['small', 'large'] } };
  assert.equal(classFit(mingle, tuesday).fit, 'yes');
  assert.equal(classFit(mingle, teens).fit, 'yes');
  assert.deepEqual([classFit(mingle, marta).fit, classFit(mingle, marta).reason], ['no', 'Not for one-to-one']);
  const young = cls('y', 'Year 3', 'A2', { learningProfile: { courseType: 'General English', ageGroup: 'Young learners' } });
  assert.equal(classFit(mingle, young).reason, 'Not for young learners');
  // Mixed ages don't rule anything out.
  assert.equal(classFit(mingle, cls('z', 'Evening', 'B1', { learningProfile: { courseType: 'General English', ageGroup: 'Mixed ages' } })).fit, 'yes');
  const exam = { level: 'B1', suits: { courses: ['exam'] } };
  assert.equal(classFit(exam, tuesday).reason, 'Not for general English');
  assert.equal(classFit({ level: 'B1', suits: { sizes: ['large'] } }, cls('s', 'Small', 'B1', { learnerCount: 4 })).reason, 'Needs 7 or more learners');
  assert.equal(classFit({ level: 'B1', suits: { sizes: ['one'] } }, tuesday).reason, 'For one-to-one');
  // Nobody has joined yet: the size can't rule it out.
  assert.equal(classFit({ level: 'B1', suits: { sizes: ['one'] } }, cls('n', 'New', 'B1', { learnerCount: 0 })).fit, 'yes');
  // A level a step off with something else wrong is not near: Adapt can't fix the class size.
  assert.equal(classFit({ level: 'A2', suits: { sizes: ['one'] } }, tuesday).fit, 'no');
  assert.equal(classFit({ level: 'B1' }, cls('tr', 'Trainees', 'B1', { kind: 'training' })).fit, 'no');
});

test('the card line names the picked class first, then the others that fit, or says why not', () => {
  const classes = [tuesday, teens, marta];
  const both = { level: 'A2–B1', suits: { learners: ['adults', 'teens'], sizes: ['small', 'large'] } };
  assert.equal(fitLine(both, classes, 't').text, 'Fits B1 Tuesday and A2 Teens');
  assert.equal(fitLine(both, classes, 'a').text, 'Fits A2 Teens and B1 Tuesday');
  const line = fitLine(both, classes, 'm');
  assert.equal(line.tone, 'no');
  assert.equal(line.text, 'Marta: not for one-to-one · Fits B1 Tuesday and A2 Teens');
  assert.equal(fitLine({ level: 'B2', suits: {} }, classes, 't').text, 'B1 Tuesday: level a little high · Fits Marta');
  assert.equal(fitLine({ level: 'B2', suits: {} }, classes, 't').tone, 'near');
  // The class comes first, so every reason reads the same way: “B1 Tuesday: for one-to-one”, never “For one-to-one for B1 Tuesday”.
  assert.equal(fitLine({ level: 'B1', suits: { sizes: ['one'] } }, [tuesday], 't').text, 'B1 Tuesday: for one-to-one');
  assert.equal(fitLine({ level: 'B1' }, classes, 't').unchecked, true);
  assert.equal(fitLine({ level: 'B1' }, [], 't'), null);
  assert.equal(fitLine({ level: 'B1' }, [cls('tr', 'Trainees', 'B1', { kind: 'training' })], 'tr'), null);
});

test('names, sizes and the facts line read naturally', () => {
  assert.equal(classNames(['A']), 'A');
  assert.equal(classNames(['A', 'B']), 'A and B');
  assert.equal(classNames(['A', 'B', 'C']), 'A, B and C');
  assert.equal(classNames(['A', 'B', 'C', 'D', 'E']), 'A, B and 3 more');
  assert.deepEqual([sizeOf(0), sizeOf(1), sizeOf(6), sizeOf(7)], [null, 'one', 'small', 'large']);
  assert.equal(classFacts(tuesday), 'B1 · 12 learners · Adults · General English');
});

test('stored suits are cleaned: only known values, in order; older records without suits stay unchecked', () => {
  assert.deepEqual(cleanSuits({ learners: ['teens', 'adults', 'robots'], sizes: [], courses: 'exam' }), { learners: ['adults', 'teens'] });
  assert.equal(cleanSuits(undefined), undefined);
  assert.equal(cleanSuits(null), undefined);
  assert.equal(suitsSummary({ learners: ['adults', 'teens'], sizes: ['small', 'large'] }), 'Adults and teenagers · Small groups (2–6) and classes of 7 or more · Any course');
  assert.equal(suitsSummary(undefined), '');
});
