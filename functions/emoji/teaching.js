// Our own teaching emoji, for the app and the server. They have no place in Unicode: each is one private character, its
// code here for ever, because it is in people's messages and lessons. Add new ones at the end, with a drawing in
// scripts/emoji/draw/teaching.mjs; never take a line out or give its code to another. Only ELT Suite can draw them, so
// everything that leaves it (a file, an email, a notification, a copy) goes through inWords. `staff`: only teachers are
// offered it. The first short name is the one shown.
const LINES = `
ee10|good-try|Good try|good_try|well tried,nice try,effort,encourage,praise,keep going
ee11|nearly-there|Nearly there|nearly_there almost|almost,close,not quite,progress,keep going,mountain,climb
ee12|say-it-again|Say it again|say_it_again|repeat,drill,once more,pronunciation,lips,mouth
ee13|louder-please|Louder, please|louder louder_please|speak up,volume,can’t hear,listen,ear
ee14|think-first|Think first|think_first|thinking time,wait,pause,plan,prepare
ee15|your-turn|Your turn|your_turn|over to you,you go,speak,next
ee16|work-in-pairs|Work in pairs|in_pairs pair_work|pair work,partner,discuss,together,talk
ee17|got-it|Got it|got_it|understand,understood,i see,clear,idea,lightbulb
ee18|im-lost|I’m lost|im_lost lost|confused,don’t understand,help,map,no idea
ee19|still-thinking|Still thinking|still_thinking|wait,more time,not ready,hmm,hold on
ee1a|one-more-time|One more time|one_more_time|again,repeat,replay,listen again,play it again,headphones
ee1b|my-hand-is-up|My hand is up|my_hand_is_up hand_up|question,can i ask,volunteer,me,answer
ee1c|tongue-tied|Tongue-tied|tongue_tied|can’t say it,pronunciation,tongue twister,stuck,lost for words
ee1d|finished|Finished|finished|done,ready,complete,all done
ee1e|schwa|Schwa|schwa|weak sound,unstressed,vowel,phoneme,phonemic,pronunciation,ipa
ee1f|silent-letter|Silent letter|silent_letter|spelling,not pronounced,knee,quiet,shh,pronunciation
ee20|word-stress|Word stress|word_stress|syllable,stressed,rhythm,pronunciation
ee21|gap|Gap|gap gap_fill|gap fill,missing word,blank,cloze,fill in
ee22|word-order|Word order|word_order|sentence,grammar,syntax,swap,reorder
ee23|false-friends|False friends|false_friends|vocabulary,translation,mask,cognate
ee24|irregular-verb|Irregular verb|irregular_verb irregular|grammar,past tense,exception,odd one out
ee25|marking|Marking|marking|correcting,grading,homework,exercise books,red pen|staff
ee26|photocopier-jam|Photocopier jam|photocopier_jam photocopier|copier,printer,paper jam,broken,copies|staff
ee27|dry-board-pen|Dry board pen|dry_board_pen board_pen|whiteboard,marker,run out,no ink|staff
ee28|lesson-plan|Lesson plan|lesson_plan|planning,stages,timing,clipboard,observation|staff
ee29|flashcards|Flashcards|flashcards|vocabulary,cards,pictures,words|staff
ee2a|coffee-first|Coffee first|coffee_first|tired,break,morning,staffroom,tea|staff
ee2b|bells-gone|Bell’s gone|bells_gone|bell has gone,end of lesson,time’s up,late,run|staff
`;
export const TEACHING = LINES.trim().split('\n').map((line) => {
  const [code, id, name, short, words, staff = ''] = line.split('|');
  return { code, char: String.fromCharCode(parseInt(code, 16)), id: 'teaching-' + id, name, short: short.split(' '), words: words.split(','), staff: !!staff };
});
const BY = new Map(TEACHING.map((e) => [e.char, e]));
/** The one a character is, if it is ours. */
export const ownEmoji = (char) => BY.get(char);

// The whole place kept for ours, so that one an older copy of the app doesn't know yet is still never an empty box.
const OWN = /[\uee10-\ueeff]/, EACH = /[\uee10-\ueeff]/g;
const word = (c) => !!c && /[\p{L}\p{N}\uee10-\ueeff]/u.test(c), letter = (c) => !!c && /[\p{L}\p{N}]/u.test(c);
const put = (text, as) => (typeof text === 'string' && OWN.test(text)
  ? text.replace(EACH, (c, at, all) => (word(all[at - 1]) ? ' ' : '') + as(BY.get(c)?.name) + (letter(all[at + 1]) ? ' ' : '')) : text);
/** The text with each of ours as its words, “(Got it)”, set apart from the words beside it. */
export const inWords = (text) => put(text, (name) => `(${name ?? 'Emoji'})`);
/** The same for everything written in some content, a list or a table (plain data only). */
export const allInWords = (data) => {
  const json = JSON.stringify(data);
  return json !== undefined && OWN.test(json) ? JSON.parse(json, (_, v) => inWords(v)) : data;
};
/** For a voice that reads aloud: the words alone. */
export const spoken = (text) => put(text, (name) => name ?? '');
