import { MINI_SETTINGS, type MiniGame, type MiniItem, type MiniKind, type MiniSettings } from './model';

// Ready-made sets for the classroom games: a teacher takes one and plays, or changes it. All of it is our own, in British English.
// Every question has one right answer only: a wrong choice must not be another way to say it.
// One line is one item, with its answer or reason after “ = ”. Choices stand between lines, the right one first; the odd one has a star.

export type MiniSet = { id: string; game: MiniKind; name: string; level: 'A1' | 'A2' | 'B1' | 'B2'; about: string; items: MiniItem[]; settings?: Partial<MiniSettings> };
const lines = (text: string): MiniItem[] => text.trim().split('\n').map((l) => { const at = l.indexOf(' = '); return at < 0 ? { w: l.trim(), c: '' } : { w: l.slice(0, at).trim(), c: l.slice(at + 3).trim() }; });
const set = (game: MiniKind, id: string, level: MiniSet['level'], name: string, about: string, text: string, settings?: Partial<MiniSettings>): MiniSet => ({ id: `${game}-${id}`, game, name, level, about, items: lines(text), ...(settings ? { settings } : {}) });
/** A game made from a set, ready to play. */
export const setGame = (s: MiniSet): MiniGame => ({ game: s.game, title: s.name, items: s.items.map((i) => ({ ...i })), settings: { ...MINI_SETTINGS, ...s.settings } });

export const MINI_SETS: MiniSet[] = [
  // Noughts and crosses
  set('noughts', 'be', 'A1', 'Am, is or are', 'Present forms of be', `
I … tired. = am | is | are
She … a doctor. = is | are | am
We … at home. = are | is | am
It … cold today. = is | are | am
They … my friends. = are | is | am
You … early. = are | is | am
My name … Sam. = is | am | are
I … not hungry. = am | is | are
The dogs … in the garden. = are | is | am
He … from Spain. = is | are | am`),
  set('noughts', 'past', 'A2', 'Irregular past verbs', 'Past simple', `
go = went
see = saw
buy = bought
eat = ate
take = took
make = made
come = came
give = gave
write = wrote
drink = drank
think = thought
find = found`),
  set('noughts', 'plurals', 'A1', 'More than one', 'Irregular plurals', `
one child, two … = children
one man, two … = men
one woman, two … = women
one foot, two … = feet
one tooth, two … = teeth
one mouse, two … = mice
one person, two … = people / persons
one knife, two … = knives
one baby, two … = babies
one box, two … = boxes`),
  set('noughts', 'comparatives', 'A2', 'Comparatives', 'Short and long forms', `
big = bigger
good = better
bad = worse
happy = happier
easy = easier
far = further / farther
hot = hotter
expensive = more expensive
useful = more useful
thin = thinner
interesting = more interesting`),
  set('noughts', 'prepositions', 'A2', 'In, on or at', 'Time and place', `
… Monday = on | in | at
… seven o’clock = at | on | in
… July = in | on | at
… the evening = in | on | at
… 2015 = in | on | at
… my birthday = on | in | at
… night = at | in | on
Wait … the bus stop. = at | on | in
a picture … the wall = on | in | at
She lives … London. = in | on | at
early … the morning = in | on | at`),
  set('noughts', 'participles', 'B1', 'Have you ever …?', 'Past participles', `
Have you ever … sushi? (eat) = eaten
Have you ever … a horse? (ride) = ridden
Have you ever … a bone? (break) = broken
Have you ever … a famous person? (meet) = met
Have you ever … in the sea? (swim) = swum
Have you ever … your phone? (lose) = lost
Have you ever … a song? (write) = written
Have you ever … a tent? (sleep in) = slept in
Have you ever … a lorry? (drive) = driven
Have you ever … up very late? (stay) = stayed`),
  set('noughts', 'collocations', 'B1', 'Make, do, have or take', 'Everyday collocations', `
… a mistake = make | do | take
… your homework = do | make | play
… a photo = take | do | catch
… a decision = make | do | go
… a headache = have | do | make
… the washing-up = do | make | play
… friends with somebody = make | do | take
… a cold = catch | do | make
… progress = make | do | take
… your best in an exam = do | make | take
… a noise = make | do | take
… part in a race = take | make | do`),
  set('noughts', 'families', 'B2', 'Word families', 'Make the noun', `
decide = decision
strong = strength
choose = choice
high = height
grow = growth
able = ability
arrive = arrival
explain = explanation
honest = honesty
long = length
describe = description
weigh = weight`),
  set('noughts', 'reported', 'B2', 'Report it', 'Reported speech', `
“I’m tired.” (She said …)
“I live here.” (He said …)
“We’ve finished.” (They said …)
“I’ll call you.” (She said …)
“I can’t swim.” (He said …)
“Where do you work?” (She asked me …)
“Are you ready?” (They asked us …)
“Don’t be late.” (He told me …)
“I saw your brother.” (She said …)`),
  set('noughts', 'talk', 'A2', 'Say two things about …', 'Speaking warmer', `
your weekend
your best friend
your street
your favourite food
the weather today
your morning
a film you like
your phone
your last holiday`),

  // Odd one out
  set('odd', 'everyday', 'A1', 'Everyday words', 'Food, clothes, places', `
apple, pear, *carrot, banana = It’s a vegetable.
shirt, *kitchen, hat, coat = It’s a room.
mother, sister, aunt, *teacher = It’s a job.
Monday, *July, Friday, Sunday = It’s a month.
bus, train, *station, taxi = It’s a building.
red, green, *seven, blue = It’s a number.
cat, *table, dog, horse = It’s a piece of furniture.
head, hand, *hat, foot = It’s something you wear.`),
  set('odd', 'past', 'A2', 'Verbs in the past', 'Regular or irregular', `
went, saw, *played, took = It’s a regular verb.
walked, *ran, opened, asked = It’s an irregular verb.
wrote, spoke, *will drive, saw = It’s about the future.
*be, eat, drink, make = It has two past simple forms.
got, *getting, made, had = It ends in “-ing”.
went, came, *goed, made = It isn’t a real word.`),
  set('odd', 'countable', 'A2', 'Countable or uncountable?', 'Nouns', `
water, rice, *egg, bread = You can count it.
apple, sandwich, *money, biscuit = You can’t count it.
a cup of, a bottle of, *a loaf of, a glass of = You use it with bread, not with a drink.
many, few, *much, several = You use it with uncountable nouns.
kilo, gram, *litre, tonne = You measure drinks with it.
much, a little, little, *a few = You use it with plural nouns.`),
  set('odd', 'sounds', 'B1', 'Which one sounds different?', 'Sounds and spelling', `
ship, bit, *sheep, chin = It has the vowel in “see”.
food, moon, *foot, school = It has the vowel in “good”.
walked, looked, *wanted, stopped = Its ending is an extra syllable.
know, knee, *king, knife = You say the letter K.
climb, lamb, *club, thumb = You say the letter B.
photo, *hotel, table, paper = The second syllable is stressed.
cats, books, *dogs, maps = Its ending sounds like a Z.`),
  set('odd', 'adjectives', 'B1', 'Adjectives and adverbs', 'Endings and opposites', `
quickly, slowly, *friendly, badly = It ends in “-ly”, but it isn’t an adverb.
bigger, *better, thinner, hotter = It’s an irregular comparative.
colder, warmer, older, *hottest = It’s a superlative.
boring, tiring, *bored, exciting = It says how somebody feels.
useful, helpful, *beautiful, hopeful = Its noun is “beauty”.
happy, kind, fair, *possible = Its opposite begins with “im-”.`),
  set('odd', 'collocations', 'B1', 'Words that go together', 'Verbs and their nouns', `
a photo, a taxi, *a mistake, a break = You make it.
a cake, a plan, *homework, a noise = You do it.
breakfast, a party, *a bus, a chat = You catch it.
angry, lost, *shopping, tired = It follows “go”, not “get”.
time, money, energy, *advice = You can’t spend it.
heavy rain, strong coffee, *strong rain, high price = The two words don’t go together.`),
  set('odd', 'linkers', 'B2', 'Linking words', 'Contrast, reason and result', `
however, although, *therefore, despite = It gives a result.
because, since, as, *although = It gives a contrast.
moreover, in addition, *on the other hand, also = It gives the other side of an argument.
firstly, next, finally, *for instance = It introduces an example.
although, because, if, *despite = A noun follows it, not a full clause.
unless, if, provided that, *so that = It gives a purpose.`),
  set('odd', 'families', 'B2', 'Parts of speech', 'Words that look alike', `
decision, choice, *decide, opinion = It’s a verb.
strength, length, *strong, width = It’s an adjective.
advise, believe, *belief, prove = It’s a noun.
my, your, *ours, their = No noun follows it.
unhappy, unkind, *under, unfair = “Un” isn’t a prefix here.
rewrite, rebuild, *really, reuse = It’s an adverb.`),
  set('odd', 'choose', 'B1', 'More than one answer', 'Give your own reason', `
*shark, *penguin, eagle, parrot = It isn’t a bird. / It can’t fly.
*tea, *ice cream, juice, water = It’s usually hot. / You eat it.
*aeroplane, *bicycle, car, bus = It flies. / It has no engine.
*pilot, *waiter, nurse, doctor = This person travels far for work. / This person works in a restaurant.
*winter, *Monday, spring, autumn = It’s the coldest one. / It isn’t a season.
*letter, *phone call, text message, email = It’s on paper. / You speak.`, { why: 2 }),

  // What’s missing
  set('missing', 'bag', 'A1', 'In my bag', 'Where is and where are', `
a phone
an umbrella
some keys
a pen
an apple
a book
some money
a hat
an orange
a map
some tissues
a bottle`, { frame: 'Where is/are my …?' }),
  set('missing', 'table', 'A1', 'On the table', 'There was and there were', `
a cup
two plates
a spoon
three glasses
a clock
some flowers
a lamp
two books
a box
some biscuits`, { frame: 'There was/were … on the table.' }),
  set('missing', 'next', 'A2', 'Next to what?', 'Prepositions of place', `
a camera
a teapot
an egg
a candle
a ball
a watch
an envelope
a mirror
a basket
a brush
a torch`, { frame: 'There was/were … next to the …', change: 4 }),
  set('missing', 'taken', 'B1', 'Who has taken it?', 'Present perfect', `
the keys
the passport
the tickets
the camera
the letter
the ring
the money
the photograph
the map
the glasses
the diary`, { frame: 'Somebody has taken …' }),
  set('missing', 'moved', 'B1', 'It has been moved', 'Present perfect passive', `
the clock
the vase
the lamp
the statue
the plant
the painting
the radio
the telephone
the cushion
the rug`, { frame: 'The … has/have been moved.', change: 2 }),
  set('missing', 'amounts', 'A2', 'Some shopping', 'Things you can buy', `
some rice
some eggs
some milk
some tomatoes
some bread
some cheese
some grapes
some honey
some onions
some butter
some potatoes`, { frame: 'There was/were … in the basket.' }),
  set('missing', 'verbs', 'A2', 'Verbs we know', 'Everyday collocations', `
make a cake
do the shopping
take a photo
have a shower
catch a bus
ride a bike
tell a story
play the piano
read a map
send an email`, { by: 0 }),
  set('missing', 'words', 'B2', 'Words for a discussion', 'Useful phrases', `
to some extent
as a result
on the whole
in the long run
above all
in other words
by contrast
for instance
at first sight
in theory`, { change: 3 }),
  set('missing', 'was', 'B1', 'It used to be here', 'Used to', `
a garden
a cinema
a bridge
a bakery
a fountain
a market
a library
a car park
a statue
a playground
a bus stop`, { frame: 'There used to be … next to the …', change: 4 }),
  // Track dash
  set('track', 'be', 'A1', 'The verb be', 'Am, is or are', `
am | is | are = I … tired.
is | are | am = She … a doctor.
are | is | am = We … at home.
is | are | am = It … cold today.
are | is | am = They … my friends.
are | am | is = You … early.
is | are | am = My brother … ten.
are | is | am = The shops … open.
am | is | are = I … not hungry.
is | are | am = This bag … heavy.`),
  set('track', 'articles', 'A1', 'A, an or no word', 'Articles', `
an | a | no word = I’d like … apple.
a | an | no word = She is … teacher.
no word | a | an = I drink … milk every day.
an | a | no word = It takes … hour.
a | an | no word = It is … useful book.
no word | a | an = We love … music.
an | a | no word = That is … old house.
no word | a | an = They have … two cats.
a | an | no word = Is there … bank near here?
an | a | no word = It was … easy test.`),
  set('track', 'past', 'A2', 'Yesterday', 'Irregular past', `
went | goed | gone = We … to the beach yesterday.
bought | buyed | buying = She … a new coat last week.
saw | seen | seed = I … a good film on Friday.
ate | eated | eaten = They … lunch in the park.
took | taked | taken = He … a lot of photos.
wrote | writed | written = I … her a long email.
made | maked | making = We … a cake together.
came | comed | come = My cousins … to stay last June.
left | leaved | lefted = The train … at six.
caught | catched | caughted = She … the last bus.`),
  set('track', 'time', 'A2', 'Time words: in, on or at', 'Prepositions of time', `
on | in | at = The class is … Monday.
at | on | in = I get up … seven o’clock.
in | on | at = It is hot here … July.
on | in | at = We have a party … my birthday.
in | at | on = She was born … 2015.
at | in | on = The owls come out … night.
in | on | at = I have coffee … the morning.
on | at | in = They arrive … 3 May.
at | in | on = Let’s meet … lunchtime.
in | on | at = The leaves fall … autumn.`),
  set('track', 'amounts', 'A2', 'Much, many or a lot of', 'How much, how many', `
much | many | a few = How … water do you drink?
many | much | a little = How … eggs do we need?
a little | a few | many = There is only … milk left.
a few | a little | much = I have … good friends here.
any | many | a = We don’t have … rice.
some | a | an = Can I have … advice?
much | many | a few = There isn’t … time.
many | much | a little = Are there … tourists in winter?
is | are | have = There … some furniture in the van.
are | is | has = There … a few chairs outside.`),
  set('track', 'comparatives', 'A2', 'Bigger, better, more', 'Comparing things', `
bigger | biggest | big = An elephant is … than a horse.
better | gooder | best = This phone is … than my old one.
the tallest | the taller | tallest = He is … person in the family.
more useful | usefuller | most useful = A map is … than a photo.
worse | badder | worst = The rain is … than yesterday.
happier | happiest | happily = She looks … than before.
as | so | than = My room is as small … yours.
than | that | then = Trains are quicker … buses.
the most | the more | more = It was … interesting day of the trip.
hotter | hottest | hot = It’s … in here than outside.`),
  set('track', 'perfect', 'B1', 'Past simple or present perfect', 'Past or present', `
have lived | lived | live = We … here since 2019.
met | have met | meet = I … her two years ago.
has never flown | never flies | is never flying = He … before. This is his first time.
did you see | have you seen | do you see = What time … the doctor yesterday?
has started | starting | have started = Look. It … to snow.
was | has been | is = The weather … awful last weekend.
for | since | ago = They have been married … ten years.
since | for | ago = She has worked here … March.
yet | already | ago = I haven’t finished ….
just | yet | ever = I’m not hungry. I’ve … eaten.`),
  set('track', 'verb-patterns', 'B1', 'To do or doing', 'Verb patterns', `
going | to go | go = I enjoy … for long walks.
to help | helping | help = She offered … us.
waiting | to wait | wait = I don’t mind … a little longer.
to buy | buying | buy = We decided … the smaller car.
making | to make | make = Please avoid … a noise.
to see | seeing | see = I hope … you soon.
working | to work | work = He finished … at nine.
stay | to stay | staying = Mum let us … up late.
to be | being | be = They agreed … here at six.
hearing | to hear | hear = I look forward to … from you.`),
  set('track', 'collocations', 'B1', 'Make, do or take', 'Collocations', `
make | do | go = We need to … a decision today.
do | make | go = Who can … the washing-up tonight?
take | go | make = Can you … a photo of us?
make | do | take = Everybody can … a mistake.
do | make | go = I have to … some research for my project.
take | do | make = Let’s … a break for ten minutes.
make | take | do = You will … progress if you practise.
do | take | make = Just … your best in the exam.
take | make | do = She wants to … part in the race.
make | do | go = Please … an effort to come.`),
  set('track', 'conditionals', 'B2', 'If things were different', 'Conditionals', `
would have called | will call | call = If I had known, I … you.
had | would have | have = If I … more time, I would learn to paint.
boils | would boil | boiled = If you heat water to 100 degrees, it ….
unless | if | as long as = You won’t pass … you revise.
had left | left | would leave = We would have caught it if we … earlier.
were | am | would be = If I … you, I would say sorry.
might | must | mustn’t = Take a coat. It … rain later.
in case | despite | during = Take an umbrella … it rains.
hadn’t eaten | didn’t eat | wouldn’t eat = I wouldn’t feel ill now if I … so much last night.
provided | unless | even = You can borrow it … that you bring it back.`),
  // Top prize: ten questions, from easy to hard. The first answer is the right one; the others are mixed in.
  set('ladder', 'first-english', 'A1', 'First steps', 'Be, have, can and short questions', `
am | is | are | be = My name’s Rosa and I ___ from Chile.
is | are | am | be = This ___ my brother, Leo.
has | have | having | haves = My sister ___ a small black dog.
can | is | does | has = Tom ___ swim, but he can’t dive.
in | on | at | to = My birthday is ___ June.
Where | Who | What | When = ___ do you live? In Oslo.
these | this | that | it = Are ___ your keys?
doesn’t | don’t | isn’t | aren’t = She ___ like coffee.
some | any | a | an = There are ___ apples on the table.
How much | How many | How old | How long = ___ is this jacket? Forty euros.`, { shuffle: false }),
  set('ladder', 'past', 'A2', 'Back in time', 'Past forms', `
went | goed | go | gone = We ___ to the cinema last night.
was | were | is | did = It ___ very cold yesterday.
didn’t | don’t | wasn’t | haven’t = I ___ see you at the party last night.
Did | Do | Was | Have = ___ you sleep well last night?
bought | buyed | buy | brought = She ___ a new phone last week.
were | was | are | did = Where ___ you at six o’clock?
was cooking | have cooked | cook | am cooking = I ___ dinner when the lights went out.
heard | hear | was hearing | have heard = We were watching TV when we ___ a loud noise.
used to | use to | was used | usually = My grandad ___ live on a farm.
while | during | until | for = He read a book ___ he was waiting for the bus.`, { shuffle: false }),
  set('ladder', 'mixed', 'B1', 'A bit of everything', 'Mixed grammar', `
better | gooder | more good | best = This café is ___ than the one near work.
has lived | lives | is living | lived = She ___ in Lisbon since 2019.
for | since | during | from = We’ve known each other ___ ten years.
who | which | whose | what = That’s the man ___ helped me with my bags.
should | must to | ought | have = You look tired. You ___ go to bed early.
is made | makes | is making | made = This cheese ___ in France.
will | am going | would | do = The phone’s ringing. I ___ answer it.
said | told | spoke | asked = Marta ___ that she was busy.
had | would have | have | having = If I ___ more time, I’d learn to cook.
used to | use to | am used | was using = There ___ be a park here, but now it’s a car park.`, { shuffle: false }),
  set('ladder', 'words', 'B1', 'The right word', 'Words that are often mixed up', `
borrow | lend | give | rent = Can I ___ your pen for a minute?
journey | travel | travels | travelling = It was a long ___, so we slept on the train.
advice | advise | advices | suggest = She gave me some good ___ about the interview.
remind | remember | memorise | forget = Please ___ me to call the dentist.
miss | lose | drop | waste = Hurry up, or we’ll ___ the bus.
quite | quiet | quit | quietly = The film was ___ good, but a little long.
recipe | receipt | menu | prescription = I need the ___ for that chocolate cake.
fun | funny | enjoy | amused = We had a lot of ___ at the beach.
sensible | sensitive | sensational | sense = Be ___ and take a coat. It’s cold.
actually | actual | eventually | truthful = He looks young, but he’s ___ sixty.`, { shuffle: false }),
  set('ladder', 'upper', 'B2', 'All the way up', 'Mixed grammar and vocabulary', `
despite | although | however | even = We went for a walk ___ the rain.
hadn’t left | don’t leave | wouldn’t leave | haven’t left = If we ___ so late, we would have caught the train.
must have | must | can have | would = The lights are off. They ___ gone out.
being asked | to be asked | be asked | been asked = I don’t mind ___ personal questions.
not to touch | don’t touch | to not touching | not touch = The guard told us ___ the paintings.
whose | who’s | who | which = She’s the author ___ books are in every airport.
to have been stolen | to be stealing | that it was stolen | stole = The painting is thought ___ in the 1970s.
have I | I have | did I | had = Never ___ seen so many people in one place.
as long as | unless | in case | until = You can use my car ___ you drive carefully.
came up with | came down with | caught up with | put up with = In the end, Dana ___ a clever plan.`, { shuffle: false }),
  // Double or nothing
  set('double', 'daily-life', 'A1', 'Every day', 'The present simple', `
gets | get | getting | is get = Lena ___ up at seven.
don’t | doesn’t | aren’t | isn’t = We ___ work on Sundays.
Do | Does | Are | Is = ___ you like tea?
drinks | drink | drinking | is drink = My dad ___ coffee every morning.
goes | go | gos | going = Ben ___ to school by bus.
Does | Do | Is | Are = ___ your sister play tennis?
have | has | having | are = They ___ lunch at one o’clock.
never | ever | no | not = I ___ eat meat. I don’t like it.
on | in | at | to = We play football ___ Saturdays.
doesn’t | don’t | isn’t | not = He ___ watch TV in the morning.`),
  set('double', 'comparing', 'A2', 'Bigger and better', 'Comparatives and superlatives', `
bigger | more big | biggest | big = Your room is ___ than mine.
the oldest | the older | oldest | more old = This is ___ house in the street.
than | that | then | as = My bag is heavier ___ yours.
worse | badder | worst | more bad = The weather today is ___ than yesterday.
more expensive | expensiver | most expensive | expensive = Flying is usually ___ than going by coach.
as | so | than | like = Sam is as tall ___ his father.
the best | the better | best | the most good = It was ___ meal of the whole holiday.
easier | more easy | easiest | easyer = The second test was much ___.
less | fewer | least | little = This phone is ___ expensive than that one.
the furthest | the further | the most far | far = Neptune is ___ planet from the sun.`),
  set('double', 'verb-patterns', 'B1', 'What comes next?', 'Verbs with to or -ing', `
to help | helping | help | helped = She offered ___ me.
going | to go | go | gone = I enjoy ___ for long walks.
to buy | buying | buy | bought = We decided ___ the smaller car.
making | to make | make | made = Please avoid ___ any noise.
being | to be | be | been = He doesn’t mind ___ on his own.
to finish | finishing | finish | finished = I hope ___ this today.
stay | to stay | staying | stayed = Mum let us ___ up late.
opening | to open | open | opened = Would you mind ___ the window?
to post | posting | post | posted = Don’t forget ___ the letter on your way home.
meeting | to meet | meet | met = I’m looking forward to ___ your parents.`),
  set('double', 'prepositions', 'B1', 'Small words', 'Prepositions after verbs and adjectives', `
at | in | on | for = I’m not very good ___ drawing.
for | to | of | at = We waited ___ the bus for an hour.
on | of | in | from = It depends ___ the weather.
in | on | for | about = Are you interested ___ history?
of | from | for | about = My little brother is afraid ___ spiders.
for | from | of | about = This town is famous ___ its bridge.
about | on | for | with = Don’t worry ___ the test.
from | with | of | at = Your answer is different ___ mine.
with | to | at | for = I agree ___ you.
to | for | at | with = She’s married ___ a doctor.`),
  set('double', 'phrasal-verbs', 'B2', 'Up, off and out', 'Phrasal verbs', `
put off | put up | put out | put down = They ___ the match because of the snow.
ran out of | ran into | ran over | ran away = We ___ milk, so I went to the shop.
turned down | turned up | turned into | turned over = She ___ the job because the pay was too low.
get on with | get over | get by | get away with = Do you ___ your new neighbours?
gave up | gave in | gave out | gave away = He ___ smoking three years ago.
look into | look after | look up to | look forward to = The police will ___ the matter.
broke down | broke off | broke into | broke out = Our car ___ on the motorway.
carry on | carry out | carry off | carry over = Sorry to stop you. Please ___.
taken over | taken after | taken off | taken up = The company was ___ by a bigger one.
make up for | make out | make up | make do = I bought her flowers to ___ being late.`),
];
