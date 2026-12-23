// The ten reading looks, each with a short text of our own, as the editor saves them.
const t = (text) => (text ? [{ type: 'text', text }] : []);
export const p = (text) => ({ type: 'paragraph', content: typeof text === 'string' ? t(text) : text });
export const l = (as, text = '') => ({ type: 'boxLine', attrs: { as }, content: t(text) });
export const part = (content, kind = 'item', src = '', alt = '') => ({ type: 'textBoxPart', attrs: { kind, src, alt }, content });
const svg = (inner, w = 800, h = 600) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inner}</svg>`);
export const PHOTO = svg('<rect width="800" height="600" fill="#a9c4d3"/><circle cx="590" cy="150" r="60" fill="#f7ead0"/><path d="M0 420L180 250L330 390L520 210L800 430V600H0z" fill="#7f979c"/><path d="M0 500Q240 420 440 490T800 460V600H0z" fill="#56695b"/>');
export const FACE = (back, coat) => svg(`<rect width="400" height="400" fill="${back}"/><circle cx="200" cy="160" r="72" fill="#e3b796"/><path d="M122 152a78 78 0 0 1 156 0q-34-44-78-44t-78 44z" fill="#4a3a30"/><path d="M60 400q14-138 140-138t140 138z" fill="${coat}"/>`, 400, 400);
export const box = (style, attrs, more, content) => ({ type: 'textBox', attrs: { style, tone: 'grey', label: '', meta: '', side: 'left', symbol: '', numbering: 'none', width: 'full', src: '', ...attrs, more }, content });

export const LOOKS = {
  feature: box('feature', { tone: 'sand', label: 'The town that switched off', meta: 'Life', src: PHOTO }, { intro: 'For one week, a small town put its phones in a drawer. We went to find out what happened next.', byline: 'Words by Ella Moss', credit: 'Photo: Sam Price', alt: 'Hills in the evening' }, [
    p('On Monday morning the high street was very quiet. Nobody was looking down. People at the bus stop were talking to each other.'),
    p('“It felt strange,” says Megan, who runs the café. “Then it felt nice. My customers stayed longer and they laughed more.”'),
    p('The idea came from the school. The learners asked their parents to try one week without screens, and three hundred families said yes.'),
    p('By Friday the library had lent more books than in the whole of the month before. Not everybody was happy. The taxi drivers lost work, and one shop closed early.'),
    p('Will they do it again? “Yes,” says Megan, “but next time in the summer.”')]),
  cutting: box('cutting', { label: 'Girl, 12, finds 200-year-old coin on beach', meta: 'Tuesday 14 March' }, { paper: 'The Harbour News', extra: 'Local news', price: '40p', byline: 'By Tom Reed' }, [
    p('A schoolgirl has found a silver coin from 1820 on North Beach. Isla Grant was walking her dog on Sunday when she saw something shiny in the sand.'),
    p('“I nearly threw it back in the sea,” she said. “I thought it was a button.”'),
    p('Her father took the coin to the museum, where experts said that it was more than 200 years old. It probably came from a ship that sank in a storm.'),
    p('Isla has given the coin to the museum. Visitors can see it from next week.')]),
  interview: box('interview', { tone: 'sage', label: '“I learned to cook at forty”', meta: 'Interview', src: FACE('#ddd6cb', '#9a5130') }, { intro: 'Marta Silva never cooked until she was forty. Now she teaches cooking classes in three cities.', caption: 'Marta in her kitchen', credit: 'Photo: Jo Lane' }, [
    part([l('title', 'You started late. What changed?'), p('My children left home and the house was quiet. I had to eat, so I bought a cookbook.')]),
    part([l('title', 'What was the first thing you made?'), p('Tomato soup. It was terrible! But I tried again the next day, and the day after that.')]),
    part([l('title', 'What do you tell people who can’t cook?'), p('Start with one dish. Make it ten times. Then you can cook.')])]),
  profiles: box('profiles', { tone: 'sage', label: 'the night workers', meta: 'Meet' }, null, [
    part([l('title', 'Joe'), l('note', '52 · Bus driver · Leeds'), p('At 3 a.m. people tell you their whole life story. I listen and I drive.')], 'item', FACE('#ddd6cb', '#4e6b55'), 'A man in a green coat'),
    part([l('title', 'Amira'), l('note', '29 · Nurse · Cardiff'), p('My favourite moment is the sunrise. The ward is quiet and I can drink my tea.')], 'item', FACE('#d6dcd7', '#2f4a78'), 'A woman in a blue coat'),
    part([l('title', 'Kofi'), l('note', '41 · Baker · York'), p('The town is asleep, but the bakery smells wonderful.')], 'item', FACE('#dcd5d9', '#9a5130'), 'A man in a brown coat')]),
  quiz: box('quiz', { tone: 'rose', label: 'good listener?', meta: 'Are you a' }, { intro: 'Read the questions and choose a, b or c. Then read your result.' }, [
    part([l('title', 'A friend is telling you a long story. You…'), l('option', 'listen to the end.'), l('option', 'look at your phone.'), l('option', 'tell your own story.')]),
    part([l('title', 'In a group, you usually…'), l('option', 'ask questions.'), l('option', 'say nothing.'), l('option', 'do most of the talking.')]),
    part([l('title', 'Someone looks sad. You…'), l('option', 'ask what is wrong.'), l('option', 'wait for them to speak.'), l('option', 'make a joke.')]),
    part([p('People love talking to you. You notice small things.')], 'result'),
    part([p('You are there, but your head is somewhere else.')], 'result'),
    part([p('You’re fun to be with. Try to ask one more question.')], 'result')]),
  review: box('review', { tone: 'rose', label: 'The Long Way Home', meta: 'Film review', src: PHOTO }, { rating: 4, extra: 'Drama · 1 hour 58 minutes', byline: 'Reviewed by Nina Cole', verdict: 'A slow start, but the ending is worth it.' }, [
    p('Two brothers haven’t spoken for ten years. When their father dies, they have to drive his old car across Scotland together.'),
    p('The first half is slow, and there are too many shots of rain. But the actors are excellent, and the last twenty minutes made me cry.')]),
  guide: box('guide', { tone: 'sky', label: 'Lisbon', meta: '48 hours in', src: PHOTO }, { extra: 'City breaks', caption: 'The view from the castle' }, [
    part([l('title', 'Ride the old tram'), p('It climbs the hills through the oldest parts of the city.'), l('note', 'Go before nine to get a seat.')]),
    part([l('title', 'Eat a custard tart'), p('Every café sells them. Have one warm, with a strong coffee.'), l('note', 'Buy six. You’ll want them later.')]),
    part([l('title', 'Watch the sunset'), p('Walk up to a viewpoint in the evening. There is often music.'), l('note', 'Take a jumper. It gets windy.')])]),
  postcard: box('postcard', { tone: 'sky', label: 'Cornwall', meta: 'Greetings from', src: PHOTO }, { address: 'Mrs J. Morgan\n14 Park Road\nYork\nYO1 7HH', extra: 'Penzance\n12 Aug' }, [
    p('Dear Grandma,'), p('We’re having a lovely time in Cornwall. The sea is cold, but we swim every day. Yesterday we saw a seal!'), p('See you soon,'), p('Lily x')]),
  ads: box('ads', {}, { strips: true }, [
    part([l('title', 'For sale'), p('Boy’s bike. Blue. Only used for one summer. £60 or best offer.'), l('note', 'Call Dan 01632 960 114')]),
    part([l('title', 'Lost cat'), p('Grey and white, very friendly. Answers to Biscuit. Lost near Elm Street on Friday.'), l('note', 'Please call. Reward.')]),
    part([l('title', 'Room to rent'), p('Quiet house near the station. No smokers. £450 a month, bills included.'), l('note', 'Email Priya')]),
    part([l('title', 'Guitar lessons'), p('Beginners welcome. My place or yours.'), l('note', 'Text Leo')])]),
  menu: box('menu', { tone: 'sage', label: 'The Corner Café' }, { extra: 'Open every day, 8 till 5' }, [
    part([l('title', 'Breakfast'), l('dish', 'Porridge'), l('price', '4.00'), l('desc', 'With honey and fruit'), l('dish', 'Eggs on toast'), l('price', '6.50'), l('desc', 'Poached, fried or scrambled')]),
    part([l('title', 'Lunch'), l('dish', 'Soup of the day'), l('price', '5.00'), l('desc', 'Ask us what it is today'), l('dish', 'Cheese sandwich'), l('price', '4.80'), l('desc', 'With pickle or tomato')]),
    part([l('title', 'Drinks'), l('dish', 'Tea'), l('price', '2.00'), l('desc', 'English breakfast or green'), l('dish', 'Coffee'), l('price', 'from £2.50')])]),
};
export const EMAIL_WINDOW = box('email', { label: 'Greetings from Lisbon', meta: 'Sara Dias' }, { look: 'window', extra: 'to Tom · 09:14' }, [p('Hi Tom,'), p('The weather is great and the food is even better. See you on Monday.'), p('Sara')]);
export const OLD_SPEECH = { type: 'textBox', attrs: { style: 'speech', tone: 'sky', label: 'Ana', meta: '', side: 'right', symbol: '' }, content: [p('An old speech bubble.')] };
