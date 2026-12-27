import { miniGroup, type MiniItem, type MiniKind } from '../minigames/model';
import { MINI_SETS } from '../minigames/sets';
import type { CardSetTemplate, WordSetTemplate } from './types';

// Ready-made word sets for Minigames. Each is one game's words and clues to change or play as it is. The
// words are everyday ones and every clue is our own. A clue never holds its word, and each has one answer, so a
// set of words plays in every game with clues. In Speed sort the second part is a group. In the sentence games it is
// a clue or the sentence with its mistakes; in the sound games similar words, the stress or an example.

const NOUN: Partial<Record<MiniKind, string>> = { potato: 'topics', noughts: 'questions', odd: 'sets', missing: 'things', track: 'questions', ladder: 'questions', double: 'questions' };
const aboutOf = (level: string, game: MiniKind, items: MiniItem[]) => `${level}, ${items.length} ${NOUN[game] ?? (miniGroup(game) === 'sentences' ? 'sentences' : 'words')}`;
const set = (id: string, name: string, level: string, group: string, game: MiniKind, list: string): WordSetTemplate => {
  const items = list.trim().split('\n').map((l) => { const [w, c] = l.split(' = '); return { w: w.trim(), c: (c ?? '').trim() }; });
  return { app: 'minigames', id, name, level, group, game, items, about: aboutOf(level, game, items) };
};
const EASY = 'A1 and A2', MIDDLE = 'B1', HIGH = 'B2';

const WORDS: WordSetTemplate[] = [
  set('kitchen', 'In the kitchen', 'A1', EASY, 'popup', `
knife = You cut bread with this.
fridge = It keeps milk cold.
plate = You put your dinner on this.
cup = You drink tea from this.
spoon = You eat soup with this.
oven = You bake a cake in this.
sink = You wash the dishes here.
kettle = It boils water.`),
  set('town', 'Around town', 'A2', EASY, 'bridge', `
library = You can borrow books here.
bakery = This shop makes bread and cakes.
museum = You see very old things here.
station = You catch a train here.
bridge = You cross a river on this.
market = People sell fruit and clothes here, often outside.
corner = The place where two streets meet.
crossing = A safe place to walk over the road.`),
  set('jobs', 'Jobs', 'A2', EASY, 'maze', `
nurse = This person looks after people in hospital.
chef = This person cooks in a restaurant.
pilot = This person flies a plane.
farmer = This person grows food and keeps animals.
plumber = This person mends pipes and taps.
waiter = This person brings your food to the table.
dentist = This person looks after your teeth.
builder = This person makes houses.`),
  set('travel', 'Going on a trip', 'B1', MIDDLE, 'bridge', `
luggage = All the bags you take with you.
passport = You show this when you enter another country.
platform = You stand here to wait for a train.
delay = When something leaves later than planned.
journey = Going from one place to another.
booking = You make this to keep a room or a seat.
customs = Officers check your bags here at the airport.
souvenir = You bring this home to remember a place.`),
  set('feelings', 'How people feel', 'B1', MIDDLE, 'popup', `
nervous = Worried about something that is going to happen.
proud = Pleased with something you have done well.
jealous = Unhappy because you want what someone else has.
exhausted = Very, very tired.
curious = Wanting to know more about something.
embarrassed = Feeling your face go red after a silly mistake.
grateful = Wanting to say thank you.
disappointed = Sad because something was not as good as you hoped.`),
  set('countable', 'Can you count it?', 'A2', EASY, 'sort', `
rice = Uncountable
bottle = Countable
luggage = Uncountable
chair = Countable
advice = Uncountable
ticket = Countable
furniture = Uncountable
suitcase = Countable
money = Uncountable
coin = Countable
homework = Uncountable
sandwich = Countable`),
  set('verbs', 'Gerund or infinitive?', 'B1', MIDDLE, 'sort', `
enjoy = Verb + -ing
decide = Verb + to
avoid = Verb + -ing
hope = Verb + to
finish = Verb + -ing
agree = Verb + to
suggest = Verb + -ing
refuse = Verb + to
mind = Verb + -ing
promise = Verb + to
imagine = Verb + -ing
manage = Verb + to`),
  set('home', 'Moving house', 'B1', MIDDLE, 'maze', `
rent = Money you pay each month to live somewhere.
landlord = The person who owns the flat you live in.
neighbour = Someone who lives next door.
furniture = Tables, chairs, beds and so on.
suburb = An area where people live, outside the centre of a city.
balcony = You can sit outside here, above the ground floor.
ceiling = Look up in any room and you see this.
deposit = Money you pay first and may get back later.`),
  set('work', 'At work', 'B2', HIGH, 'bridge', `
deadline = The latest time you can finish something.
overtime = Extra hours you are paid for.
colleague = Someone you share an office or a team with.
promotion = A move to a more important position.
workload = The amount you have to do.
shift = A set period of hours, such as nights.
redundant = Losing your job because it is no longer needed.
agenda = A list of what a meeting will cover.`),
  set('news', 'In the news', 'B2', HIGH, 'maze', `
headline = The large words at the top of a story.
source = Where a piece of information comes from.
biased = Showing only one side unfairly.
evidence = Facts that help to prove something.
campaign = A planned set of actions to change something.
survey = Questions put to many people to learn what they think.
trend = A general change in one direction.
statement = Something said officially and in public.`),
  set('exact', 'More exact words', 'B2', HIGH, 'popup', `
reluctant = Not really wanting to do something.
thorough = Done carefully, with nothing missed.
vague = Not clear or not detailed.
genuine = Real, not pretended.
abrupt = Sudden and unexpected.
tedious = Long, slow and boring.
crucial = Extremely important.
scarce = Hard to find because there is so little.`),
  set('weekend', 'At the weekend', 'A1', EASY, 'balloon', `
swim = Move through water with your arms and legs.
cook = Make a meal.
sleep = Rest in bed with your eyes closed.
shop = Go out and buy things.
read = Look at the words in a book.
sing = Make music with your voice.
draw = Make a picture with a pencil.
dance = Move your body to music.`),
  set('character', 'What are they like?', 'B1', MIDDLE, 'balloon', `
generous = Happy to give time or money to others.
patient = Able to wait without getting angry.
stubborn = Never wants to change their mind.
reliable = Always does what they promise.
shy = Nervous about talking to new people.
honest = Always tells the truth.
bossy = Often tells other people what to do.
ambitious = Wants very much to be successful.`),
  set('weather', 'What is it like outside?', 'A2', EASY, 'fruit', `
fog = A thick cloud near the ground. You can’t see far.
storm = Strong wind and heavy rain, often with thunder.
snow = It falls from the sky and is white and soft.
rainbow = Many colours in the sky after rain.
lightning = A sudden bright light in the sky.
sunshine = Bright light and warmth on a clear day.
ice = Water that is frozen hard.
breeze = A light and pleasant wind.`),
  set('money', 'Money matters', 'B1', MIDDLE, 'fruit', `
bargain = Something good that costs less than usual.
refund = The money a shop gives back to you.
debt = Money that you owe to somebody.
receipt = The piece of paper that shows what you paid for.
salary = The money you earn from your job every month.
budget = A plan for how to spend your money.
tax = Money that everybody pays to the government.
rent = What you pay every month to live in somebody’s flat.`),
  set('day', 'An ordinary day', 'A1', EASY, 'train', `
I get up at seven. / At seven I get up. = the morning
She has coffee for breakfast. / For breakfast she has coffee. = food and drink
We don’t work on Sundays. / On Sundays we don’t work. = the weekend
He never drives to work. = how often
What time do you go to bed? = a question
They live near the station. = home
Does your brother play tennis? = a question about family
My sister is reading a book. = now`),
  set('indirect', 'Ask politely', 'B1', MIDDLE, 'train', `
Could you tell me where the station is? = a place
Do you know what time it opens? = a time
I wonder if they’ve already left. / I wonder if they’ve left already. = not sure
Would you mind closing the window? = a request
Can you tell me how much it costs? = a price
I’d like to know why she left. = a reason`),
  set('small-mistakes', 'Small mistakes', 'A2', EASY, 'bugs', `
She goes to work by bus. = She go to work by bus.
There are two chairs in the kitchen. = There is two chairs in the kitchen.
I didn’t see him yesterday. = I didn’t saw him yesterday.
He is taller than his father. = He is more tall than his father.
We are going to visit Rome. = We going to visit Rome.
How much money do you have? = How many money do you have?
I have lived here since 2019. = I live here since 2019.
They listen to music every day. = They listen music every day.`),
  set('email-mistakes', 'Before you send it', 'B2', HIGH, 'bugs', `
I look forward to hearing from you. = I look forward to hear from you.
We discussed the problem on Monday. = We discussed about the problem on Monday.
I would appreciate your advice. = I would appreciate your advices.
Despite the rain, we finished on time. = Despite of the rain, we finished on time.
She suggested moving the meeting. = She suggested to move the meeting.
Please find the report attached. = Please find the report attach.`),
  set('directions', 'How do I get there?', 'A2', EASY, 'echo', `
Go straight on for two minutes.
Turn left at the bank.
It’s next to the post office.
Take the second road on the right.
You can’t miss it.
Is there a bus stop near here?`),
  set('fast', 'Said quickly', 'B1', MIDDLE, 'echo', `
What are you going to do?
I should have told you earlier.
Do you want a cup of tea?
She must have left her keys at home.
Have you ever been to Scotland?
There’s a lot of traffic at the moment.`),
  set('short-long', 'Ship or sheep?', 'A2', EASY, 'safari', `
ship = sheep, shop
live = leave, love
bin = bean, ban
full = fool, fall
pull = pool, pill
sit = seat, set
fill = feel, fell
hit = heat, hat`),
  set('consonants', 'Sounds at the start', 'B1', MIDDLE, 'safari', `
thin = tin, sin, fin
vest = west, best
light = right, night
pear = bear, fair
cheap = sheep, jeep
yellow = jello, mellow
three = tree, free
rice = lice, nice`),
  set('strong-syllable', 'Where is the stress?', 'A2', EASY, 'drums', `
banana = ba-NA-na
hotel = ho-TEL
computer = com-PU-ter
hospital = HOS-pi-tal
tomorrow = to-MOR-row
problem = PROB-lem
expensive = ex-PEN-sive
restaurant = RES-tau-rant`),
  set('stress-moves', 'The stress moves', 'B2', HIGH, 'drums', `
photograph = PHO-to-graph
photographer = pho-TO-gra-pher
photographic = pho-to-GRA-phic
economy = e-CON-o-my
economic = e-co-NOM-ic
politics = POL-i-tics
political = po-LIT-i-cal
politician = pol-i-TI-cian`),
  set('topics', 'Name some …', 'A2', EASY, 'potato', `
Things in a kitchen = a spoon
Things you do before breakfast = get up
Animals that can swim = a duck
Jobs in a hospital = a nurse
Things that are cold = ice
Clothes for winter = a scarf`),
  set('talking-topics', 'Quick answers', 'B1', MIDDLE, 'potato', `
Reasons to be late = I missed the bus
Ways to save money = walk to work
Things to say when you disagree = I’m not so sure
Things you can’t buy = time
Words that go with “make” = a decision
Things people worry about = exams`),
];
const ALL_SETS: WordSetTemplate[] = [...WORDS,
  ...MINI_SETS.map((s): WordSetTemplate => ({ app: 'minigames', id: s.id, name: s.name, level: s.level, group: s.level === 'B2' ? HIGH : s.level === 'B1' ? MIDDLE : EASY, game: s.game, items: s.items, settings: s.settings, about: `${s.about}. ${aboutOf(s.level, s.game, s.items)}` })),
];

// The Minigames page offers two sets for every game, an easier one first. The other classroom sets are in the game's own list (Ready-made sets).
const OFFERED = ['kitchen', 'feelings', 'town', 'travel', 'jobs', 'home', 'countable', 'verbs', 'weekend', 'character', 'weather', 'money', 'day', 'indirect', 'small-mistakes', 'email-mistakes', 'directions', 'fast', 'short-long', 'consonants', 'strong-syllable', 'stress-moves', 'topics', 'talking-topics',
  'noughts-past', 'noughts-collocations', 'odd-everyday', 'odd-collocations', 'missing-bag', 'missing-taken', 'track-past', 'track-conditionals', 'ladder-first-english', 'ladder-mixed', 'double-comparing', 'double-phrasal-verbs'];
export const WORD_SETS = ALL_SETS.filter((t) => OFFERED.includes(t.id));

/** The sets that are a word and its meaning, as flashcards too. */
const CLUE_GAMES: MiniKind[] = ['bridge', 'popup', 'maze', 'balloon', 'fruit'];
export const CARD_SETS: CardSetTemplate[] = ALL_SETS.filter((t) => CLUE_GAMES.includes(t.game) && t.items.every((i) => i.w && i.c))
  .map(({ id, name, level, group, items }) => ({ app: 'flashcards', id, name, level, group, items, about: `${level}, ${items.length} cards` }));

/** The words a new game of this kind opens with: Jobs where a clue is asked, else the game's first set. */
export const sampleSet = (game: MiniKind): WordSetTemplate => WORD_SETS.find((t) => (CLUE_GAMES.includes(game) ? t.id === 'jobs' : t.game === game))!;
