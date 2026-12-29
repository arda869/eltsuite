import type { ClassDoc } from './classes';

// The teacher's hours of group video for the week are used, so the class's next lesson runs without video until Monday. The server
// decides and writes `video.weekUntil` (functions/calls/week-limit.js); a lesson that is on never has it. Organisations
// have their call minutes instead (`video.paused`).
export const noVideoUntil = (c: Pick<ClassDoc, 'video'> | null | undefined, now = Date.now()): number | null => ((c?.video?.weekUntil ?? 0) > now ? c!.video!.weekUntil! : null);
const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long' });
export const startsAgain = (until: number) => `Starts again on ${day(until)}`;
export const VIDEO_USED = 'This week’s group video is used';
export const videoUsedText = (until: number) => `${VIDEO_USED}. ${startsAgain(until)}. You can teach this lesson without video. One-to-one lessons still have video.`;
/** For learners: calm, and nothing about amounts. */
export const NO_VIDEO_LEARNER = 'No video in this lesson';
