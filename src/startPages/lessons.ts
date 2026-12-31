import type { LessonTemplate } from './types';

// Lesson templates, written in the lesson text format (lib/textformat.ts), so every task is made of the
// lesson editor's own elements. They work for any topic: the examples are about learning itself, the first
// tasks need no changes, and each task's Notes tell the teacher what to put in place of the example.

const raw = (node: unknown) => `[[raw]]\n${JSON.stringify(node)}\n[[/raw]]`;
const checklist = (id: string, title: string, prompt: string, options: string[], comment: string, about: 'self' | 'peer' = 'self') =>
  raw({ type: 'reflect', attrs: { id, about, title, items: [{ id: id + '1', type: 'checklist', prompt, options }, { id: id + '2', type: 'text', prompt: comment }] } });
const activity = (id: string, kind: string, instruction: string, settings: Record<string, unknown>, cards: string[]) =>
  raw({ type: 'communicativeActivity', attrs: { id, kind, instruction, settings }, content: cards.map((title, n) => ({ type: 'pickCard', attrs: { title, activityItemId: `${id}_card${n}` }, content: [{ type: 'paragraph' }] })) });

const reading = `# Reading lesson
## Section: Before you read
## Get ready to read
instructions: Look at the title and any pictures. Talk to a partner.
1. What do you think the text is about?
2. What do you already know about this?
3. What would you like to find out?
[[notes]]
5 minutes. These questions work with any text. Write two or three of your learners’ ideas on the board, and come back to them after the first reading.
[[/notes]]
## Section: While you read
## Read for the main idea
instructions: Read the text quickly. Then choose the best answer.
[[box style=paper label="The title of your text"]]
This is where your text goes. You can paste it in or write your own. For most classes, 150 to 300 words is a good length.
Try to keep one main idea in each paragraph. It helps readers find their way when they come back to look for details.
End with something people can talk about. In the last task of this lesson, everyone says what they think.
[[/box]]
[[mcq]]
What does the writer want to do?
- Tell a story
* Give advice
- Sell something
[[/mcq]]
[[notes]]
Give a time limit of about two minutes, so learners read for the idea and not for every word. Change the text first, then the question. The two tasks after this use the same text.
[[/notes]]
## Read for detail
instructions: Read the text again. Are the sentences true or false? Choose “Not given” if the text doesn’t say.
[[tf options=NG]]
A text of 200 words is a good length for most classes. = T
Each paragraph should have two or three main ideas. = F
The writer likes stories more than articles. = NG
The lesson ends with a discussion. = T
[[/tf]]
[[notes]]
Learners compare answers with a partner and show each other the line that helped them. Change the sentences to match your text.
[[/notes]]
## Words from the text
instructions: Match the words with their meanings.
[[match]]
length = how long something is
paragraph = a group of sentences about one idea
detail = a small piece of information
advice = an idea about what someone should do
[[/match]]
[[notes]]
Choose four to six words your learners will meet again. Ask them to guess the meaning from the text before they match.
[[/notes]]
## Section: After you read
## Talk about it
instructions: Work in groups of three. Give reasons for your answers.
[[speaking timer=240]]
What did you think of the text?
- What was new or interesting for you?
- Do you agree with the writer? Why, or why not?
- What would you like to ask the writer?
[[/speaking]]
[[notes]]
These questions work with any text. Listen for good language and mistakes to look at together at the end.
[[/notes]]
`;

const listening = `# Listening lesson
## Section: Before you listen
## Get ready to listen
instructions: You’re going to hear a short message. Talk to a partner.
1. Who do you think is speaking?
2. Why do people leave messages like this?
3. What information do you expect to hear?
[[notes]]
Add your recording to the next task: type / and choose a recording. There is an example message in that task’s notes. You can read it aloud or record it, so the lesson works before you change anything.
[[/notes]]
## Section: While you listen
## Listen for the main idea
instructions: Listen once. Choose the best answer.
[[mcq]]
Why is the speaker leaving the message?
- To ask for help
* To tell people about a change
- To invite people to a party
[[/mcq]]
[[notes]]
Example message to read or record: “Hello, everyone. This is a message about our next lesson. We’re meeting on Thursday this week, not Wednesday. We start at half past six, and we’re in room twelve. Please bring a notebook and something to write with. If you can’t come, send me a message before Tuesday. See you soon.”
[[/notes]]
## Listen for detail
instructions: Listen again. Write one word or a number in each gap.
| Next lesson | |
| --- | --- |
| Day | {{Thursday}} |
| Time | {{6.30\\|6:30\\|half past six}} |
| Room | {{12\\|twelve}} |
| What to bring | a {{notebook}} and something to write with |
| Send a message before | {{Tuesday}} |
[[notes]]
Play the recording twice. Learners compare after the first time, so the second time has a purpose.
[[/notes]]
## Listen for the language
instructions: Complete the sentences from the message. Then listen and check.
We’re {{meeting}} on Thursday this week, not Wednesday.
Please {{bring}} a notebook.
If you {{can’t|can't|cannot}} come, send me a message.
[[notes]]
Choose sentences with sounds or grammar your learners find hard to hear. Say them slowly, then at a normal speed.
[[/notes]]
## Section: After you listen
## Your turn to speak
instructions: Work with a partner. Take turns to leave a message about a change of plan.
[[speaking timer=120]]
Say who you are and why you’re calling. Your partner writes down the important information.
- What has changed?
- When and where will you meet now?
- What should your partner do next?
[[/speaking]]
`;

const speaking = `# Speaking lesson
## Section: Get ready
## Think first
instructions: Choose one thing to talk about. Write a few words to help you. Don’t write sentences.
| Your idea | Words to help you |
| --- | --- |
| Something you enjoy doing | |
| Something you’d like to learn | |
| Something you’ve changed your mind about | |
[[notes]]
Give two quiet minutes. Learners speak for longer when they’ve had time to think. Change the ideas to fit your topic, or leave them as they are.
[[/notes]]
## Useful language
instructions: Read the phrases aloud with a partner. Tick two you want to use today.
| To keep talking | To show interest | To check you understand |
| --- | --- | --- |
| Let me think … | Really? Why is that? | Do you mean …? |
| What I mean is … | That’s interesting. | Could you say that again? |
| Another thing is … | What happened then? | So you’re saying that … |
[[notes]]
Leave this open while learners speak, on the board or on paper, so they can look back at it.
[[/notes]]
## Section: Speak
## Talk to a partner
instructions: Tell your partner about your idea. Your partner listens and asks questions.
${raw({ type: 'cueCards', attrs: { id: 'speakcards', layout: 'cards', print: 'inline', cards: [
  { id: 'sc1', kicker: 'Speaker', title: 'Tell your partner about it', text: 'Talk for one or two minutes. You could say:', points: ['what it is', 'how it started', 'why it matters to you'], close: 'Finish with a question for your partner.', note: '' },
  { id: 'sc2', kicker: 'Listener', title: 'Listen and ask', text: 'Show you’re interested. Ask about:', points: ['when and where', 'what was easy or hard', 'what comes next'], close: 'Use one of the phrases from the last task.', note: '' },
] } })}
[[notes]]
Learners change roles, then change partners. The second time is usually better, because they have already found the words.
[[/notes]]
## Section: Look back
## How did it go?
instructions: Think about the way you spoke today.
${checklist('speaklook', 'How did it go?', 'I …', ['kept talking for a minute or more', 'used a new phrase', 'asked my partner a question', 'corrected myself when I made a mistake'], 'One thing I’ll try next time')}
`;

const writing = `# Writing lesson
## Section: Look at an example
## Read the example
instructions: Read the message. Who is it for? What does the writer want?
[[box style=email label="A question about your course"]]
Hello,
I saw your course on the website and I’m interested in joining. Could you tell me how many people are in each group?
I’d also like to know what time the lessons start, as I work in the mornings. Is it possible to try one lesson before I decide?
Thank you for your help. I look forward to hearing from you.
Sam Lee
[[/box]]
[[notes]]
Change the example to the kind of text your learners need: a message, a story, a review or an opinion. The other tasks stay the same.
[[/notes]]
## Find the useful phrases
instructions: Complete the phrases from the example.
To say why you’re writing: I’m {{interested}} in joining.
To ask politely: {{Could}} you tell me …?
To ask for more: I’d also {{like}} to know …
To finish: I look {{forward}} to hearing from you.
## Section: Plan and write
## Plan your writing
instructions: Make a plan. Write words, not sentences.
| Part | My ideas |
| --- | --- |
| Beginning: why am I writing? | |
| Middle: what do I want to say or ask? | |
| End: what should the reader do next? | |
[[notes]]
Learners show their plan to a partner. The partner asks one question about something that isn’t clear yet.
[[/notes]]
## Write your text
instructions: Use your plan and at least two phrases from the example.
[[long words=80-120]]
Write your own message. Use 80 to 120 words.
[[/long]]
## Section: Make it better
## Check with a partner
instructions: Read your partner’s text. Tick what is true, then write a comment.
${checklist('writepeer', 'Check with a partner', 'The text …', ['is easy to follow', 'has a clear beginning and end', 'uses phrases from the example', 'has the right number of words'], 'Something you liked, and one idea to make it better', 'peer')}
`;

const grammar = `# Grammar lesson
## Section: Notice
## Read and notice
instructions: Read the text. What do the words in bold have in common?
[[box style=box label="My first week"]]
Last Monday I **started** a new course. I **met** the other people in my group and we **talked** about why we were there. On Tuesday I **forgot** my notebook, but someone **gave** me some paper. By Friday I **knew** everyone’s name.
[[/box]]
[[notes]]
The example teaches the past simple. For your own language point, write a short text that uses it four to six times, and make those words bold. The steps of the lesson stay the same.
[[/notes]]
## Work out the rule
instructions: Look at the text again. Choose the right words to complete the rule.
We use these verbs to talk about actions that are {{?*finished|happening now|in the future}}.
Many verbs end in {{?-ing|*-ed|-s}}, for example {{?met|gave|*talked}}.
Some verbs change in {{?*their own way|the same way}}, for example {{?*met|started|talked}}.
[[notes]]
Let learners try first, then agree on the rule together. Ask for one more example of each kind.
[[/notes]]
## Section: Practise
## Complete the sentences
instructions: Write the verb in the right form.
I {{learned|learnt|^learn}} ten new words yesterday.
She {{wrote|^write}} her name on the board.
We {{listened|^listen}} to the recording twice.
They {{didn’t understand|didn't understand|did not understand|^not understand}} the first question.
What {{did|^do}} you do after the lesson?
## Find and correct the mistake
instructions: Each sentence has one mistake. Write the correct word.
[[fix]]
We *goed* to the library after class. = went
Did you *spoke* to your teacher? = speak
I *didn’t went* to the last lesson. = didn’t go
[[/fix]]
[[notes]]
Use mistakes your own learners have made, without names. They notice them more than mistakes from a book.
[[/notes]]
## Section: Use it
## Make it yours
instructions: Tell your partner about last week. Your partner asks questions.
[[speaking timer=180]]
Talk about three things you did last week. One of them isn’t true. Can your partner guess which one?
- When did you do it?
- Who was with you?
- What happened next?
[[/speaking]]
`;

const vocabulary = `# Vocabulary lesson
## Section: Meet the words
## Match the words
instructions: Match each word with its meaning. Guess first, then check in a dictionary.
[[match]]
improve = get better at something
forget = not remember
repeat = say or do something again
guess = give an answer when you aren’t sure
notice = see or hear something and think about it
share = let other people have or use something
[[/match]]
[[notes]]
Six to ten new words are enough for one lesson. Type your own words here first, then use the same ones in the next tasks.
[[/notes]]
## Say the words
instructions: Which word is different in each group? Choose it, then say why.
[[odd reason=yes]]
improve, repeat, forget, *listen
guess, share, *notice, learn
[[/odd]]
[[notes]]
In the example, learners count the beats in each word. In the first group, “listen” has its stress on the first part. In the second, “notice” has two parts and the others have one. You can also group words by meaning.
[[/notes]]
## Section: Practise
## Use the words
instructions: Put the words in the gaps.
[[drag extra=guess]]
I want to {{improve}} my English this year.
Could you {{repeat}} that, please? I didn’t hear you.
I always {{forget}} new words if I don’t use them.
Did you {{notice}} the picture on the first page?
Let’s {{share}} our answers with the group.
[[/drag]]
## Sort the words
instructions: Put each word where you think it belongs. Compare with a partner.
[[categorise]]
Things I do alone: guess, forget, notice
Things we do together: share, repeat, discuss
[[/categorise]]
[[notes]]
There can be more than one good answer here. The talk about why is the useful part.
[[/notes]]
## Section: Make them yours
## Write your own sentences
instructions: Choose three new words. Write a true sentence about yourself with each one.
[[long words=30-60]]
Write three sentences. Make them about your own life.
[[/long]]
`;

const review = `# Review lesson
## Section: What do you remember?
## Two-minute race
instructions: Work with a partner. Close your books. You have two minutes.
| Words we learned | Grammar we practised | Things we talked about |
| --- | --- | --- |
| | | |
| | | |
| | | |
| | | |
[[notes]]
A warm start that needs no preparation. Pairs join up and add what they missed.
[[/notes]]
## Put the words in order
instructions: Make sentences from the last few lessons.
[[order]]
What did you do at the weekend?
[[/order]]
[[order]]
I have never been late for a lesson.
[[/order]]
[[order]]
She is better at speaking than writing.
[[/order]]
[[notes]]
Type each sentence in the right order. ELT Suite mixes up the words for you.
[[/notes]]
## Correct the mistakes
instructions: Find the mistake in each sentence. Write the correct word.
[[fix]]
She *have* finished the exercise. = has
There *is* four people in my group. = are
I’m interested *on* learning languages. = in
[[/fix]]
## Section: Use it again
## Ask and answer
instructions: Move around the class. Ask a different person each question.
1. What was the most useful thing we did this month?
2. Which new word do you like best?
3. What was difficult at first, and is easier now?
4. What would you like to do more often in our lessons?
## Section: Look back
## What can you do now?
instructions: Be honest. This helps your teacher plan the next lessons.
${checklist('reviewlook', 'What can you do now?', 'I can …', ['remember most of the new words', 'use the new grammar when I write', 'use the new grammar when I speak', 'explain it to someone else'], 'One thing I’d like to practise again')}
[[notes]]
Change the list to the aims of your last few lessons.
[[/notes]]
`;

const task = `# Task and report
## Section: Before the task
## What matters most?
instructions: Someone new is joining your class. Talk to a partner. What should they know?
- What was it like when you were new?
- What helped you most?
- What do you wish someone had told you?
[[notes]]
This lesson starts with the task and looks at language at the end. Change the situation to one your learners know well.
[[/notes]]
## Section: The task
## Agree on the order
instructions: Work in groups. Put the advice in order, from the most useful to the least useful. You must all agree.
${activity('taskrank', 'ranking', 'Put these in order. Give reasons.', { noCorrectAnswer: true, highLabel: 'Most useful', lowLabel: 'Least useful' }, ['Speak from the first day', 'Write new words in a notebook', 'Ask when you don’t understand', 'Do a little practice every day', 'Make a friend in the group', 'Don’t worry about mistakes'])}
[[notes]]
Don’t correct while they work. Write down useful language and mistakes for the last task.
[[/notes]]
## Get ready to report
instructions: Choose one person to speak for your group. Help them plan what to say.
| Say this | Our ideas |
| --- | --- |
| We all agreed that … | |
| It was hard to agree about … | |
| In the end we decided to … because … | |
## Section: After the task
## Listen to the other groups
instructions: Listen to each group. What was the same? What surprised you?
[[speaking timer=60 pairs=no]]
Tell the class what your group decided, and why.
- What was first on your list?
- What was last?
[[/speaking]]
## Look at the language
instructions: Choose the sentence that sounds better in a group discussion.
When you don’t agree: {{?radio:*I’m not sure I agree.|You’re wrong.}}
When it’s time to move on: {{?radio:We’ve finished this one.|*Shall we go on to the next one?}}
When you want an idea from someone quiet: {{?radio:*What do you think, Sam?|Say something, Sam.}}
[[notes]]
Add sentences you heard during the task: some that worked well and some to make better.
[[/notes]]
`;

const first = `# First lesson with a class
## Section: Say hello
## Find someone who …
instructions: Walk around and ask questions. Write a different name for each one.
${activity('firstfind', 'findSomeone', 'Find someone who …', { noCorrectAnswer: true }, ['speaks more than two languages', 'has a birthday this month', 'drinks tea in the morning', 'has lived in another town', 'likes getting up early', 'plays a sport or an instrument', 'has read a book this month', 'is good at remembering names'])}
[[notes]]
Practise the questions first: “Do you …?”, “Have you …?”, “Are you …?”. Stop while people are still enjoying it, and ask what they found out.
[[/notes]]
## Three things about me
instructions: Finish the sentences. Then tell a partner.
I’m learning English because …
Something I do well is …
Something I find difficult is …
## Section: About you and English
## How do you like to learn?
instructions: There are no right or wrong answers. Your teacher will use them to plan your lessons.
[[survey anonymous=no title="How do you like to learn?"]]
What would you like to do most in our lessons?
rank: Speaking | Listening | Reading | Writing
How do you feel about speaking in front of the class?
scale: 1-5 | Not happy | Very happy
When do you use English outside lessons?
multi: At work | When I travel | With friends | Online | I don’t use it yet
What would you like to be able to do by the end of this course?
text
[[/survey]]
## Section: Our class
## How we want to work
instructions: Work in groups. Finish each sentence. Then choose the best ideas for the whole class.
| In our lessons, we … | When someone makes a mistake, we … | Outside lessons, we … |
| --- | --- | --- |
| | | |
| | | |
| | | |
[[notes]]
Put the ideas everyone agrees on in one place and come back to them after a few weeks.
[[/notes]]
`;

const exam = `# Exam practice
## Choose the right word
instructions: Read the text. Choose the best word for each gap.
Learning a new skill takes time, and most people {{?do|*make|have|take}} mistakes at the beginning. What matters is that you keep {{?*going|doing|being|coming}}. A little practice every day is far more useful {{?that|as|*than|then}} a long session once a month. It also helps to {{?put|*set|give|bring}} yourself small goals, so that you can see how much you have improved.
[[notes]]
Give learners the same time they’ll have in the exam. To make your own, write a short text and turn some of its words into choices.
[[/notes]]
## Complete the text
instructions: Write one word in each gap.
I started learning to swim three years {{ago}}. At first I was afraid {{of}} the water, but my teacher was very patient. She told me not {{to}} worry about speed. Now I go to the pool twice {{a}} week, and I have even started {{to}} enjoy the early mornings.
## Make a new word
instructions: Use the word in capitals to make a word that fits the gap.
Her {{explanation|^explain}} was clear and easy to follow.
It’s {{impossible|^possible}} to learn everything in one day.
He spoke with great {{confidence|^confident}} in front of the group.
The course was much more {{enjoyable|^enjoy}} than I expected.
## Say it another way
instructions: Complete the second sentence so that it means the same as the first. Use the word in capitals and don’t change it.
[[transform words=2-5 key=USED]]
I don’t work in the evenings now, but I did before.
I {{used to work}} in the evenings.
[[/transform]]
[[transform words=2-5 key=TOO]]
The room was so noisy that we couldn’t hear.
The room was {{too noisy for us}} to hear.
[[/transform]]
## Match the speakers
instructions: Three people talk about learning. Read what they say. Then choose the right person for each question.
[[box style=box label="Three speakers"]]
**A  Mina:** I learn best with other people. If I study alone, I stop after ten minutes.
**B  Tom:** I like to see my progress, so I write down what I’ve done at the end of each week.
**C  Ada:** I never study at a desk. I listen to something new on the way to work.
[[/box]]
[[matching options=A,B,C]]
Who keeps a record of their work? = B
Who learns while travelling? = C
Who needs company to study? = A
[[/matching]]
## Write your answer
instructions: Write between 140 and 190 words. You have 30 minutes.
[[long words=140-190]]
“People learn more from their mistakes than from their successes.” Do you agree? Give reasons and examples from your own experience.
[[/long]]
[[notes]]
All the texts here are examples of our own and don’t come from an exam. Change them to match the exam your learners are taking.
[[/notes]]
`;

const test = `# Short test
## Section: Vocabulary
## Choose the correct word
instructions: Choose the correct word for each sentence. 1 mark each.
Can you {{?say|*tell|speak}} me the time, please?
I’d like to {{?*borrow|lend|rent}} your pen for a minute.
We {{?did|*made|had}} a plan for the weekend.
She {{?*spends|passes|uses}} a lot of time reading.
[[notes]]
An example of a 20-mark test. Change the sentences to what you’ve taught. The answer key prints on its own page.
[[/notes]]
## Complete the words
instructions: Write the missing word. 1 mark each.
The day after Monday is {{Tuesday}}.
The opposite of “early” is {{late}}.
A person who teaches is a {{teacher}}.
You wear them on your feet: {{shoes|socks|boots}}.
## Section: Grammar
## Write the correct form
instructions: Write the verb in the correct form. 1 mark each.
He {{doesn’t like|doesn't like|does not like|^not like}} getting up early.
They {{are waiting|'re waiting|’re waiting|^wait}} for us now.
I {{saw|^see}} her two days ago.
We {{have known|'ve known|’ve known|^know}} each other for years.
## Section: Writing
## Write a short message
instructions: 8 marks: 4 for your ideas, 4 for your language.
[[long words=50-80 points=8]]
You can’t come to the next lesson. Write to your teacher. Say why you can’t come, and ask what you should do at home.
[[/long]]
`;

export const LESSON_TEMPLATES: LessonTemplate[] = [
  { app: 'lessons', id: 'reading', group: 'Skills', name: 'Reading lesson', about: 'Main idea, detail, words, talk', text: reading },
  { app: 'lessons', id: 'grammar', group: 'Language', name: 'Grammar lesson', about: 'Notice, work out, practise, use', text: grammar, ready: { level: 'A2', minutes: 45, suits: {} } },
  { app: 'lessons', id: 'vocabulary', group: 'Language', name: 'Vocabulary lesson', about: 'Meet new words, then use them', text: vocabulary, ready: { level: 'A2–B1', minutes: 45, suits: {} } },
  { app: 'lessons', id: 'speaking', group: 'Skills', name: 'Speaking lesson', about: 'Think, talk to a partner, look back', text: speaking, ready: { level: 'B1', minutes: 45, suits: { learners: ['adults', 'teens'] } } },
  { app: 'lessons', id: 'listening', group: 'Skills', name: 'Listening lesson', about: 'A message to read aloud', text: listening },
  { app: 'lessons', id: 'writing', group: 'Skills', name: 'Writing lesson', about: 'Example, plan, write, check', text: writing, ready: { level: 'B1', minutes: 45, suits: { learners: ['adults'] } } },
  { app: 'lessons', id: 'exam', group: 'Exams and tests', name: 'Exam practice', about: 'Six parts in the Exam Prep style', style: 'exam', text: exam },
  { app: 'lessons', id: 'test', group: 'Exams and tests', name: 'Short test', about: '20 marks, with an answer key', text: test },
  { app: 'lessons', id: 'first', group: 'Whole lessons', name: 'First lesson', about: 'Get to know your class', text: first, ready: { level: 'A2–B1', minutes: 45, suits: { learners: ['adults', 'teens'], sizes: ['small', 'large'] } } },
  { app: 'lessons', id: 'review', group: 'Whole lessons', name: 'Review lesson', about: 'Go back over the last few lessons', text: review },
  { app: 'lessons', id: 'task', group: 'Whole lessons', name: 'Task and report', about: 'Agree, report, then the language', text: task },
];
