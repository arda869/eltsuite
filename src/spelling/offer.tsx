// The spelling suggestions for a word that was right-clicked. They are part of the right-click menu that
// opens (components/ContextMenu and editor/ContextMenu), never a second menu on top of it.
export type SpellingOffer = {
  word: string;
  suggestions: string[];
  english: string;
  // Where the word is, in rich text: its editor puts the new word there itself, so its formatting stays.
  range: Range | null;
  replace: (word: string) => void;
  ignore: () => void;
};
let find: ((e: MouseEvent) => SpellingOffer | null) | null = null;
export const setSpellingFinder = (f: typeof find) => { find = f; };
export const spellingAt = (e: MouseEvent): SpellingOffer | null => find?.(e) ?? null;

export function SpellingRows({ offer, close, replace = offer.replace }: { offer: SpellingOffer; close: () => void; replace?: (word: string) => void }) {
  return (
    <div className="ctx-spell" role="group" aria-label={`Spelling of ${offer.word}`}>
      <div className="ctx-spell-words">
        {offer.suggestions.length
          ? offer.suggestions.slice(0, 4).map((w) => <button type="button" role="menuitem" key={w} className="ctx-spell-w" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); replace(w); }}>{w}</button>)
          : <span className="ctx-spell-none">No suggestions</span>}
      </div>
      <button type="button" role="menuitem" className="ctx-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { close(); offer.ignore(); }}>
        <span className="ctx-ic" /><span className="ctx-l">Ignore “{offer.word}”</span><span className="ctx-hint">{offer.english}</span>
      </button>
    </div>
  );
}
