// Whether the sounds of a syllable match, apart from the tone. Made-up answers only: how often it is right with a real voice
// has to be tried by the owner (trialSums).
import test from 'node:test';
import assert from 'node:assert/strict';
import { compareHeard, heardChars } from '../../functions/cantonese/heard.js';
import { readingsOf } from '../../functions/cantonese/readings.js';
import { LIMITS, partsApart, settle, soundOf, soundWords, trialOf, trialSums, withSounds } from '../../functions/cantonese/sounds.js';

const list = (text, jyutping, said, prob) => compareHeard({ text, jyutping }, heardChars([...said].map((c, i) => ({ text: c, start: i, end: i + 1, ...(prob ? { logprob: Math.log(prob) } : {}) })), readingsOf));
const other = (as, prob) => ({ syllable: 'sik6', state: 'other', as, ...(prob ? { prob } : {}) }), own = { syllable: 'sik6', state: 'clear' };

test('which part differs: the start, the vowel, the end or more than one, and never the tone', () => {
  for (const [want, heard, part, missing] of [['sik6', 'si6', 'end', true], ['sik6', 'sit6', 'end'], ['bui1', 'pui1', 'start'], ['faan6', 'faa6', 'end', true], ['hou2', 'hau2', 'vowel'], ['saam1', 'sam1', 'vowel'], ['sik6', 'sek6', 'vowel'], ['baa1', 'aa1', 'start', true], ['soeng2', 'seng2', 'vowel'], ['gaai1', 'gai1', 'vowel'], ['sik6', 'faan6', 'all'], ['caa4', 'zaa4', 'start'], ['oi3', 'goi3', 'start'], ['si6', 'sik6', 'end'], ['m4', 'maa4', 'all']])
    assert.deepEqual(partsApart(want, heard), { part, ...(missing ? { missing } : {}) }, `${want} ${heard}`);
  for (const [want, heard] of [['nei5', 'lei5'], ['ngo5', 'o5'], ['gwok3', 'gok3'], ['nei5', 'nei2'], ['ng5', 'm4'], ['sik6', 'sik1']]) assert.equal(partsApart(want, heard), null, `${want} ${heard}`);
  assert.equal(partsApart('xx', 'si6'), null);
  // A start that is only said another way isn't the part that differs.
  assert.deepEqual(partsApart('ngaan5', 'aam5'), { part: 'end' }); assert.deepEqual(partsApart('nei5', 'laa5'), { part: 'vowel' });
});
test('wrong only when two agree, or one is clearly sure and nothing speaks against it', () => {
  const wrong = { result: 'other', as: 'si6', part: 'end', missing: true };
  assert.deepEqual(soundOf('sik6', [other('si6'), other('sit6')]), { ...wrong, sure: true }, 'two listeners, the same part');
  assert.deepEqual(soundOf('sik6', [other('si6')], 20), { ...wrong, sure: true }, 'a listener and a low mark');
  assert.deepEqual(soundOf('sik6', [other('si6', 0.95)]), wrong, 'one alone, sure of it');
  for (const [why, heard, mark] of [['one alone, not sure', [other('si6', 0.5)]], ['one alone, with no word on how sure', [other('si6')]], ['two that hear different parts', [other('si6', 0.95), other('fik6', 0.95)]], ['the other listener heard the phrase', [other('si6', 0.95), own]], ['Microsoft is content', [other('si6'), other('si6')], 85], ['Microsoft in the middle', [other('si6', 0.5)], 60]]) {
    const s = soundOf('sik6', heard, mark); assert.equal(s.result, 'unsure', why); assert.equal(s.maybe.as, 'si6', why);
  }
  assert.deepEqual(soundOf('sik6', [own]), { result: 'match' }, 'the right word alone is weak proof'); assert.deepEqual(soundOf('sik6', [own], 90), { result: 'match', sure: true });
  assert.deepEqual(soundOf('sik6', [own], LIMITS.low - 1), { result: 'unsure' }); assert.deepEqual(soundOf('sik6', [own, own], 60), { result: 'match' });
});
test('characters a listener writes down become sounds, with the reading nearest to the phrase', () => {
  const only = (said, prob) => withSounds([list('我想食飯', 'ngo5 soeng2 sik6 faan6', said, prob)], null).map(h => h.sound?.result ?? h.state);
  assert.deepEqual(only('我想食飯'), ['match', 'match', 'match', 'match']);
  assert.deepEqual(only('我想是飯', 0.9), ['match', 'match', 'other', 'match']); assert.deepEqual(only('我想是飯', 0.4), ['match', 'match', 'unsure', 'match']);
  assert.deepEqual(only('我想飯'), ['match', 'match', 'missing', 'match']);
  assert.deepEqual(withSounds([list('你好', 'nei5 hou2', '李好')], null)[0].sound, { result: 'match', also: true }, 'nei5 said as lei5 is right');
  const two = withSounds([list('我想食飯', 'ngo5 soeng2 sik6 faan6', '我想飯'), list('我想食飯', 'ngo5 soeng2 sik6 faan6', '我想食飯')], null);
  assert.equal(two[2].state, 'clear'); assert.deepEqual(two[2].sound, { result: 'unsure' }, 'one heard nothing and the other did: it wasn’t missing');
  assert.ok(two.every(h => !('prob' in h)));
});
test('the recordings themselves only confirm a doubt, or take the certainty out of a match', () => {
  const doubt = { result: 'unsure', maybe: { as: 'si6', part: 'end', missing: true } };
  assert.deepEqual(settle(doubt, 'end'), { result: 'other', as: 'si6', part: 'end', missing: true, sure: true }); assert.equal(settle(doubt, 'vowel').result, 'unsure'); assert.equal(settle(doubt, '').result, 'unsure');
  assert.equal(settle({ result: 'match' }, 'end').result, 'unsure'); assert.equal(settle({ result: 'match', sure: true }, 'end').result, 'match'); assert.equal(settle({ result: 'match' }, undefined).result, 'match'); assert.equal(settle(undefined, 'end'), undefined);
});
test('in words for the sheet, never with a tone', () => {
  const said = (syllable, as) => soundWords({ syllable, as, ...partsApart(syllable, as) });
  assert.equal(said('sik6', 'si3'), 'final -k in sik6 wasn’t heard'); assert.equal(said('sik6', 'sit1'), 'final -k in sik6 sounded like -t (sit6)'); assert.equal(said('bui1', 'pui1'), 'b- in bui1 sounded like p- (pui1)');
  assert.equal(said('saam1', 'sam1'), 'the vowel in saam1 sounded like sam1'); assert.equal(said('oi3', 'goi3'), 'the start of oi3 sounded like goi3'); assert.equal(said('sik6', 'faan6'), 'sik6 sounded like faan6'); assert.equal(soundWords({ syllable: 'sik6' }), 'the sounds of sik6 weren’t clear');
});
test('a try on purpose is counted, and nothing more is claimed', () => {
  const heard = (...r) => r.map(x => (x === 'missing' ? { state: 'missing' } : { state: 'clear', sound: { result: x, part: 'end' } }));
  assert.deepEqual(trialSums([{ wrong: null, heard: heard('match', 'other', 'unsure') }, { wrong: 1, part: 'end', heard: heard('match', 'other') }, { wrong: 0, part: 'start', heard: heard('missing', 'match') }, { wrong: 0, heard: heard('match') }, { wrong: 0, heard: heard('unsure') }]),
    { well: { syllables: 5, calledWrong: 1, unsure: 1 }, wrong: { tries: 4, found: 2, rightPart: 1, missed: 1, unsure: 1 } });
  assert.deepEqual(trialOf({ wrong: 1, part: 'end' }, 'm4 goi1'), { wrong: 1, part: 'end' }); assert.deepEqual(trialOf({ wrong: 9, part: 'x' }, 'm4 goi1'), { wrong: null, part: null }); assert.equal(trialOf(true, 'm4'), null);
});
