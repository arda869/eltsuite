import { MINI_SETTINGS, type MiniGame, type MiniItem, type MiniKind, type MiniSettings } from './model';

// Ready-made sets for the classroom games: a teacher takes one and plays, or changes it. All of it is our own, in British English.
// One line is one item, with its answer or reason after “ = ”. Choices stand between lines, the right one first; the odd one has a star.

export type MiniSet = { id: string; game: MiniKind; name: string; level: 'A1' | 'A2' | 'B1' | 'B2'; about: string; items: MiniItem[]; settings?: Partial<MiniSettings> };
const lines = (text: string): MiniItem[] => text.trim().split('\n').map((l) => { const at = l.indexOf(' = '); return at < 0 ? { w: l.trim(), c: '' } : { w: l.slice(0, at).trim(), c: l.slice(at + 3).trim() }; });
const set = (game: MiniKind, id: string, level: MiniSet['level'], name: string, about: string, text: string, settings?: Partial<MiniSettings>): MiniSet => ({ id: `${game}-${id}`, game, name, level, about, items: lines(text), ...(settings ? { settings } : {}) });
/** A game made from a set, ready to play. */
export const setGame = (s: MiniSet): MiniGame => ({ game: s.game, title: s.name, items: s.items.map((i) => ({ ...i })), settings: { ...MINI_SETTINGS, ...s.settings } });

export const MINI_SETS: MiniSet[] = [
  // Noughts and crosses
  set('noughts', 'be', 'A1', 'Am, is or are', 'The verb be', `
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
one person, two … = people
one knife, two … = knives
one baby, two … = babies
one box, two … = boxes`),
  set('noughts', 'comparatives', 'A2', 'Comparatives', 'Bigger, better, more useful', `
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
  set('noughts', 'prepositions', 'A2', 'In, on or at', 'Prepositions of time and place', `
… Monday = on | in | at
… seven o’clock = at | on | in
… July = in | on | at
… the weekend = at / on
… 2015 = in | on | at
… my birthday = on | in | at
… night = at | in | on
… the bus stop = at | on | in
… the wall = on | in | at
… a box = in | at | on
… the morning = in | on | at`),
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
… a mistake = make | do | have
… your homework = do | make | take
… a photo = take | do | have
… a decision = make | do | have
… a break = take / have
… the washing-up = do | make | take
… friends = make | do | take
… a shower = have / take
… progress = make | do | have
… your best = do | make | take
… a noise = make | do | take
… part = take | make | do`),
  set('noughts', 'families', 'B2', 'Word families', 'Make the noun', `
decide = decision
strong = strength
choose = choice
high = height
grow = growth
able = ability
arrive = arrival
fail = failure
honest = honesty
long = length
behave = behaviour
weigh = weight`),
  set('noughts', 'reported', 'B2', 'Report it', 'Reported speech, said aloud', `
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
  set('odd', 'everyday', 'A1', 'Everyday words', 'Food, clothes, places and people', `
apple, pear, *carrot, orange = It’s a vegetable.
shirt, *kitchen, shoes, coat = It’s a room.
mother, brother, aunt, *teacher = It’s a job.
Monday, *July, Friday, Sunday = It’s a month.
bus, train, *station, taxi = It’s a building.
red, green, *seven, blue = It’s a number.
cat, *table, dog, horse = It’s a piece of furniture.
head, hand, *hat, foot = It’s something you wear.`),
  set('odd', 'past', 'A2', 'Verbs in the past', 'Regular and irregular verbs', `
went, saw, *played, took = It’s a regular verb.
walked, *ran, opened, asked = It’s an irregular verb.
wrote, spoke, *will drive, saw = It’s about the future.
*be, eat, drink, make = It has two past simple forms.
got, *getting, made, had = It ends in “-ing”.
went, came, *goed, made = It isn’t a real word.`),
  set('odd', 'countable', 'A2', 'Can you count it?', 'Countable and uncountable nouns', `
water, rice, *egg, bread = You can count it.
apple, sandwich, *money, biscuit = You can’t count it.
a cup of, a bottle of, *a loaf of, a glass of = You use it with bread, not with a drink.
many, few, *much, several = You use it with uncountable nouns.
kilo, gram, *litre, tonne = You measure drinks with it.
much, a little, little, *a few = You use it with plural nouns.`),
  set('odd', 'sounds', 'B1', 'Which one sounds different?', 'Vowels, endings and silent letters', `
ship, bit, *sheep, chin = It has the vowel in “see”.
food, moon, *foot, school = It has the vowel in “good”.
walked, looked, *wanted, stopped = Its ending is an extra syllable.
know, knee, *king, knife = You say the letter K.
climb, lamb, *club, thumb = You say the letter B.
photo, *hotel, table, paper = The second syllable is stressed.
cats, books, *dogs, maps = Its ending sounds like a Z.`),
  set('odd', 'adjectives', 'B1', 'Adjectives and adverbs', 'Endings, comparatives and opposites', `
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
time, money, energy, *advice = You give it or follow it.
heavy rain, strong coffee, *strong rain, high price = The two words don’t go together.`),
  set('odd', 'linkers', 'B2', 'Linking words', 'Contrast, reason and result', `
however, although, *therefore, despite = It gives a result.
because, since, as, *while = It means “at the same time”.
moreover, in addition, *on the other hand, also = It gives the other side of an argument.
firstly, next, finally, *for instance = It introduces an example.
although, because, if, *despite = A noun follows it, not a full clause.
unless, if, provided that, *so that = It gives a purpose.`),
  set('odd', 'families', 'B2', 'Parts of speech', 'Nouns, verbs and adjectives that look alike', `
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
  set('missing', 'amounts', 'A2', 'Some shopping', 'Countable and uncountable nouns', `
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
  set('missing', 'verbs', 'A2', 'Verbs we know', 'Collocations with everyday verbs', `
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
];
