// One answer about how old a class's learners are, used by AI, songs, reports and the Resource Hub.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classProfile, profileOf } from '../functions/messaging/class-rules.js';
import { audienceStandards } from '../functions/ai/pedagogy.js';

const age = (ages, ageGroup) => classProfile({ ages, ...(ageGroup ? { learningProfile: { courseType: 'General English', ageGroup } } : {}) })?.ageGroup;

test('the class’s ages decide, even when an older profile says adults', () => {
  assert.equal(age('under13', 'Adults'), 'Young learners');
  assert.equal(age('teens', 'Adults'), 'Teenagers');
  assert.equal(age('under13'), 'Young learners');
  assert.equal(age('adults'), 'Adults');
});
test('the youngest answer wins, and an older class without ages keeps what it had', () => {
  assert.equal(age('adults', 'Young learners'), 'Young learners');
  assert.equal(age('adults', 'Mixed ages'), 'Mixed ages');
  assert.equal(age('teens', 'Mixed ages'), 'Teenagers');
  assert.equal(age(undefined, 'Teenagers'), 'Teenagers');
  assert.equal(classProfile({}), null);
  assert.equal(classProfile({ ages: 'under13', learningProfile: { goals: 'g', ageGroup: 'Adults' } }).goals, 'g');
});
test('AI is given the guidance for children in an under 13 class', () => {
  const cls = { get: (k) => ({ ages: 'under13', learningProfile: { ageGroup: 'Adults' } })[k] };
  assert.match(audienceStandards(profileOf(cls)), /YOUNG-LEARNER/);
});
