// Which answer a question finds. The matcher is shared with the server (functions/schwa/match.js), so both read a
// question the same way. When it isn’t sure it says so and the server is asked: the device never decides that a
// question isn’t about ELT Suite.
export { match, related, type Known } from '../../functions/schwa/match.js';
export { entryOf } from '../../functions/schwa/known.js';
