import { LinkMark, prosodyAttrs } from '../editor/Prosody';
import { glabelAttrs } from '../editor/Symbols';
import '../lib/extras.css';

// The homepage sentence, marked with the same pronunciation and grammar marks teachers add in a
// lesson (Prosody.tsx, Symbols.tsx), as said in standard southern British English: the d of
// “good” runs into the t of “teaching”, so it isn’t heard on its own, and “teaching” links into
// the vowel of “is”.
// “is” keeps its /ɪ/ (it has no schwa), and “worth sharing” has no link: /θ/ meets /ʃ/.
// test/public-examples.test.mjs checks these marks.
const sd = (k: string, s: string, text: string) => <span {...prosodyAttrs('speechSound', { k, s })}>{text}</span>;

export function LanguageMoment() {
  return (
    <>
    <p className="pub-lang-sentence" lang="en-GB">
      <span className="sr-only">Good teaching is worth sharing.</span>
      <span aria-hidden="true">
        <span className="pub-lang-keep"><span {...glabelAttrs({ text: 'Adj.', at: 'above', tone: 'accent', shape: 'plain' })}>Goo{sd('drop', 'cross', 'd')}</span> <span className="pub-lang-link">teaching<LinkMark k="link" s="under" />is</span></span>{' '}
        <span className="pub-lang-keep">worth sharing.</span>
      </span>
    </p><p lang="en-GB"><span className="sr-only">British English phonemic transcription: </span><span>/ˈɡʊd ˈtiːtʃɪŋ ɪz ˈwɜːθ ˈʃeərɪŋ/</span></p></>
  );
}
