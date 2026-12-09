import type { DPage, El } from './model';
export type TplEl = Omit<El, 'id' | 'page' | 'z'>;
export type Tpl = { k: string; name: string; about: string; group?: 'teach' | 'canvas' | 'scene'; story?: boolean; pages: { p: Omit<DPage, 'id' | 'order'>; els: TplEl[] }[] };
import { SCENE_TEMPLATES } from './sceneTemplates';
export { SCENE_TEMPLATES } from './sceneTemplates';

// Templates for teaching: each is a finished-looking page with the words to change. Colours are
// warm neutrals and one accent, like the worksheets, so they print well in colour and in black.
const INK = '#262420', MUTED = '#66615b', HAIR = '#d6d3cd', BAND = '#ecebe7', ACC = '#c8764a', ACC_T = '#f6e6dc';
const text = (x: number, y: number, w: number, h: number, t: string, o: Partial<TplEl> = {}): TplEl => ({ t: 'text', x, y, w, h, text: t, font: 'Fraunces', size: 28, color: INK, align: 'left', ...o });
const label = (x: number, y: number, w: number, h: number, t: string, o: Partial<TplEl> = {}): TplEl => text(x, y, w, h, t, { font: 'Karla', size: 16, bold: true, upper: true, ls: 2, color: ACC, ...o });
const box = (x: number, y: number, w: number, h: number, o: Partial<TplEl> = {}): TplEl => ({ t: 'shape', shape: 'rect', x, y, w, h, fill: '#ffffff', stroke: HAIR, sw: 2, radius: 18, ...o });
const frame = (x: number, y: number, w: number, h: number, name = 'Picture'): TplEl => ({ t: 'image', x, y, w, h, radius: 16, name });
const lines = (x: number, y: number, w: number, h: number, gap = 44): TplEl => ({ t: 'lines', x, y, w, h, gap, stroke: '#a9a49d' });

const A4 = { w: 794, h: 1123 }, A4L = { w: 1123, h: 794 }, SLIDE = { w: 1280, h: 720 }, CARD = { w: 559, h: 397 }, BANNER = { w: 1500, h: 500 };
const cut = (x: number, y: number, w: number, h: number, o: Partial<TplEl> = {}): TplEl => box(x, y, w, h, { dash: 'dash', radius: 14, stroke: '#a9a49d', ...o });
// Worksheets are made in Lesson, which prints them in the house style; Designer's templates are for
// things a lesson can't make: posters, cards to cut out, games, displays and things for the wall.

const TEACH: Tpl[] = [
  {
    k: 'poster', group: 'teach', name: 'Classroom poster', about: 'A title, a picture and the key language', pages: [{ p: { ...A4, bg: '#ffffff' }, els: [
      box(0, 0, A4.w, 210, { fill: BAND, stroke: BAND, radius: 0 }),
      label(56, 56, 500, 24, 'Unit 4 · Useful language'),
      text(56, 88, 680, 90, 'Talking about the weather', { size: 48, bold: true, lh: 1.05 }),
      frame(56, 250, 682, 380, 'Poster picture'),
      label(56, 670, 400, 24, 'Say it like this'),
      box(56, 706, 330, 300, { fill: ACC_T, stroke: ACC_T }),
      text(80, 730, 290, 260, 'It’s sunny.\nIt’s raining.\nIt’s windy.\nIt’s freezing.', { size: 26, lh: 1.6 }),
      box(408, 706, 330, 300, { fill: '#ffffff' }),
      text(432, 730, 290, 260, 'What’s the weather like?\nIt looks like rain.\nWhat a lovely day.', { size: 24, lh: 1.6, color: MUTED }),
      text(56, 1040, 682, 30, 'Classroom poster · B1', { font: 'Karla', size: 14, color: MUTED }),
    ] }],
  },
  {
    k: 'flashcards', group: 'teach', name: 'Flashcards', about: 'Eight cards on a page, to cut out', pages: [{ p: { ...A4, bg: '#ffffff' }, els: [
      ...Array.from({ length: 8 }, (_, i) => {
        const c = i % 2, r = Math.floor(i / 2), x = 40 + c * 367, y = 40 + r * 262;
        return [box(x, y, 347, 242, { dash: 'dash', radius: 14, stroke: '#a9a49d' }), frame(x + 24, y + 20, 299, 150, `Card ${i + 1} picture`), text(x + 24, y + 182, 299, 44, ['sunny', 'rainy', 'windy', 'cloudy', 'snowy', 'foggy', 'stormy', 'hot'][i], { size: 30, bold: true, align: 'center' })];
      }).flat(),
    ] }],
  },
  {
    k: 'labelled', group: 'teach', name: 'Labelled picture', about: 'Number the parts; learners write the words', pages: [{ p: { ...A4L, bg: '#ffffff' }, els: [
      label(48, 40, 600, 24, 'Label the picture'),
      text(48, 70, 700, 50, 'In the kitchen', { size: 38, bold: true }),
      frame(48, 140, 640, 600, 'Picture to label'),
      { t: 'label', x: 220, y: 300, w: 140, h: 40, text: 'fridge', ax: 180, ay: 330, pin: 'number', font: 'Karla', size: 18 },
      { t: 'label', x: 420, y: 520, w: 140, h: 40, text: 'cooker', ax: 380, ay: 560, pin: 'number', font: 'Karla', size: 18 },
      { t: 'wordbank', x: 720, y: 140, w: 355, h: 220, title: 'Word bank', text: 'sink, kettle', size: 18 },
      label(720, 400, 300, 24, 'Write the words'),
      lines(720, 440, 355, 300, 50),
    ] }],
  },
  {
    k: 'board', group: 'teach', name: 'Slide for the board', about: '16:9, a title and three points', pages: [{ p: { ...SLIDE, bg: '#ffffff' }, els: [
      box(0, 0, 18, SLIDE.h, { fill: ACC, stroke: ACC, radius: 0 }),
      label(80, 70, 700, 26, 'Today'),
      text(80, 108, 700, 120, 'Making polite requests', { size: 60, bold: true, lh: 1.05 }),
      text(80, 290, 620, 320, '• Could you open the window?\n• Would you mind waiting?\n• Can I borrow your pen?', { size: 34, lh: 1.7 }),
      frame(760, 120, 440, 480, 'Slide picture'),
    ] }],
  },
  {
    k: 'vocab-card', group: 'teach', name: 'Word card', about: 'A6: a picture, the word and an example', pages: [{ p: { ...CARD, bg: '#ffffff' }, els: [
      frame(24, 24, 200, 349, 'Word picture'),
      label(248, 40, 280, 22, 'Noun · B1'),
      text(248, 70, 290, 60, 'umbrella', { size: 44, bold: true }),
      text(248, 140, 290, 30, '/ʌmˈbrelə/', { font: 'Karla', size: 20, color: MUTED }),
      box(248, 190, 287, 150, { fill: ACC_T, stroke: ACC_T, radius: 14 }),
      text(264, 206, 255, 120, 'Take an umbrella. It looks like rain.', { size: 21, lh: 1.45 }),
    ] }],
  },
  {
    k: 'bingo', group: 'teach', name: 'Bingo card', about: 'Sixteen words to listen for and cross out', pages: [{ p: { ...A4, bg: '#ffffff' }, els: [
      label(56, 56, 600, 24, 'Listen and cross out'),
      text(56, 88, 680, 70, 'Food bingo', { size: 52, bold: true }),
      ...['bread', 'cheese', 'apple', 'rice', 'eggs', 'soup', 'pasta', 'carrot', 'onion', 'fish', 'butter', 'grapes', 'beans', 'yoghurt', 'lemon', 'honey'].flatMap((w, i) => {
        const c = i % 4, r = Math.floor(i / 4), x = 56 + c * 172, y = 200 + r * 172;
        return [box(x, y, 160, 160, { fill: r % 2 === c % 2 ? '#ffffff' : '#faf6f2', radius: 14 }), text(x, y + 58, 160, 44, w, { size: 28, align: 'center', valign: 'middle' })];
      }),
      text(56, 916, 682, 40, 'Shout “Bingo!” when you have crossed out a whole line.', { font: 'Karla', size: 20, color: MUTED }),
      text(56, 1040, 682, 30, 'Bingo card · A2', { font: 'Karla', size: 14, color: MUTED }),
    ] }],
  },
  {
    k: 'roles', group: 'teach', name: 'Role cards', about: 'Learner A and learner B, cut in half', pages: [{ p: { ...A4L, bg: '#ffffff' }, els: [
      ...[['A', 'You’re a guest at a hotel.', 'Your room is too noisy and the shower is cold. Go to reception. Explain the problems politely and ask for another room.', 'Could you …? · I’m afraid … · Would it be possible …?'],
          ['B', 'You work at hotel reception.', 'The hotel is full tonight. Listen to the guest, say sorry and offer something else: a free breakfast, or a quieter room tomorrow.', 'I’m so sorry … · I can offer you … · How about …?']].flatMap(([who, role, task, help], i) => {
        const x = 32 + i * 545;
        return [
          cut(x, 32, 514, 730),
          { t: 'shape', shape: 'ellipse', x: x + 32, y: 64, w: 64, h: 64, fill: i ? INK : ACC, stroke: i ? INK : ACC, sw: 0 } as TplEl,
          text(x + 32, 76, 64, 40, who, { font: 'Karla', size: 32, bold: true, color: '#ffffff', align: 'center' }),
          label(x + 116, 72, 360, 24, `Learner ${who}`, i ? { color: INK } : {}),
          text(x + 116, 100, 370, 40, 'At the hotel', { font: 'Karla', size: 22, bold: true }),
          text(x + 32, 168, 450, 90, role, { size: 30, bold: true, lh: 1.25 }),
          text(x + 32, 270, 450, 220, task, { size: 22, lh: 1.55 }),
          box(x + 32, 560, 450, 160, { fill: i ? '#efeeeb' : ACC_T, stroke: i ? '#efeeeb' : ACC_T }),
          label(x + 52, 580, 400, 22, 'Useful language', i ? { color: INK } : {}),
          text(x + 52, 614, 410, 96, help, { size: 21, lh: 1.5 }),
        ];
      }),
    ] }],
  },
  {
    k: 'story', group: 'teach', name: 'Picture story', about: 'Six pictures to put in order and tell', pages: [{ p: { ...A4L, bg: '#ffffff' }, els: [
      label(48, 40, 600, 24, 'Put the pictures in order. Tell the story.'),
      text(48, 70, 800, 50, 'A day to remember', { size: 38, bold: true }),
      ...Array.from({ length: 6 }, (_, i) => {
        const c = i % 3, r = Math.floor(i / 3), x = 48 + c * 350, y = 150 + r * 310;
        return [cut(x, y, 330, 290), frame(x + 16, y + 16, 298, 220, `Story picture ${i + 1}`), box(x + 16, y + 248, 32, 32, { fill: '#ffffff', stroke: ACC, sw: 2, radius: 8 }), text(x + 60, y + 250, 254, 30, ['Wake up late', 'Miss the bus', 'Run to work', 'Meet an old friend', 'Get a surprise', 'Go home happy'][i], { font: 'Karla', size: 18, color: MUTED })];
      }).flat(),
    ] }],
  },
  {
    k: 'dominoes', group: 'teach', name: 'Dominoes', about: 'Match a picture to a word, then the next', pages: [{ p: { ...A4, bg: '#ffffff' }, els: [
      label(40, 36, 600, 22, 'Cut out. Match the word to the next picture.'),
      ...['START', 'kettle', 'fridge', 'oven', 'sink', 'toaster', 'cup', 'pan'].flatMap((w, i) => {
        const c = i % 2, r = Math.floor(i / 2), x = 40 + c * 367, y = 80 + r * 252;
        return [cut(x, y, 347, 232), frame(x + 18, y + 18, 150, 196, `Domino ${i + 1} picture`), box(x + 182, y + 24, 1, 184, { fill: HAIR, stroke: HAIR, sw: 0, radius: 0 }), text(x + 196, y + 92, 136, 48, w, { size: w === 'START' ? 22 : 30, bold: true, align: 'center', font: w === 'START' ? 'Karla' : 'Fraunces', color: w === 'START' ? ACC : INK })];
      }),
    ] }],
  },
  {
    k: 'wordwall', group: 'teach', name: 'Word wall banner', about: 'A topic and its words, for the wall', pages: [{ p: { ...BANNER, bg: '#ffffff' }, els: [
      box(0, 0, 360, BANNER.h, { fill: ACC, stroke: ACC, radius: 0 }),
      label(48, 150, 280, 26, 'Word wall', { color: '#ffffff' }),
      text(48, 186, 290, 160, 'Feelings', { size: 72, bold: true, color: '#ffffff', lh: 1 }),
      ...['happy', 'nervous', 'proud', 'bored', 'excited', 'tired', 'surprised', 'calm'].flatMap((w, i) => {
        const c = i % 4, r = Math.floor(i / 4), x = 408 + c * 266, y = 70 + r * 190;
        return [box(x, y, 246, 160, { fill: i % 3 === 0 ? ACC_T : '#ffffff', radius: 24 }), text(x, y + 52, 246, 56, w, { size: 40, align: 'center', valign: 'middle' })];
      }),
    ] }],
  },
  {
    k: 'grammar', group: 'teach', name: 'Grammar poster', about: 'A timeline, the form and examples', pages: [{ p: { ...A4, bg: '#ffffff' }, els: [
      box(0, 0, A4.w, 210, { fill: BAND, stroke: BAND, radius: 0 }),
      label(56, 56, 500, 24, 'Grammar · B1'),
      text(56, 88, 680, 90, 'The present perfect', { size: 50, bold: true, lh: 1.05 }),
      label(56, 250, 400, 24, 'When'),
      { t: 'shape', shape: 'arrow', x: 56, y: 330, w: 682, h: 24, fill: INK, stroke: INK, sw: 4 } as TplEl,
      text(56, 370, 200, 30, 'the past', { font: 'Karla', size: 18, color: MUTED }),
      text(560, 370, 178, 30, 'now', { font: 'Karla', size: 18, color: MUTED, align: 'right' }),
      { t: 'shape', shape: 'ellipse', x: 260, y: 326, w: 32, h: 32, fill: ACC, stroke: ACC, sw: 0 } as TplEl,
      { t: 'shape', shape: 'ellipse', x: 420, y: 326, w: 32, h: 32, fill: ACC, stroke: ACC, sw: 0 } as TplEl,
      text(56, 410, 682, 60, 'Something happened at a time we don’t say, and it matters now.', { size: 22, lh: 1.45 }),
      label(56, 510, 400, 24, 'Form'),
      box(56, 546, 682, 110, { fill: ACC_T, stroke: ACC_T }),
      text(80, 568, 640, 70, 'have / has  +  past participle', { font: 'Karla', size: 30, bold: true, align: 'center', valign: 'middle' }),
      label(56, 700, 400, 24, 'Examples'),
      text(56, 736, 682, 240, 'I’ve been to Rome twice.\nShe hasn’t finished her homework.\nHave you ever eaten sushi?', { size: 28, lh: 1.7 }),
      text(56, 1040, 682, 30, 'Grammar poster · B1', { font: 'Karla', size: 14, color: MUTED }),
    ] }],
  },
  {
    k: 'desk', group: 'teach', name: 'Desk name card', about: 'Fold in half; the name faces both ways', pages: [{ p: { ...A4L, bg: '#ffffff' }, els: [
      box(0, A4L.h / 2 - 1, A4L.w, 2, { fill: HAIR, stroke: HAIR, sw: 0, radius: 0, dash: 'dash' }),
      text(80, 150, A4L.w - 160, 120, 'Your name', { size: 96, bold: true, align: 'center', rot: 180 }),
      label(80, 290, A4L.w - 160, 26, 'I’d like to practise: speaking', { align: 'center', rot: 180 }),
      text(80, 470, A4L.w - 160, 120, 'Your name', { size: 96, bold: true, align: 'center' }),
      label(80, 610, A4L.w - 160, 26, 'I’d like to practise: speaking', { align: 'center' }),
    ] }],
  },
  {
    k: 'certificate', group: 'teach', name: 'Certificate', about: 'For a learner who did something great', pages: [{ p: { ...A4L, bg: '#fffdf9' }, els: [
      box(30, 30, A4L.w - 60, A4L.h - 60, { fill: '#fffdf9', stroke: ACC, sw: 4, radius: 22 }),
      box(48, 48, A4L.w - 96, A4L.h - 96, { fill: 'transparent', stroke: HAIR, sw: 2, radius: 16 }),
      label(0, 150, A4L.w, 26, 'Certificate of achievement', { align: 'center', size: 18 }),
      text(0, 200, A4L.w, 40, 'This is to say that', { align: 'center', size: 24, color: MUTED }),
      text(160, 260, A4L.w - 320, 90, 'Learner’s name', { align: 'center', size: 60, bold: true }),
      box(260, 360, A4L.w - 520, 2, { fill: HAIR, stroke: HAIR, radius: 0 }),
      text(160, 400, A4L.w - 320, 80, 'has finished the B1 course with great effort and a lot of good questions.', { align: 'center', size: 24, lh: 1.5 }),
      text(160, 600, 300, 30, 'Teacher', { font: 'Karla', size: 16, color: MUTED, align: 'center' }),
      text(A4L.w - 460, 600, 300, 30, 'Date', { font: 'Karla', size: 16, color: MUTED, align: 'center' }),
      box(160, 590, 300, 2, { fill: HAIR, stroke: HAIR, radius: 0 }),
      box(A4L.w - 460, 590, 300, 2, { fill: HAIR, stroke: HAIR, radius: 0 }),
    ] }],
  },
  {
    k: 'rules', group: 'teach', name: 'Class agreement', about: 'The rules your class agrees on', pages: [{ p: { ...A4, bg: '#ffffff' }, els: [
      label(56, 64, 600, 24, 'Our class agreement'),
      text(56, 98, 680, 120, 'In this class, we…', { size: 52, bold: true }),
      ...['listen when someone is speaking', 'try in English first', 'help each other', 'make mistakes and learn from them', 'are kind'].flatMap((r, i) => [
        { t: 'shape', shape: 'ellipse', x: 56, y: 262 + i * 140, w: 72, h: 72, fill: ACC, stroke: ACC, sw: 0 } as TplEl,
        text(56, 280 + i * 140, 72, 40, String(i + 1), { font: 'Karla', size: 30, bold: true, color: '#ffffff', align: 'center' }),
        text(156, 276 + i * 140, 580, 50, r, { size: 32 }),
      ]),
    ] }],
  },
];

const CANVAS: Tpl[] = [
  { k: 'square', group: 'canvas', name: 'Square image', about: 'For pictures and graphics', pages: [{ p: { w: 1080, h: 1080, bg: '#ffffff' }, els: [] }] },
  { k: 'landscape', group: 'canvas', name: 'Landscape image', about: 'Room for side-by-side pictures', pages: [{ p: { w: 1536, h: 1024, bg: '#ffffff' }, els: [] }] },
  { k: 'portrait', group: 'canvas', name: 'Portrait image', about: 'A tall canvas for a character', pages: [{ p: { w: 1024, h: 1536, bg: '#ffffff' }, els: [] }] },
];

export const TEACH_TEMPLATES = TEACH;
export const TEMPLATES: Tpl[] = [...TEACH, ...CANVAS, ...SCENE_TEMPLATES.map((t) => ({ ...t, group: 'scene' as const }))];
