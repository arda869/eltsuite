// What someone was writing belongs to them: it goes from the device when they sign out.
import test from 'node:test';
import assert from 'node:assert/strict';
const store = (o = {}) => { for (const [k, f] of Object.entries({ getItem: (k) => (Object.hasOwn(o, k) ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; } })) Object.defineProperty(o, k, { value: f }); return o; };
globalThis.window = new EventTarget();
const { draftsOf, chatDraft } = await import('../src/lib/drafts.ts');

test('an unsent message goes when the person signs out, and is never shown to the next one', () => {
  const s = (globalThis.sessionStorage = store({ 'chat-draft:c1': 'from before drafts had an owner', 'draft:board:c:k': 'a post', other: 'x' }));
  draftsOf('ana');
  assert.equal(chatDraft('c1').read(), null, 'one with no owner is never shown');
  assert.equal(s.getItem('draft:board:c:k'), 'a post');
  const typing = chatDraft('c1');
  typing.write('Dear Ben');
  draftsOf('ana'); // the page opened again
  assert.equal(chatDraft('c1').read(), 'Dear Ben');
  s.setItem('ll.dock2', '{}');
  draftsOf(null);
  assert.deepEqual(Object.keys(s), ['other']);
  typing.write('Dear Ben, I'); // still waiting to be kept when they signed out
  assert.equal(s.getItem('chat-draft:c1'), null);
  draftsOf('cem');
  typing.write('Dear Ben, I');
  assert.equal(chatDraft('c1').read(), null);
  // Someone else signing in without a sign-out in between.
  chatDraft('c1').write('Cem’s'); s.setItem('draft:board:c:k', 'Cem’s post');
  draftsOf('dee');
  assert.deepEqual(Object.keys(s).sort(), ['drafts-of', 'other']);
});
