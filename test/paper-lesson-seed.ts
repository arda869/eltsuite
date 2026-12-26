import { doc, setDoc } from './mock/firestore';
import { communicativeFixture } from './communicative-fixtures';

// A lesson to print: two recordings and a video (one recording is used twice), a minigame, a board game moved to a worksheet, a task in versions
// (Learner A, Learner B), strips to cut out and a game whose words only the teacher has.
export async function seedPaperLesson(classId: string) {
  const db = {} as never;
  const p = (text: string) => ({ type: 'paragraph', content: text ? [{ type: 'text', text }] : [] });
  const media = (id: string, title: string, kind = 'audio', scriptMode = 'button') => ({ type: 'media', attrs: { media: id, title, kind, scriptMode } });
  // One second of a quiet tone, so the players have something to play.
  const rate = 8000, pcm = new Uint8Array(44 + rate * 4), view = new DataView(pcm.buffer);
  [...'RIFF'].forEach((c, i) => (pcm[i] = c.charCodeAt(0))); view.setUint32(4, 36 + rate * 4, true); [...'WAVEfmt '].forEach((c, i) => (pcm[8 + i] = c.charCodeAt(0)));
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, rate, true); view.setUint32(28, rate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  [...'data'].forEach((c, i) => (pcm[36 + i] = c.charCodeAt(0))); view.setUint32(40, rate * 4, true);
  for (let i = 0; i < rate * 4; i++) pcm[44 + i] = 128 + Math.round(20 * Math.sin(i / 6));
  let bin = ''; pcm.forEach((b) => (bin += String.fromCharCode(b)));
  const url = 'data:audio/wav;base64,' + btoa(bin);
  for (const [id, title, video, script] of [['mPlans', 'Weekend plans', false, 'What did you do last weekend?'], ['mAirport', 'At the airport', false, 'Have you ever missed a flight?'], ['mStreets', 'Street interviews', true, 'What’s the best place you’ve been to?']] as const) {
    await setDoc(doc(db, 'classes', classId, 'media', id), { kind: 'link', url, title, size: 0, public: true, video, duration: 4 });
    await setDoc(doc(db, 'classes', classId, 'mediaScripts', id), { script: [{ t: 0, e: 4, text: script }] });
  }
  const itemId = 'paperlesson';
  await setDoc(doc(db, 'classes', classId, 'items', itemId), { type: 'lesson', title: 'Present perfect', order: 500, hidden: false, locked: false, mode: 'f2f', createdAt: Date.now() });
  const board = communicativeFixture('board'), first = board.content!;
  const say = ['What did you do last weekend?', 'Have you ever missed a flight?', 'Talk about a place you visited as a child.', 'Who do you phone most often?', 'Describe your best holiday.', 'What were you doing at nine last night?', 'What have you never done but would like to do?', 'What have you done today?', 'Talk about something you’ve just bought.', 'How long have you known your best friend?'];
  board.attrs!.settings = { ...board.attrs!.settings, boardStyle: 'snake' };
  board.content = Array.from({ length: 20 }, (_, i) => { const it = structuredClone(first[i % first.length]); it.attrs = { ...it.attrs, activityItemId: 'sq' + i, special: i === 0 ? 'start' : i === 19 ? 'finish' : i === 6 ? 'miss' : i === 13 ? 'back' : null, move: 2, title: say[i % say.length] }; it.content = [p('')]; return it; });
  const strips = communicativeFixture('strips'), strip = strips.content![0];
  strips.content = ['Marta packed her bag the night before.', 'She woke up late and ran to the station.', 'The train had already left.', 'She phoned her sister, who laughed.', 'They drove through the night together.', 'In the end, they arrived before the train.'].map((text, i) => ({ ...structuredClone(strip), attrs: { ...strip.attrs, activityItemId: 'st' + i, title: '' }, content: [p(text)] }));
  const task = (id: string, order: number, title: string, instructions: string, content: unknown[], extra = {}) =>
    setDoc(doc(db, 'classes', classId, 'items', itemId, 'tasks', id), { order, title, instructions, kind: 'task', hidden: false, locked: false, content: { type: 'doc', content }, ...extra });
  await task('pl1', 1, 'What did they do?', 'Listen to two friends. What did each one do last weekend?', [media('mPlans', 'Weekend plans'), p('Marta went to the coast. Ben stayed at home.')]);
  await task('pl2', 2, 'Weekend talk', 'Play in groups of three or four. Roll the die, move your counter and talk about the topic on your square for one minute.', [board], { print: { place: 'sheet' } });
  await task('pl3', 3, 'Journey plans', 'Ask your partner for the missing details. Don’t look at your partner’s half.', ['The train leaves at ______ from platform 4.', 'It arrives in Porto at 10.55.', 'The hotel is in ______ Street.', 'Breakfast is from 7.00 to 9.30.'].map(p), { family: 'pl3', variant: 'A', variants: ['pl3b'] });
  await task('pl3b', 3.5, 'Journey plans', 'Ask your partner for the missing details. Don’t look at your partner’s half.', ['The train leaves at 7.20 from platform ______.', 'It arrives in Porto at ______.', 'The hotel is in Garden Street.', 'Breakfast is from ______ to 9.30.'].map(p), { family: 'pl3', variant: 'B' });
  await task('pl4', 4, 'The late train', 'Put the story in order with your group. Then tell it in your own words.', [strips]);
  await task('pl5', 5, 'At the airport', 'Listen and watch. Which people have missed a flight?', [media('mAirport', 'At the airport', 'audio', 'after'), media('mStreets', 'Street interviews', 'video'), p('Write the names: ______'), { type: 'miniGame', attrs: { id: 'mgTravel', mini: { game: 'odd', title: 'Which one goes?', items: [{ w: 'plane, train, *spoon, bus', c: '' }, { w: 'ticket, *cloud, passport, visa', c: '' }, { w: 'fly, land, *sing, board', c: '' }], settings: { time: 0, lives: 3, shuffle: false, sound: false, rush: false } } } }]);
  await task('pl6', 6, 'Explain it', 'Explain each word to your teammate. Don’t say the word.', [communicativeFixture('backToBoard'), media('mPlans', 'Weekend plans')]);
  await setDoc(doc(db, 'classes', classId, 'items', itemId, 'tasks', 'pl6', 'private', 'notes'), { text: 'Give each team two minutes.', doc: null });
  return itemId;
}
