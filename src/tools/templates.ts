import { CHART_PRESETS, MAP_PRESETS, cloneFigure } from '../figures/figureTemplates';
import { newTalk, newWrite, type TalkContent, type WriteContent } from './model';
import { CARDS } from '../../functions/pronunciation/areas.js';
import { newSay } from '../pronunciation/model';
import type { FigureTemplate, SayTemplate, TalkTemplate, WriteTemplate } from '../startPages/types';

// What Extra tools can start from: the same maps and charts lessons offer, a few situations and a few writing tasks.

const NAMES: Record<string, string> = { cafe: 'Café, before and after', farm: 'Farm, then and now', industry: 'Industrial area, now and planned', airport: 'Airport, now and after', 'town-centre': 'Town centre, then and now' };
/** The line under a card is shorter than the one in a lesson's window. */
const SHORT: Record<string, string> = { 'three-pies': 'The same categories in three totals', cafe: 'Rooms, tables and seats outside', gardens: 'A lake, paths, gates and letters', castle: 'Walls, towers, a river and bridges', traffic: 'Named roads, shops and junctions', 'town-centre': 'Shops, housing and a ring road', recreation: 'River, road, trees and footpaths', site: 'Buildings A–H and a visitor centre', works: 'Rooms A–J, a courtyard and roads', dig: 'River, castle walls and trees', farm: 'Fields, a river and new uses', industry: 'Factories, housing and roundabouts', airport: 'Terminal, gates and symbols' };
const order = (ids: string[]) => <T extends { id: string }>(list: T[]) => [...ids.flatMap((id) => list.filter((p) => p.id === id)), ...list.filter((p) => !ids.includes(p.id))];
export const MAP_TEMPLATES: FigureTemplate<'maps'>[] = order(['cafe', 'gardens', 'castle', 'traffic', 'town-centre', 'recreation'])(MAP_PRESETS)
  .map((p) => ({ app: 'maps', id: p.id, name: NAMES[p.id] ?? p.name, about: SHORT[p.id] ?? p.about, group: p.figure.kind === 'map' && p.figure.panels ? 'Then and now' : 'Maps and plans', figure: () => cloneFigure(p.figure) }));
const CHART_GROUP: Record<string, string> = { bars: 'Bar charts', lines: 'Line graphs', pie: 'Pie charts', table: 'Tables' };
export const CHART_TEMPLATES: FigureTemplate<'charts'>[] = order(['grouped-bars', 'line', 'pie', 'table', 'horizontal-bars', 'multi-line'])(CHART_PRESETS)
  .map((p) => ({ app: 'charts', id: p.id, name: p.name, about: SHORT[p.id] ?? p.about, group: CHART_GROUP[p.figure.kind === 'chart' ? p.figure.chart : 'bars'], figure: () => cloneFigure(p.figure) }));

const talk = (id: string, name: string, about: string, level: string, say: string, t: Partial<TalkContent>): TalkTemplate => ({ app: 'talks', id, name, about, group: ['job', 'opinion'].includes(id) ? 'Work and opinions' : 'Everyday situations', level, say, talk: { ...newTalk(), level: level.split('–').at(-1)!, ...t } });
export const TALK_TEMPLATES: TalkTemplate[] = [
  talk('cafe', 'At the café', 'Order food and ask about it', 'A1', 'Hello. What can I get you?', { learnerRole: 'A customer', partnerRole: 'The waiter', scenario: 'You are in a café. Order something to eat and drink. Ask how much it is.', seconds: 120, partner: 'beard' }),
  talk('lost', 'Lost luggage', 'Describe a bag and answer questions', 'A2–B1', 'What does your suitcase look like?', { partner: 'moustache', learnerRole: 'A passenger', partnerRole: 'Someone who works at the airport', scenario: 'Your suitcase didn’t arrive. Describe it, and say where you are staying.' }),
  talk('job', 'A job interview', 'Talk about your experience', 'B1', 'Tell me about a job you’ve had before.', { learnerRole: 'You want the job', partnerRole: 'The manager', scenario: 'You are at an interview for a summer job in a hotel. Answer the questions and ask two of your own.' }),
  talk('agree', 'Plan a trip', 'Make suggestions and agree', 'B1', 'I’d rather go to the beach. What do you think?', { learnerRole: 'A friend', partnerRole: 'A friend with different ideas', scenario: 'You and a friend have one free day. Agree on where to go and how to get there.' }),
  talk('opinion', 'Two sides', 'Give an opinion and defend it', 'B2', 'But don’t phones help people learn?', { learnerRole: 'You think schools should ban phones', partnerRole: 'Someone who doesn’t agree', scenario: 'Should schools ban phones? Give your opinion and answer your partner’s questions.' }),
];
const write = (id: string, name: string, about: string, level: string, open: string, w: Partial<WriteContent>): WriteTemplate => ({ app: 'writing', id, name, about, group: ['essay', 'chart'].includes(id) ? 'Essays and data' : 'Everyday writing', level, open, write: { ...newWrite(), level: level.split('–').at(-1)!, ...w } });
export const WRITE_TEMPLATES: WriteTemplate[] = [
  write('essay', 'An essay: two sides', 'Both views, then your own', 'B2', 'Some people think an empty piece of land in a city should become a park…', { prompt: 'There is an empty piece of land in your city. Some people want a park there. Others want a shopping centre. Write about both ideas and give your own opinion.', minWords: 250 }),
  write('email', 'An email to a friend', 'Tell some news and ask a question', 'A2–B1', 'You have moved to a new town. Write to a friend and tell them about it…', { prompt: 'You have moved to a new town. Write an email to a friend. Tell them what you like about it, and ask them to visit.' }),
  write('story', 'A story', 'Past tenses and linking words', 'B1', 'Your story must begin: “When I opened the door, nobody was there.”', { prompt: 'Write a story. It must begin with this sentence: “When I opened the door, nobody was there.”' }),
  write('chart', 'Describe a chart', 'With a chart you can change', 'B2', 'The chart shows how people in five cities drink coffee and tea. Describe the main points…', { prompt: 'Describe the main points in the chart, and make comparisons.', minWords: 150, figure: cloneFigure(CHART_PRESETS.find((p) => p.id === 'grouped-bars')!.figure) }),
  write('review', 'A review', 'Say what you think and why', 'B1', 'Write a review of a café or restaurant you know. Would you go again?', { prompt: 'Write a review of a café or restaurant you know. Say what is good, what isn’t, and who would like it.', minWords: 140 }),
];

/** What a practice's card shows: two of its words, or its sentence with the word that matters underlined. */
const FACE: Record<string, [string, string?, string?]> = { ends: ['asked\nmonths'], main: ['I said ', 'two', ' tickets.'], stress: ['pho', 'to', 'graphy'] };
export const SAY_TEMPLATES: SayTemplate[] = CARDS.map((c) => ({ app: 'pronunciation', id: c.id, name: c.name, about: c.about, group: c.id === 'main' || c.id === 'stress' ? 'Stress' : 'Sounds', level: c.level, face: FACE[c.id] ?? [c.pairs[0].join('\n')], title: c.title, say: newSay(c.id) }));
