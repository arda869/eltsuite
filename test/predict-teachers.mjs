// SIMULATED teachers for predictive typing. Nobody real wrote these: each has habits (sentences said again and again, with
// small changes and a new topic most times) and one-off sentences that never come back. `once` is how much of what they
// write is one-off. The first two are for setting the numbers in src/predict/engine.ts, the last two only for measuring.
// {a|b}: either. <topic>: one of the teacher's topics, a new one nearly every task.
const T = (name, once, habits, oneOff, topics) => ({ name, once, topics: topics.trim().split(/\s*;\s*/), habits: habits.trim().split('\n'), oneOff: oneOff.trim().split('\n') });

export const TEACHERS = [
  T('short instructions, exam class', 0.3, `
Read the article about <topic> and choose the best answer.
You have ten minutes. Do not use a dictionary.
Write your answer in {about a hundred and fifty|no more than two hundred} words.
Compare your answers with a partner before we check together.
Listen to the interview about <topic> twice. Take notes the first time.
Use the notes you made to write a summary.
Underline the evidence in the text.
Choose A, B or C for each question.
Discuss with your partner: is <topic> important in your country?
Give reasons and examples to support your opinion.
Plan your essay before you write it.
Check your essay with the checklist, then give it to a partner.
Match each paragraph to a heading. There are two headings you won’t need.
Rewrite each sentence using the word in capitals.`, `
Skim the leaflet in ninety seconds and tell the person next to you its purpose.
Which writer sounds the most annoyed, and how can you tell?
Rank the five suggestions from cheapest to most expensive.
Highlight every linking word, then sort them by meaning.
Cover the options and predict each answer from the context.
Turn the bullet points into a formal complaint to the council.
Record a one-minute reply to the question on the card.
What does the graph fail to tell us?
Swap essays and write one question in the margin for the author.
Cut the paragraph down to forty words without losing its main point.
Find a phrase that shows the speaker has changed her mind.
Decide which candidate should get the job and be ready to defend your choice.
Replace the repeated words with synonyms from last week.
Read the task twice and circle what the examiner wants.
Look back at your last essay and set yourself one target.
Which two paragraphs could swap places?
Put a star next to any expression you would use yourself.
Listen for the numbers only and write them in the margin.
Paraphrase the question before you begin your introduction.
Suggest a better title in five words or fewer.`, `
remote work; city trees; school uniforms; space travel; fast fashion; electric cars; sleep; tourism; plastic waste; street food; gap years; video games; museums; public transport; social media; online shopping; volunteering; wind power; private schools; robots; zoos; advertising; cycling; food waste; housing; noise; the news; working from home; libraries; farming`),
  T('friendly, conversation class', 0.4, `
Talk to your partner about <topic>. Use the questions to help you.
Ask at least two follow-up questions.
Look at the photos and talk about what you can see.
Have you ever tried <topic>? Tell your group about it.
Write down three new words you learned today.
Move around the class and find someone who likes <topic>.
Listen to the {song|story|conversation} about <topic> and fill in the missing words.
Change partners and tell your new partner what you heard.
In your group, make a poster about <topic>.
Let’s warm up. What’s the first word you think of when you hear <topic>?
Practise the conversation with your partner, then change roles.
Tell the class one interesting thing you found out.
Read the messages and write a friendly reply.
Think of your own example for each new word.`, `
Imagine your best friend forgot your birthday and act out the phone call.
Draw your dream kitchen and explain it to somebody.
Who in the class has the strangest breakfast?
Invent a festival for your street and decide on the food, music and rules.
Guess which of my three stories is a lie.
Close your eyes and picture a place that makes you feel calm.
Describe a smell that reminds you of being small.
Sell your partner the most boring object in your bag.
Give advice to a visitor who hates crowds.
Pick a card and speak for one minute without stopping.
What would your grandmother say about this advert?
Order a meal from the menu and complain about something politely.
Stand by the picture that suits your mood and say why.
Write a postcard from somewhere you’ve never been.
Plan a perfect rainy Sunday for a family of five.
Decide together which three things to take to the island.
Interview your neighbour as if they were famous.
Add one more verse to the song.
Explain how to make your favourite sandwich, step by step.
Vote for the funniest ending.`, `
pets; cooking; superstitions; camping; birthday parties; neighbours; dancing; festivals; first jobs; markets; board games; gardening; old photos; lucky numbers; weddings; night buses; swimming; coffee; train journeys; jokes; dreams; running; chocolate; the sea; haircuts; spicy food; films; snow; singing; long walks`),
  T('young learners', 0.3, `
Look, listen and point.
Listen to the story about <topic> and put the pictures in order.
Colour the {animals|food|clothes} and say the words.
Draw your favourite <topic> and tell a friend about it.
Count the <topic> and write the number.
Sing the song and do the actions.
Trace the words, then write them yourself.
Play the game with a friend. Take turns.
Point to the picture and say the word.
Circle the pictures that start with the same sound.
Ask your friend: do you like <topic>?
Cut out the cards and match them.
Well done. Now show your teacher.
Read the sentences and tick the right picture.`, `
Hide behind the door and make the noise of your animal.
Which monster has four arms and one eye?
Clap once for yes and twice for no.
Help the rabbit find its way home.
Stick the leaves on the tree and count them.
Finish the drawing with your left hand.
What is in the box? Guess before you open it.
Build a tower and say how tall it is.
Write the missing letters in the rocket.
Walk like an elephant to the board.
Throw the dice and move your counter.
Choose a hat for the snowman.
Make a mask and give it a name.
Whisper the word to the person beside you.
Find something soft and something hard in the classroom.
Colour the biggest fish blue.
Who is hungry in the story?
Join the dots to see who is hiding.
Pack a bag for the beach.
Fold the paper and make a card for your family.`, `
cats; apples; robots; toys; shoes; birds; farm animals; buses; cakes; monsters; fruit; hats; trees; insects; bikes; balloons; ice cream; rabbits; pirates; dinosaurs; boats; flowers; biscuits; dolls; kites; bears; ducks; stars; socks; fish`),
  T('grammar and business English', 0.35, `
Complete the email about <topic> with the correct form of the verbs.
Put the verbs in brackets into the present perfect or the past simple.
Correct the mistakes in the sentences. There is one mistake in each sentence.
Read the report on <topic> and answer the questions below.
Role-play the meeting. One of you is the manager and the other is the client.
Write a short email to a colleague about <topic>.
Which sentences are formal and which are informal?
Use the phrases below to talk about <topic>.
Prepare a two-minute presentation on <topic>.
Listen to the phone call and complete the message.
Work in pairs. Decide who is Learner A and who is Learner B.
Learner A, ask about <topic>. Learner B, answer the questions.
Explain the difference in meaning between the two sentences.
Write three sentences about your own job using the target language.`, `
Your supplier is two weeks late, so write a firm but polite reminder.
How would you soften this refusal?
Summarise the figures in the table for someone who missed the meeting.
Turn these notes into minutes.
Which of these expressions would sound rude on the phone?
Agree on an agenda and send it to the other team.
Negotiate a discount of at least ten per cent.
Label the parts of the letter.
Rephrase the warnings with a modal verb.
Suggest two ways of cutting costs without losing staff.
Introduce your company as if we had just met in a lift.
What went wrong in this conversation, and at which line?
Spell your surname and email address for the caller.
Say each price aloud and check it with a colleague.
Reorder the slides so that the argument is clearer.
Draft an apology to a customer whose parcel was damaged.
Choose the chart that suits this data best.
Underline any verb that could be made passive.
Predict how the client will react to the news.
Rate your own confidence with each phrase.`, `
delivery times; staff training; a new product; office parking; the annual budget; customer complaints; business travel; hiring; health and safety; a delayed order; quality control; expenses; the conference; sales figures; teamwork; the new website; contracts; time zones; invoices; marketing; remote meetings; packaging; suppliers; job interviews; targets; holidays; a trade fair; exports; working hours; data protection`),
];

const TITLES = ['{Warm-up|Reading|Listening|Speaking}: <topic>', 'Talking about <topic>', 'Check your answers', 'Before you read', 'Vocabulary: <topic>', 'Your turn', 'Homework'];
export function random(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The first `n` tasks of a simulated teacher: a title and an instruction of one to three sentences each. */
export function tasksOf(teacher, n, seed = 1) {
  const r = random(seed * 7919 + teacher.name.length), pick = (l) => l[Math.floor(r() * l.length)];
  const topics = [...teacher.topics], singles = [...teacher.oneOff];
  // Some habits are said far more often than others.
  const often = teacher.habits.map((h, i) => ({ h, w: 1 / (1 + i * 0.35) })), sum = often.reduce((a, x) => a + x.w, 0);
  const habit = () => { let at = r() * sum; for (const x of often) if ((at -= x.w) <= 0) return x.h; return often[0].h; };
  const fill = (s, topic) => s.replace(/\{([^{}]*)\}/g, (_, x) => pick(x.split('|'))).replace(/<topic>/g, topic);
  return Array.from({ length: n }, () => {
    const topic = topics.length ? topics.splice(Math.floor(r() * topics.length), 1)[0] : pick(teacher.topics), text = [];
    for (let i = 0, many = 1 + Math.floor(r() * 2.6); i < many; i++) {
      const s = r() < teacher.once && singles.length ? singles.splice(Math.floor(r() * singles.length), 1)[0] : fill(habit(), topic);
      if (!text.includes(s)) text.push(s);
    }
    return { title: fill(pick(TITLES), topic), instruction: text.join(' ') };
  });
}
