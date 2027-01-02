import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import nspell from 'nspell';import {fixPlace} from '../src/spelling/fixPlaces.ts';import {resolveSpelling,words} from '../src/spelling/model.ts';
test('scope precedence and disabled spellcheck prevent autocorrection',()=>{assert.deepEqual(resolveSpelling({variant:'en-US'},{variant:'en-GB',enabled:false},{autocorrect:true}),{variant:'en-GB',enabled:false,autocorrect:false});assert.equal(resolveSpelling({enabled:false},{enabled:true}).enabled,true);});
test('bundled English dictionaries use the selected dialect',()=>{const load=k=>nspell({aff:readFileSync('public/spelling/'+k+'.aff','utf8'),dic:readFileSync('public/spelling/'+k+'.dic','utf8')});const us=load('en-US'),gb=load('en-GB');assert.equal(us.correct('color'),true);assert.equal(us.correct('colour'),false);assert.equal(gb.correct('colour'),true);assert.equal(us.correct('recieve'),false);assert.ok(us.suggest('recieve').includes('receive'));for(const key of ['en-AU','en-CA'])assert.equal(load(key).correct('colour'),true);});
test('a word that runs into a gap or a picture is not checked, and the words round it are',()=>{assert.deepEqual(words('I cook\uFFFC every d\uFFFCy, sample\nsentence').map(w=>w.word),['I','every','sample','sentence']);});
// Nothing a learner writes for a teacher is ever changed, and where nothing is changed nothing is suggested either.
const box=(near,more={})=>({isContentEditable:false,closest:sel=>sel.split(',').some(x=>near.includes(x.trim()))?{dataset:{}}:null,getAttribute:k=>more[k]??null,...more});
test('a learner’s answer, document or note is never changed; a teacher trying a task has the same',()=>{globalThis.HTMLInputElement??=class{};globalThis.HTMLTextAreaElement??=class{};
 for(const near of [['.task-body'],['.gap-input'],['.rich-answer-doc'],[]])assert.equal(fixPlace(box(near),false),'off',near.join());
 assert.equal(fixPlace(box(['.task-body']),true),'off');
});

test('a name is one word in every alphabet, so a word we leave alone is left alone', async () => {
  const { words } = await import('../src/spelling/model.ts'), { isKept, keepWord, clearWords } = await import('../src/spelling/keptWords.ts');
  const all = (t) => words(t).map((w) => w.word);
  assert.deepEqual(all('From Kadıköy to Łódź, by Çalıkuşu.'), ['From', 'Kadıköy', 'to', 'Łódź', 'by', 'Çalıkuşu']);
  assert.deepEqual(all('We don’t, she’s'), ['We', 'don’t', 'she’s']);
  const decomposed = 'Łódź'.normalize('NFD'), [w] = words(`In ${decomposed} now`).slice(1); assert.equal(w.word, decomposed); assert.deepEqual([w.start, w.end], [3, 3 + decomposed.length]);
  // Another alphabet, and a transcription, are never English spelling.
  assert.deepEqual(all('In Ελλάδα and Москва, say /ˈwɔːtə/ now'), ['In', 'and', 'say', 'now']);
  for (const k of ['Kadıköy', 'Çalıkuşu', 'Łódź', 'Ελλάδα', 'İzmir']) { assert.equal(isKept(k), false); keepWord(k); assert.equal(isKept(k), true); assert.equal(isKept(k.normalize('NFD')), true, k); }
  assert.equal(isKept('KADIKÖY'), true); clearWords(); assert.equal(isKept('Kadıköy'), false);
});
