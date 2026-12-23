import type { MiniKind } from '../minigames/model';
import type { WordSetTemplate } from './types';

// Ready-made word sets for Minigames. Each is one game's words and clues to change or play as it is. The
// words are everyday ones and every clue is our own. A clue never holds its word, and one word to an answer,
// so a set
// plays in every game with clues. In Speed sort the second part is a group, not a clue.

const set = (id: string, name: string, level: string, group: string, game: MiniKind, list: string): WordSetTemplate => {
  const items = list.trim().split('\n').map((l) => { const [w, c] = l.split(' = '); return { w: w.trim(), c: c.trim() }; });
  return { app: 'minigames', id, name, level, group, game, items, about: `${level}, ${items.length} words` };
};
const EASY = 'A1 and A2', MIDDLE = 'B1', HIGH = 'B2';

export const WORD_SETS: WordSetTemplate[] = [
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
bakery = You buy fresh bread here.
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
apple = Countable
water = Uncountable
chair = Countable
advice = Uncountable
ticket = Countable
furniture = Uncountable
suitcase = Countable
money = Uncountable
coin = Countable
bread = Uncountable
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
];
