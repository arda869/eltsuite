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
Work in pairs. Take turns to {ask and answer|speak|ask the questions}.
Work in pairs. Ask and answer the questions.
Work in groups of {three|four}. Take turns to speak.
Work in groups. {Discuss|Answer} the questions.
Work in groups and choose {one idea|the best answer|the three most important things}.
Work together to {complete the table|write a story|solve the problem|make a list}.
Work with a partner. Take turns to ask and answer the questions.
Work with a different partner and {compare your answers|do the task again}.
Find a new partner and {tell them what you learned|ask the questions again|compare your answers}.
Join another pair and {compare your answers|share your ideas|compare your lists}.
Sit back to back with your partner.
Take turns to {ask a question|choose a card|guess|throw the dice|tell the story}.
Take turns. {Choose a card and answer the question|Describe a picture for your partner to guess}.
Ask your partner for the missing information.
Ask your partner questions to complete the {table|text|form}.
Ask three people in your class and write down their answers.
Ask as many people as you can.
Ask at least one more question each time.
Ask follow-up questions to find out more.
Answer your partner’s questions.
Answer the questions for yourself first, then ask your partner.
Answer the questions with a partner.
Read your {card|role card|part of the text} and prepare what to say.
Read your card and don’t show it to your partner.
Read your text, then tell your partner what it says.
Read your partner’s {answers|story|work} and write a comment.
Read the {instructions|rules} before you start.
Read the {adverts|messages|reviews|posts} and answer the questions.
Read the sentences and tick the ones that are true for you.
Read the problem and give some advice.
Don’t show your {picture|card|text|answers} to your partner.
Don’t look at your partner’s {picture|card|text|answers}.
Don’t write your name on the paper.
Don’t worry about mistakes.
Don’t say the word on the card.
Look at your picture and describe it to your partner.
Look at the pictures and tell the story.
Look at the pictures and put them in the correct order.
Look at the {examples|list|questions|title} first.
Look at the list and choose the three most important things.
Find {five|six|ten} differences between the two pictures.
Find out what you have in common with your partner.
Find out {who|which person} has the most in common with you.
Find out as much as you can about your partner.
Find a person in the class who {can swim|has a pet|speaks three languages}.
Find another pair and compare your {answers|lists|ideas}.
Find three things you both like.
Tell your partner what you {think|chose and why|did at the weekend|remember}.
Tell your partner about your {day|week|picture|plans}.
Tell your group about {your answers|your idea|a time when you were lucky}.
Tell the group your story.
Tell the class one thing you learned about your partner.
Tell another {pair|group} about your {ideas|answers|plan|story}.
Choose a {card|role|topic|picture|question} and tell your partner about it.
Choose one person to {write the answers|speak for the group|start}.
Choose three things and explain your choice.
Decide together which one is best.
Decide who will {speak first|write|present your ideas}.
Decide on the three most important ideas.
Agree on {one answer|the best idea|a plan} with your group.
Agree on an order from the most to the least important.
Put the ideas in order from the most to the least important.
Put the cards face down on the table.
Cut out the cards and {match them|put them in order|give one to each learner}.
Pick a card and {answer the question|talk about it for one minute|describe the word}.
Turn over your paper and {tell your partner what you remember|write what you can remember}.
Turn over the page and don’t look back.
Cover the {text|words|pictures} and test your partner.
Guess {your partner’s answers|the meaning of the words from the context|which sentence is false}.
Guess the answers first, then check.
Your partner will ask you some questions.
Your partner has {different information|the missing information|the other half of the text}.
Your partner has a {different picture|different text|different card}.
Your partner has the answers.
You have {two minutes|five minutes|ten minutes} to {prepare|discuss your ideas|write your answers}.
You are going to {read a text about|listen to a conversation about|watch a video about|talk about|write about}
You are going to interview your partner.
You will hear {two people|a conversation|a short talk|an interview}.
Play the game in {pairs|groups|groups of three or four}.
Play the game with your partner.
Roll the dice and move your counter.
Roll the dice and answer the question.
The first person to finish is the winner.
The person with the most points wins.
Get one point for each correct answer.
Give your partner {some advice|feedback on their work|directions}.
Give one reason for each answer.
Talk for one minute about {your topic|the picture|one of the questions}.
Talk about the questions together.
Tick the {boxes|answers|things} that are true for you.
Tick the correct {box|answer|column|picture}.
Circle the {things|words|answers} that are true for you.
Cross out the word that doesn’t belong.
Number the {pictures|sentences|events|steps} in the correct order.
Label the {picture|diagram|map|parts of the body} with the words from the box.
Draw a line to match the {words and pictures|questions and answers}.
Draw a picture and describe it to your partner.
Draw your {family tree|ideal home|bedroom} and label it.
Highlight the {new words|key words|verbs in the past simple} in the text.
Add {two more questions|three more words|your own ideas} to the list.
Write two true sentences and one false sentence about yourself.
Write down {three things|five words|the answers} and {show|tell} your partner.
Write three things you {did yesterday|like about your town|would like to change}.
Write your {name|answer|answers|ideas} in the {box|table|gaps}.
Write your answers in the {boxes|gaps|table}.
Write a list of {questions|things you need|rules for your class}.
Write a short {message|post|review|report|letter} for {a friend|your class|a website}.
Write a {review|report|story|letter|blog post} of about {100|150|200} words.
Write between {100|140} and {150|190} words.
Write the {words|verbs|names|numbers} in the correct {column|box|order}.
Write the {ending|next part} of the story.
Write a {dialogue|conversation} between two {friends|people in a shop|neighbours}.
Write an {opinion|informal|formal} {essay|email|letter}.
Say {how often you do these things|why you agree or disagree|what is different}.
Say which one you {like|prefer|agree with} and why.
Say the word and your partner says the opposite.
Imagine you {have won some money|live in another country|can travel in time}.
Make a {poster|presentation|short video|plan} with your group.
Make true sentences about yourself.
Make a sentence with each word.
Make a dialogue and practise it with your partner.
Swap cards and find a new partner.
Swap your {cards|lists|papers} with another {pair|group}.
Change roles and {do it again|start again|repeat the activity}.
Explain the meaning of the {word|words} in English.
Explain your choices to another pair.
Prepare your answers and then {record yourself|speak to your partner}.
Prepare three questions for {your partner|the interview|the speaker}.
Record yourself for {one minute|two minutes} and listen back.
Use at least {three|five} of the {words|phrases} from the box.
Use at least five new words in your {story|text|answer}.
Use the {pictures|questions|notes} to tell the story.
Use the questions to interview your partner.
Try to use {the new words|full sentences|the present perfect}.
Try to speak for {one minute|two minutes} without stopping.
Think of a {question|word|person|place} and don’t tell your partner.
Think about {these questions|what you want to say} before you start.
Remember to {use full sentences|give reasons|ask questions|listen to your partner}.
Be ready to share your {ideas|answers} with the class.
Listen to the {story|text|dialogue|song} and {fill in the gaps|answer the questions|put the pictures in order}.
Listen to the {words|sentences} and repeat.
Listen for {the main idea|the numbers|these words}.
Listen again. What else did you hear?
Listen to the {recording|audio} twice.
Complete the {sentence|sentences} about the {text|picture|story}.
Complete the {first|second|last} column {before|while|after} you read.
Complete the story with your own ideas.
Compare the two {pictures|texts|people} and say what is {different|the same}.
Compare your {plan|list|story} with another {pair|group}.
Which {answer|picture|sentence} is correct?
Which {word|sentence|one} is different and why?
Which one would you choose and why?
Which of these have you tried?
Who do you agree with and why?
Who said these things?
Where do you think the people are?
When did you last {go to the cinema|cook a meal|write a letter}?
Why did you choose this answer?
How do you feel about this?
How many words can you remember?
How many differences can you find?
How are the two pictures different?
What is happening in the {picture|photo|story}?
What happened next?
What do you usually do {at the weekend|in the evening|in the morning}?
What do you and your partner have in common?
What did you learn today?
What did your partner say?
What would you say in these situations?
What advice would you give?
Have you ever {been abroad|broken a bone|met someone famous}?
Do the task {on your own|in pairs|in groups} first.
Do you have the same answers as your partner?
Can you think of {any more|any other examples|another word for this}?
Can you remember the {words|story|questions}?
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
Before you start
Before the lesson
Get ready to {read|listen|watch|speak|write}
Think about it
Look and say
Look at the pictures
Read and {answer|match|choose|check}
Read and answer the questions
Listen and {answer|match|choose|check|repeat}
Watch and answer the questions
Read the {text|story|article|email}
Read it again
Listen again
First reading
Second reading
Reading for {gist|detail}
Listening for {gist|detail}
Work it out
Find out more
Find the differences
Find a partner
Find the right word
Find your partner
Tell your partner
Tell the class
Tell a story
Talk to your partner
Talk for one minute
Ask the questions
Ask and answer in pairs
Compare your answers
Compare with a partner
Choose the best answer
Choose the correct {word|answer}
Fill in the gaps
Complete the {table|story|email}
Put the story in order
Put it in order
Put it all together
Play the game together
Guess the word
Guess the answer
Two truths and a lie
Write your own {story|questions|sentences}
Write about it
Write a {story|review|short story|postcard}
Write an email
Plan your writing
Check your writing
Useful {language|phrases|words}
Useful language for speaking
Key {words|vocabulary|language}
Vocabulary {check|warm-up|revision}
Grammar {focus|check|revision}
Speaking {game|task|activity}
Group {discussion|work|project}
Pair work
Class {survey|discussion|debate}
Discuss in groups
Agree or disagree?
Share your ideas
What did you learn?
What happens next?
What would you do?
What about you?
How about you?
Now you try
Now it’s your turn
Over to you
Let’s talk
Let’s practise
Your {opinion|ideas|story|answers}
Quick quiz
Exam practice
Extra practice
Extra homework
Going further
Look back
Word building
Phrasal verbs
Comparatives and superlatives
Reported speech practice
Countable and uncountable nouns
Used to and would
Articles and quantifiers
Modal verbs practice
Question forms
Irregular verbs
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
Learners should be able to
Learners take turns to {speak|ask and answer questions}.
Learners write their answers {on their own|in full sentences}.
Learners swap {partners|papers} and do the activity again.
Ask learners to {read the instructions|think of three examples|write down their ideas|discuss the questions in pairs}.
Ask a few learners to {share their answers|tell the class about their partner}.
Ask one or two learners to {read their answers aloud|report back to the class}.
Give each learner a {card|copy of the worksheet|number}.
Give learners two minutes to {read the text|think about their answers|compare with a partner}.
Give an example of your own first.
Divide the class into {pairs|two teams|groups of four}.
Explain that they are going to {read|listen|write}
Set a time limit of {two|five|ten} minutes.
Check that everyone understands the {task|instructions|words}.
Check understanding of the new words.
Check answers as a class.
Encourage learners to {speak in English|ask each other questions|give full answers|use the new language}.
Elicit {the answers|ideas from the class|the rule}.
Drill the pronunciation of the new words.
Introduce the topic by {asking a question|showing a picture}.
Finish the lesson by {asking learners what they learned|playing a short game}.
If there is time, {ask learners to change partners|play the game again}.
If learners finish early, ask them to {write more sentences|help another pair}.
For homework, learners {write a paragraph|complete the worksheet|learn the new words}.
Lesson overview
Lesson summary
Learning outcomes
Main aims
Language focus
Time needed
Resources and materials
Before the lesson
During the lesson
After the lesson
Lead-in
Homework
Assessment criteria
Task achievement
Range of vocabulary and grammar
Uses a wide range of vocabulary.
Uses a range of grammar with few mistakes.
Speaks clearly and is easy to understand.
Answers all parts of the question.
The writing is well organised and easy to follow.
Some mistakes, but the meaning is clear.
Needs more practice with {tenses|spelling|word order|pronunciation}.
Well done, this is a clear and interesting {text|answer|story}.
Thank you for your {message|reply|help}.
I am writing to {let you know that|ask about|confirm}
Please find attached
Please bring {your book|a pen and paper|your homework} to the next lesson.
Our next lesson is on
If you have any questions, please let me know.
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
