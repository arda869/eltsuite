// The Resource Hub with the first three worksheets in resource-hub/prepared/ published, in the mock app: each is
// loaded and published with the app's own code, as a super admin would. For test/hub-pages-ui.mjs and pictures.
// Only three: the mock app keeps everything in the browser's own storage, which every worksheet with its
// pictures would overfill. test/hub-publish.mjs publishes them all.
import { publishFromLesson } from '../src/resourceHub/hubLessonLink';
import { loadPreparedLesson, parsePreparedLesson } from '../src/resourceHub/preparedLesson';
import { seedPublicHub } from './public-hub-seed';

const FILES = import.meta.glob('../resource-hub/prepared/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export async function seedPreparedHub(uid = 'teacher1') {
  await seedPublicHub();
  for (const text of Object.keys(FILES).sort().slice(0, 3).map(name => FILES[name])) {
    const draft = await loadPreparedLesson(parsePreparedLesson(text), { uid, name: 'Teacher' });
    await publishFromLesson(draft, draft.revision, uid);
  }
}
