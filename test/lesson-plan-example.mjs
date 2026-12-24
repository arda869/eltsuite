// A real plan for the demo lesson (“Present perfect: experiences”), used by test/lesson-plan-ui.mjs and its pictures.
// Notes and stages are in the order of the lesson's tasks.
const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map((type) => ({ type })) } : {}) });
const p = (...c) => ({ type: 'paragraph', content: c.map((x) => (typeof x === 'string' ? t(x) : x)) });
const steps = (...items) => ({ type: 'orderedList', attrs: { start: 1 }, content: items.map((x) => ({ type: 'listItem', content: [Array.isArray(x) ? p(...x) : p(x)] })) });
const plain = (n) => (n.text ?? '') + (n.content ?? []).map(plain).join(n.type === 'paragraph' ? '' : '\n');
export const note = (...content) => { const doc = { type: 'doc', content }; return { doc, text: content.map(plain).join('\n') }; };
const b = (s) => t(s, 'bold'), i = (s) => t(s, 'italic');

export const NOTES = [
  note(
    steps('Show a photo of yourself paragliding. Learners ask you questions about it.', ['Demonstrate the first card with a strong learner: ', i('Have you ever been abroad? Where did you go?')], 'Pairs take turns to draw a card, ask, and add one follow-up question.', 'Monitor for ideas, not accuracy. Note two or three sentences for the next stage.'),
    p(b('Feedback: '), 'ask two learners for the most surprising thing their partner told them.'),
  ),
  note(
    steps(['Board two sentences from the warm-up: ', i('Marta has been to Peru.'), ' ', i('She went in 2022.')], 'Pairs decide which one tells us when. Ask the concept-checking questions.', 'Drill the first sentence, whole class then individuals, with weak “has” and “been”.', 'Learners read the rule and complete the gaps alone, then compare.'),
    p('Point out that a finished time (yesterday, last year) needs the past simple. Elicit two more examples.'),
  ),
  note(steps('Learners do the three exercises alone.', 'They check in pairs and explain any different answers.', 'Show the answers. Only talk about the ones pairs disagreed on.'), p(b('Early finishers: '), 'write two more jumbled questions for a partner.')),
  note(steps(['Ask: ', i('Where is the writer? Is it the first day of the trip?')], 'Learners read once without writing, then drag the words.', ['Focus on ', i('just'), ' and ', i('already'), ' between ', i('have'), ' and the past participle.'])),
  note(steps('Read the model aloud. Learners say what surprised the writer.', 'Two minutes to plan: what, when, how you felt.', 'Learners write. Help with language on request, at the desk.', 'Learners post one thing they would like to try and reply to two classmates.'), p(b('Language feedback: '), 'board four sentences from their writing, two of them good. Pairs find and correct the other two.')),
  note(steps('New pairs tell each other the story they wrote about, without reading it aloud.', 'The listener asks at least two follow-up questions, then gives the story its stars.', 'Learners tick what they can do now.'), p(b('Feedback: '), 'praise two good questions I heard. Name one thing to practise next lesson.')),
];

export const PLAN = {
  focus: ['Grammar', 'Speaking'],
  aim: 'ask and answer about experiences in their lives, using the present perfect and past simple in a conversation with a partner',
  subaims: 'Ask follow-up questions that keep a conversation going\nWrite a short paragraph about a surprising experience',
  personal: 'To give shorter instructions and check them with one question before learners start\nTo wait longer after I ask the class a question',
  materials: 'One photo of me paragliding',
  profile: 'Twelve adults, aged 22 to 58, who meet twice a week. Most work in offices in the city and use English in emails. They are friendly and like talking, but three of them (Ana, Ken and Tom) often wait for others to answer.\nEight share a first language, so I mix the pairs for speaking.',
  assumptions: 'Learners can form the past simple, with common irregular verbs\nThey met “have you ever” in a reading text last week, but have not studied its form',
  problems: [
    { p: 'Pairs may finish the cards at very different times.', s: 'Pairs who finish early choose their partner’s best story and prepare one more question about it.' },
    { p: 'Some learners may not have travelled, or may not want to talk about it.', s: 'The cards cover food, music and sport too. Learners can pass on any card.' },
    { p: 'The writing may take longer than planned.', s: 'Stop the writing after fifteen minutes. Learners finish the paragraph at home and we go straight to the storytelling.' },
  ],
  language: [{
    id: 'l1', target: 'Present perfect simple for experiences', sentence: 'Marta has been to Peru.',
    meaning: 'It happened at some time before now. The speaker is interested in the experience, not in when it happened.',
    ccqs: 'Is Marta in Peru now? No.\nDid she go to Peru in the past? Yes.\nDo we know when? No.\nIs the time important here? No.',
    form: 'subject + have/has + past participle\nMarta + has + been\nQuestion: Has she (ever) been to Peru?\nNegative: She hasn’t been / She has never been to Peru.\nContractions: ’s, ’ve, hasn’t, haven’t',
    pron: '/ˈmɑːtə əz bɪn tə pəˈruː/\nhas is weak: /həz/, /əz/ or just /z/. The stress is on Marta and the second syllable of Peru; been is short, /bɪn/.\nIn short answers have is strong: /jes aɪ ˈhæv/',
    use: 'Neutral. Common in conversation, to start a topic, and in interviews. The details that follow are usually in the past simple.',
    problems: {
      meaning: { p: 'Learners may add a finished time: “I have been to Peru last year.”', s: 'Draw a timeline with a question mark for “has been” and a date for “went”. Ask: Do we say when?' },
      form: { p: 'They may use the past simple form: “Have you ever went?” or leave out have: “I never been.”', s: 'Board been, seen, eaten and tried in a different colour. Build the question with the class, word by word.' },
      pron: { p: 'They may stress every word, or not hear the weak forms.', s: 'Drill from the end of the sentence: to Peru, been to Peru, has been to Peru. Tap the stressed words.' },
      use: { p: 'They may stay in the present perfect for the whole story.', s: 'Give a two-line model: “Have you ever …? Yes, I have. I went …”' },
    },
  }],
};
// Aims by stage name; minutes and interaction by task.
export const AIMS = {
  'Warm-up': 'To bring in the topic of experiences, get everyone talking and hear what learners can already say',
  Grammar: 'To clarify the meaning, form and pronunciation of the present perfect for experiences, then give learners controlled practice so they can use it accurately',
  'Speaking and writing': 'To let learners use the language freely about their own lives, first in writing and then in a conversation',
};
export const MINUTES = [8, 14, 8, 7, 15, 8];
export const WAYS = [['T–L', 'L–L'], ['T–L', 'L–L'], ['L', 'L–L'], null, ['T–L', 'L'], ['L–L']];
export const FACTS = { teacher: 'Elena Novak', date: 'Thursday 14 January 2027', start: '18:30', length: '60', learners: '12' };
