// Code fetched before it is asked for. When it can't be fetched nothing is said and nothing reloads: whatever
// needs it later sees to that.
let going = 0;
export const fetchingAhead = () => going > 0;
export const quietly = (get: () => Promise<unknown>) => { going++; void get().catch(() => {}).finally(() => { going--; }); };
