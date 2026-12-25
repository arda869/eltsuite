import type { JSONContent } from '@tiptap/core';
import type { ReactNode } from 'react';
import { BoxFrame, type BoxAttrs } from './TextBox';
import { BoxMedia, countPieces, ReadingContent } from './ReadingFrame';
import { isReading, line, para, piece, READING, type BoxMore, type ReadingStyle } from './readingLooks';

// The pictures in the Add window for the reading texts: the text box itself, small, with a little text in
// it. They are drawn by the same code learners see, so they never show a look the app doesn't have.

const photo = (sky: string, land: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice"><rect width="400" height="300" fill="${sky}"/><circle cx="300" cy="80" r="34" fill="#f6e7c4"/><path d="M0 210L90 130L170 200L260 110L400 220V300H0z" fill="${land}"/><path d="M0 250Q120 215 220 245T400 235V300H0z" fill="#5e6f60"/></svg>`);
const face = (back: string, coat: string) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${back}"/><circle cx="60" cy="48" r="22" fill="#e3b796"/><path d="M36 46a24 24 0 0 1 48 0q-10-14-24-14T36 46z" fill="#4a3a30"/><path d="M18 120q4-42 42-42t42 42z" fill="${coat}"/></svg>`);
const PHOTO = photo('#b9cfdb', '#8aa0a4');

type Sample = { attrs?: Partial<BoxAttrs>; more?: BoxMore; content: JSONContent[] };
const SAMPLES: Record<string, Sample> = {
  box: { attrs: { label: 'Before you read', tone: 'sand' }, content: [para('Look at the title. What do you think the text is about? Tell a partner.')] },
  exam: { attrs: { label: 'Write about a trip' }, content: [para('Say where you went, who you went with and what you did there.')] },
  notebook: { attrs: { label: 'Monday 3rd May' }, content: [para('Today I got up late and missed the bus. I walked to school in the rain.')] },
  sticky: { content: [para('Bring your dictionary on Friday.')] },
  email: { attrs: { label: 'Greetings from Lisbon', meta: 'Sara' }, more: { look: 'window', extra: 'to me · 09:14' }, content: [para('Hi Tom, the weather is great and the food is even better.')] },
  browser: { attrs: { label: 'Our new school garden', meta: 'www.example.com' }, content: [para('This term we planted forty trees behind the sports hall.')] },
  message: { attrs: { label: 'Mum', meta: '19:42', tone: 'sky' }, content: [para('Where are you? Dinner is ready.')] },
  feature: { attrs: { label: 'A week without phones', meta: 'Life' }, more: { intro: 'For one week, a small town put its phones in a drawer.' }, content: [para('On Monday morning the high street was very quiet. Nobody was looking down.'), para('“It felt strange,” says Megan, who runs the café. “Then it felt nice.”')] },
  cutting: { attrs: { label: 'Girl, 12, finds 200-year-old coin on beach', meta: 'Tuesday 14 March' }, more: { paper: 'The Harbour News', price: '40p' }, content: [para('A schoolgirl has found a silver coin from 1820 on North Beach. She was walking her dog when she saw something shiny in the sand.'), para('“I nearly threw it back in the sea,” she said.')] },
  interview: { attrs: { label: '“I learned to cook at forty”', meta: 'Interview' }, more: { intro: 'Marta never cooked until she was forty. Now she teaches cooking classes.' }, content: [piece([line('title', 'What changed?'), para('I had to eat, so I bought a cookbook.')]), piece([line('title', 'What was your first dish?'), para('Tomato soup. It was terrible.')])] },
  profiles: { attrs: { label: 'the night workers', meta: 'Meet' }, content: [piece([line('title', 'Joe'), line('note', '52 · Bus driver'), para('At 3 a.m., people tell you their whole life story.')], 'item', face('#ddd6cb', '#4e6b55')), piece([line('title', 'Amira'), line('note', '29 · Nurse'), para('My favourite moment is the sunrise.')], 'item', face('#d6dcd7', '#2f4a78')), piece([line('title', 'Kofi'), line('note', '41 · Baker'), para('The town is asleep, but the bakery smells wonderful.')], 'item', face('#dcd5d9', '#9a5130'))] },
  quiz: { attrs: { label: 'good listener?', meta: 'Are you a' }, more: { intro: 'Answer the questions. Then read your result.' }, content: [piece([line('title', 'A friend is telling you a long story. You…'), line('option', 'listen to the end.'), line('option', 'look at your phone.')]), piece([line('title', 'In a group, you usually…'), line('option', 'listen a lot.'), line('option', 'do most of the talking.')]), piece([para('People love talking to you.')], 'result'), piece([para('Try to ask one more question.')], 'result')] },
  review: { attrs: { label: 'The Long Way Home', meta: 'Film review' }, more: { rating: 4, extra: 'Drama · 1 hour 58 minutes', verdict: 'A slow start, but a great ending.' }, content: [para('Two brothers drive across Scotland to their father’s old house.')] },
  guide: { attrs: { label: 'Lisbon', meta: '48 hours in' }, content: [piece([line('title', 'Ride the old tram'), para('It climbs the hills through the oldest parts of the city.')]), piece([line('title', 'Watch the sunset'), para('Walk up to a viewpoint in the evening.'), line('note', 'Take a jumper.')])] },
  postcard: { attrs: { label: '', meta: '' }, more: { address: 'Mrs J. Morgan\n14 Park Road\nYork', extra: 'Penzance\n12 Aug' }, content: [para('Dear Grandma,'), para('We’re having a lovely time in Cornwall. The sea is cold, but we swim every day.'), para('See you soon, Lily x')] },
  ads: { content: [piece([line('title', 'For sale'), para('Boy’s bike. Blue. Only used for one summer. £60.'), line('note', 'Call Dan')]), piece([line('title', 'Lost cat'), para('Grey and white, very friendly. Lost near Elm Street.'), line('note', 'Please call. Reward.')])] },
  menu: { attrs: { label: 'The Corner Café' }, more: { extra: 'Open every day' }, content: [piece([line('title', 'Breakfast'), line('dish', 'Porridge'), line('price', '4.00'), line('desc', 'With honey and fruit'), line('dish', 'Toast and jam'), line('price', '2.50')]), piece([line('title', 'Drinks'), line('dish', 'Tea'), line('price', '2.00'), line('desc', 'English breakfast or green'), line('dish', 'Coffee'), line('price', '2.50')])] },
};
const HAS_PHOTO = new Set(['feature', 'interview', 'review', 'guide']);

const show = (n: JSONContent, k: string): ReactNode => (n.type === 'text' ? n.text : <p key={k}>{(n.content ?? []).map((c, i) => show(c, `${k}.${i}`))}</p>);

export function ReadingSample({ style }: { style: string }) {
  const s = SAMPLES[style];
  if (!s) return null;
  const attrs = { tone: isReading(style) ? READING[style as ReadingStyle].tone : 'grey', label: '', meta: '', side: 'left', symbol: '', ...s.attrs, style, src: style === 'interview' ? face('#ddd6cb', '#9a5130') : HAS_PHOTO.has(style) ? PHOTO : '', more: s.more ?? null } as BoxAttrs;
  const node: JSONContent = { type: 'textBox', attrs, content: s.content };
  return (
    <span className="gl-real">
      <BoxMedia.Provider value={{ resolve: (src) => src }}>
        <BoxFrame attrs={attrs} counts={countPieces(node.content)} preview><ReadingContent node={node} k="s" render={show} /></BoxFrame>
      </BoxMedia.Provider>
    </span>
  );
}
