// What a lesson's slides do with everything in the Add window (src/slides). A new element is decided here too:
//  text      its words, as text learners can read from the back
//  question  the same, with its answers on the slide after it
//  shapes    boxes, cards, tables and diagrams PowerPoint can edit
//  drawing   a picture of what the app draws
//  sound     the recording or video, or its link and QR code
//  screen    it only works on a screen: its question or instruction is on the slide, and the window names it
//  link      a minigame: its QR code when it already has a link, or what it prints as, or the window names it
//  print     each learner needs a sheet: the slide has what they share, and the window says to print the sheets
//  partner   partners have different parts: they are never on the slide, and the window says to print them
//  nothing   it has no words of its own (a line, a break)
const all = (what, keys) => Object.fromEntries(keys.trim().split(/\s+/).map((k) => [k, what]));
export const DECIDED = {
  ...all('question', `gap drop bank lettergap wordform radio dropdown truefalse notgiven match pq-matching order pq-sentences pq-categorise pq-odd pq-fix
    pq-transform pq-highlight pq-gapped pq-label pq-dictation writing pq-pairs pq-crossword pq-wordsearch pq-snake reveal
    activity-strips activity-findPartner activity-dominoes activity-tiles activity-memory activity-snap activity-goFish activity-logicGrid activity-sealedBids
    flashdeck flash-flip flash-learn flash-write flash-spell flash-match flash-test flash-race`),
  ...all('text', `textbox read-box read-exam read-notebook read-sticky read-email read-browser read-message info b-useful b-tip b-didyouknow b-note b-aims b-notice b-watch
    read-feature read-cutting read-interview read-profiles read-quiz read-review read-guide read-postcard read-ads read-menu dialogue b-dialogue b-glossary
    pq-speaking b-discuss pronunciation survey survey-file survey-scored reflect b-cando peer cite dictcut b-wordbox stress ipa phoncard b-pron subst heading h1 h2 h3 text list numbered checklist quote
    subtask pdf tt-plan studio-plan block-plan tt-analysis studio-language tt-loop tt-rehearsal tt-exam tt-reflection tt-observe tt-org studio-reflection block-reflection
    studio-reading block-reading studio-research studio-corpus studio-discourse block-observation block-meeting activity-compareAccounts activity-findSomeone activity-formFill activity-passWrite activity-speaking`),
  ...all('shapes', `activity-survey activity-opinion activity-ranking activity-guessChart activity-bingo activity-taboo activity-backToBoard
    drawcard wheel boxes panels panels-bubbles dg-mind dg-tree dg-venn dg-compare dg-quad dg-flow dg-steps dg-cycle dg-cline dg-pyramid table drawboard linkcard`),
  ...all('drawing', 'activity-board activity-counters activity-languageMaze phonchart phonhow image chart map calendar calendar-q calendar-pair timeline clock-show clock'),
  ...all('sound', 'media inline-video'),
  ...all('screen', 'speaking collab board postits upload reflist'),
  ...all('print', 'activity-ships activity-secretPicture activity-pairedCrossword'),
  ...all('partner', 'activity-cue activity-cue-pair activity-spot'),
  ...all('link', 'mini-bridge mini-popup mini-maze mini-balloon mini-fruit mini-sort mini-track mini-safari mini-drums mini-potato mini-train mini-bugs mini-echo mini-noughts mini-odd mini-missing mini-ladder mini-double'),
  ...all('nothing', 'column pagebreak divider'),
};
