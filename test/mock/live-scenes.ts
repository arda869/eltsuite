// What each job shows in the stand-in when localStorage.mockLive is set. Each scene uses the server’s own views.
import { scene, taskScene, pause } from './live';

scene('lessonAssistant:fileTaskAiDraft', async (live, d, signal) => {
  if (!['next', 'differentiate'].includes(d.mode)) return undefined;
  const result = await taskScene(live, signal);
  const error = localStorage.getItem('mockLive') === 'fail' ? 'This draft could not finish. Your lesson is unchanged. Please try again.' : undefined;
  localStorage.setItem('fileAi.fixture', JSON.stringify({ result, error }));
  await pause(50, signal);
  return undefined; // the ordinary answer follows, from the fixture just written
});
