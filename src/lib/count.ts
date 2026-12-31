// “1 day” and “2 days”: a number with its word, so nothing ever says “1 days”.
export const plural = (n: number, one: string, many = one + 's', shown: string | number = n) => `${shown} ${n === 1 ? one : many}`;
