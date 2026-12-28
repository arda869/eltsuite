// Language mazes with walls (4.04, 4.05): the layout, the checks after each edit, the sound rule, and how a
// maze plays, copies, prints and stays private. Run: node --test test/maze.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';

const bundle = await build({ stdin: { contents: "export * from './src/communicative/maze.ts'; export * from './src/communicative/engine.ts'; export * from './src/communicative/print.ts'; export * from './src/communicative/results.ts'; export { freshIds } from './src/lib/clip.ts';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', plugins: [{ name: 'copy-id-fixture', setup(b) { b.onResolve({ filter: /^\.\/tasks$/ }, a => a.importer.endsWith('/clip.ts') ? { path: 'copy-id', namespace: 'fixture' } : null); b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'let n=0; export const newId=()=>`fresh-${++n}`;', loader: 'js' })); } }] });
const M = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const { makeMaze, mazeProblems, countWaysOut, toggleWall, openKey, parseOpen, guessSound, mazeOpenings, MAZE_SIZES, headingOf, neighbours, initialActivity, transition, validateActivity, configForLearner, stateForLearner, printActivity, activityResult, freshIds, configFromNode, mazeAdjacent } = M;

const maze = { kind: 'words', rows: 4, cols: 5, path: ['went', 'bought', 'saw', 'ate', 'made', 'drank', 'ran'], wrong: ['go', 'eated', 'writed', 'swim', 'buyed', 'runned', 'see'] };

// An independent solver: every route from Start that reaches Finish without visiting a square twice.
function routes(l) {
  const adj = l.cells.map(() => []);
  for (const key of l.open) { const [a, b] = parseOpen(key); assert.equal(Math.abs(a % l.cols - b % l.cols) + Math.abs(Math.floor(a / l.cols) - Math.floor(b / l.cols)), 1); adj[a].push(b); adj[b].push(a); }
  const found = [], seen = new Set(), start = l.route[0], finish = l.route.at(-1);
  const visit = (n, path) => { seen.add(n); if (n === finish) found.push(path.map(i => l.cells[i])); for (const b of adj[n]) if (!path.includes(b)) visit(b, [...path, b]); };
  visit(start, [start]);
  return { found, seen, adj };
}

test('300 layouts in three sizes: one way out through every word in order, every wrong turn a dead end', () => {
  for (const { rows, cols } of MAZE_SIZES) for (let seed = 0; seed < 100; seed++) {
    const l = makeMaze({ ...maze, rows, cols }, seed);
    const { found, seen, adj } = routes(l);
    assert.deepEqual(found, [maze.path], `seed ${seed} ${rows}×${cols}`);
    for (const w of maze.wrong) assert.equal(adj[l.cells.indexOf(w)].length, 1);
    assert.equal(seen.size, maze.path.length + maze.wrong.length);
    assert.equal(l.cells.filter(Boolean).length, 14, 'no word repeated to fill the grid; spare squares closed');
    assert.deepEqual(mazeProblems(l, { wrong: maze.wrong }), []);
    assert.equal(countWaysOut(l, l.route[0], l.route.at(-1)), 1);
  }
});

test('the same seed gives the same maze; another layout changes it; bad input says what to change', () => {
  assert.deepEqual(makeMaze(maze, 7), makeMaze(maze, 7));
  assert.notDeepEqual(makeMaze(maze, 7).cells, makeMaze(maze, 8).cells);
  assert.throws(() => makeMaze({ ...maze, wrong: [' WENT '] }), /‘WENT’ is in the maze twice\. Use each word once\./);
  assert.throws(() => makeMaze({ ...maze, wrong: Array.from({ length: 15 }, (_, i) => 'w' + i) }), /22 words and 20 squares\. Choose a larger size or use fewer words\./);
  assert.throws(() => makeMaze({ ...maze, path: ['went'] }), /at least two words/);
  assert.throws(() => makeMaze({ ...maze, wrong: [] }), /at least one wrong turn/);
  assert.throws(() => makeMaze({ ...maze, wrong: ['go', ' '] }), /empty/);
  // Twelve wrong turns can't all hang off a four-word route in a 4 × 5 grid: the search says so plainly, without claiming it is impossible.
  assert.throws(() => makeMaze({ ...maze, path: ['a', 'b'], wrong: Array.from({ length: 9 }, (_, i) => 'x' + i) }), /We couldn’t fit this maze\. Try another layout, a larger size or fewer wrong turns\./);
});

test('after each edit the maze is checked again, and each problem is named plainly with its squares', () => {
  const l = makeMaze(maze, 7);
  const label = k => k;
  // A shortcut: open a wall between two squares on the way that are not next to each other on it.
  let shortcut = null;
  for (let i = 0; i < l.route.length && !shortcut; i++) for (let j = i + 2; j < l.route.length && !shortcut; j++) if (headingOf(l.route[i], l.route[j], l.cols) >= 0) shortcut = [l.route[i], l.route[j]];
  if (shortcut) {
    const p = mazeProblems(toggleWall(l, ...shortcut), { label });
    assert.match(p[0].message, /There is a shortcut between ‘.+’ and ‘.+’\. Close one opening or choose another layout\./);
    assert.deepEqual([...p[0].squares].sort(), [...shortcut].sort());
  }
  // Blocking the way out.
  const blocked = mazeProblems(toggleWall(l, l.route[2], l.route[3]), { label });
  assert.equal(blocked[0].message, `The way out is blocked between ‘${maze.path[2]}’ and ‘${maze.path[3]}’. Open the wall between them.`);
  assert.equal(countWaysOut(toggleWall(l, l.route[2], l.route[3]), l.route[0], l.route.at(-1)), 0);
  // A wrong turn cut off, and a wrong turn opened onto a second square.
  const w = l.cells.indexOf('eated'), [link] = mazeOpenings(l, w);
  assert.match(mazeProblems(toggleWall(l, w, link.to), { label }).map(p => p.message).join(' '), /Learners can’t reach ‘eated’\./);
  const other = neighbours(w, l.rows, l.cols).find(n => n >= 0 && n !== link.to && l.cells[n] !== null);
  if (other !== undefined) assert.ok(mazeProblems(toggleWall(l, w, other), { label }).length > 0);
  // An opening into a closed square.
  const closed = l.cells.findIndex((c, i) => c === null && neighbours(i, l.rows, l.cols).some(n => n >= 0 && l.cells[n] !== null));
  const beside = neighbours(closed, l.rows, l.cols).find(n => n >= 0 && l.cells[n] !== null);
  assert.match(mazeProblems(toggleWall(l, closed, beside), { label })[0].message, /opening into an empty square next to/);
  // Changing a word to one already in the maze.
  const renamed = { ...l, cells: l.cells.map(c => c === 'saw' ? 'went' : c) };
  assert.match(mazeProblems(renamed, { label })[0].message, /‘went’ is in the maze twice/);
  // Too long for a square on paper.
  const long = { ...l, cells: l.cells.map(c => c === 'drank' ? 'drank a really extraordinarily refreshing glass of homemade lemonade yesterday afternoon with friends' : c) };
  assert.equal(mazeProblems(long, { label, fit: true }).at(-1).check, 'fit');
  assert.match(mazeProblems(long, { label, fit: true }).at(-1).message, /is too long for a square on paper\. Use a shorter phrase\.$/, 'Small is already the biggest square');
  const wide = makeMaze({ ...maze, rows: 6, cols: 8 }, 7), wideLong = { ...wide, cells: wide.cells.map(c => c === 'drank' ? 'drank extraordinarily' : c) };
  assert.match(mazeProblems(wideLong, { label, fit: true }).at(-1).message, /Use a shorter phrase, or choose Small for bigger squares\.$/);
  assert.deepEqual(mazeProblems(l, { label, fit: true }), []);
});

test('sound mazes: /j/ turns left, /w/ goes straight on and /r/ turns right, from the way you face', () => {
  const p = { ...maze, kind: 'sounds', heading: 1, path: ['see it', 'go on', 'far away', 'home'], sounds: ['/j/', '/w/', '/r/'], wrong: ['wait'] };
  const l = makeMaze(p);
  assert.equal(l.route[1] - l.route[0], -5); // facing east, /j/ turns left: north
  assert.equal(l.route[2] - l.route[1], -5); // /w/: straight on, still north
  assert.equal(l.route[3] - l.route[2], 1);  // /r/: right, east
  assert.deepEqual(mazeProblems(l), []);
  assert.match(mazeProblems({ ...l, sounds: ['/r/', '/w/', '/r/'] })[0].message, /doesn’t match its sound \/r\//);
  assert.throws(() => makeMaze({ ...p, sounds: ['/r/'] }), /linking sound/);
  for (let seed = 0; seed < 60; seed++) { const s = makeMaze({ ...p, wrong: ['wait', 'stop', 'no'] }, seed); assert.deepEqual(routes(s).found, [p.path]); assert.deepEqual(mazeProblems(s), []); }
  assert.equal(guessSound('see it'), '/j/'); assert.equal(guessSound('go on'), '/w/'); assert.equal(guessSound('far away'), '/r/'); assert.equal(guessSound('home'), null);
  assert.equal(guessSound('I am'), '/j/'); assert.equal(guessSound('you are'), '/w/'); assert.equal(guessSound('four apples'), '/r/');
});

// The saved activity: items are the words, the layout keeps item ids, the way out is the private key.
function activity(l = makeMaze(maze, 7), kind = 'words') {
  const ids = l.cells.map((k, i) => k === null ? null : 'm' + i);
  const items = l.cells.flatMap((k, i) => k === null ? [] : [{ id: 'm' + i, title: k }]);
  const route = l.route.map(i => 'm' + i);
  return { id: 'maze-1', kind: 'languageMaze', instruction: '', items, settings: { mode: 'individual', mazePath: route, mazeStart: route[0], mazeFinish: route.at(-1), mazeCols: l.cols, maze: { v: 1, kind, rows: l.rows, cols: l.cols, seed: 7, cells: ids, open: l.open, ...(kind === 'sounds' ? { heading: l.heading, sounds: l.sounds } : {}) } } };
}
const people = [{ id: 'a', name: 'Amina' }, { id: 'b', name: 'Ben' }];
const teacher = { id: 'teacher', teacher: true }, learner = { id: 'a', teacher: false };
const start = c => transition(c, initialActivity(c, people), { type: 'start' }, teacher, 1000);
const act = (c, s, a, actor = learner) => transition(c, s, a, actor, 1100 + s.seq);

test('a walled maze plays through its openings only: wrong turns get feedback and stay tried until a right move', () => {
  const l = makeMaze(maze, 7), c = activity(l);
  assert.deepEqual(validateActivity(c), []);
  const id = i => 'm' + i;
  // Next to each other on the grid is not enough: the wall must be open.
  const walled = l.cells.findIndex((k, i) => k && neighbours(i, l.rows, l.cols).some(n => n >= 0 && l.cells[n] && !l.open.includes(openKey(i, n))));
  const wallNeighbour = neighbours(walled, l.rows, l.cols).find(n => n >= 0 && l.cells[n] && !l.open.includes(openKey(walled, n)));
  assert.equal(mazeAdjacent(c, id(walled), id(wallNeighbour)), false);
  let s = start(c);
  // From Start: the first move takes Start as the first step.
  s = act(c, s, { type: 'mazeStep', itemId: id(l.route[1]) });
  assert.deepEqual(s.paths.a, [id(l.route[0]), id(l.route[1])]);
  // A wrong turn: feedback, no move, and it stays marked while you try another way.
  const junction = l.route.findIndex((sq, n) => n >= 1 && n < l.route.length - 1 && mazeOpenings(l, sq).some(o => !l.route.includes(o.to)));
  assert.ok(junction >= 1, 'this layout has a junction after Start');
  for (let n = 2; n <= junction; n++) s = act(c, s, { type: 'mazeStep', itemId: id(l.route[n]) });
  const dead = mazeOpenings(l, l.route[junction]).find(o => !l.route.includes(o.to)).to;
  s = act(c, s, { type: 'mazeStep', itemId: id(dead) });
  assert.equal(s.paths.a.length, junction + 1);
  assert.equal(s.responseChecks.a.fields[id(dead)], false);
  assert.equal(s.responseChecks.a.message, 'Not that way. Try another way.');
  // Through a wall is never a move, even to the right square.
  assert.equal(act(c, s, { type: 'mazeStep', itemId: id(walled) }).paths.a.length, junction + 1);
  // Try again: the right way clears the feedback.
  for (let n = junction + 1; n < l.route.length; n++) s = act(c, s, { type: 'mazeStep', itemId: id(l.route[n]) });
  assert.ok(s.completed.includes('a')); assert.equal(s.responseChecks.a.message, 'You reached Finish.');
  assert.equal(activityResult(c, s, 'a').correct, true);
  // Start again clears only this learner's attempt.
  s = act(c, s, { type: 'mazeRestart' });
  assert.deepEqual(s.paths.a, []); assert.ok(!s.completed.includes('a'));
});

test('learners never receive the way out or the sounds before the teacher shows the answers', () => {
  const sound = makeMaze({ ...maze, kind: 'sounds', heading: 1, path: ['see it', 'go on', 'far away', 'home'], sounds: ['/j/', '/w/', '/r/'], wrong: ['wait'] });
  const c = activity(sound, 'sounds');
  assert.deepEqual(validateActivity(c), []);
  let s = start(c);
  const mine = configForLearner(c, s, 'a');
  assert.equal(mine.settings.mazePath, undefined);
  assert.equal(mine.settings.maze.sounds, undefined);
  assert.equal(mine.settings.maze.heading, 1);
  assert.deepEqual(mine.settings.maze.open, c.settings.maze.open);
  assert.equal(c.settings.maze.sounds.length, 3, 'the teacher’s copy keeps its sounds');
  s = act(c, s, { type: 'mazeStep', itemId: 'm' + sound.route[1] });
  assert.deepEqual(stateForLearner(c, s, 'b').paths, {});
  s = transition(c, s, { type: 'reveal' }, teacher, 5000);
  assert.deepEqual(configForLearner(c, s, 'a').settings.maze.sounds, ['/j/', '/w/', '/r/']);
});

test('a walled maze that was edited badly cannot start, and says why', () => {
  const l = makeMaze(maze, 7), c = activity(l);
  const blocked = structuredClone(c); blocked.settings.maze.open = c.settings.maze.open.filter(k => k !== openKey(l.route[0], l.route[1]));
  assert.match(validateActivity(blocked)[0].message, /The way out is blocked between ‘went’ and ‘bought’/);
  const missing = structuredClone(c); missing.items.push({ id: 'extra', title: 'extra' });
  assert.match(validateActivity(missing).map(i => i.message).join(' '), /square/);
});

test('copying a walled maze gives fresh ids to its squares and keeps the layout', () => {
  const c = activity();
  const node = { type: 'communicativeActivity', attrs: { id: c.id, kind: c.kind, settings: c.settings }, content: c.items.map(item => ({ type: 'pickCard', attrs: { activityItemId: item.id, title: item.title }, content: [{ type: 'paragraph' }] })) };
  const before = structuredClone(node), copied = configFromNode(freshIds(node));
  assert.deepEqual(node, before);
  assert.deepEqual(validateActivity(copied), []);
  assert.ok(copied.settings.maze.cells.filter(Boolean).every(id => copied.items.some(i => i.id === id)));
  assert.deepEqual(copied.settings.maze.open, c.settings.maze.open);
  assert.equal(copied.settings.mazeStart, copied.settings.mazePath[0]);
});

// A wall with a doorway is drawn in two pieces.
const doorways = html => (html.match(/class="wall" d="M[^"M]*M/g) ?? []).length;

test('paper: walls, closed squares, Start and Finish, and no answers on the learners’ page', () => {
  const l = makeMaze(maze, 7), c = activity(l);
  const html = printActivity(c)[0].html;
  assert.ok(html.includes('pa-rooms'));
  // Only the rooms that exist are drawn. Start and Finish are arrows beside a doorway, and each side learners can pass is one too.
  assert.equal((html.match(/class="pa-sq"/g) ?? []).length, 14);
  assert.equal((html.match(/class="arrow"/g) ?? []).length, 2);
  assert.equal(doorways(html), l.open.length + 2);
  assert.ok(html.includes('>Start<') && html.includes('>Finish<'));
  for (const w of [...maze.path, ...maze.wrong]) assert.ok(html.includes(`>${w}<`), w);
  assert.ok(!html.includes('pa-mz-route'), 'the way out is not marked on the learners’ page');
  // An older maze has no walls: every side learners can pass is a doorway, and there is no way out through the outer wall but two.
  const legacy = { id: 'old', kind: 'languageMaze', instruction: '', items: Array.from({ length: 6 }, (_, n) => ({ id: 'i' + n, title: 'Item ' + n })), settings: { mode: 'class', mazeCols: 3, mazePath: ['i0', 'i1', 'i2', 'i5'] } };
  assert.equal(doorways(printActivity(legacy)[0].html), 7 + 2);
});

test('older mazes without walls keep working, and move from Start with arrows too', () => {
  const c = { id: 'old', kind: 'languageMaze', instruction: '', items: Array.from({ length: 6 }, (_, n) => ({ id: 'i' + n, title: 'Item ' + n })), settings: { mode: 'class', mazeCols: 3, mazePath: ['i0', 'i1', 'i2', 'i5'] } };
  assert.deepEqual(validateActivity(c), []);
  let s = start(c);
  s = act(c, s, { type: 'mazeStep', itemId: 'i1' });
  assert.deepEqual(s.paths.a, ['i0', 'i1']);
  s = act(c, s, { type: 'mazeStep', itemId: 'i4' });
  assert.deepEqual(s.paths.a, ['i0', 'i1']); assert.equal(s.responseChecks.a.fields.i4, false);
});

test('a maze dropped or pasted as editor content (not through our clip) keeps its squares joined to its new card ids', async () => {
  const pm = await build({ stdin: { contents: "export { FreshIds } from './src/editor/clipboard.ts'; export { Schema, Fragment, Slice } from '@tiptap/pm/model';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', plugins: [{ name: 'ids', setup(b) { b.onResolve({ filter: /\/tasks$/ }, () => ({ path: 'copy-id', namespace: 'fixture' })); b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'let n=0; export const newId=()=>`pasted-${++n}`;', loader: 'js' })); } }] });
  const { FreshIds, Schema, Fragment, Slice } = await import('data:text/javascript;base64,' + Buffer.from(pm.outputFiles[0].text).toString('base64'));
  const schema = new Schema({ nodes: {
    doc: { content: 'block+' }, text: { group: 'inline' }, paragraph: { group: 'block', content: 'inline*' },
    communicativeActivity: { group: 'block', content: 'pickCard+', attrs: { id: { default: null }, kind: { default: 'board' }, instruction: { default: '' }, settings: { default: {} } } },
    pickCard: { content: 'paragraph+', attrs: { activityItemId: { default: null }, title: { default: '' } } },
  } });
  const c = activity();
  const node = schema.nodeFromJSON({ type: 'communicativeActivity', attrs: { id: c.id, kind: c.kind, instruction: '', settings: c.settings }, content: c.items.map(item => ({ type: 'pickCard', attrs: { activityItemId: item.id, title: item.title }, content: [{ type: 'paragraph' }] })) });
  const [plugin] = FreshIds.config.addProseMirrorPlugins.call({});
  const out = plugin.props.transformPasted(new Slice(Fragment.from(node), 0, 0), { dragging: null });
  const copied = configFromNode(out.content.firstChild.toJSON());
  assert.notEqual(copied.id, c.id, 'a pasted copy is a separate activity');
  assert.ok(copied.items.every(i => !c.items.some(o => o.id === i.id)), 'with new card ids');
  assert.deepEqual(validateActivity(copied), [], 'and its maze still points at its own cards');
  assert.deepEqual(copied.settings.maze.open, c.settings.maze.open);
  // Moving by dragging keeps every id.
  assert.equal(plugin.props.transformPasted(new Slice(Fragment.from(node), 0, 0), { dragging: { move: true } }).content.firstChild.attrs.id, c.id);
});
