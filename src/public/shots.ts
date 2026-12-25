// The pictures on the Tour, For schools, AI and About pages: the real app, taken by test/site-shots.mjs from the
// school week in test/site-shots-data.js, with their alt text and the part each shows on a computer and on a phone.
// The home page's pictures are in homeShots.ts; some are used here too.
import { HOME_SHOTS, type Picture } from './homeShots';
import type { Panel } from './Pic';

const site = (name: string, alt: string, w = 1440, h = 900): Picture => ({ src: `/shots/${name}.webp`, alt, w, h });
export const SHOTS = {
  classes: { of: site('site-classes', 'The Classes page: today’s lesson, “Agreeing on a plan”, and four classes, each with its next lesson.'), part: [0, 0, 1440, 680], phone: [24, 156, 500, 236], tone: 'peach' },
  hub: { of: site('site-hub', 'The Resource Hub: ready activities picked for a class, each with its worksheet, level and time.'), part: [296, 66, 1144, 790], phone: [300, 222, 390, 370], tone: 'rose' },
  recording: { of: HOME_SHOTS.recording, part: [0, 0, 1080, 700], phone: [0, 54, 600, 480], tone: 'blue' },
  board: { of: site('t2', 'A board game in the lesson editor, with twelve opinion questions on its squares, such as “Should children have a mobile phone?”.'), part: [240, 104, 880, 630], phone: [249, 112, 640, 560], tone: 'sand' },
  balloon: { of: site('site-balloon', 'Balloon pop: the clue “Trains stop here.” and four balloons, each with a word to choose.', 1200, 900), tone: 'peach' },
  live: { of: site('site-live', 'Teaching “Expressing opinions” live. The task is on the screen, and on the right each of the eight learners has a tick or a cross for every answer so far.'), part: [252, 72, 1188, 600], phone: [1170, 180, 270, 450], tone: 'peach' },
  calendar: { of: site('site-calendar', 'Calendar: a week with four classes, a planning meeting and a teachers’ meeting, and a video room for each class.'), part: [288, 66, 1152, 820], phone: [292, 60, 570, 640], tone: 'sand' },
  print: { of: HOME_SHOTS.paperView, part: [245, 98, 900, 640], phone: [258, 168, 430, 400], tone: 'sage' },
  results: { of: site('site-results', 'A class’s results: eight learners and their scores in five lessons, with an average for each.'), part: [24, 354, 1190, 546], phone: [30, 440, 560, 460], tone: 'sage' },
  team: { of: site('site-team', 'People: colleagues who are around now, chats with them, and the files they shared lately.'), part: [372, 74, 1068, 800], phone: [396, 90, 600, 380], tone: 'rose' },
  teachers: { of: site('site-admin-teachers', 'Organisation admin: the seven teachers at a school, with each one’s classes, learners and space.'), part: [320, 80, 1120, 800], phone: [330, 90, 600, 560], tone: 'blue' },
  plan: { of: site('site-plan', 'A plan for the spring term, written by three teachers. Two of them have left comments on the speaking activities.'), part: [290, 90, 1150, 620], phone: [1150, 90, 290, 360], tone: 'blue' },
  ai: { of: HOME_SHOTS.ai, part: [190, 100, 1080, 660], phone: [255, 455, 620, 300], tone: 'peach' },
  language: { of: HOME_SHOTS.language, part: [0, 0, 960, 723], phone: [100, 100, 740, 560], tone: 'blue' },
} satisfies Record<string, Panel>;
