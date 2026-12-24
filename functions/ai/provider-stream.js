// Reads a provider's event stream and puts its complete reply back together, so that prices, budgets,
// checks and problems work from the same body as a reply that arrived in one piece.
// One reader for each format the four adapters use:
//   responses – semantic events; the last one (completed, incomplete or failed) holds the whole reply
//   chat      – pieces of one choice; usage is a running total, so only the last one counts
//   messages  – blocks that are opened, added to and closed; usage totals replace the earlier ones
// Only the written answer is passed on while it arrives. A model's thinking never is.

const interrupted = () => new TypeError('The stream stopped before the reply was complete.');

/** The `data` of each event, in order. Pieces may end anywhere, also in the middle of a character. */
export async function* eventData(stream) {
  const decoder = new TextDecoder();
  let rest = '', data = [];
  const take = line => {
    if (line === '') { const whole = data.join('\n'); data = []; return whole; }
    if (line.startsWith('data:')) data.push(line.slice(line[5] === ' ' ? 6 : 5));
    return '';
  };
  for await (const piece of stream) {
    rest += typeof piece === 'string' ? piece : decoder.decode(piece, { stream: true });
    // A carriage return at the very end may be half of a line break that is still on its way.
    let end;
    while ((end = /\r\n|\n|\r(?=[^])/.exec(rest))) {
      const whole = take(rest.slice(0, end.index));
      rest = rest.slice(end.index + end[0].length);
      if (whole) yield whole;
    }
  }
  rest += decoder.decode();
  for (const line of [...rest.split(/\r\n|\n|\r/), '']) { const whole = take(line); if (whole) yield whole; }
}

// A problem that arrives inside a stream is reported the way the same problem is when nothing has been sent yet.
const STATUS = { overloaded_error: 529, api_error: 500, server_error: 500, rate_limit_error: 429, rate_limit_exceeded: 429, invalid_request_error: 400, authentication_error: 401, permission_error: 403, not_found_error: 404, billing_error: 402, timeout_error: 504 };
function problem(error, body) {
  const code = error?.code ?? error?.type;
  const status = Number.isInteger(error?.code) && error.code >= 400 && error.code < 600 ? error.code : STATUS[code] ?? STATUS[error?.type] ?? 500;
  return { status, body: { ...body, error: { ...(error && typeof error === 'object' ? error : {}) } } };
}
const outputText = body => (Array.isArray(body?.output) ? body.output : []).flatMap(item => item.content ?? []).some(part => ['output_text', 'refusal'].includes(part.type));

const READERS = {
  responses: onText => {
    let text = '', done = null;
    return {
      add(event) {
        if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') { text += event.delta; onText(text); }
        else if (event.type === 'error') done = problem(event.error ?? event, {});
        else if (['response.completed', 'response.incomplete', 'response.failed'].includes(event.type)) {
          const body = event.response;
          if (!body || typeof body !== 'object') throw interrupted();
          done = { status: 200, body: body.status === 'completed' && text && !outputText(body) ? { ...body, output: [{ type: 'message', content: [{ type: 'output_text', text }] }] } : body };
        }
        return !!done;
      },
      end: () => done,
    };
  },
  chat: onText => {
    const body = { object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: '' }, finish_reason: null }] };
    const choice = body.choices[0];
    let failed = null, closed = false;
    return {
      add(event) {
        if (event === '[DONE]') { closed = true; return true; }
        const error = event.error ?? (Array.isArray(event) ? event[0]?.error : undefined);
        if (error) { failed = problem(error, {}); return true; }
        for (const key of ['id', 'model', 'created']) if (event[key] != null) body[key] = event[key];
        const next = (event.choices ?? []).find(c => (c.index ?? 0) === 0);
        if (next?.finish_reason) choice.finish_reason = next.finish_reason;
        // Totals sent along the way are still growing. Only those that come with the end, or after it, are the bill.
        if (event.usage && choice.finish_reason) body.usage = event.usage;
        if (typeof next?.delta?.refusal === 'string') choice.message.refusal = (choice.message.refusal ?? '') + next.delta.refusal;
        if (typeof next?.delta?.content === 'string' && next.delta.content) { choice.message.content += next.delta.content; onText(choice.message.content); }
        return false;
      },
      end: () => failed ?? (choice.finish_reason || closed ? { status: 200, body } : null),
    };
  },
  messages: onText => {
    let body = null, failed = null, stopped = false;
    const written = () => body.content.filter(block => block.type === 'text').map(block => block.text).join('');
    return {
      add(event) {
        if (event.type === 'error') { failed = problem(event.error, {}); return true; }
        if (event.type === 'message_start') body = { ...event.message, content: [...(event.message?.content ?? [])], usage: { ...event.message?.usage } };
        if (!body) return false;
        if (event.type === 'content_block_start') body.content[event.index] = { ...event.content_block };
        else if (event.type === 'content_block_delta') {
          const block = body.content[event.index];
          if (block?.type === 'text' && event.delta?.type === 'text_delta') { block.text = (block.text ?? '') + event.delta.text; onText(written()); }
        } else if (event.type === 'message_delta') {
          for (const [key, value] of Object.entries(event.delta ?? {})) if (value !== undefined) body[key] = value;
          for (const [key, value] of Object.entries(event.usage ?? {})) if (value != null) body.usage[key] = value;
        } else if (event.type === 'message_stop') { stopped = true; return true; }
        return false;
      },
      end: () => failed ?? (stopped ? { status: 200, body: { ...body, content: body.content.filter(Boolean) } } : null),
    };
  },
};
export const STREAM_FORMATS = Object.keys(READERS);

const isStream = response => /^text\/event-stream\b/i.test(response.headers?.get?.('content-type') ?? '');

/**
 * The provider's response with its reply made whole. A reply that didn't come as a stream, and a refusal
 * before the stream began, are passed back untouched. Throws, as a lost connection does, when the stream
 * stops early; a time limit reached while reading keeps its own name.
 */
export async function wholeReply(response, { format, onText = () => {} }) {
  if (!response.ok || !isStream(response) || !response.body) return response;
  const reader = READERS[format]?.((text) => { try { onText(text); } catch { /* showing the draft never stops the work */ } });
  if (!reader) throw Error('Choose a supported stream format.');
  for await (const data of eventData(response.body)) {
    let event = data;
    if (data !== '[DONE]') event = JSON.parse(data);
    // An event we don’t know is passed over, so a provider can add new ones.
    if ((event === '[DONE]' || event && typeof event === 'object') && reader.add(event)) break;
  }
  const result = reader.end();
  if (!result) throw interrupted();
  const { status, body } = result;
  return { ok: status < 400, status, headers: response.headers, json: async () => body };
}
