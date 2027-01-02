// Plain text pasted from an email becomes paragraphs and lists; poems, dialogues and word lists keep their lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tidyMail } from '../src/editor/mailText.ts';

test('lines broken in the middle of a sentence are joined, and the paragraphs stay apart', () => {
  assert.deepEqual(tidyMail(`The old railway closed in 1964 and for many years nobody walked
there. Then a group of neighbours began to plant flowers beside the
track, and the council gave them a small amount of money.

Today the garden is open every day.`), [
    { text: 'The old railway closed in 1964 and for many years nobody walked there. Then a group of neighbours began to plant flowers beside the track, and the council gave them a small amount of money.' },
    { text: 'Today the garden is open every day.' },
  ]);
});
test('the marks of a quoted email go, and lines with stars make a list', () => {
  assert.deepEqual(tidyMail(`> Please bring these on Friday, because the museum is a long walk from
> the station and it may rain:
>
> * a warm coat
> * your lunch
> * a pencil`), [
    { text: 'Please bring these on Friday, because the museum is a long walk from the station and it may rain:' },
    { list: ['a warm coat', 'your lunch', 'a pencil'] },
  ]);
});
test('a poem, a dialogue, questions and a list of words are left alone', () => {
  for (const t of [
    'I wandered lonely as a cloud\nThat floats on high o’er vales and hills,\nWhen all at once I saw a crowd,\nA host, of golden daffodils;',
    'Out of the cradle endlessly rocking, and out of the mocking-bird’s\nOut of the Ninth-month midnight, over the sterile sands, and beyond\nDown from the shower’d halo, up from the mystic play of shadows',
    'Anna: Did you go to the market on Saturday morning with your sister\nBen: No, we stayed at home all day because it was raining so much\nAnna: Oh, what a pity',
    'Did you go to the market on Saturday morning with your sister?\nNo.\nWhy not?\nIt was raining.',
    '1. What did the neighbours plant beside the track in the spring\n2. Who gave them the money they needed',
    'garden\nrailway\nneighbour', 'One line only', '',
  ]) assert.equal(tidyMail(t), null, t);
});
test('a short line in the email keeps its end', () => {
  const got = tidyMail('Dear all,\nWe are going to visit the railway garden on Friday afternoon with\nthe whole class.\nBest wishes,\nRuth');
  assert.deepEqual(got.map((x) => x.text), ['Dear all,', 'We are going to visit the railway garden on Friday afternoon with the whole class.', 'Best wishes,', 'Ruth']);
});
