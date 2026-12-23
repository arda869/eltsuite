// Which of the thesaurus's 256 files a word is in (public/thesaurus, made by scripts/thesaurus-data.mjs).
export function bucketOf(word) {
  let h = 7;
  for (let i = 0; i < word.length; i++) h = (h * 31 + word.charCodeAt(i)) >>> 0;
  return (h % 256).toString(16).padStart(2, '0');
}
