// Pinned chats: five at most, and one that is gone gives its place back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pinsAfter } from '../src/messages/pinList.ts';
const chats = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id }));
test('pin and unpin', () => { assert.deepEqual(pinsAfter(['a'], 'b', true, chats), ['a', 'b']); assert.deepEqual(pinsAfter(['a', 'b'], 'a', false, chats), ['b']); assert.deepEqual(pinsAfter(['a'], 'a', true, chats), ['a']); });
test('a sixth is refused, and unpinning always works', () => { const five = ['a', 'b', 'c', 'd', 'e']; assert.equal(pinsAfter(five, 'f', true, chats), null); assert.equal(pinsAfter(five, 'c', false, chats).length, 4); });
test('a chat they are no longer in gives its place back', () => assert.deepEqual(pinsAfter(['a', 'b', 'c', 'd', 'gone'], 'f', true, chats), ['a', 'b', 'c', 'd', 'f']));
