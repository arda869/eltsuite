// Elements the import does not make, for test/element-look.mjs and test/element-look-collab.mjs: one of each
// registered kind that has no import fixture, built the way the app builds a new one where it has a maker.
// `at` is the node to click (found in the page by its type), for those that sit in a line of words.
// `only: 'collab'`: a lesson's page has no such element (sources and their list belong to documents).
// Not here: mcq, an older kind of question that both editors turn into a choice as they open it, so none can be shown.
// Loaded in the page (it imports the app's own makers).
export async function extraElements() {
  const [{ newDiagram }, { newSubTask }, { newMedia }] = await Promise.all([import('/src/editor/Diagram.tsx'), import('/src/editor/SubTask.tsx'), import('/src/editor/MediaNode.tsx')]);
  const { LOOKS, EMAIL_WINDOW } = await import('/test/reading-looks-fixture.mjs');
  const words = (t) => ({ type: 'text', text: t });
  const line = (node) => [{ type: 'paragraph', content: [words('We met '), node, words(' at the station.')] }];
  const sub = newSubTask('Read and answer.');
  sub.content = [{ type: 'paragraph', content: [words('What time does the train leave?')] }];
  return [
    { kind: 'x timeline', at: 'timeline', content: [{ type: 'timeline', attrs: { id: 'xt1', title: 'Past perfect', sentence: 'The film had started when we arrived.', now: 600, showNow: true, ends: true, items: [{ id: 'a', kind: 'event', x: 220, label: 'had started' }, { id: 'b', kind: 'event', x: 400, label: 'we arrived' }] } }] },
    { kind: 'x diagram', at: 'diagram', content: [newDiagram('mind')] },
    { kind: 'x subTask', at: 'subTask', content: [sub] },
    // A recording that has been chosen (an empty one shows its ways to start, which are buttons). The id names no saved
    // recording, so the player shows what it shows for one it cannot find.
    { kind: 'x media', at: 'media', content: [{ ...newMedia(), attrs: { ...newMedia().attrs, media: 'look-recording', title: 'At the station' } }] },
    { kind: 'x inlineMedia', at: 'inlineMedia', content: line({ type: 'inlineMedia', attrs: { media: 'look-recording', archiveId: '', kind: 'audio', title: 'station', scriptMode: 'karaoke', plays: 0 } }) },
    { kind: 'x mediaBrief', at: 'mediaBrief', content: line({ type: 'mediaBrief', attrs: { id: 'xb1', brief: null } }) },
    { kind: 'x icon', at: 'icon', content: line({ type: 'icon', attrs: { name: 'smile', tone: 'ink' } }) },
    { kind: 'x sym', at: 'sym', content: line({ type: 'sym', attrs: { text: '+', shape: 'box', tone: 'ink' } }) },
    { kind: 'x plink', at: 'plink', content: [{ type: 'paragraph', content: [words('an'), { type: 'plink', attrs: { k: 'link', s: 'under' } }, words('apple a day')] }] },
    { kind: 'x mention', at: 'mention', content: line({ type: 'mention', attrs: { id: 'teacher1', label: 'Test teacher' } }) },
    { kind: 'x cite', at: 'cite', only: 'collab', content: [...line({ type: 'cite', attrs: { src: { id: 'xs1', type: 'book', title: 'Teaching by principles', authors: [{ first: 'Ana', last: 'Lee' }], year: '2020', publisher: 'Example Press' }, page: '12', narrative: false } }), { type: 'refList' }] },
    { kind: 'x refList', at: 'refList', only: 'collab', content: [...line({ type: 'cite', attrs: { src: { id: 'xs1', type: 'book', title: 'Teaching by principles', authors: [{ first: 'Ana', last: 'Lee' }], year: '2020', publisher: 'Example Press' }, page: '', narrative: false } }), { type: 'refList' }] },
    { kind: 'x activityRef', at: 'activityRef', content: line({ type: 'activityRef', attrs: { kind: 'activity', anchor: '', version: '', snap: null } }) },
    { kind: 'x bankLink', at: 'bankLink', content: [{ type: 'bankLink', attrs: { bank: 'grammar', entryId: 'xg1', title: 'Present perfect', label: '' } }] },
    { kind: 'x columnBreak', at: 'columnBreak', content: [{ type: 'paragraph', content: [words('Before the break.')] }, { type: 'columnBreak' }, { type: 'paragraph', content: [words('After the break.')] }] },
    { kind: 'x pdfBlock', at: 'pdfBlock', content: [{ type: 'pdfBlock', attrs: { src: '', pages: [], title: 'Handout' } }] },
    { kind: 'x investigation', at: 'investigation', content: [{ type: 'investigation', attrs: { id: 'xi1', embedId: '', family: '', schemaVersion: 1 } }] },
    // The ten reading looks and the Email look as a window (test/reading-looks-fixture.mjs).
    ...Object.entries(LOOKS).map(([style, node]) => ({ kind: 'x reading ' + style, at: 'textBox', content: [node] })),
    { kind: 'x reading email window', at: 'textBox', content: [EMAIL_WINDOW] },
  ];
}
