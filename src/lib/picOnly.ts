// An answer that is only a small picture: one to three emoji and nothing else. A lesson style can show it bigger.
const ONE = /^(?:\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}[\uFE0E\uFE0F]?\p{Emoji_Modifier}?)*)/u;
export function picOnly(text: unknown): boolean {
  let rest = String(text ?? '').replace(/\s+/g, ''), n = 0;
  while (rest && n < 3) { const m = ONE.exec(rest); if (!m || /^[©®™]$/.test(m[0])) return false; rest = rest.slice(m[0].length); n++; }
  return n > 0 && !rest;
}
