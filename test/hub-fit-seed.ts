// Mock-app data for SOW-005 (tracker 3.06, 3.07, 4.03): the teacher's classes with their profiles, and
// published Resource Hub activities with the kinds of class they suit and communicative activities inside.
// Every name here is made up for the tests.
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../src/lib/firebase';
import type { HubEditorSection, HubResourceEdition } from '../src/resourceHub/hubEditorData';

const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
const card = (id: string, title: string, extra: Record<string, unknown> = {}) => ({ type: 'pickCard', attrs: { activityItemId: id, title, ...extra }, content: [{ type: 'paragraph' }] });
const activity = (id: string, kind: string, instruction: string, items: ReturnType<typeof card>[], settings: Record<string, unknown> = {}) => ({ type: 'communicativeActivity', attrs: { id, kind, instruction, settings: { mode: 'class', noCorrectAnswer: true, ...settings } }, content: items });
const task = (id: string, title: string, instructions: string, ...content: unknown[]): HubEditorSection => ({ id, title, audience: 'learner', kind: 'task', instructions, content: { type: 'doc', content } as HubEditorSection['content'] });
const notes = (id: string, ...lines: string[]): HubEditorSection => ({ id, title: 'Teacher notes', audience: 'teacher', kind: 'notes', instructions: '', content: { type: 'doc', content: lines.map(para) } as HubEditorSection['content'] });

const day = (d: number) => Date.UTC(2026, 11, d, 9);
const base = { collectionId: 'otg' as const, energy: 2 as const, revision: 2, edition: 2, publishedBy: 'teacher1', resourceType: 'activity' as const, prep: 'No prep' as const, mode: 'Face-to-face and online' as const };

export const FIT_EDITIONS: HubResourceEdition[] = [
  { ...base, id: 'fit-weekend', number: '061', title: 'Weekend stories', summary: 'Find classmates who did each thing at the weekend, then ask one more question.', focus: 'Past simple questions', level: 'A2–B1', minutes: 20, interaction: 'Whole class, Mingle', publishedAt: day(14),
    suits: { learners: ['adults', 'teens'], sizes: ['small', 'large'] },
    sections: [
      task('fw1', 'Find someone who…', 'Stand up and ask. Write a name for each yes.', activity('hub-fsw', 'findSomeone', 'Ask your classmates about last weekend. Write a name for each yes answer.', [
        card('fw-a', 'went to the cinema', { question: 'Did you go to the cinema?', followUp: 'What did you see?' }),
        card('fw-b', 'cooked something new', { question: 'Did you cook something new?', followUp: 'What did you make?' }),
        card('fw-c', 'met an old friend', { question: 'Did you meet an old friend?', followUp: 'Where did you meet?' }),
        card('fw-d', 'slept in a tent', { question: 'Did you sleep in a tent?', followUp: 'Was it cold?' }),
        card('fw-e', 'played a sport', { question: 'Did you play a sport?', followUp: 'Who won?' }),
        card('fw-f', 'read a whole book', { question: 'Did you read a whole book?', followUp: 'Was it good?' }),
      ], { useful: 'Did you…? · Yes, I did. · No, I didn’t. · What did you…?', nameOnce: true, showFollowUp: true })),
      notes('fwn', 'Model one question and one follow-up before learners stand up.', 'Stop after eight minutes and ask three learners to report one thing.'),
    ] },
  { ...base, id: 'fit-habits', number: '062', title: 'Class habits survey', summary: 'Ask about everyday habits, then describe the results with most, some and nobody.', focus: 'Present simple and quantifiers', level: 'B1', minutes: 25, interaction: 'Pairs, Whole class', publishedAt: day(13),
    suits: { learners: ['adults'], sizes: ['small', 'large'], courses: ['general', 'business'] },
    sections: [
      task('hs1', 'Ask and record', 'Ask five people. Tick their answers.', activity('hub-survey', 'survey', 'Ask five classmates. Record their answers, then describe the results.', [
        card('hs-a', 'How do you get to work or class?', { options: ['Walk', 'Bus', 'Car', 'Bike'] }),
        card('hs-b', 'What time do you usually get up?', { options: ['Before 7', '7 to 8', 'After 8'] }),
        card('hs-c', 'How often do you cook dinner?', { options: ['Every day', 'Sometimes', 'Never'] }),
      ], { useful: 'Most of us… · Some people… · Nobody…' })),
      task('hs2', 'Write the results', 'Write three sentences about the class.', para('Most of us…'), para('Some people…'), para('Nobody…')),
    ] },
  { ...base, id: 'fit-hotel', number: '063', title: 'At the hotel desk', summary: 'A guest and a receptionist solve a problem with role cards.', focus: 'Polite requests and complaints', level: 'B1–B2', minutes: 20, interaction: 'Pairs', publishedAt: day(12),
    suits: { learners: ['adults', 'teens'], sizes: ['one', 'small', 'large'], courses: ['general', 'business', 'specific'] },
    sections: [
      task('ht1', 'Role play', 'Read your card. Keep it hidden from your partner.', activity('hub-cue', 'cue', 'Read your card. Keep your information hidden and talk to your partner.', [
        card('ht-a', 'You are a hotel guest', { cardType: 'character' }),
        card('ht-b', 'You are the receptionist', { cardType: 'character' }),
        card('ht-c', 'Get a quieter room', { cardType: 'secret' }),
        card('ht-d', 'The room is too noisy', { cardType: 'problem' }),
      ])),
      // A story in strips works as a set: as an idea it takes the place of the teacher's own strips.
      task('ht2', 'What happened next?', 'Put the story in order.', activity('hub-strips', 'strips', 'Put the story in order, then tell it to your partner.', [
        card('st-a', 'A guest arrived at the hotel late at night.'), card('st-b', 'The receptionist could not find the booking.'),
        card('st-c', 'The guest showed an email on her phone.'), card('st-d', 'In the end she got the best room in the hotel.'),
      ])),
    ] },
  // Not checked by an editor yet: the match is on the level only.
  { ...base, id: 'fit-debate', number: '064', title: 'Should cities ban cars?', summary: 'Prepare reasons for and against, then hold a short debate.', focus: 'Giving reasons and conceding', level: 'B2', minutes: 40, interaction: 'Small groups', publishedAt: day(11),
    sections: [
      task('db1', 'Prepare', 'Write two reasons for and two against.', para('Cars should be banned because…'), para('On the other hand…')),
      task('db2', 'Warm up', 'Find out what the class thinks first.', activity('hub-fs-city', 'findSomeone', 'Find someone who agrees with each idea. Ask why.', [
        card('dc-a', 'thinks buses should be free'), card('dc-b', 'would give up their car'), card('dc-c', 'cycles to work'),
        card('dc-d', 'lives in a car-free street'), card('dc-e', 'wants more parks'), card('dc-f', 'thinks cars are necessary'),
      ], { useful: 'Do you think…? · I agree because… · I’m not sure.' })),
    ] },
];

/** The teacher's classes, with the details the match reads. */
export async function seedFitClasses(demoClassId: string) {
  await updateDoc(doc(db, 'classes', demoClassId), { name: 'B1 Tuesday', level: 'B1', learnerCount: 12, learningProfile: { courseType: 'General English', ageGroup: 'Adults', goals: '', needs: '' } });
  const extra = [
    { id: 'fit-teens', name: 'A2 Teens', level: 'A2', learnerCount: 18, learningProfile: { courseType: 'General English', ageGroup: 'Teenagers', goals: '', needs: '' } },
    { id: 'fit-marta', name: 'Marta', level: 'B2', learnerCount: 1, learningProfile: { courseType: 'Business English', ageGroup: 'Adults', goals: '', needs: '' } },
  ];
  for (const row of extra) await setDoc(doc(db, 'classes', row.id), { ...row, teacherId: 'teacher1', themeColor: 'teal', classCode: row.id.toUpperCase(), status: 'active', kind: 'language', createdAt: Date.now() });
}

export async function seedFitHub(options: { pilot?: boolean } = {}) {
  for (const edition of FIT_EDITIONS) await setDoc(doc(db, 'resourceHubPublished', edition.id), edition);
  if (options.pilot) await setDoc(doc(db, 'aiPilot', 'teacher1'), { enabled: true });
  return FIT_EDITIONS.map(edition => edition.id);
}

/**
 * A lesson task with an activity of each kind the Hub has ideas for (tracker 4.03, 4.07). The Find someone who
 * has two of the teacher's own prompts and four empty rows; the survey and cue cards are finished; the strip
 * story has two lines of the teacher's own.
 */
export async function seedIdeaTasks(classId: string, itemId: string) {
  const { addTask } = await import('../src/lib/tasks');
  const blank = (n: number) => card(`own-${n}`, '');
  const fsw = activity('ideas-fs', 'findSomeone', '', [card('own-a', 'has a pet'), card('own-b', 'can swim'), blank(1), blank(2), blank(3), blank(4)]);
  const survey = activity('ideas-survey', 'survey', 'Ask four classmates and tick their answers.', [
    card('sv-a', 'How do you get to class?', { options: ['Walk', 'Bus', 'Car'] }),
    card('sv-b', 'What do you do after class?', { options: ['Go home', 'Go to work', 'Meet friends'] }),
    card('sv-c', 'How often do you read in English?', { options: ['Every day', 'Sometimes', 'Never'] }),
  ], { useful: 'Most of us… · Some people… · Nobody…' });
  const cue = activity('ideas-cue', 'cue', 'Read your card. Keep it hidden and talk to your partner.', [
    card('cu-a', 'You are a customer in a shop', { cardType: 'character' }),
    card('cu-b', 'You are the shop assistant', { cardType: 'character' }),
    card('cu-c', 'Get your money back', { cardType: 'secret' }),
  ], { useful: 'Could I…? · I’m afraid… · Would you like…?', mode: 'groups' });
  const doc_ = (...content: unknown[]) => ({ type: 'doc', content: [...content, { type: 'paragraph' }] });
  return {
    findSomeone: await addTask(classId, itemId, 101, 'task', { title: 'Talk about last weekend', instructions: 'Ask your classmates about last weekend.', content: doc_(para('Ask your classmates about last weekend.'), fsw) } as never),
    survey: await addTask(classId, itemId, 102, 'task', { title: 'Class survey', instructions: '', content: doc_(survey) } as never),
    cue: await addTask(classId, itemId, 103, 'task', { title: 'At the shop', instructions: '', content: doc_(cue) } as never),
    strips: await addTask(classId, itemId, 104, 'task', { title: 'A story in order', instructions: '', content: doc_(activity('ideas-strips', 'strips', '', [card('os-a', 'My first line'), card('os-b', 'My second line')])) } as never),
  };
}

/** Finished Find someone who, survey and cue cards for the summary and live checks (tracker 4.07), and one not yet written. */
export async function seedSummaryTasks(classId: string, itemId: string) {
  const { addTask } = await import('../src/lib/tasks');
  const prompts = [['went to the cinema', 'Did you go to the cinema?', 'What did you see?'], ['cooked something new', 'Did you cook something new?', 'What did you make?'], ['met an old friend', 'Did you meet an old friend?', 'Where?'], ['played a sport', 'Did you play a sport?', 'Which sport?'], ['read a book', 'Did you read a book?', ''], ['stayed at home', 'Did you stay at home?', ''], ['went shopping', 'Did you go shopping?', 'What did you buy?'], ['got up early', 'Did you get up early?', ''], ['visited family', 'Did you visit family?', ''], ['watched a match', 'Did you watch a match?', 'Who won?']];
  const fsw = activity('sum-fs', 'findSomeone', 'Ask your classmates about last weekend. Write a name for each yes answer.', prompts.map(([title, question, followUp], n) => card(`sf-${n}`, title, { question, followUp })), { useful: 'Did you…? · Yes, I did. · No, I didn’t.', showFollowUp: true, layout: 'list' });
  const survey = activity('sum-survey', 'survey', 'Ask four classmates and tick their answers.', [
    card('ss-a', 'How do you get to class?', { options: ['Walk', 'Bus', 'Car'] }),
    card('ss-b', 'What do you do after class?', { options: ['Go home', 'Go to work', 'Meet friends'] }),
    card('ss-c', 'How often do you read in English?', { options: ['Every day', 'Sometimes', 'Never'] }),
  ], { useful: 'Most of us… · Some people… · Nobody…' });
  const cueCard = (id: string, title: string, text: string, cardType: string) => ({ type: 'pickCard', attrs: { activityItemId: id, title, cardType }, content: [para(text)] });
  const cue = activity('sum-cue', 'cue', 'Read your card. Keep it hidden and talk to your partner.', [
    cueCard('sc-a', 'You are a customer in a shop', 'Your new phone does not work. You want your money back.', 'character'),
    cueCard('sc-b', 'You are the shop assistant', 'You can change the phone, but you cannot give money back.', 'character'),
    cueCard('sc-c', 'You are the manager', 'Keep the customer happy. You can give a voucher.', 'character'),
  ], { useful: 'Could I…? · I’m afraid… · Would you like…?' });
  const doc_ = (...content: unknown[]) => ({ type: 'doc', content: [...content, { type: 'paragraph' }] });
  return {
    findSomeone: await addTask(classId, itemId, 111, 'task', { title: 'Weekend mingle', instructions: 'Ask your classmates.', content: doc_(fsw) } as never),
    survey: await addTask(classId, itemId, 112, 'task', { title: 'After class survey', instructions: 'Ask four classmates.', content: doc_(survey) } as never),
    cue: await addTask(classId, itemId, 113, 'task', { title: 'Phone shop role play', instructions: 'Read your card.', content: doc_(cue) } as never),
    // A Find someone who nobody has written yet: it opens ready to edit, and rests as a summary that says how to fill it.
    blank: await addTask(classId, itemId, 114, 'task', { title: 'New mingle', instructions: '', content: doc_(activity('sum-new', 'findSomeone', '', [card('sn-1', ''), card('sn-2', '')])) } as never),
  };
}
