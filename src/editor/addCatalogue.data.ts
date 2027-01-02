// Generated from the SOW-016 final map (final-map.json): the groups, cards, kinds, lines and
// search words of the Add window. Edit here when a card is added; addCatalogue.ts reads it.
import type { AddCardData, AddGroupData, AddGoToData } from './addCatalogue';

export const GROUP_DATA: AddGroupData[] = [
 {
  "id": "questions",
  "name": "Questions",
  "rail": "Questions that are checked automatically",
  "line": "Learners answer, and their answers are checked straight away.",
  "see": "To label a diagram instead, see Pictures and diagrams.",
  "seeGroup": "pictures",
  "icon": "check",
  "only": ""
 },
 {
  "id": "texts",
  "name": "Texts, sound and video",
  "rail": "Listen, watch and follow",
  "line": "Texts, sounds and videos for learners.",
  "see": "Questions about a text or a recording are in Questions.",
  "seeGroup": "questions",
  "icon": "script",
  "only": ""
 },
 {
  "id": "reading",
  "name": "Reading",
  "rail": "Messages, magazines, menus",
  "line": "Texts that look like the real thing.",
  "see": "Recordings and dialogues are in Texts, sound and video.",
  "seeGroup": "texts",
  "icon": "page",
  "only": ""
 },
 {
  "id": "speaking",
  "name": "Speaking and writing",
  "rail": "Answers you check yourself",
  "line": "Open answers. You listen, read or mark.",
  "see": "Writing, AI conversation and Pronunciation are in Language feedback.",
  "seeGroup": "feedback",
  "icon": "discuss",
  "only": ""
 },
 {
  "id": "feedback",
  "name": "Language feedback",
  "rail": "Writing, speaking, pronunciation",
  "line": "Learners write, talk or record. You check the feedback before they see it.",
  "see": "Speaking prompts and files to hand in are in Speaking and writing.",
  "seeGroup": "speaking",
  "icon": "message",
  "only": ""
 },
 {
  "id": "communicative",
  "name": "Communicative activities",
  "rail": "Pairs, groups, the whole class",
  "line": "Speaking activities for pairs, groups and the whole class.",
  "see": "Games such as Taboo and Bingo are in Games and puzzles.",
  "seeGroup": "games",
  "icon": "groups",
  "only": ""
 },
 {
  "id": "games",
  "name": "Games and puzzles",
  "rail": "For warmers and revision",
  "line": "Games for pairs, groups and teams, and puzzles.",
  "see": "Flashcards are in Words and pronunciation.",
  "seeGroup": "words",
  "icon": "pick",
  "only": ""
 },
 {
  "id": "minigames",
  "name": "Minigames",
  "rail": "Quick games on screen",
  "line": "Short games learners play on screen, with your own words.",
  "see": "Looking for games with speaking? They’re in Games and puzzles.",
  "seeGroup": "games",
  "icon": "minigames",
  "only": ""
 },
 {
  "id": "words",
  "name": "Words and pronunciation",
  "rail": "Flashcards, word boxes, sounds",
  "line": "Words to learn and the sounds of English.",
  "see": "Crosswords and word searches are in Games and puzzles.",
  "seeGroup": "games",
  "icon": "ipa",
  "only": ""
 },
 {
  "id": "pictures",
  "name": "Pictures and diagrams",
  "rail": "Maps, charts, calendars",
  "line": "Pictures and diagrams to look at, label and discuss.",
  "see": "Sound and video are in Texts, sound and video.",
  "seeGroup": "texts",
  "icon": "picture",
  "only": ""
 },
 {
  "id": "boxes",
  "name": "Boxes and layout",
  "rail": "Headings, tables, boxes",
  "line": "Rules, tips, tables and page layout.",
  "see": "A box of words for the task is Word box, in Words and pronunciation.",
  "seeGroup": "words",
  "icon": "table",
  "only": ""
 },
 {
  "id": "teacher",
  "name": "Teacher development",
  "rail": "For training courses",
  "line": "Plans, analysis and reflection, for training courses and for your own development.",
  "see": "",
  "seeGroup": "",
  "icon": "classes",
  "only": "Only in teacher training classes (lessons) and for teachers in Collab."
 }
];

export const CARD_DATA: AddCardData[] = [
 {
  "id": "gap-fill",
  "group": "questions",
  "name": "Gap",
  "line": "Learners fill the gaps, by typing or from a word bank.",
  "who": "",
  "paper": "",
  "onPaper": "Gaps print as lines, and the word bank prints as boxes.",
  "words": [
   "blank",
   "cloze",
   "fill in",
   "missing word",
   "word bank",
   "drag and drop",
   "letters",
   "spelling",
   "stem",
   "Use of English",
   "gap fill",
   "letter gaps",
   "word formation"
  ],
  "old": [
   "Gap",
   "Letter gaps"
  ],
  "kinds": [
   {
    "key": "gap",
    "name": "Typed",
    "line": "Learners type the missing word."
   },
   {
    "key": "drop",
    "name": "With a word bank",
    "line": "Learners drag words from a word bank into the gaps."
   },
   {
    "key": "bank",
    "name": "Only the word bank",
    "line": "The word bank is added with your first word-bank gap.",
    "partOf": "drop"
   },
   {
    "key": "lettergap",
    "name": "One line per letter",
    "line": "A short line for each letter shows how long the word is.",
    "startAs": "gap"
   },
   {
    "key": "wordform",
    "name": "Word formation",
    "line": "Learners change the word in capitals to fit the gap.",
    "startAs": "gap"
   }
  ]
 },
 {
  "id": "multiple-choice",
  "group": "questions",
  "name": "Multiple choice",
  "line": "Learners choose the answer, from a list or in the sentence.",
  "who": "",
  "paper": "",
  "onPaper": "Each question with all its options.",
  "words": [
   "MCQ",
   "options",
   "choose",
   "circle",
   "drop-down",
   "quiz",
   "true or false",
   "T/F",
   "yes or no",
   "not given",
   "doesn’t say",
   "statements"
  ],
  "old": [
   "True or false"
  ],
  "kinds": [
   {
    "key": "radio",
    "name": "As a list",
    "line": "Options listed under the question."
   },
   {
    "key": "dropdown",
    "name": "In the sentence",
    "line": "Options inside the sentence: go, goes or going."
   },
   {
    "key": "truefalse",
    "name": "True or false",
    "line": "A statement with True and False after it.",
    "startAs": "radio"
   },
   {
    "key": "notgiven",
    "name": "True, false or not given",
    "line": "A third choice, for reading tasks.",
    "startAs": "radio"
   }
  ]
 },
 {
  "id": "matching",
  "group": "questions",
  "name": "Matching",
  "line": "Learners match the items in two lists.",
  "who": "",
  "paper": "",
  "onPaper": "Two lists, with a short line for each answer.",
  "words": [
   "match",
   "pairs",
   "connect",
   "join",
   "multiple matching",
   "headings"
  ],
  "old": [],
  "kinds": [
   {
    "key": "match",
    "name": "Pairs",
    "line": "Learners tap an item, then its partner."
   },
   {
    "key": "pq-matching",
    "onPaper": "The options, then each statement with a short line for its answer.",
    "name": "Statements to texts",
    "line": "Learners match statements to texts or people A, B, C and D.",
    "words": [
     "multiple matching"
    ]
   }
  ]
 },
 {
  "id": "put-in-order",
  "group": "questions",
  "name": "Put in order",
  "line": "Learners put jumbled words or sentences in the right order.",
  "who": "",
  "paper": "",
  "onPaper": "The words mixed up, and a line to write the sentence on.",
  "words": [
   "word order",
   "jumbled",
   "unscramble",
   "sequence",
   "order sentences",
   "paragraphs"
  ],
  "old": [
   "Word order",
   "Order sentences"
  ],
  "kinds": [
   {
    "key": "order",
    "name": "Words in a sentence",
    "line": "Learners put the words of a sentence in order."
   },
   {
    "key": "pq-sentences",
    "onPaper": "The sentences mixed up, with a letter each and a line for the order.",
    "name": "Sentences or paragraphs",
    "line": "Learners drag sentences or paragraphs into order."
   }
  ]
 },
 {
  "id": "categorise",
  "group": "questions",
  "name": "Categorise",
  "line": "Learners sort words into the groups you name.",
  "who": "",
  "paper": "",
  "onPaper": "The words in a box, and a table to write them in.",
  "words": [
   "sort",
   "groups",
   "columns",
   "classify",
   "countable"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-categorise",
    "name": "Categorise",
    "line": "Learners sort words into the groups you name."
   }
  ]
 },
 {
  "id": "odd-one-out",
  "group": "questions",
  "name": "Odd one out",
  "line": "Learners choose the odd one out and say why.",
  "who": "",
  "paper": "",
  "onPaper": "The words in a box. Learners circle one.",
  "words": [
   "doesn’t belong",
   "different",
   "vocabulary set"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-odd",
    "name": "Odd one out",
    "line": "Learners choose the odd one out and say why."
   }
  ]
 },
 {
  "id": "find-and-fix-the-mistake",
  "group": "questions",
  "name": "Find and fix the mistake",
  "line": "Learners tap the wrong word and type the correction.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "error correction",
   "correct the mistake",
   "proofreading",
   "wrong word"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-fix",
    "name": "Find and fix the mistake",
    "line": "Learners tap the wrong word and type the correction."
   }
  ]
 },
 {
  "id": "key-word-transformation",
  "group": "questions",
  "name": "Key word transformation",
  "line": "Learners rewrite a sentence using the word you give.",
  "who": "",
  "paper": "",
  "onPaper": "A line for the answer, and the key word in capitals.",
  "words": [
   "rewrite",
   "transformation",
   "second sentence",
   "Use of English"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-transform",
    "name": "Key word transformation",
    "line": "Learners rewrite a sentence using the word you give."
   }
  ]
 },
 {
  "id": "highlight",
  "group": "questions",
  "name": "Highlight",
  "line": "Learners highlight words in a text.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "underline",
   "find in the text",
   "select",
   "mark",
   "scan"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-highlight",
    "name": "Highlight",
    "line": "Learners highlight words in a text."
   }
  ]
 },
 {
  "id": "gapped-text",
  "group": "questions",
  "name": "Gapped text",
  "line": "Learners put the missing sentences back into a text.",
  "who": "",
  "paper": "",
  "onPaper": "The text with numbered gaps, and the sentences under it.",
  "words": [
   "missing sentences",
   "sentence insertion",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-gapped",
    "name": "Gapped text",
    "line": "Learners put the missing sentences back into a text."
   }
  ]
 },
 {
  "id": "label-the-picture",
  "group": "questions",
  "name": "Label the picture",
  "line": "Learners drag labels onto the right points of a picture.",
  "who": "",
  "paper": "",
  "onPaper": "The picture with numbers, the labels in a box, and a short line for each number.",
  "words": [
   "label",
   "labels",
   "label a diagram",
   "parts of",
   "drag labels"
  ],
  "old": [
   "Label the image"
  ],
  "kinds": [
   {
    "key": "pq-label",
    "name": "Label the picture",
    "line": "Learners drag labels onto the right points of a picture."
   }
  ]
 },
 {
  "id": "reading-text",
  "group": "reading",
  "name": "Reading text",
  "line": "Learners read a page, an email, a web page or a note.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "text box",
   "reading",
   "article",
   "email",
   "passage",
   "story",
   "message",
   "model answer",
   "web page"
  ],
  "old": [
   "Text box"
  ],
  "kinds": [
   {
    "key": "textbox",
    "name": "Reading text",
    "line": "A sheet of paper with a torn edge: letters and stories."
   },
   {
    "key": "read-box",
    "name": "Plain box",
    "line": "A plain coloured box for any text."
   },
   {
    "key": "read-exam",
    "name": "Exam box",
    "line": "A white box with a thin black line and its title in the middle."
   },
   {
    "key": "read-notebook",
    "name": "Notebook",
    "line": "Lined paper with a margin: diaries and notes."
   },
   {
    "key": "read-sticky",
    "name": "Sticky note",
    "line": "A short note on a yellow square."
   },
   {
    "key": "read-email",
    "name": "Email",
    "line": "A mail window with the sender, the subject and the message."
   },
   {
    "key": "read-browser",
    "name": "Web page",
    "line": "A browser window with an address: blogs and articles."
   },
   {
    "key": "read-message",
    "name": "Text message",
    "line": "A message on a phone, from the left or the right."
   }
  ]
 },
 {
  "id": "information-box",
  "group": "reading",
  "name": "Information box",
  "line": "Learners see a rule, a tip or useful language in a box.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "callout",
   "box",
   "tip",
   "note",
   "useful phrases",
   "functional language",
   "exam tip",
   "culture",
   "fact",
   "objectives",
   "aims",
   "goals",
   "can-do",
   "in this lesson you will",
   "rule",
   "grammar",
   "form",
   "guided discovery",
   "common mistake",
   "language focus",
   "remember",
   "notice",
   "watch out",
   "lesson aims",
   "grammar box",
   "information box"
  ],
  "old": [
   "Callout",
   "Lesson aims",
   "Grammar box"
  ],
  "kinds": [
   {
    "key": "info",
    "name": "With your own label",
    "line": "A box with your own label and symbol."
   },
   {
    "key": "b-useful",
    "name": "Useful language",
    "line": "Phrases grouped by function.",
    "startAs": "info"
   },
   {
    "key": "b-tip",
    "name": "Tip",
    "line": "A study, exam or learning tip.",
    "startAs": "info"
   },
   {
    "key": "b-didyouknow",
    "name": "Did you know?",
    "line": "A fact or a note about culture.",
    "startAs": "info"
   },
   {
    "key": "b-note",
    "name": "Note paper",
    "line": "A sticky note for examples or a list.",
    "startAs": "info"
   },
   {
    "key": "b-aims",
    "name": "Lesson aims",
    "line": "Learners see what they’ll do in this lesson.",
    "startAs": "info"
   },
   {
    "key": "b-notice",
    "name": "Notice",
    "line": "Examples and a question. The answer is behind a button.",
    "startAs": "info"
   },
   {
    "key": "b-watch",
    "name": "Watch out",
    "line": "A common mistake crossed out, with the right form.",
    "startAs": "info"
   }
  ]
 },
 {
  "id": "read-feature",
  "group": "reading",
  "name": "Magazine feature",
  "line": "A big photo, a headline, an introduction and two columns.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "article",
   "magazine",
   "feature",
   "story",
   "headline",
   "reading",
   "true story"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-feature",
    "name": "Magazine feature",
    "line": "A big photo, a headline, an introduction and two columns."
   }
  ]
 },
 {
  "id": "read-cutting",
  "group": "reading",
  "name": "Newspaper cutting",
  "line": "A news story cut from a paper, with torn edges.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "news",
   "newspaper",
   "report",
   "article",
   "headline",
   "reading",
   "journalist"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-cutting",
    "name": "Newspaper cutting",
    "line": "A news story cut from a paper, with torn edges."
   }
  ]
 },
 {
  "id": "read-interview",
  "group": "reading",
  "name": "Interview",
  "line": "A portrait, an introduction, then questions and answers.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "questions and answers",
   "q and a",
   "magazine interview",
   "reading",
   "portrait"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-interview",
    "name": "Interview",
    "line": "A portrait, an introduction, then questions and answers."
   }
  ]
 },
 {
  "id": "read-profiles",
  "group": "reading",
  "name": "People profiles",
  "line": "Two to four people, each with a photo and their words.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "people",
   "meet",
   "bio",
   "biography",
   "magazine profile",
   "readers’ stories",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-profiles",
    "name": "People profiles",
    "line": "Two to four people, each with a photo and their words."
   }
  ]
 },
 {
  "id": "read-quiz",
  "group": "reading",
  "name": "Magazine quiz",
  "line": "Questions with answers a, b and c, and a “Mostly a” result.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "personality quiz",
   "mostly a",
   "magazine",
   "are you a",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-quiz",
    "name": "Magazine quiz",
    "line": "Questions with answers a, b and c, and a “Mostly a” result."
   }
  ]
 },
 {
  "id": "read-review",
  "group": "reading",
  "name": "Review",
  "line": "A poster or photo, a star rating and a verdict.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "film",
   "book",
   "restaurant",
   "stars",
   "rating",
   "critic",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-review",
    "name": "Review",
    "line": "A poster or photo, a star rating and a verdict."
   }
  ]
 },
 {
  "id": "read-guide",
  "group": "reading",
  "name": "City guide",
  "line": "A place name, a tall photo and numbered things to do.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "travel",
   "city",
   "places",
   "tourist",
   "holiday",
   "things to do",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-guide",
    "name": "City guide",
    "line": "A place name, a tall photo and numbered things to do."
   }
  ]
 },
 {
  "id": "read-postcard",
  "group": "reading",
  "name": "Postcard",
  "line": "A picture on the front and a message on the back.",
  "who": "",
  "paper": "",
  "onPaper": "Both sides print.",
  "words": [
   "holiday",
   "writing home",
   "stamp",
   "greetings",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-postcard",
    "name": "Postcard",
    "line": "A picture on the front and a message on the back."
   }
  ]
 },
 {
  "id": "read-ads",
  "group": "reading",
  "name": "Small ads",
  "line": "Notices on a board, with tear-off strips.",
  "who": "",
  "paper": "",
  "onPaper": "The ads print without the board.",
  "words": [
   "notices",
   "noticeboard",
   "for sale",
   "classified",
   "adverts",
   "cork board",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-ads",
    "name": "Small ads",
    "line": "Notices on a board, with tear-off strips."
   }
  ]
 },
 {
  "id": "read-menu",
  "group": "reading",
  "name": "Café menu",
  "line": "Dishes, descriptions and prices that line up.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "food",
   "restaurant",
   "prices",
   "dishes",
   "ordering",
   "café",
   "reading"
  ],
  "old": [],
  "kinds": [
   {
    "key": "read-menu",
    "name": "Café menu",
    "line": "Dishes, descriptions and prices that line up."
   }
  ]
 },
 {
  "id": "dialogue",
  "group": "texts",
  "name": "Dialogue",
  "line": "Learners read or practise a conversation. It can have gaps.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "conversation",
   "script",
   "role play",
   "model dialogue",
   "chat",
   "A and B"
  ],
  "old": [],
  "kinds": [
   {
    "key": "dialogue",
    "name": "Lines for A and B",
    "line": "One line under the other, or the speakers side by side."
   },
   {
    "key": "b-dialogue",
    "name": "Model dialogue",
    "line": "A model dialogue in speech bubbles, with names."
   }
  ]
 },
 {
  "id": "sound-or-video",
  "group": "texts",
  "name": "Sound or video",
  "line": "Learners listen or watch. The script lights up as it plays.",
  "who": "",
  "paper": "Paper: QR code",
  "onPaper": "A QR code that plays it, or the title in brackets.",
  "words": [
   "audio",
   "listening",
   "recording",
   "MP3",
   "podcast",
   "song",
   "track",
   "video",
   "YouTube",
   "film",
   "clip",
   "karaoke"
  ],
  "old": [],
  "kinds": [
   {
    "key": "media",
    "name": "With a player and a script",
    "line": "Record, upload or link. On paper it’s a QR code."
   },
   {
    "key": "inline-video",
    "name": "Small, in the line",
    "line": "A small video inside a sentence, a table or a dialogue.",
    "paper": "Paper: a note"
   }
  ]
 },
 {
  "id": "dictation",
  "group": "texts",
  "name": "Dictation",
  "line": "Learners type what they hear. Answers are marked for you.",
  "who": "",
  "paper": "",
  "onPaper": "A line saying you read the sentence, and lines to write on.",
  "words": [
   "listening",
   "listen and write",
   "spelling"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-dictation",
    "name": "Dictation",
    "line": "Learners type what they hear. Answers are marked for you."
   }
  ]
 },
 {
  "id": "web-link",
  "group": "texts",
  "name": "Web link",
  "line": "Learners open a web page, a video or a sound file in place.",
  "who": "",
  "paper": "Paper: a note",
  "onPaper": "The title and the address.",
  "words": [
   "link",
   "link card",
   "URL",
   "website",
   "web page",
   "YouTube"
  ],
  "old": [
   "Link card",
   "Video or web page"
  ],
  "kinds": [
   {
    "key": "linkcard",
    "name": "Web link",
    "line": "Learners open a web page, a video or a sound file in place."
   }
  ]
 },
 {
  "id": "pdf",
  "group": "texts",
  "name": "PDF",
  "line": "Learners work on a PDF page, with gaps and highlights.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "scan",
   "coursebook page",
   "handout",
   "pages",
   "file"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pdf",
    "name": "PDF",
    "line": "Learners work on a PDF page, with gaps and highlights."
   }
  ]
 },
 {
  "id": "glossary",
  "group": "texts",
  "name": "Glossary",
  "line": "Learners check the meanings of words from a reading text.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "word list",
   "key words",
   "vocabulary list",
   "meanings"
  ],
  "old": [],
  "kinds": [
   {
    "key": "b-glossary",
    "name": "Glossary",
    "line": "Learners check the meanings of words from a reading text."
   }
  ]
 },
 {
  "id": "speaking-prompt",
  "group": "speaking",
  "name": "Speaking prompt",
  "line": "Learners talk about photos, questions or a topic card.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "talk about it",
   "discussion",
   "pair work",
   "lead-in",
   "warmer",
   "topic card",
   "long turn",
   "fluency"
  ],
  "old": [
   "Talk about it"
  ],
  "kinds": [
   {
    "key": "pq-speaking",
    "name": "Photos and questions",
    "line": "A card with photos, questions and a timer."
   },
   {
    "key": "b-discuss",
    "name": "Discussion questions",
    "line": "Discussion questions for pairs or groups."
   }
  ]
 },
 {
  "id": "ai-conversation",
  "group": "feedback",
  "name": "AI conversation",
  "line": "Each learner talks with an AI partner.",
  "who": "On their own",
  "paper": "Paper: a note",
  "onPaper": "The scenario and the roles.",
  "words": [
   "chatbot",
   "speaking practice",
   "role play",
   "homework speaking"
  ],
  "old": [],
  "kinds": [
   {
    "key": "speaking",
    "name": "AI conversation",
    "line": "Each learner talks with an AI partner."
   }
  ]
 },
 {
  "id": "writing",
  "group": "feedback",
  "name": "Writing",
  "line": "Learners write a paragraph or more. Lines on paper.",
  "who": "",
  "paper": "",
  "onPaper": "Ruled lines.",
  "words": [
   "long answer",
   "short answer",
   "open question",
   "essay",
   "paragraph",
   "composition",
   "lines",
   "story",
   "letter",
   "word count",
   "rubric"
  ],
  "old": [
   "Long answer"
  ],
  "kinds": [
   {
    "key": "writing",
    "name": "Writing",
    "line": "Learners write a paragraph or more. Lines on paper."
   }
  ]
 },
 {
  "id": "shared-document",
  "group": "speaking",
  "name": "Shared document",
  "line": "Learners write together in one document, live.",
  "who": "",
  "paper": "Paper: a note",
  "onPaper": "A short note and six lines.",
  "words": [
   "write together",
   "group writing",
   "collaborative writing",
   "Collab"
  ],
  "old": [],
  "kinds": [
   {
    "key": "collab",
    "name": "Shared document",
    "line": "Learners write together in one document, live."
   }
  ]
 },
 {
  "id": "drawing-board",
  "group": "speaking",
  "name": "Drawing board",
  "line": "Learners draw and write on a shared board, live.",
  "who": "",
  "paper": "Paper: a note",
  "onPaper": "A box for a drawing.",
  "words": [
   "board",
   "whiteboard",
   "draw",
   "sketch",
   "brainstorm"
  ],
  "old": [
   "Board"
  ],
  "kinds": [
   {
    "key": "drawboard",
    "name": "Drawing board",
    "line": "Learners draw and write on a shared board, live."
   }
  ]
 },
 {
  "id": "message-board",
  "group": "speaking",
  "name": "Message board",
  "line": "Learners post messages or sticky notes for the class.",
  "who": "",
  "paper": "Paper: a note",
  "onPaper": "The question and three lines.",
  "words": [
   "forum",
   "discussion",
   "posts",
   "post-it",
   "sticky",
   "wall",
   "brainstorm"
  ],
  "old": [
   "Post-it wall"
  ],
  "kinds": [
   {
    "key": "board",
    "name": "Messages",
    "line": "Learners post messages the whole class sees."
   },
   {
    "key": "postits",
    "name": "Sticky notes",
    "line": "Learners stick notes on a shared wall."
   }
  ]
 },
 {
  "id": "file-upload",
  "group": "speaking",
  "name": "File upload",
  "line": "Learners hand in a photo, a file, a recording or a video.",
  "who": "",
  "paper": "Paper: a note",
  "onPaper": "A short note.",
  "words": [
   "hand in",
   "submit",
   "homework",
   "photo of work",
   "attachment"
  ],
  "old": [],
  "kinds": [
   {
    "key": "upload",
    "name": "File upload",
    "line": "Learners hand in a photo, a file, a recording or a video."
   }
  ]
 },
 {
  "id": "questionnaire",
  "group": "speaking",
  "name": "Questionnaire",
  "line": "Learners give ratings and opinions. You see charts.",
  "who": "",
  "paper": "",
  "onPaper": "A form.",
  "words": [
   "survey",
   "poll",
   "feedback",
   "vote",
   "needs analysis",
   "anonymous"
  ],
  "old": [
   "Survey"
  ],
  "kinds": [
   {
    "key": "survey",
    "name": "Opinions and ratings",
    "line": "Ratings, faces, choices, ranking or open answers. Anonymous if you like."
   },
   {
    "key": "survey-scored",
    "name": "Scored questionnaire",
    "line": "Answers have points and each learner gets a result."
   },
   {
    "key": "survey-file",
    "name": "Survey from Surveys",
    "line": "A survey you made in Surveys, with its dashboard.",
    "onPaper": "A form. An anonymous survey isn’t printed."
   }
  ]
 },
 {
  "id": "reflection",
  "group": "speaking",
  "name": "Reflection",
  "line": "Learners look back on how they did, or tell a classmate.",
  "who": "",
  "paper": "",
  "onPaper": "A form.",
  "words": [
   "self-assessment",
   "exit ticket",
   "can do",
   "evaluation",
   "feedback"
  ],
  "old": [],
  "kinds": [
   {
    "key": "reflect",
    "name": "Self-reflection",
    "line": "Learners rate their own work with stars, faces or a scale."
   },
   {
    "key": "b-cando",
    "name": "Can-do checklist",
    "line": "Learners tick what they can do now, and you see their answers."
   },
   {
    "key": "peer",
    "name": "Peer feedback",
    "line": "Learners rate a classmate and can leave a message."
   }
  ]
 },
 {
  "id": "citation",
  "group": "speaking",
  "name": "Citation",
  "line": "Cite a source from your Reading Journal, or list them all.",
  "who": "",
  "paper": "",
  "onPaper": "The citation and the reference list, in your style.",
  "words": [
   "cite",
   "reference",
   "bibliography",
   "source",
   "academic writing"
  ],
  "old": [],
  "kinds": [
   {
    "key": "cite",
    "name": "Citation",
    "line": "One source, in the document’s style."
   },
   {
    "key": "reflist",
    "name": "Reference list",
    "line": "Every source you cite."
   }
  ]
 },
 {
  "id": "find-someone-who",
  "group": "communicative",
  "name": "Find someone who",
  "line": "Learners find a classmate for each line.",
  "who": "",
  "paper": "",
  "onPaper": "The prompts, with space for the names.",
  "words": [
   "mingle",
   "icebreaker",
   "getting to know you",
   "warmer",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-findSomeone",
    "name": "Find someone who",
    "line": "Learners find a classmate for each line."
   }
  ]
 },
 {
  "id": "role-cards",
  "group": "communicative",
  "name": "Cue cards",
  "line": "A speaking card with a role, facts or a goal.",
  "who": "",
  "paper": "",
  "onPaper": "One card in the lesson. Two or more are cut-out cards.",
  "words": [
   "role cards",
   "role play",
   "speaking in pairs",
   "information cards",
   "information gap",
   "learner A and learner B",
   "secret",
   "alibi",
   "communicative",
   "communicative activity"
  ],
  "old": [
   "Role cards",
   "Roles and information"
  ],
  "kinds": [
   {
    "key": "activity-cue",
    "name": "Cue cards",
    "line": "One card, the same for everyone. If you add a version, each learner in a group gets a different one."
   },
   {
    "key": "activity-cue-pair",
    "name": "Information gap",
    "line": "Two cards. Learner A and Learner B each have facts the other needs.",
    "startAs": "activity-cue",
    "words": ["information gap", "info gap", "pair work", "different information", "learner A and learner B", "A and B cards"]
   },
   {
    "key": "activity-compareAccounts",
    "onPaper": "A sheet for each partner, with the questions and lines to write on.",
    "name": "Compare two accounts",
    "line": "Pairs agree on a story, then answer questions about it separately."
   }
  ]
 },
 {
  "id": "class-survey",
  "group": "communicative",
  "name": "Class survey",
  "line": "Learners answer the questions, then see the class’s results.",
  "who": "",
  "paper": "",
  "onPaper": "Learners ask five people and tick their answers.",
  "words": [
   "survey",
   "poll",
   "results",
   "report",
   "bar chart",
   "ask your classmates",
   "communicative",
   "communicative activity"
  ],
  "old": [
   "Survey"
  ],
  "kinds": [
   {
    "key": "activity-survey",
    "name": "Class survey",
    "line": "Learners answer the questions, then see the class’s results."
   }
  ]
 },
 {
  "id": "opinion-line",
  "group": "communicative",
  "name": "Opinion line",
  "line": "Learners choose a place on a line and say why.",
  "who": "",
  "paper": "",
  "onPaper": "Each statement, with a scale to mark.",
  "words": [
   "agree or disagree",
   "debate",
   "continuum",
   "stand on the line",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-opinion",
    "name": "Opinion line",
    "line": "Learners choose a place on a line and say why."
   }
  ]
 },
 {
  "id": "order-and-rank",
  "group": "communicative",
  "name": "Order and rank",
  "line": "Learners agree on a ranking, or put a story in order.",
  "who": "",
  "paper": "",
  "onPaper": "A mixed-up list, with a box for each place.",
  "words": [
   "ranking",
   "Diamond 9",
   "priorities",
   "strip story",
   "sequencing",
   "communicative",
   "communicative activity"
  ],
  "old": [
   "Ranking",
   "Strip story"
  ],
  "kinds": [
   {
    "key": "activity-ranking",
    "name": "Rank by opinion",
    "line": "A group agrees on an order, as a list or a Diamond 9."
   },
   {
    "key": "activity-strips",
    "paper": "Paper: cut-out cards",
    "onPaper": "Cut-out strips.",
    "name": "Put a story in order",
    "line": "Learners put the strips of a story in order."
   }
  ]
 },
 {
  "id": "spot-the-difference",
  "group": "communicative",
  "name": "Spot the difference",
  "line": "Partners describe their pictures to find the differences.",
  "who": "",
  "paper": "",
  "onPaper": "One picture for each partner, kept apart.",
  "words": [
   "information gap",
   "pictures",
   "speaking in pairs",
   "describe",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-spot",
    "name": "Spot the difference",
    "line": "Partners describe their pictures to find the differences."
   }
  ]
 },
 {
  "id": "guess-my-answers",
  "group": "communicative",
  "name": "Guess my answers",
  "line": "Partners guess what each short answer means.",
  "who": "",
  "paper": "",
  "onPaper": "A list of things to write, and shapes to write them in.",
  "words": [
   "personal chart",
   "about me",
   "getting to know you",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-guessChart",
    "name": "Guess my answers",
    "line": "Partners guess what each short answer means."
   }
  ]
 },
 {
  "id": "fill-in-a-form",
  "group": "communicative",
  "name": "Fill in a form",
  "line": "Learners fill in a real form, such as a booking.",
  "who": "",
  "paper": "",
  "onPaper": "A form to write on.",
  "words": [
   "form",
   "booking",
   "application",
   "real-world",
   "register",
   "communicative",
   "communicative activity"
  ],
  "old": [
   "Real-world form completion"
  ],
  "kinds": [
   {
    "key": "activity-formFill",
    "name": "Fill in a form",
    "line": "Learners fill in a real form, such as a booking."
   }
  ]
 },
 {
  "id": "find-your-partner",
  "group": "communicative",
  "name": "Find your partner",
  "line": "Everyone gets a card and finds the matching classmate.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "mingle",
   "matching cards",
   "collocations",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-findPartner",
    "name": "Find your partner",
    "line": "Everyone gets a card and finds the matching classmate."
   }
  ]
 },
 {
  "id": "pass-and-write",
  "group": "communicative",
  "name": "Pass and write",
  "line": "A text passes from learner to learner. Each adds a line.",
  "who": "",
  "paper": "",
  "onPaper": "Numbered lines to write on.",
  "words": [
   "chain story",
   "consequences",
   "folded paper",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-passWrite",
    "name": "Pass and write",
    "line": "A text passes from learner to learner. Each adds a line."
   }
  ]
 },
 {
  "id": "board-game",
  "group": "games",
  "name": "Board game",
  "line": "Learners roll, move and answer a question.",
  "who": "",
  "paper": "",
  "onPaper": "A printed board.",
  "words": [
   "dice",
   "snakes and ladders",
   "squares",
   "revision game",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-board",
    "name": "Roll and move",
    "line": "A board with a die or a coin, and special squares."
   },
   {
    "key": "activity-counters",
    "name": "Counters on a board",
    "line": "Players choose which counter to move, and where."
   }
  ]
 },
 {
  "id": "bingo",
  "group": "games",
  "name": "Bingo",
  "line": "Learners listen to the calls and mark their own card.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "listening game",
   "cards",
   "numbers",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-bingo",
    "name": "Bingo",
    "line": "Learners listen to the calls and mark their own card."
   }
  ]
 },
 {
  "id": "dominoes",
  "group": "games",
  "name": "Dominoes",
  "line": "Learners match tiles end to end in a chain.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out tiles.",
  "words": [
   "tiles",
   "chain",
   "matching game",
   "collocations",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-dominoes",
    "name": "Dominoes",
    "line": "Each tile matches half of the next one."
   },
   {
    "key": "activity-tiles",
    "name": "Four-sided tiles",
    "line": "Learners turn square tiles until every touching edge matches."
   }
  ]
 },
 {
  "id": "pelmanism",
  "group": "games",
  "name": "Pelmanism",
  "line": "Learners turn over two cards at a time to find the pairs.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "memory",
   "pairs",
   "matching cards",
   "concentration",
   "snap",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-memory",
    "name": "Pelmanism",
    "line": "Hidden cards, two at a time."
   },
   {
    "key": "activity-snap",
    "name": "Snap",
    "line": "Cards turn over in order. The first right “Snap” wins."
   }
  ]
 },
 {
  "id": "go-fish",
  "group": "games",
  "name": "Go fish",
  "line": "Learners ask each other for the picture cards they need.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "card game",
   "cards",
   "sets",
   "families",
   "happy families",
   "food families",
   "do you have",
   "a, an, any",
   "countable and uncountable",
   "food",
   "have you got",
   "asking questions",
   "speaking",
   "computer",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-goFish",
    "name": "Go fish",
    "line": "Ask for a card. Get a family of four to win."
   }
  ]
 },
 {
  "id": "ships",
  "group": "games",
  "name": "Battleships",
  "line": "Learners say a full sentence to fire at hidden ships.",
  "who": "",
  "paper": "Paper: two grids for each learner",
  "onPaper": "Two grids for each learner.",
  "words": [
   "ships",
   "sea",
   "grid",
   "coordinates",
   "people and verbs",
   "tenses",
   "present simple",
   "past simple",
   "present perfect",
   "going to",
   "questions",
   "comparatives",
   "collocations",
   "make and do",
   "prepositions",
   "speaking",
   "computer",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-ships",
    "name": "Battleships",
    "line": "Say the sentence to fire. Sink every ship to win."
   }
  ]
 },
 {
  "id": "secret-picture",
  "group": "games",
  "name": "Secret picture",
  "line": "Learners say where the points are, and their partner draws.",
  "who": "",
  "paper": "Paper: one half for each learner",
  "onPaper": "One half for each learner.",
  "words": [
   "grid",
   "coordinates",
   "letters",
   "alphabet",
   "spelling",
   "numbers",
   "dictation",
   "draw",
   "listen and draw",
   "thirteen and thirty",
   "prices",
   "dates",
   "times",
   "information gap",
   "listening",
   "speaking",
   "computer",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-secretPicture",
    "name": "Secret picture",
    "line": "Say the next point. The other side draws it."
   }
  ]
 },
 {
  "id": "taboo",
  "group": "games",
  "name": "Taboo",
  "line": "Learners describe a word without saying the words under it.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "describe",
   "guess the word",
   "hot seat",
   "forbidden words",
   "communicative",
   "communicative activity"
  ],
  "old": [
   "Taboo cards"
  ],
  "kinds": [
   {
    "key": "activity-taboo",
    "name": "Taboo cards",
    "line": "A word to describe and words to avoid, with a timer."
   },
   {
    "key": "activity-backToBoard",
    "paper": "Paper: a note",
    "onPaper": "A word list with a points table, for you only.",
    "name": "Back to the board",
    "line": "The guesser can’t see the word. Everyone else explains it."
   }
  ]
 },
 {
  "id": "language-maze",
  "group": "communicative",
  "name": "Language maze",
  "line": "Learners find the path through the correct language.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "maze",
   "path",
   "route",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-languageMaze",
    "name": "Language maze",
    "line": "Learners find the path through the correct language."
   }
  ]
 },
 {
  "id": "logic-grid",
  "group": "communicative",
  "name": "Logic grid",
  "line": "Learners use clues to work out which things belong together.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "logic puzzle",
   "clues",
   "reasoning",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-logicGrid",
    "name": "Logic grid",
    "line": "Learners use clues to work out which things belong together."
   }
  ]
 },
 {
  "id": "crossword",
  "group": "games",
  "name": "Crossword",
  "line": "Learners do a crossword with your words and clues.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "puzzle",
   "clues",
   "across",
   "down"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-crossword",
    "name": "Crossword",
    "line": "Learners do a crossword with your words and clues."
   },
   {
    "key": "activity-pairedCrossword",
    "onPaper": "Two grids. Each partner has half of the words.",
    "name": "Paired",
    "line": "Learner A has the across words, learner B the down words.",
    "words": [
     "paired",
     "paired crossword",
     "A and B"
    ]
   }
  ]
 },
 {
  "id": "word-search",
  "group": "games",
  "name": "Word search",
  "line": "Learners find the hidden words that match your clues.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "wordsearch",
   "word snake",
   "puzzle",
   "find the words",
   "letters"
  ],
  "old": [
   "Word snake"
  ],
  "kinds": [
   {
    "key": "pq-wordsearch",
    "name": "In a grid",
    "line": "Learners drag across each word in a grid of letters."
   },
   {
    "key": "pq-snake",
    "name": "In a line",
    "line": "Words hidden in one long line of letters.",
    "words": [
     "word snake"
    ]
   }
  ]
 },
 {
  "id": "random-pick",
  "group": "games",
  "name": "Random pick",
  "line": "Learners draw a card, spin a wheel or open a box.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "wheel",
   "spinner",
   "cards",
   "boxes",
   "lucky dip",
   "random",
   "prompts"
  ],
  "old": [],
  "kinds": [
   {
    "key": "drawcard",
    "name": "Draw a card",
    "line": "Learners draw one card at random from a pile."
   },
   {
    "key": "wheel",
    "name": "Spin the wheel",
    "line": "The same cards on a wheel."
   },
   {
    "key": "boxes",
    "name": "Open a box",
    "line": "The same cards hidden behind boxes."
   }
  ]
 },
 {
  "id": "timer",
  "group": "speaking",
  "name": "Timer",
  "line": "A timer or stopwatch for the task, large or in the line.",
  "who": "",
  "paper": "",
  "onPaper": "One small line that says how long the timer runs.",
  "words": [
   "countdown",
   "stopwatch",
   "timed talk",
   "time limit",
   "clock"
  ],
  "old": [
   "Timed talk"
  ],
  "kinds": [
   {
    "key": "activity-speaking",
    "name": "Timer",
    "line": "A timer or stopwatch for the task, large or in the line."
   }
  ]
 },
 {
  "id": "sealed-bids",
  "group": "games",
  "name": "Sealed bids",
  "line": "Teams bid in secret, then you show every bid.",
  "who": "",
  "paper": "",
  "onPaper": "The sentences, with space for each bid and price.",
  "words": [
   "grammar auction",
   "auction",
   "bid",
   "communicative",
   "communicative activity"
  ],
  "old": [],
  "kinds": [
   {
    "key": "activity-sealedBids",
    "name": "Sealed bids",
    "line": "Teams bid in secret, then you show every bid."
   }
  ]
 },
 {
  "id": "flashcards",
  "group": "words",
  "name": "Flashcards",
  "line": "Learners study a flashcard set. You see their progress.",
  "who": "",
  "paper": "Paper: cut-out cards",
  "onPaper": "Cut-out cards.",
  "words": [
   "vocabulary",
   "cards",
   "word cards",
   "revise",
   "memorise",
   "set",
   "study"
  ],
  "old": [],
  "kinds": [
   {
    "key": "flashdeck",
    "name": "Choose a set",
    "line": "Bring in a set, then choose how learners use the cards."
   },
   {
    "key": "flash-flip",
    "name": "Flip",
    "line": "Learners turn each card and say if they know it.",
    "startAs": "flashdeck"
   },
   {
    "key": "flash-learn",
    "name": "Learn",
    "line": "Learners choose first, then write. Hard cards come up again sooner.",
    "startAs": "flashdeck"
   },
   {
    "key": "flash-write",
    "name": "Write",
    "line": "Learners type the answer for each card.",
    "startAs": "flashdeck"
   },
   {
    "key": "flash-spell",
    "name": "Spell",
    "line": "Learners hear the word and type it.",
    "startAs": "flashdeck"
   },
   {
    "key": "flash-match",
    "name": "Match",
    "line": "Learners pair the cards against the clock.",
    "startAs": "flashdeck"
   },
   {
    "key": "flash-test",
    "name": "Test",
    "line": "A short test made from the set.",
    "startAs": "flashdeck"
   },
   {
    "key": "",
    "name": "Review",
    "line": "Learners practise the cards they found hard.",
    "coming": "SOW-003 3.03"
   },
   {
    "key": "flash-race",
    "name": "Flashcards race",
    "line": "Teams race on the classroom screen and answer on phones."
   }
  ]
 },
 {
  "id": "definition-card",
  "group": "words",
  "name": "Definition card",
  "line": "Learners see a word with its meaning and examples.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "dictionary",
   "meaning",
   "vocabulary",
   "definition",
   "word card"
  ],
  "old": [],
  "kinds": [
   {
    "key": "dictcut",
    "name": "Definition card",
    "line": "Learners see a word with its meaning and examples."
   }
  ]
 },
 {
  "id": "word-box",
  "group": "words",
  "name": "Word box",
  "line": "Learners see the words and phrases for the task in a box.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "vocabulary box",
   "key words",
   "word list"
  ],
  "old": [],
  "kinds": [
   {
    "key": "b-wordbox",
    "name": "Word box",
    "line": "Learners see the words and phrases for the task in a box."
   }
  ]
 },
 {
  "id": "word-stress",
  "group": "words",
  "name": "Word stress",
  "line": "Learners see a word in syllables with the stress marked.",
  "who": "",
  "paper": "",
  "onPaper": "The stressed syllable in bold.",
  "words": [
   "syllables",
   "stress pattern",
   "pronunciation"
  ],
  "old": [],
  "kinds": [
   {
    "key": "stress",
    "name": "Word stress",
    "line": "Learners see a word in syllables with the stress marked."
   }
  ]
 },
 {
  "id": "ipa-transcription",
  "group": "words",
  "name": "IPA transcription",
  "line": "Learners see a word in phonemic script and can listen to it.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "phonemic script",
   "phonetics",
   "transcription",
   "symbols",
   "pronunciation"
  ],
  "old": [],
  "kinds": [
   {
    "key": "ipa",
    "name": "IPA transcription",
    "line": "Learners see a word in phonemic script and can listen to it."
   }
  ]
 },
 {
  "id": "sounds",
  "group": "words",
  "name": "Sounds",
  "line": "Learners see and hear the sounds of English.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "phoneme",
   "chart",
   "vowel",
   "consonant",
   "mouth",
   "sound",
   "pronunciation"
  ],
  "old": [],
  "kinds": [
   {
    "key": "phonchart",
    "name": "Phonemic chart",
    "line": "The whole chart, British or American. Tap a sound to hear it."
   },
   {
    "key": "phoncard",
    "name": "Sound card",
    "line": "One sound in its colour, with an example word."
   },
   {
    "key": "phonhow",
    "name": "How a sound is made",
    "line": "Tongue and lips, or place and manner, for one sound."
   }
  ]
 },
 {
  "id": "pronunciation",
  "group": "feedback",
  "name": "Pronunciation",
  "line": "Learners say words and record a sentence.",
  "who": "",
  "paper": "",
  "onPaper": "The words, the sentence and the questions.",
  "words": [
   "pronunciation practice",
   "record",
   "say it",
   "speaking",
   "sounds",
   "accent",
   "stress",
   "voice"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pronunciation",
    "name": "Pronunciation",
    "line": "Learners say words and record a sentence."
   }
  ]
 },
 {
  "id": "minimal-pairs",
  "group": "words",
  "name": "Minimal pairs",
  "line": "Learners hear one word and choose it: ship or sheep.",
  "who": "",
  "paper": "",
  "onPaper": "Learners circle the word you say.",
  "words": [
   "listening",
   "sounds",
   "ship sheep",
   "pronunciation"
  ],
  "old": [],
  "kinds": [
   {
    "key": "pq-pairs",
    "name": "Minimal pairs",
    "line": "Learners hear one word and choose it: ship or sheep."
   }
  ]
 },
 {
  "id": "pronunciation-box",
  "group": "words",
  "name": "Pronunciation box",
  "line": "A ready-made box with stress, IPA and listening.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "pronunciation",
   "drill",
   "say it"
  ],
  "old": [
   "Pronunciation"
  ],
  "kinds": [
   {
    "key": "b-pron",
    "name": "Pronunciation box",
    "line": "A ready-made box with stress, IPA and listening."
   }
  ]
 },
 {
  "id": "picture",
  "group": "pictures",
  "name": "Picture",
  "line": "Learners look at a picture. Crop, label or cover it.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "image",
   "photo",
   "photograph",
   "illustration",
   "drawing",
   "upload",
   "AI picture"
  ],
  "old": [
   "Image"
  ],
  "kinds": [
   {
    "key": "image",
    "name": "Picture",
    "line": "Learners look at a picture. Crop, label or cover it."
   }
  ]
 },
 {
  "id": "picture-panels",
  "group": "pictures",
  "name": "Picture panels",
  "line": "Learners follow pictures in a row, with words under each.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "picture story",
   "comic",
   "cartoon",
   "sequence",
   "speech bubbles",
   "daily routine"
  ],
  "old": [
   "Speech bubbles"
  ],
  "kinds": [
   {
    "key": "panels",
    "name": "With times and words",
    "line": "Each picture has a time and what is said."
   },
   {
    "key": "panels-bubbles",
    "name": "With speech bubbles",
    "line": "A speech bubble each, and a line for the learner’s reply.",
    "startAs": "panels"
   }
  ]
 },
 {
  "id": "chart",
  "group": "pictures",
  "name": "Chart",
  "line": "Learners read a bar chart, a line graph or a pie chart.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "graph",
   "data",
   "bar chart",
   "pie chart",
   "figures",
   "describe a graph"
  ],
  "old": [
   "Chart maker"
  ],
  "kinds": [
   {
    "key": "chart",
    "name": "Chart",
    "line": "Learners read a bar chart, a line graph or a pie chart."
   }
  ]
 },
 {
  "id": "map",
  "group": "pictures",
  "name": "Map",
  "line": "Learners read a plan of a town, a building or a room.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "directions",
   "town plan",
   "floor plan",
   "places"
  ],
  "old": [
   "Map maker"
  ],
  "kinds": [
   {
    "key": "map",
    "name": "Map",
    "line": "Learners read a plan of a town, a building or a room."
   }
  ]
 },
 {
  "id": "calendar",
  "group": "pictures",
  "name": "Calendar",
  "line": "Learners read a day, a week or a month, or fill one in.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "diary",
   "timetable",
   "schedule",
   "week",
   "appointment",
   "arrange a meeting",
   "dates",
   "calendar question",
   "find a time together"
  ],
  "old": [
   "Calendar question"
  ],
  "kinds": [
   {
    "key": "calendar",
    "name": "For reading and discussion",
    "line": "Events for learners to read and compare."
   },
   {
    "key": "calendar-q",
    "name": "Learners fill it in",
    "line": "Learners add times or events. The app can check them.",
    "words": [
     "calendar question"
    ],
    "startAs": "calendar"
   },
   {
    "key": "calendar-pair",
    "name": "Find a time together",
    "line": "Two learners each see their own week and agree on a time.",
    "words": [
     "find a time",
     "free time",
     "arrange a meeting"
    ],
    "startAs": "calendar"
   }
  ]
 },
 {
  "id": "timeline",
  "group": "pictures",
  "name": "Timeline",
  "line": "Learners see a tense on a timeline: events, periods and now.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "tenses",
   "time line",
   "present perfect",
   "past continuous"
  ],
  "old": [],
  "kinds": [
   {
    "key": "timeline",
    "name": "Timeline",
    "line": "Learners see a tense on a timeline: events, periods and now."
   }
  ]
 },
 {
  "id": "mind-map",
  "group": "pictures",
  "name": "Mind map",
  "line": "Learners build ideas around a word or a topic.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "spidergram",
   "brainstorm",
   "word family",
   "word web",
   "tree",
   "categories"
  ],
  "old": [],
  "kinds": [
   {
    "key": "dg-mind",
    "name": "Mind map",
    "line": "A word in the middle with ideas around it."
   },
   {
    "key": "dg-tree",
    "name": "Tree",
    "line": "One idea at the top with branches below."
   }
  ]
 },
 {
  "id": "venn-diagram",
  "group": "pictures",
  "name": "Venn diagram",
  "line": "Learners sort what belongs to one, to the other or to both.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "compare",
   "similarities",
   "differences",
   "two circles"
  ],
  "old": [],
  "kinds": [
   {
    "key": "dg-venn",
    "name": "Venn diagram",
    "line": "Learners sort what belongs to one, to the other or to both."
   }
  ]
 },
 {
  "id": "t-chart",
  "group": "pictures",
  "name": "T-chart",
  "line": "Learners compare things in columns or squares.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "pros and cons",
   "for and against",
   "columns",
   "compare",
   "four squares",
   "quadrant"
  ],
  "old": [],
  "kinds": [
   {
    "key": "dg-compare",
    "name": "T-chart",
    "line": "Two to four columns: pros and cons, then and now."
   },
   {
    "key": "dg-quad",
    "name": "Four squares",
    "line": "Two lines that cross, with a box in each square."
   }
  ]
 },
 {
  "id": "flow-chart",
  "group": "pictures",
  "name": "Flow chart",
  "line": "Learners follow steps in order, with arrows between them.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "process",
   "steps",
   "stages",
   "sequence",
   "cycle",
   "life cycle",
   "summary"
  ],
  "old": [
   "Flow chart down the page",
   "Cycle"
  ],
  "kinds": [
   {
    "key": "dg-flow",
    "name": "Across",
    "line": "Steps with arrows: a process, a story, instructions."
   },
   {
    "key": "dg-steps",
    "name": "Down the page",
    "line": "Sentences in boxes, one under the other."
   },
   {
    "key": "dg-cycle",
    "name": "Cycle",
    "line": "Steps in a circle."
   }
  ]
 },
 {
  "id": "cline",
  "group": "pictures",
  "name": "Cline",
  "line": "Learners place words on a scale or in levels.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "scale",
   "adverbs of frequency",
   "degree",
   "levels",
   "pyramid"
  ],
  "old": [],
  "kinds": [
   {
    "key": "dg-cline",
    "name": "Cline",
    "line": "A scale between two ends: always … never."
   },
   {
    "key": "dg-pyramid",
    "name": "Pyramid",
    "line": "Three to five levels from the top down."
   }
  ]
 },
 {
  "id": "clock",
  "group": "pictures",
  "name": "Clock",
  "line": "Learners read a clock face, or set the time.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "time",
   "telling the time",
   "clock face",
   "set the time"
  ],
  "old": [],
  "kinds": [
   {
    "key": "clock-show",
    "name": "Show a time",
    "line": "A clock face showing a time, to read and discuss."
   },
   {
    "key": "clock",
    "name": "Set the time",
    "line": "Learners move the hands and send their time.",
    "startAs": "clock-show"
   }
  ]
 },
 {
  "id": "reveal-box",
  "group": "boxes",
  "name": "Reveal box",
  "line": "Learners press a button to see a hint or an answer.",
  "who": "",
  "paper": "",
  "onPaper": "With the answers, not on the learners’ page.",
  "words": [
   "toggle",
   "hidden",
   "show the answer",
   "hint",
   "spoiler"
  ],
  "old": [
   "Toggle"
  ],
  "kinds": [
   {
    "key": "reveal",
    "name": "Reveal box",
    "line": "Learners press a button to see a hint or an answer."
   }
  ]
 },
 {
  "id": "substitution-slot",
  "group": "boxes",
  "name": "Substitution slot",
  "line": "Learners see which words fit the same place in a sentence.",
  "who": "",
  "paper": "",
  "onPaper": "All its words, showing.",
  "words": [
   "substitution table",
   "pattern",
   "drill",
   "sentence frame"
  ],
  "old": [],
  "kinds": [
   {
    "key": "subst",
    "name": "Substitution slot",
    "line": "Learners see which words fit the same place in a sentence."
   }
  ]
 },
 {
  "id": "table",
  "group": "boxes",
  "name": "Table",
  "line": "Learners read or complete a table.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "grid",
   "rows",
   "columns"
  ],
  "old": [],
  "kinds": [
   {
    "key": "table",
    "name": "Table",
    "line": "Learners read or complete a table."
   }
  ]
 },
 {
  "id": "heading",
  "group": "boxes",
  "name": "Heading",
  "line": "A heading inside the task or the document.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "title",
   "subtitle",
   "section"
  ],
  "old": [],
  "kinds": [
   {
    "key": "heading",
    "name": "Heading",
    "line": "A small heading inside the task."
   },
   {
    "key": "h1",
    "name": "Heading 1",
    "line": "A big section heading."
   },
   {
    "key": "h2",
    "name": "Heading 2",
    "line": "A medium heading."
   },
   {
    "key": "h3",
    "name": "Heading 3",
    "line": "A small heading."
   },
   {
    "key": "text",
    "name": "Normal text",
    "line": "Plain writing."
   }
  ]
 },
 {
  "id": "list",
  "group": "boxes",
  "name": "List",
  "line": "A list of points, with bullets or numbers.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "bullets",
   "numbers",
   "steps",
   "to-do",
   "tick"
  ],
  "old": [],
  "kinds": [
   {
    "key": "list",
    "name": "Bulleted",
    "line": "A list with bullets."
   },
   {
    "key": "numbered",
    "name": "Numbered",
    "line": "A list with numbers."
   },
   {
    "key": "checklist",
    "name": "Checklist",
    "line": "Items to tick off."
   }
  ]
 },
 {
  "id": "quote",
  "group": "boxes",
  "name": "Quote",
  "line": "A passage set apart from the rest.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "quotation",
   "extract",
   "block quote",
   "citation",
   "passage"
  ],
  "old": [],
  "kinds": [
   {
    "key": "quote",
    "name": "Quote",
    "line": "A passage set apart from the rest."
   }
  ]
 },
 {
  "id": "sub-task-a-b-c",
  "group": "boxes",
  "name": "Sub-task (a, b, c)",
  "line": "Learners do the task in parts and open each part in turn.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "part a",
   "parts",
   "steps",
   "stages"
  ],
  "old": [],
  "kinds": [
   {
    "key": "subtask",
    "name": "Sub-task (a, b, c)",
    "line": "Learners do the task in parts and open each part in turn."
   }
  ]
 },
 {
  "id": "breaks",
  "group": "boxes",
  "name": "Breaks",
  "line": "Start the next item in a new column or on a new page.",
  "who": "",
  "paper": "",
  "onPaper": "Next column: as on screen. Page break: a new page.",
  "words": [
   "two columns",
   "side by side",
   "new page",
   "page break",
   "column break"
  ],
  "old": [
   "Next column",
   "Page break"
  ],
  "kinds": [
   {
    "key": "column",
    "name": "Next column",
    "line": "The next item starts the second column."
   },
   {
    "key": "pagebreak",
    "name": "Page break",
    "line": "On paper, the next item starts a new page.",
    "paper": "Paper only"
   }
  ]
 },
 {
  "id": "divider",
  "group": "boxes",
  "name": "Divider",
  "line": "A line between two parts of the document.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "line",
   "horizontal line",
   "rule",
   "separator"
  ],
  "old": [],
  "kinds": [
   {
    "key": "divider",
    "name": "Divider",
    "line": "A line between two parts of the document."
   }
  ]
 },
 {
  "id": "lesson-plan",
  "group": "teacher",
  "name": "Lesson plan",
  "line": "To write or study. A lesson’s own plan is in the View menu.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "plan",
   "stages",
   "PPP",
   "test-teach-test",
   "task-based"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-plan",
    "name": "Aims and stages",
    "line": "Main and subsidiary aims, then the stages with timing."
   },
   {
    "key": "studio-plan",
    "name": "Studio form",
    "line": "A form to fill in and keep in this document."
   },
   {
    "key": "block-plan",
    "name": "Plain outline",
    "line": "Headings with space for notes."
   }
  ]
 },
 {
  "id": "language-analysis",
  "group": "teacher",
  "name": "Language analysis",
  "line": "Meaning, form and pronunciation, with likely problems.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "MFP",
   "concept questions",
   "CCQs",
   "anticipated problems"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-analysis",
    "name": "Meaning, form and pronunciation",
    "line": "With concept-checking questions."
   },
   {
    "key": "studio-language",
    "name": "Studio form",
    "line": "A form to fill in and keep in this document."
   }
  ]
 },
 {
  "id": "loop-input-step-back",
  "group": "teacher",
  "name": "Loop input: step back",
  "line": "Trainees open it to see what you modelled, and why.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "loop input",
   "modelling",
   "step back",
   "trainer",
   "demonstration"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-loop",
    "name": "Loop input: step back",
    "line": "Trainees open it to see what you modelled, and why."
   }
  ]
 },
 {
  "id": "microteaching-rehearsal",
  "group": "teacher",
  "name": "Microteaching rehearsal",
  "line": "Trainees plan a technique, rehearse it and try again.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "microteaching",
   "rehearse",
   "peer teaching"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-rehearsal",
    "name": "Microteaching rehearsal",
    "line": "Trainees plan a technique, rehearse it and try again."
   }
  ]
 },
 {
  "id": "exam-practice-debrief",
  "group": "teacher",
  "name": "Exam practice debrief",
  "line": "Trainees look at what a task asks for and where marks went.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "exam technique",
   "debrief",
   "exam practice",
   "marks",
   "review"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-exam",
    "name": "Exam practice debrief",
    "line": "Trainees look at what a task asks for and where marks went."
   }
  ]
 },
 {
  "id": "observation-form",
  "group": "teacher",
  "name": "Observation form",
  "line": "Criteria and evidence for observing a lesson.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "observe",
   "teaching practice",
   "feedback",
   "peer observation",
   "criteria",
   "strengths",
   "action points"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-observe",
    "name": "Observation form",
    "line": "Criteria and evidence for observing a lesson."
   }
  ]
 },
 {
  "id": "reflective-inquiry",
  "group": "teacher",
  "name": "Reflective inquiry",
  "line": "Trainees study one class question and plan the next step.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "action research",
   "reflection",
   "inquiry",
   "classroom question",
   "plan"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-reflection",
    "name": "Reflective inquiry",
    "line": "Trainees study one class question and plan the next step."
   }
  ]
 },
 {
  "id": "your-organisation-s-forms",
  "group": "teacher",
  "name": "Your organisation’s forms",
  "line": "Forms your organisation made, such as observation forms.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "observation",
   "feedback form",
   "organisation"
  ],
  "old": [],
  "kinds": [
   {
    "key": "tt-org",
    "name": "Your organisation’s forms",
    "line": "Forms your organisation made, such as observation forms."
   }
  ]
 },
 {
  "id": "reflective-journal",
  "group": "teacher",
  "name": "Reflective journal",
  "line": "A page for looking back on a lesson.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "reflection",
   "journal",
   "diary"
  ],
  "old": [
   "Reflective journal page"
  ],
  "kinds": [
   {
    "key": "studio-reflection",
    "name": "Journal page",
    "line": "A form to fill in and keep in this document."
   },
   {
    "key": "block-reflection",
    "name": "Lesson reflection",
    "line": "Headings with space for notes."
   }
  ]
 },
 {
  "id": "reading-log",
  "group": "teacher",
  "name": "Reading log",
  "line": "Notes on your reading about teaching.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "professional reading",
   "article notes",
   "reading notes"
  ],
  "old": [
   "Professional reading"
  ],
  "kinds": [
   {
    "key": "studio-reading",
    "name": "Studio form",
    "line": "A form to fill in and keep in this document."
   },
   {
    "key": "block-reading",
    "name": "Plain outline",
    "line": "Headings with space for notes."
   }
  ]
 },
 {
  "id": "research-inquiry",
  "group": "teacher",
  "name": "Research inquiry",
  "line": "Research on your own teaching: a question and your findings.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "research",
   "inquiry",
   "action research",
   "question",
   "findings"
  ],
  "old": [],
  "kinds": [
   {
    "key": "studio-research",
    "name": "Research inquiry",
    "line": "Research on your own teaching: a question and your findings."
   }
  ]
 },
 {
  "id": "corpus-search",
  "group": "teacher",
  "name": "Corpus search",
  "line": "What a corpus shows about a word or a pattern.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "corpus",
   "concordance",
   "collocation",
   "frequency",
   "examples"
  ],
  "old": [],
  "kinds": [
   {
    "key": "studio-corpus",
    "name": "Corpus search",
    "line": "What a corpus shows about a word or a pattern."
   }
  ]
 },
 {
  "id": "spoken-discourse",
  "group": "teacher",
  "name": "Spoken discourse",
  "line": "Close analysis of a conversation.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "discourse",
   "transcript",
   "spoken language",
   "conversation analysis",
   "talk"
  ],
  "old": [],
  "kinds": [
   {
    "key": "studio-discourse",
    "name": "Spoken discourse",
    "line": "Close analysis of a conversation."
   }
  ]
 },
 {
  "id": "observation-notes",
  "group": "teacher",
  "name": "Observation notes",
  "line": "Headings for notes on a lesson you watch.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "observation",
   "peer observation",
   "observe",
   "lesson notes",
   "feedback"
  ],
  "old": [],
  "kinds": [
   {
    "key": "block-observation",
    "name": "Observation notes",
    "line": "Headings for notes on a lesson you watch."
   }
  ]
 },
 {
  "id": "meeting-notes",
  "group": "teacher",
  "name": "Meeting notes",
  "line": "Headings for a meeting: who came, decisions and next steps.",
  "who": "",
  "paper": "",
  "onPaper": "As on screen.",
  "words": [
   "minutes",
   "meeting",
   "agenda",
   "actions",
   "notes"
  ],
  "old": [],
  "kinds": [
   {
    "key": "block-meeting",
    "name": "Meeting notes",
    "line": "Headings for a meeting: who came, decisions and next steps."
   }
  ]
 }
];

export const GOTO_DATA: AddGoToData[] = [
 {
  "id": "teacher-s-notes",
  "host": "lesson",
  "name": "Teacher’s notes",
  "line": "Only teachers see teacher’s notes. They open in the Notes pane under the task.",
  "words": [
   "note",
   "notes",
   "teacher notes",
   "procedure",
   "answers",
   "answer key",
   "instructions for me"
  ],
  "tile": true
 },
 {
  "id": "a-new-task",
  "host": "lesson",
  "name": "A new task",
  "line": "Opens Add a task: blank, with AI, imported, or from another lesson.",
  "words": [
   "task",
   "new task",
   "exercise",
   "activity",
   "section",
   "stage"
  ],
  "tile": false
 },
 {
  "id": "make-a-task-with-ai",
  "host": "lesson",
  "name": "Make a task with AI",
  "line": "Opens AI tools in the top bar.",
  "words": [
   "AI",
   "generate",
   "make with AI",
   "write it for me"
  ],
  "tile": false
 },
 {
  "id": "symbols-and-grammar-labels",
  "host": "lesson",
  "name": "Symbols and grammar labels",
  "line": "Opens the symbols on the toolbar.",
  "words": [
   "symbol",
   "symbols",
   "arrow",
   "grammar label",
   "noun",
   "verb",
   "phonetic"
  ],
  "tile": false
 },
 {
  "id": "emoji",
  "host": "lesson",
  "name": "Emoji",
  "line": "Opens the emoji on the toolbar.",
  "words": [
   "emoji",
   "smiley",
   "icon"
  ],
  "tile": false
 },
 {
  "id": "definition-for-a-word",
  "host": "lesson",
  "name": "Definition for a word",
  "line": "Select a word first. Opens Add a definition.",
  "words": [
   "define",
   "meaning",
   "dictionary",
   "gloss"
  ],
  "tile": false
 },
 {
  "id": "header-and-footer",
  "host": "document",
  "name": "Header and footer",
  "line": "Opens Page setup on the header box.",
  "words": [
   "header",
   "footer",
   "running head",
   "top of the page"
  ],
  "tile": true
 },
 {
  "id": "page-numbers",
  "host": "document",
  "name": "Page numbers",
  "line": "Opens Page setup.",
  "words": [
   "page number",
   "page numbers",
   "numbering"
  ],
  "tile": false
 },
 {
  "id": "page-break",
  "host": "document",
  "name": "Page break",
  "line": "The next item starts a new page.",
  "words": [
   "page break",
   "new page",
   "break"
  ],
  "tile": true
 },
 {
  "id": "section-break",
  "host": "document",
  "name": "Section break",
  "line": "A new section, with its own layout.",
  "words": [
   "section",
   "section break",
   "landscape"
  ],
  "tile": false
 },
 {
  "id": "footnote",
  "host": "document",
  "name": "Footnote",
  "line": "A note at the foot of the page.",
  "words": [
   "footnote",
   "note",
   "source note"
  ],
  "tile": false
 },
 {
  "id": "table-of-contents",
  "host": "document",
  "name": "Table of contents",
  "line": "A list of the headings, with links.",
  "words": [
   "contents",
   "table of contents",
   "toc"
  ],
  "tile": false
 },
 {
  "id": "comment",
  "host": "document",
  "name": "Comment",
  "line": "A comment on the selected words.",
  "words": [
   "comment",
   "note",
   "feedback"
  ],
  "tile": false
 },
 {
  "id": "link",
  "host": "document",
  "name": "Link",
  "line": "A link on the selected words.",
  "words": [
   "link",
   "hyperlink",
   "url"
  ],
  "tile": false
 },
 {
  "id": "bookmark",
  "host": "document",
  "name": "Bookmark",
  "line": "A place in the document that a link can open.",
  "words": [
   "bookmark",
   "anchor"
  ],
  "tile": false
 },
 {
  "id": "date",
  "host": "document",
  "name": "Date",
  "line": "Today’s date, or one you choose.",
  "words": [
   "date",
   "today"
  ],
  "tile": false
 },
 {
  "id": "person",
  "host": "document",
  "name": "Person",
  "line": "The name of someone in your organisation.",
  "words": [
   "person",
   "mention",
   "name"
  ],
  "tile": false
 },
 {
  "id": "tab",
  "host": "document",
  "name": "Tab",
  "line": "A new tab in this document.",
  "words": [
   "tab",
   "new tab",
   "page"
  ],
  "tile": false
 },
 {
  "id": "special-characters",
  "host": "document",
  "name": "Special characters",
  "line": "Accents, arrows, symbols and money signs.",
  "words": [
   "symbol",
   "character",
   "accent",
   "special characters"
  ],
  "tile": false
 },
 {
  "id": "symbols-and-grammar-labels",
  "host": "document",
  "name": "Symbols and grammar labels",
  "line": "Opens the symbols on the toolbar.",
  "words": [
   "symbols",
   "grammar label",
   "arrow"
  ],
  "tile": false
 },
 {
  "id": "emoji",
  "host": "document",
  "name": "Emoji",
  "line": "Opens the emoji on the toolbar.",
  "words": [
   "emoji",
   "smiley"
  ],
  "tile": false
 }
];

export const EVERYDAY_DATA: Record<'lesson' | 'document', string[]> = {
 "lesson": [
  "Gap",
  "Multiple choice",
  "Matching",
  "Reading text",
  "Picture",
  "Sound or video",
  "Speaking prompt",
  "Find someone who"
 ],
 "document": [
  "Heading",
  "List",
  "Table",
  "Picture",
  "Information box",
  "Reading text",
  "Web link",
  "Gap"
 ]
};
