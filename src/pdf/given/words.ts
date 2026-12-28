export const shownPlural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const firstName = (n: string) => n.trim().split(/\s+/)[0] || n;
export const shortDay = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' }).replace(',', '');
