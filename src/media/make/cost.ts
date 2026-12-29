import { weekIsOn } from '../../ai/week';
/** What to say about the credit when a job failed. The server says whether one was taken; when it doesn't, neither do we. */
export function failedWords(e: unknown, otherwise: string): string {
  const x = e as { message?: string; details?: { charged?: boolean } | null }, said = (x?.message || otherwise).trim();
  const credit = weekIsOn() ? (x?.details?.charged === undefined ? '' : ' It didn’t use any of this week’s AI.') : x?.details?.charged === true ? ' It used 1 credit.' : x?.details?.charged === false ? ' No credit was used.' : '';
  return /[.!?…]$/.test(said) ? said + credit : said + '.' + credit;
}
export const codeOf = (e: unknown) => String((e as { code?: string })?.code ?? '').replace('functions/', '');
export const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`;
export const lines = (n: number) => `${n} ${n === 1 ? 'line' : 'lines'}`;
export const voices = (n: number) => `${n} ${n === 1 ? 'voice' : 'voices'}`;
/** Which job a song is: the short ones cost less. */
export const songUse = (brief: { duration?: number }) => (brief.duration === 30 ? 'songShort' : 'song');
