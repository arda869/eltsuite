// A watched job reads its reply as a stream. These prove that the rebuilt reply gives the same work, the same
// usage and the same problems as one that arrives whole, for each provider format, without calling any provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../../functions/ai/provider.js';
import { eventData, wholeReply } from '../../functions/ai/provider-stream.js';
import { createLive, runLive, withLive } from '../../functions/ai/live.js';
import { trackedFetch } from '../../functions/costs/fetch.js';
import { calculateCost, normaliseUsage } from '../../functions/costs/pricing.js';

const schema = { type: 'object', additionalProperties: false, required: ['title'], properties: { title: { type: 'string', minLength: 1, maxLength: 200 } } };
const value = { title: 'Café — ŞİİR 🎈 “past simple”' }, answer = JSON.stringify(value);
const bytes = new TextEncoder();
const sse = events => events.map(e => (typeof e === 'string' ? `data: ${e}` : `${e.type ? `event: ${e.type}\n` : ''}data: ${JSON.stringify(e)}`) + '\n\n').join('');
/** The text cut into pieces of `size` bytes, so letters and line breaks are cut in half too. */
const body = (text, size = 3, end) => {
  const all = bytes.encode(text); let at = 0;
  return new ReadableStream({ pull(c) { if (at >= all.length) { if (end) c.error(end); else c.close(); return; } c.enqueue(all.slice(at, at += size)); } });
};
const stream = (events, { size, end, status = 200 } = {}) => new Response(body(typeof events === 'string' ? events : sse(events), size, end), { status, headers: { 'content-type': 'text/event-stream; charset=utf-8', 'x-request-id': 'req-1' } });
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
const pieces = text => { const letters = [...text], out = []; for (let i = 0; i < letters.length; i += 5) out.push(letters.slice(i, i + 5).join('')); return out; };

// ---- each provider: the whole reply, and the same reply as its stream
const responsesUsage = { input_tokens: 1000, input_tokens_details: { cached_tokens: 200 }, output_tokens: 300, output_tokens_details: { reasoning_tokens: 120 }, total_tokens: 1300 };
const responses = (over = {}, content = [{ type: 'output_text', text: answer }]) => ({ id: 'r1', status: 'completed', output: [{ type: 'reasoning', content: [{ type: 'reasoning_text', text: 'HIDDEN THINKING' }] }, { type: 'message', content }], usage: responsesUsage, ...over });
const responseEvents = whole => [
  { type: 'response.created', response: { id: 'r1', status: 'in_progress' } }, { type: 'response.reasoning_summary_text.delta', delta: 'HIDDEN THINKING' },
  ...pieces(whole.output.at(-1)?.content?.[0]?.text ?? '').map(delta => ({ type: 'response.output_text.delta', delta })),
  { type: `response.${whole.status}`, response: whole }];
const chatUsage = { prompt_tokens: 1000, completion_tokens: 300, completion_tokens_details: { reasoning_tokens: 0 }, total_tokens: 1300 };
const chat = (over = {}, finish = 'stop', content = answer) => ({ id: 'c1', choices: [{ index: 0, finish_reason: finish, message: { role: 'assistant', content } }], usage: chatUsage, ...over });
const chatEvents = whole => [
  ...pieces(whole.choices[0].message.content ?? '').map((content, i) => ({ id: 'c1', model: whole.model, choices: [{ index: 0, delta: { content, reasoning_content: 'HIDDEN THINKING' } }], usage: { ...chatUsage, completion_tokens: i, total_tokens: 1000 + i } })),
  { id: 'c1', choices: [{ index: 0, delta: {}, finish_reason: whole.choices[0].finish_reason }] },
  ...(whole.usage ? [{ id: 'c1', choices: [], usage: whole.usage }] : []), '[DONE]'];
const messageUsage = { input_tokens: 800, cache_read_input_tokens: 200, cache_creation_input_tokens: 0, output_tokens: 300 };
const messages = (over = {}) => ({ id: 'm1', type: 'message', role: 'assistant', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: answer }], stop_reason: 'end_turn', usage: messageUsage, ...over });
const messageEvents = whole => [
  { type: 'message_start', message: { ...whole, content: [], stop_reason: null, usage: { ...whole.usage, output_tokens: 1 } } }, { type: 'ping' },
  { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'HIDDEN THINKING' } }, { type: 'content_block_stop', index: 0 },
  ...(whole.content[1] ? [{ type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } }, ...pieces(whole.content[1].text).map(text => ({ type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text } })), { type: 'content_block_stop', index: 1 }] : []),
  { type: 'message_delta', delta: { stop_reason: whole.stop_reason }, usage: whole.usage && { output_tokens: whole.usage.output_tokens } }, { type: 'message_stop' }];

const providers = {
  openai: { model: 'gpt-6.1-sol', whole: responses, events: responseEvents, noUsage: { usage: undefined }, limit: () => responses({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }), refusal: () => responses({}, [{ type: 'refusal', refusal: 'No.' }]), midError: { type: 'error', code: 'server_error', message: 'SECRET' }, stream: { stream: true, stream_options: { include_obfuscation: false } } },
  google: { model: 'gemini-3-flash-preview', whole: chat, events: chatEvents, noUsage: { usage: undefined }, limit: () => chat({}, 'length'), refusal: () => chat({}, 'content_filter'), midError: { error: { code: 503, message: 'SECRET', status: 'UNAVAILABLE' } }, stream: { stream: true, stream_options: { include_usage: true } } },
  anthropic: { model: 'claude-sonnet-5-5', whole: messages, events: messageEvents, noUsage: { usage: undefined }, limit: () => messages({ stop_reason: 'max_tokens' }), refusal: () => messages({ stop_reason: 'refusal' }), midError: { type: 'error', error: { type: 'overloaded_error', message: 'SECRET' } }, stream: { stream: true } },
  deepseek: { model: 'deepseek-v4-pro', whole: responses, events: whole => responseEvents(whole).slice(1), noUsage: { usage: undefined }, limit: () => responses({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }), refusal: () => responses({}, [{ type: 'refusal', refusal: 'No.' }]), midError: { type: 'error', code: 'server_error', message: 'SECRET' }, stream: { stream: true } },
};
const routed = model => ({ doc: () => ({ get: async () => ({ exists: true, data: () => ({ routes: { outline: model }, thinking: {} }) }) }) });
const ask = (provider, reply, { sent = [], timeoutMs = 60000 } = {}) => generate({
  model: provider.model, name: 'outline', schema, instructions: 'Write a title.', input: { task: 'x' }, routingDb: routed(provider.model), apiKey: 'test-key', timeoutMs, googleProject: 'test-project', googleTokenProvider: async () => 'token',
  openaiSecretProvider: async () => 'test-key', deepseekSecretProvider: async () => 'test-key', anthropicSecretProvider: async () => 'test-key',
  fetchImpl: (url, options) => trackedFetch(url, options, async (to, init) => {
    if (/count_tokens|input_tokens/.test(to)) return json({ input_tokens: 1000 });
    assert.equal('live' in init, false, 'our own option never reaches the network'); assert.equal('costMetadata' in init, false);
    sent.push(init.body); return typeof reply === 'function' ? reply(init) : reply;
  }),
});
const watched = async work => {
  const events = [], live = createLive(e => { events.push(structuredClone(e)); }, { every: 0 });
  live.view('outline', v => ({ title: v.title, parts: [] }));
  let result, error;
  try { result = await runLive(live, work); } catch (e) { error = e; }
  live.close();
  return { result, error, events };
};
const reasonOf = async work => { try { await work(); } catch (e) { return e.reason ?? e.name; } return 'none'; };

for (const [name, provider] of Object.entries(providers)) {
  test(`${name}: a watched reply gives the same value, usage and cost, and its text appears as it is written`, async () => {
    const whole = provider.whole(), plainSent = [], liveSent = [];
    const plain = await ask(provider, json(whole), { sent: plainSent });
    for (const size of [1, 3, 64, 100000]) {
      const { result, events } = await watched(() => ask(provider, stream(provider.events(whole), { size }), { sent: liveSent }));
      assert.deepEqual(result, plain); assert.deepEqual(result.value, value);
      let title = ''; const seen = [];
      for (const e of events) for (const c of e.c ?? []) { if (c.v?.title !== undefined) title = c.v.title; else if (c.p[0] === 'title') title = 'a' in c ? title + c.a : c.v; seen.push(title); }
      assert.equal(title, value.title); if (size < 1000) assert.ok(seen.length > 2, 'the title grows');
      assert.ok(seen.every(s => value.title.startsWith(s) && !/\ufffd/.test(s) && !/[\ud800-\udbff]$/.test(s)), 'no half letters');
      assert.ok(!JSON.stringify(events).includes('HIDDEN'));
    }
    // Only the wish to have it as a stream was added to the request.
    const before = JSON.parse(plainSent[0]), after = JSON.parse(liveSent[0]);
    for (const key of ['stream', 'stream_options']) { delete before[key]; }
    assert.deepEqual(Object.fromEntries(Object.entries(after).filter(([k]) => ['stream', 'stream_options'].includes(k))), provider.stream);
    for (const key of ['stream', 'stream_options']) delete after[key];
    assert.deepEqual(after, before);
    // Priced the same.
    const rebuilt = await (await wholeReply(stream(provider.events(whole)), { format: name === 'google' ? 'chat' : name === 'anthropic' ? 'messages' : 'responses' })).json();
    const usage = normaliseUsage(provider.model, whole);
    assert.ok(Object.keys(usage).length); assert.deepEqual(normaliseUsage(provider.model, rebuilt), usage);
    assert.deepEqual(calculateCost(provider.model, normaliseUsage(provider.model, rebuilt), 'provider_usage'), calculateCost(provider.model, usage, 'provider_usage'));
  });

  test(`${name}: refusals, limits, missing usage and errors end the same way as without a stream`, async () => {
    for (const whole of [provider.limit(), provider.refusal(), provider.whole(provider.noUsage)]) {
      const plain = await reasonOf(() => ask(provider, json(whole)));
      assert.notEqual(plain, 'none');
      const { error } = await watched(() => ask(provider, stream(provider.events(whole))));
      assert.equal(error?.reason, plain); assert.ok(!error.message.includes('SECRET'));
    }
    const started = provider.events(provider.whole()).slice(0, 8);
    const mid = await watched(() => ask(provider, stream([...started, provider.midError])));
    assert.equal(mid.error?.reason, 'provider'); assert.ok(!mid.error.message.includes('SECRET')); assert.ok(!JSON.stringify(mid.events).includes('SECRET'));
    const cut = await watched(() => ask(provider, stream(started)));
    assert.equal(cut.error?.reason, 'connection');
    const lost = await watched(() => ask(provider, stream(started, { end: new TypeError('terminated') })));
    assert.equal(lost.error?.reason, 'connection');
    const broken = await watched(() => ask(provider, stream('data: {"type":\n\n')));
    assert.equal(broken.error?.reason, await reasonOf(() => ask(provider, new Response('{"type":', { headers: { 'content-type': 'application/json' } }))));
    // Refused before anything was written: an ordinary error reply.
    for (const status of [400, 429, 500]) assert.equal((await watched(() => ask(provider, json({ error: { code: 'x' } }, status)))).error?.reason, await reasonOf(() => ask(provider, json({ error: { code: 'x' } }, status))));
    // A provider that answers whole although a stream was asked for.
    assert.deepEqual((await watched(() => ask(provider, json(provider.whole())))).result.value, value);
  });

  test(`${name}: the time limit still holds while the reply is being written`, async () => {
    const slow = init => new Response(new ReadableStream({ start(c) {
      c.enqueue(bytes.encode(sse(provider.events(provider.whole()).slice(0, 8)))); init.signal.addEventListener('abort', () => c.error(init.signal.reason));
    } }), { headers: { 'content-type': 'text/event-stream' } });
    const keep = setTimeout(() => {}, 5000); // the limit's own timer doesn't keep a test alive
    const { error, events } = await watched(() => ask(provider, slow, { timeoutMs: 1100 }));
    clearTimeout(keep);
    assert.equal(error?.reason, 'timeout'); assert.ok(events.some(e => e.t === 'draft'));
  });
}

test('event reading accepts every kind of line ending, comments and several data lines', async () => {
  const read = async (text, size) => { const out = []; for await (const d of eventData(body(text, size))) out.push(d); return out; };
  for (const size of [1, 2, 1000]) {
    assert.deepEqual(await read(': hello\n\ndata: one\n\nevent: x\ndata:two\ndata: lines\n\n', size), ['one', 'two\nlines']);
    assert.deepEqual(await read('data: a\r\n\r\ndata: b\r\n\r\n', size), ['a', 'b']);
    assert.deepEqual(await read('data: a\r\rdata: b\r\r', size), ['a', 'b']);
    assert.deepEqual(await read('data: last without an end', size), ['last without an end']);
  }
});

test('a job nobody watches, or a job with no view, sends exactly today’s request', async () => {
  for (const provider of Object.values(providers)) {
    const bare = [], other = [], unwatched = [];
    await ask(provider, json(provider.whole()), { sent: bare });
    const live = createLive(() => {}); live.view('review', () => null);
    await runLive(live, () => ask(provider, json(provider.whole()), { sent: other }));
    const request = { acceptsStreaming: false }, response = { sendChunk: () => { throw Error('Nothing is sent.'); } };
    await withLive(request, response, () => ask(provider, json(provider.whole()), { sent: unwatched }));
    assert.equal(other[0], bare[0]); assert.equal(unwatched[0], bare[0]);
    assert.notEqual(JSON.parse(bare[0]).stream, true);
  }
});

test('a page that goes away, or a draft that can’t be drawn, never stops the job', async () => {
  const provider = providers.openai;
  for (const sendChunk of [() => { throw Error('gone'); }, () => Promise.reject(Error('gone')), () => false]) {
    const response = { sendChunk };
    const result = await withLive({ acceptsStreaming: true }, response, async () => {
      const { liveView, liveStage } = await import('../../functions/ai/live.js');
      liveView('outline', () => { throw Error('can’t draw'); }); liveStage('write');
      return ask(provider, init => JSON.parse(init.body).stream ? stream(provider.events(provider.whole())) : json(provider.whole()));
    });
    assert.deepEqual(result.value, value);
  }
});
