// What predictive typing knows on a teacher's first day: common classroom instructions, titles and headings, in our own
// words and British English. {a|b} stands for either. Never put anything here from a coursebook, an exam or our own
// prepared lessons: test/predict-measure.mjs measures day one on those lessons, and the test fails if one is here.
import type { Kind } from './engine';

const INSTRUCTIONS = `
Read the {text|article|story|email|dialogue|sentences} and answer the questions.
Read the {text|article|story} and choose the correct {answer|answers}.
Read the {text|article} again and answer the questions.
Read the {text|article|story} again and complete the {sentences|table|notes|summary}.
Read the {text|article} quickly and choose the best {title|heading}.
Read the {text|article} and match the headings to the paragraphs.
Read the {text|article|story} and decide if the sentences are true or false.
Read the {text|article|story} and put the events in the correct order.
Read the {text|article|story} and check your {answers|ideas}.
Read the {text|article} and find words that mean the same as the words below.
Read the {text|article} and underline the {verbs|adjectives|new words|main ideas}.
Read the {email|message|letter} and write a reply.
Read the {questions|sentences|instructions} first.
Read the {questions|sentences} and think about your answers.
Read the {dialogue|conversation} with your partner.
Read the {dialogue|conversation} aloud with a partner.
Read the {definitions|clues} and write the words.
Read the {situations|problems} and decide what to do.
Read the {opinions|statements} and say if you agree or disagree.
Read the title and look at the picture.
Read the first paragraph and answer the question.
Read what the people say and match them to the pictures.
Listen and check your answers.
Listen again and check your answers.
Listen and check.
Listen and repeat.
Listen and read.
Listen and choose the correct {answer|answers|picture|word}.
Listen and complete the {sentences|table|notes|dialogue|conversation|text}.
Listen and write the {words|sentences|missing words} you hear.
Listen and number the pictures in the order you hear them.
Listen and put the pictures in the correct order.
Listen and match the {speakers|people} to the {pictures|topics|opinions}.
Listen and underline the stressed syllable.
Listen and tick the {words|topics|things} you hear.
Listen and decide if the sentences are true or false.
Listen again and answer the questions.
Listen again and complete the {sentences|table|notes}.
Listen again and write down any words you don’t know.
Listen to the {conversation|recording|interview|speakers|people} and answer the questions.
Listen to the {conversation|recording|interview} and choose the correct {answer|answers}.
Listen to the {conversation|recording|interview} again and check your answers.
Listen to the {conversation|recording} and complete the {sentences|table|notes}.
Listen to the first part of the {conversation|recording|interview} and answer the questions.
Listen to your partner and take notes.
Listen to your partner and ask questions.
Watch the video and answer the questions.
Watch the video and check your {answers|ideas}.
Watch the video again and complete the {sentences|table|notes}.
Watch the video without sound and guess what the people are saying.
Look at the {picture|pictures|photo|photos} and answer the questions.
Look at the {picture|pictures|photo|photos} and describe what you see.
Look at the {picture|pictures|photo|photos} and discuss the questions.
Look at the {picture|photo} and say what is happening.
Look at the {pictures|photos}. What do they have in common?
Look at the {picture|title} and guess what the text is about.
Look at the {examples|sentences} and complete the rule.
Look at the {examples|sentences} and answer the questions.
Look at the words in bold and answer the questions.
Look at the words in the box.
Look at the {chart|graph|map|table} and answer the questions.
Look at the {text|article} again and find the {answers|words}.
Complete the sentences with the {words|verbs|phrases} from the box.
Complete the sentences with the correct form of the {verb|verbs|words} in brackets.
Complete the sentences with the correct {word|words|form|preposition|tense}.
Complete the sentences with the {past simple|present perfect|present simple|present continuous|past continuous} form of the verbs in brackets.
Complete the sentences so that they are true for you.
Complete the sentences with your own ideas.
Complete the sentences about {yourself|you|your partner}.
Complete the {text|dialogue|conversation|email|story} with the words from the box.
Complete the {text|dialogue|conversation|email} with the correct form of the verbs in brackets.
Complete the {text|sentences|gaps} with one word in each gap.
Complete the {questions|table|notes|chart|form|summary} with the information below.
Complete the {table|notes|chart|form} with information from the {text|recording}.
Complete the questions and ask your partner.
Complete the second sentence so that it means the same as the first.
Complete the rules with the words from the box.
Fill in the gaps with the words from the box.
Fill in the gaps with the correct form of the {verb|verbs|words} in brackets.
Fill in the gaps with {a, an or the|the correct preposition|one word}.
Fill in the {table|form} with information about {yourself|your partner}.
Choose the correct {answer|word|words|option|form|sentence}.
Choose the correct {answer|word|option} to complete {each sentence|the sentences|the text}.
Choose the best {answer|title|ending|summary}.
Choose the best answer for each question.
Choose one of the {topics|questions|pictures|situations} and write about it.
Choose one of the {topics|questions|pictures|situations} and talk about it with your partner.
Choose the word that doesn’t belong in each group.
Match the words to the {definitions|pictures|meanings}.
Match the words with the {definitions|pictures|meanings}.
Match the {beginnings|sentence halves|two halves of the sentences}.
Match the beginnings of the sentences to the endings.
Match the {questions|problems|sentences} to the {answers|solutions|pictures}.
Match the {people|paragraphs|texts} to the {statements|headings|photos}.
Match the {phrasal verbs|idioms|phrases|expressions} to their meanings.
Match the sentences to the uses of the tense.
Put the words in the correct order.
Put the words in the correct order to make {sentences|questions}.
Put the words in order to make {sentences|questions}.
Put the {sentences|paragraphs|events|pictures} in the correct order.
Put the words in the correct {column|group|box}.
Put the verbs in brackets into the correct {tense|form}.
Put the verbs in the correct form.
Write the correct form of the verbs in brackets.
Write the {past simple|past participle|plural|opposite} of the {verbs|words} below.
Write the words under the pictures.
Write a short paragraph about {yourself|your weekend|your family|your town|your last holiday|your daily routine}.
Write a short paragraph about your partner.
Write a short {story|dialogue|email|review|description|summary} using the words below.
Write an email to a friend about your {weekend|holiday|new home}.
Write a reply to the {email|message|letter}.
Write {questions|sentences} using the words {below|in the box}.
Write sentences that are true for you.
Write {sentences|questions} about the {picture|pictures}.
Write three questions to ask your partner.
Write three sentences about your {weekend|partner|family}.
Write your own {sentences|questions|examples|definitions} with the new words.
Write your answers in full sentences.
Write your ideas in the table.
Write one sentence for each {word|picture|question}.
Write about your {weekend|family|best friend|home town|favourite food}.
Rewrite the sentences using the {word|words} in brackets.
Rewrite the sentences so that they mean the same.
Rewrite the sentences in the {past|passive|negative}.
Rewrite the {text|paragraph|sentences} in your own words.
Correct the {mistake|mistakes} in {each sentence|the sentences|the text}.
Find and correct the {mistake|mistakes} in {each sentence|the sentences|the text}.
Find the mistake in each sentence and correct it.
Find words in the text that mean the same as the words below.
Find the {words|phrases|answers} in the text.
Find someone who has done each of these things.
Find the odd one out in each group.
Underline the correct {word|answer|form|option}.
Underline the stressed syllable in each word.
Underline the {verbs|adjectives|key words} in the {text|sentences}.
Circle the correct {word|answer|form}.
Circle the word that is different.
Tick the sentences that are {true|correct|true for you}.
Tick the things you {can see|do every day|agree with}.
Decide if the {sentences|statements} are true or false.
Decide if the {sentences|statements} are true or false and correct the false ones.
Say if the sentences are true or false.
Are the sentences true or false?
Correct the false sentences.
Work in pairs.
Work in pairs and {discuss|answer|ask and answer} the questions.
Work in pairs and compare your {answers|ideas|lists}.
Work in pairs and {act out|practise} the {dialogue|conversation}.
Work in pairs and take turns to {ask and answer the questions|describe a picture|be the interviewer}.
Work in groups and discuss the questions.
Work in groups of three or four.
Work in small groups and {discuss|answer} the questions.
Work in small groups and plan a {trip|party|project|presentation}.
Work with a partner.
Work with a partner and {discuss|answer} the questions.
Work with a partner and compare your answers.
Work with a new partner.
Work on your own first, then compare your answers with a partner.
Talk to your partner about {the questions|the pictures|your weekend|your family|your ideas}.
Talk about the {questions|pictures} with {your partner|a partner|your group}.
Talk about your {weekend|family|favourite film|last holiday|plans for next year}.
Take turns to {ask and answer the questions|describe the pictures|speak|read the sentences aloud}.
Discuss the questions {with your partner|with a partner|in pairs|in small groups|with your group}.
Discuss these questions with your partner.
Discuss your {answers|ideas} with {your partner|a partner|the class}.
Discuss what you {can see|already know about the topic|learned from the text}.
Ask and answer the questions with {your partner|a partner}.
Ask and answer the questions in pairs.
Ask your partner the questions and write down the answers.
Ask your partner about {their weekend|their family|their job|their hobbies}.
Ask your partner questions to find out more.
Tell your partner about {your weekend|your family|your answers|a place you know well|a time when you were late}.
Tell the class what you found out about your partner.
Tell the class about your {ideas|partner|project}.
Share your {ideas|answers} with {the class|your group|your partner}.
Compare your {answers|ideas|notes} with {a partner|your partner|another pair}.
Check your answers {with a partner|with your partner|in pairs|with the class|together}.
Check the meaning of the words in a dictionary.
Check the spelling and punctuation in your {answers|writing}.
Answer the questions.
Answer the questions about the {text|picture|video|recording|story}.
Answer the questions in full sentences.
Answer the questions about yourself.
Answer the questions, then compare with a partner.
Answer the questions in your own words.
Describe the {picture|photo} to your partner.
Describe the people in the {picture|photo}.
Describe your {best friend|home|favourite place|daily routine} to your partner.
Think about the questions and make notes.
Think about {your last holiday|your ideal job|someone you admire|a place you know well} and make notes.
Think of three {questions|examples|reasons|things} and write them down.
Think of a word for each definition.
Make notes about your ideas.
Make {sentences|questions} using the words {below|in the box}.
Make a list of things you {need|like|want to do}.
Make a list of your ideas and share it with the class.
Practise the {dialogue|conversation} with {your partner|a partner}.
Practise saying the {words|sentences} aloud.
Practise the {dialogue|conversation}, then swap roles.
Act out the {dialogue|conversation|situation} with your partner.
Imagine you are {on holiday|a journalist|at a job interview|planning a party}.
Imagine you are a tourist and ask for directions.
Use the {words|phrases|questions|pictures|notes} below to help you.
Use the words in the box to complete the sentences.
Use the words from the box.
Use each word once only.
Use the {present perfect|past simple|present continuous|first conditional|second conditional|passive} where possible.
Use your notes to {help you|write a paragraph|tell your partner}.
Use a dictionary to help you.
Do not use a dictionary.
You can use a dictionary.
You can use each word only once.
You do not need to use all the words.
There is one extra {word|answer|heading|picture} that you do not need.
There is an example at the beginning.
The first one has been done for you.
Do the {quiz|crossword|puzzle} with a partner.
Drag the words into the {gaps|correct order|correct box}.
Drag the words to the correct place.
Record yourself reading the {text|sentences|dialogue}.
Record your answer.
Record yourself talking about {the picture|your weekend|the topic}.
Sort the words into {two|three} groups.
Say the {words|sentences} aloud.
Say what you {think|can see|would do}.
Explain your {answer|answers|ideas|choice} to your partner.
Explain why you chose your answer.
Give reasons for your {answer|answers|opinion}.
Give your own {opinion|examples}.
Prepare a short {talk|presentation} about {your town|your hobby|the topic}.
Plan your {talk|story|essay|email|presentation} before you start.
Swap your {writing|work|answers|questions} with a partner.
Swap roles and do it again.
Change partners and do the activity again.
Remember to use capital letters and full stops.
Remember to check your {spelling|grammar|work}.
When you finish, {check your answers|compare your answers with a partner|check your work}.
If you finish early, {write three more sentences|help a partner|check your work}.
Finish the {sentences|story} with your own ideas.
Order the {sentences|paragraphs|events}.
Learn the new words for the next lesson.
Finish this task for homework.
Bring your {book|homework|notes} to the next lesson.
Before you {read|listen|watch}, discuss the questions with a partner.
Before you {read|listen}, look at the title and guess what it is about.
What do you think will happen next?
What do you think the text is about?
What do you think of the {idea|story|ending}?
What do you already know about this topic?
What do these words mean?
What can you see in the {picture|photo}?
What is the text about?
What would you do in this situation?
What are the advantages and disadvantages?
How often do you {eat out|do sport|watch films in English}?
Do you agree or disagree?
Do you agree with the writer?
Why do you think so?
Which of these things do you do every day?
Which picture do you like best and why?
`;

const TITLES = `
{Reading|Listening|Speaking|Writing|Grammar|Vocabulary|Pronunciation} practice
{Grammar|Vocabulary|Unit|Lesson} review
{Before|While|After} you {read|listen|watch}
Warm-up questions
Talk about it
Talk about the {pictures|photos|questions}
Check your answers
Check your understanding
True or false?
Find someone who
Find the mistakes
Match the words
Match the words and {pictures|definitions}
Complete the {sentences|dialogue|conversation|text}
Put the words in order
Ask and answer
Ask your partner
Write about {yourself|your weekend|your family}
Work with a partner
What do you think?
Your turn to speak
New words and phrases
Words in context
Role play
Present {simple|continuous|perfect} practice
Past {simple|continuous|perfect} practice
First conditional practice
Second conditional practice
Homework task
End of lesson quiz
`;

const DOC = `
By the end of the lesson, learners will be able to
By the end of this lesson, learners will be able to
At the end of the lesson, learners will be able to
Learners will be able to {talk about|describe|ask and answer questions about|write about}
Learners work in pairs and {discuss|answer} the questions.
Learners work in {groups|small groups} and discuss the questions.
Learners compare their answers {in pairs|with a partner}.
Learners check their answers {in pairs|with a partner|with the class}.
Learners read the text and answer the questions.
Learners listen and check their answers.
Check the answers with the whole class.
Ask learners to {compare their answers in pairs|work in pairs|read the text quickly|look at the pictures}.
Ask learners to share their ideas with the class.
Ask the learners what they {remember|know about the topic|think}.
Put learners in {pairs|groups|small groups}.
Give learners {time to think|a few minutes to prepare|time to read the questions}.
Give feedback on the language you heard.
Monitor and help where {needed|necessary}.
Monitor and make a note of any mistakes.
Write the {new words|answers|target language} on the board.
Write any useful language on the board.
Show the {picture|pictures} and ask learners what they can see.
Play the recording {once|twice|again}.
Play the recording again and check the answers.
Go through the answers with the class.
Lesson plan
Lesson aims
Learning objectives
Materials needed
Success criteria
Warm-up
Main activity
Extra practice
Early finishers
Notes for next time
Thank you for your email.
Please let me know if you have any questions.
Please let us know if you have any questions.
Please don’t hesitate to contact me if you have any questions.
I look forward to hearing from you.
I look forward to seeing you in class.
Best wishes
Kind regards
`;

/** Words that may stand with a capital and still be learnt: they are not somebody’s name. */
export const PLAIN_WORDS = `i i’m i’ve i’ll i’d english british american a b c d e f x y z yes no ok true false not given learner learners teacher
monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december
christmas easter ipa cefr tv uk us usa eu cv
present past future perfect simple continuous conditional conditionals passive active modal modals verb verbs noun nouns adjective adjectives
adverb adverbs article articles preposition prepositions pronoun pronouns tense tenses clause clauses gerund gerunds infinitive infinitives
grammar vocabulary reading writing listening speaking pronunciation spelling punctuation practice review revision warmer warm cooler starter
unit lesson part task exercise activity homework test quiz exam example answer answers question questions note notes tip tips step stage section page
add analyse announce apply argue arrange assess assign attach brainstorm break build calculate call categorise celebrate challenge chant chat classify clap
click close collect colour combine comment connect consider continue contrast convert copy count cover create cross cut debate define deliver design develop
dictate draft draw drop edit elicit email encourage expand explore express extend film fold follow form gather get go greet group guess hand help hide
highlight identify improve include interview introduce invent join jot jumble jump keep label lead learn leave let link list locate lock look mark memorise mime
mingle model move name negotiate notice number offer open paraphrase pass paste pause perform pick play point post predict present pretend print produce promise
pronounce propose prove quiz race rank rate react recall recap receive recite recommend record reflect rehearse remember remind repeat replace reply report
request research respond review revise role scan select send sequence set show simplify sing skim solve speak spell spend spot stand start state stick stop
study submit suggest summarise support survey switch tap teach test time touch trace transform translate try turn type unscramble upload use vote walk wait
warm welcome win wonder
the a an and or but so if when while where who whose what which why how after before during in on at to from with without for of about by then now next
first second third last finally today tomorrow yesterday this that these those there here each every all both some any many more most other another
it its you your we our they their he she his her my me is are was were be do does did have has had can could will would should must may might let’s don’t
it’s that’s there’s here’s what’s who’s you’re they’re we’re isn’t aren’t doesn’t didn’t can’t won’t please thanks thank hello hi dear welcome good well done
extra early late new old main key final short long quick quiet whole different same correct wrong optional useful`.trim().split(/\s+/);

/** Words that are names as well, so a capital in the middle of a sentence means a person. */
export const ALSO_NAMES = new Set('mark will grace rose hope joy faith bill jack art pat sue dawn may june april summer christian frank grant lance penny ruby amber ivy iris violet jasmine heather holly olive eve victor dean earl guy max miles nick rob drew ray rich peg gene chase hunter cooper parker taylor carter mason logan angel star sky jade pearl crystal daisy lily'.split(' '));

const LISTS: [string, Kind][] = [[INSTRUCTIONS, 'instruction'], [TITLES, 'title'], [DOC, 'doc']];
/** Every sentence of the bank, with how much of its line it is. */
export function bankLines(): { text: string; kind: Kind; share: number }[] {
  const out: { text: string; kind: Kind; share: number }[] = [];
  const open = (line: string): string[] => {
    const m = /\{([^{}]*)\}/.exec(line);
    return m ? m[1].split('|').flatMap((x) => open(line.slice(0, m.index) + x + line.slice(m.index + m[0].length))) : [line];
  };
  for (const [list, kind] of LISTS) for (const line of list.trim().split('\n')) {
    const all = open(line.trim());
    for (const text of all) out.push({ text, kind, share: 1 / Math.sqrt(all.length) });
  }
  return out;
}
