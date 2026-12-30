export const youtubeId = (u: string) => /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(u)?.[1];
/** Only https links go in front of learners. */
export const safeUrl = (u: string) => (/^https:\/\//i.test(u.trim()) ? u.trim() : '');
export const hostOf = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
