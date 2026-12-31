import { MORE } from './more.js';

// What Schwa knows: every answer about ELT Suite, written by us. The app matches a question to one on the
// teacher's device (match.js); when it isn't sure, the server chooses one, or writes a short answer from these and from
// what Schwa knows of the app's own lists (known.js, reply.js). One answer is [id, question, other words for it, answer,
// where it is]. More are in more.js, and the few words a teacher in a hurry types are in short.js.
//
// Where it is: a place first, then one press at a time. test/schwa-journeys.mjs walks them all in the practice app,
// so rename a button there and here together.
//   @class       a place: the page Schwa goes to first (src/schwa/places.ts)
//   menu:File    a menu above a lesson or a file
//   item:Share…  a row in an open menu
//   button:Add   a button, tab, link or choice. * at the end: the name goes on
//   type:timeline   what to type in the Add window, then add:Timeline, the thing to choose there
//   …  | words   what Schwa says there, in place of “Press Share.”
const A = [
  // Finding the way
  ['apps', 'Where are all the apps?', 'grid nine dots menu open app navigate find way around home', 'Press All apps at the top right. Every app opens from there.', ['button:All apps']],
  ['search', 'How do I search for something?', 'find look for file message learner lesson ctrl k lost', 'Press Search at the top, or Ctrl+K (⌘K on a Mac), and type a few letters. It finds lessons, files, learners and messages.', ['@home', 'button:Search ELT Suite']],
  ['dark', 'How do I turn on dark mode?', 'theme light night black colours screen appearance', 'Open Settings, then Appearance. Choose Light, Dark or the same as your device.', ['@settings', 'button:Appearance']],
  ['text-size', 'How do I make the text bigger?', 'size font larger small read dyslexia clearer reading screen text', 'Open your account menu at the top right and choose Text size and reading.', ['button:Account | Open your account menu.', 'item:Text size and reading']],
  ['notifications', 'How do I change my notifications?', 'emails sounds alerts reminders turn off settings tips', 'Open Settings, then Notifications and tips.', ['@settings', 'button:Notifications and tips']],
  ['shortcuts', 'What keyboard shortcuts are there?', 'keys keyboard ctrl hotkeys quick', 'Press ? when you’re not writing to see the shortcuts for this page. Settings has them too, under Keyboard shortcuts.', ['@settings', 'button:Keyboard shortcuts', 'button:See every shortcut']],
  ['account', 'How do I change my password?', 'sign in login email account google delete my account name picture photo forgot password new', 'Open Settings, then Sign-in and account.', ['@settings', 'button:Sign-in and account']],
  ['status', 'How do I show that I’m busy?', 'status away offline do not disturb online hide available', 'Open your account menu at the top right, press Status and choose one.', ['button:Account | Open your account menu.', 'item:Status*']],
  ['contact', 'How do I contact ELT Suite?', 'support help team email talk to a person human', 'Open your account menu at the top right and choose Contact us.', ['button:Account | Open your account menu.', 'item:Contact us']],
  ['problem', 'How do I report a problem?', 'bug error broken went wrong crash not working tell report a problem support', 'Open your account menu at the top right and choose Report a problem. Write what happened. The window shows what goes with your report.', ['button:Account | Open your account menu.', 'item:Report a problem']],
  ['schwa', 'How do I turn Schwa off?', 'hide put away stop tips assistant helper schwa speak first quiet', 'Open Settings, then Notifications and tips. You can put me away there, or only stop me speaking first.', ['@settings', 'button:Notifications and tips']],

  // Classes
  ['class-make', 'How do I make a class?', 'new class add create group set up course', 'Open Classes and press Make a class. Give the class a name and a level, and say how old your learners are.', ['@classes', 'button:Make a class']],
  ['learners-add', 'How do I add learners?', 'students pupils names list new learner put in class enrol', 'Open the class, then Learners, and press Add learners. Write one name on each line. Each learner gets a PIN.', ['@class', 'button:Learners*', 'button:Add learners']],
  ['learners-join', 'How do learners join my class?', 'students sign in code log in get in enter access class code register', 'Each learner needs the class code and their own PIN. The class code is at the top of the class.', ['@class', 'button:Class code*']],
  ['learner-sees', 'How do I get my learners to see this?', 'students find open lesson home page not there share give send', 'Learners sign in with the class code, their name and their PIN. The lesson is on their home page. If the lesson is hidden, choose Show to learners in the menu beside the lesson.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Show to learners|Hide from learners']],
  ['learner-pin', 'A learner forgot their PIN. Where is it?', 'student password lost forgotten sign in number see pin', 'Open the class, then Learners. The button beside each name shows that learner’s PIN.', ['@class', 'button:Learners*', 'button:Show *PIN']],
  ['pin-cards', 'How do I print PIN cards?', 'cards sign in slips passwords hand out students codes', 'Open the class, then Learners, and press Print PIN cards. There is a card for each learner.', ['@class', 'button:Learners*', 'button:Print PIN cards']],
  ['announcement', 'How do I send an announcement?', 'tell everyone notice news message whole class post', 'Open the class, then Class actions, and choose Send an announcement.', ['@class', 'button:Class actions', 'item:Send an announcement']],
  ['message-class', 'How do I message the whole class?', 'chat write to students learners group everyone whole class class chat', 'Open the class, then Class actions, and choose Message the class. The class chat opens, and everyone in the class is in it.', ['@class', 'button:Class actions', 'item:Message the class']],
  ['message-learner', 'How do I message one learner?', 'chat write to a student private', 'Open the class, then Learners. The message button is beside each name.', ['@class', 'button:Learners*', 'button:Message *']],
  ['class-look', 'How do I change my class’s colour?', 'picture cover theme look young learner exam prep style', 'Open the class, then Class actions, Class settings and Looks.', ['@class', 'button:Class actions', 'item:Class settings', 'button:Looks']],
  ['meeting-link', 'How do I add a Zoom or Teams link to a class?', 'meeting google meet video call url online', 'Open the class, then Class actions, Class settings and Meeting link.', ['@class', 'button:Class actions', 'item:Class settings', 'button:Meeting link']],
  ['co-teacher', 'How do I add another teacher to my class?', 'colleague share class co-teacher people access assistant', 'Open the class, then Class actions, Class settings and People.', ['@class', 'button:Class actions', 'item:Class settings', 'button:People']],
  ['class-archive', 'How do I archive a class?', 'finish end term close old hide delete remove class', 'Open the class, then Class actions, and choose Archive class. Archiving keeps everything. Delete class is in the same menu.', ['@class', 'button:Class actions', 'item:Archive class']],
  ['notebook', 'Where is the class notebook?', 'board notes write whiteboard page', 'Open the class and press Class notebook.', ['@class', 'button:Class notebook']],
  ['discussion', 'How do I start a discussion?', 'forum topic debate post class talk online discussion board', 'Open the class, then Discussion, and press Start a discussion.', ['@class', 'button:Discussion', 'button:Start a discussion']],
  ['results', 'Where are my learners’ results?', 'scores marks grades answers report progress check how did students do', 'Open the class, then Reports. Results shows each lesson and each learner.', ['@class', 'button:Reports', 'button:Results']],
  ['see-answers', 'How do I see a learner’s answer?', 'what students wrote written work read look at one', 'Open the class, then Reports and Results. Choose the lesson, then the learner. While you teach live, the answers show at the side.', ['@class', 'button:Reports', 'button:Results']],
  ['to-mark', 'Where is the work I need to mark?', 'marking correct writing check feedback homework grade waiting to mark', 'Open the class, then Reports and To mark.', ['@class', 'button:Reports', 'button:To mark*']],
  ['attendance', 'How do I take attendance?', 'register present absent late roll who came', 'Open the class, then Reports and Attendance.', ['@class', 'button:Reports', 'button:Attendance']],
  ['mistakes', 'What does my class get wrong?', 'common mistakes errors difficult weak problem areas revise typical class', 'Open the class, then Reports and Common mistakes.', ['@class', 'button:Reports', 'button:Common mistakes']],
  ['report-download', 'How do I download the results?', 'export report spreadsheet excel csv save marks download', 'Open the class, then Reports, and press Download.', ['@class', 'button:Reports', 'button:Download']],

  // Lessons in a class
  ['lesson-make', 'How do I make a lesson?', 'new lesson create add plan write start blank', 'Open the class, press Add and choose the type of lesson. A class with no lesson yet offers ready lessons to add, and Empty lesson.', ['@class', 'button:Lessons*', 'button:Add|Empty lesson|Make a lesson', 'item:Online lesson | Choose the type of lesson.']],
  ['self-practice', 'How do I set homework?', 'self-practice self study practice at home assignment give', 'Open the class, press Add and choose Self-practice. Learners do it in their own time.', ['@class', 'button:Lessons*', 'button:Add|Empty lesson|Make a lesson', 'item:Self-practice']],
  ['topic', 'How do I put lessons into units?', 'topic unit folder organise section module group lessons sort', 'Open the class, press Add and choose Topic. Then drag lessons to the topic.', ['@class', 'button:Lessons*', 'button:Add', 'item:Topic']],
  ['lesson-hide', 'How do I hide a lesson from learners?', 'show visible invisible see secret publish draft not ready', 'Open the class. The menu beside a lesson has Hide from learners, or Show to learners when the lesson is hidden.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Hide from learners|Show to learners']],
  ['lesson-lock', 'How do I lock a lesson?', 'close stop open prevent answers finished', 'Open the class. The menu beside a lesson has Lock. Learners still see the lesson but can’t open it.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Lock|Unlock']],
  ['lesson-date', 'How do I set a date for a lesson?', 'due deadline schedule when day plan', 'Open the class. The menu beside a lesson has Set a date.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Set a date|Change the date|Set a due date|Change the due date']],
  ['lesson-delete', 'How do I delete a lesson?', 'remove bin get rid', 'Open the class. Delete is in the menu beside the lesson. You can restore the lesson for 30 days, from Recently deleted in the class’s menu.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Delete']],
  ['recap', 'How do I send a lesson recap?', 'summary parents after lesson learners send words homework review of the absent', 'Open the class. The menu beside a lesson has Lesson recap. You check each recap before it’s sent.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Lesson recap…']],
  ['pdf-send', 'How do I send learners a PDF of the lesson?', 'email file worksheet online lesson share pdf send', 'Open the class. The menu beside the lesson has Print. Choose PDF there, then send the file.', ['@class', 'button:Lessons*', 'lesson:More', 'item:Print…']],

  // Writing a lesson
  ['lesson-copy', 'How do I copy this lesson?', 'duplicate another class reuse move lesson use again same two classes 2', 'Open the lesson, then File, and choose Copy to another class. The copy is hidden until you show it.', ['@lesson', 'menu:File', 'item:Copy to another class…']],
  ['lesson-share', 'How do I share a lesson with a colleague?', 'teacher send give link share lesson other colleague', 'Open the lesson, then File, and choose Share.', ['@lesson', 'menu:File', 'item:Share…']],
  ['lesson-type', 'How do I change the type of lesson?', 'online face-to-face printouts devices self-practice switch mode', 'Open the lesson, then File, Lesson type.', ['@lesson', 'menu:File', 'item:Lesson type']],
  ['print', 'How do I print a lesson?', 'worksheet paper pdf word handout photocopy answer key', 'Open the lesson, then File, Print and Worksheet. You can print the worksheet there, or save it as a PDF or a Word file.', ['@lesson', 'menu:File', 'item:Print', 'item:Worksheet…']],
  ['density', 'How do I fit more on a page?', 'dense cozy less paper smaller columns fewer pages save paper', 'Open the lesson, then View, Density, and choose Dense. The same choice is on the Print screen.', ['@lesson', 'menu:View', 'item:Density', 'item:Dense']],
  ['plan', 'Where is the lesson plan?', 'aims stages timing observation print plan', 'Open the lesson, then View, and choose Lesson plan. To print it, use File, Print.', ['@lesson', 'menu:View', 'item:Lesson plan']],
  ['powerpoint', 'How do I download a lesson as PowerPoint?', 'slides ppt pptx export presentation', 'Open the lesson, then File, Download and PowerPoint.', ['@lesson', 'menu:File', 'item:Download', 'item:PowerPoint…']],
  ['offline', 'Can I teach a lesson without the internet?', 'offline no wifi connection download lesson internet', 'Yes. Open the lesson, then File, Download and Offline lesson. You get a file that opens in a browser.', ['@lesson', 'menu:File', 'item:Download', 'item:Offline lesson']],
  ['versions', 'How do I go back to an earlier version of a task?', 'undo history restore old lost changes recover before version lesson', 'Open the task, then File, and choose Earlier versions of this task.', ['@lesson', 'menu:File', 'item:Earlier versions of this task…']],
  ['add-task', 'How do I add a question to a lesson?', 'task exercise activity insert element new', 'Open the lesson and press Add to task. Everything a task can have is there.', ['@lesson', 'button:Add to task']],
  ['task-several', 'How do I move several tasks at once?', 'many tasks together choose select reorder drag hide duplicate delete multiple order move task up change', 'Open the lesson. In the task list, tick the box beside each task you want. Then drag them together, or use the bar under the list to hide, duplicate or delete them.', ['@lesson', 'task: | Point to a task and tick its box.']],
  ['task-back', 'How do I get back a task I deleted?', 'undo restore recover question section lost by mistake accident delete task', 'Before you leave the lesson, open Edit and choose Undo. The task is restored with your learners’ answers. The Recycle bin doesn’t keep single tasks.', ['@lesson', 'menu:Edit', 'item:Undo*']],
  ['games', 'How do I add a game or a speaking activity?', 'communicative warmer pair work group work fun', 'Open the lesson, press Add to task and look under Communicative activities or Games and puzzles.', ['@lesson', 'button:Add to task', 'button:Communicative activities']],
  ['easier', 'How do I make an easier version?', 'differentiate mixed ability level harder version b support weaker stronger adapt students versions differentiation', 'Open the task, then Teach, and choose Make Version B. Change the copy, then choose who gets it.', ['@lesson', 'menu:Teach', 'item:Make Version B|Versions…']],
  ['who-sees', 'How do I give a task to only some learners?', 'who sees group individual different students certain hide task can see this', 'Open the task, then Teach, and choose Who sees this.', ['@lesson', 'menu:Teach', 'item:Who sees this…']],
  ['groups', 'Where are the learner groups?', 'pairs teams split sort breakout make groups students in class random', 'Open the lesson, then Teach, and choose Groups. Groups you make belong to the class.', ['@lesson', 'menu:Teach', 'item:Groups…']],
  ['after-checking', 'How do I stop learners seeing the answers?', 'show answers check checking try again hide correct key', 'Open the task, then Teach and After checking. Choose Show answers, Try again or No checking. For a test in self-practice, turn on Test under Checking.', ['@lesson', 'menu:Teach', 'item:After checking']],
  ['teach', 'How do I teach a lesson live?', 'start present class screen board follow go live show projector lesson with', 'Open the lesson and press Teach live. In an online lesson, the class video starts with it. Learners follow the task you choose. You need a computer or a tablet to start.', ['@lesson', 'button:Teach live']],
  ['as-learner', 'How do I see what learners see?', 'preview student view try test lesson eye', 'Open the lesson and press As a learner. Press As a learner again to go back to editing.', ['@lesson', 'button:As a learner']],
  ['notes', 'Where do I write notes for myself?', 'teacher’s notes private reminder comments teaching only me for', 'Open the lesson, then View, and choose Teacher’s notes. Learners never see them.', ['@lesson', 'menu:View', 'item:Teacher’s notes']],
  ['picture', 'How do I add a picture?', 'image photo insert upload illustration drawing', 'Open the lesson, then Insert, and choose Picture. Take one from My Files or your device, or choose Find a picture to search for one.', ['@lesson', 'menu:Insert', 'item:Picture…']],
  ['sound', 'How do I add a listening or a video?', 'audio sound mp3 youtube recording insert music upload listening file in lesson', 'Open the lesson, then Insert, and choose Sound or video.', ['@lesson', 'menu:Insert', 'item:Sound or video…']],
  ['definition', 'How do I add a definition to a word?', 'glossary meaning vocabulary explain', 'Select the word in your lesson, then open Insert and choose Definition.', ['@lesson', 'menu:Insert', 'item:Definition…']],
  ['ipa', 'How do I type phonemic symbols?', 'ipa phonetic pronunciation symbols transcription sounds schwa', 'Open the lesson, then Language, and choose Phonemic symbols (IPA).', ['@lesson', 'menu:Language', 'item:Phonemic symbols (IPA)']],
  ['stress', 'How do I mark word stress?', 'syllable stress pronunciation dots', 'Select the word, then open Language and choose Word stress.', ['@lesson', 'menu:Language', 'item:Word stress']],
  ['lesson-cards', 'How do I make flashcards from a lesson?', 'words vocabulary cards set lesson turn into', 'Open the lesson, then Language, and choose Make flashcards from this lesson. You choose which words to use.', ['@lesson', 'menu:Language', 'item:Make flashcards from this lesson…']],
  ['ai-task', 'Can AI make a task for me?', 'artificial intelligence generate write exercise automatically chatgpt', 'Yes. Open the lesson, then Tools, and choose Make a task with AI. Check the task before you use it.', ['@lesson', 'menu:Tools', 'item:Make a task with AI…']],
  ['ai-key', 'Can the answer key be filled in for me?', 'answers automatically ai solve key', 'Yes. Open the lesson, then Tools, and choose Fill in the answer key. You check the answers before they’re saved.', ['@lesson', 'menu:Tools', 'item:Fill in the answer key…']],
  ['accessibility', 'How do I check a lesson is accessible?', 'accessibility alt text contrast screen reader check', 'Open the lesson, then Tools, and choose Check accessibility.', ['@lesson', 'menu:Tools', 'item:Check accessibility…']],
  ['menu-search', 'How do I find a command in the menus?', 'where is command option menu search can’t find button', 'Open the lesson, then Tools, and choose Search the menus. Documents have Search the menus too.', ['@lesson', 'menu:Tools', 'item:Search the menus']],
  ['format-copy', 'How do I copy the look of my text?', 'format painter formatting paint style same font copy apply', 'Select the text, then open Format and choose Copy text formatting. Select other text and choose Apply text formatting.', ['@lesson', 'menu:Format', 'item:Copy text formatting']],
  ['word-count', 'How do I count the words?', 'word count length how many', 'Open the lesson or document, then Tools, and choose Word count.', ['@lesson', 'menu:Tools', 'item:Word count']],

  // My Files
  ['bin', 'How do I get back something I deleted?', 'recycle bin restore recover find deleted file files document lost undo trash by mistake accident', 'Open My Files, then Recycle bin. Deleted files stay there for 30 days.', ['@files', 'button:Recycle bin']],
  ['upload', 'How do I upload a file?', 'add import from computer device put drag', 'Open My Files, press New and choose Upload files. You can also drop files on the page.', ['@files', 'button:+ New', 'item:Upload files…']],
  ['file-move', 'How do I move a file to a folder?', 'put files in folder drag organise tidy another place', 'Open My Files. The menu on each file has Move to…. You can also drag a file to a folder.', ['@files', 'css:.ftile-file .ftile-acts button[aria-haspopup] | Open the menu on a file and choose Move to….']],
  ['folder', 'How do I make a folder?', 'organise files tidy sort new folder', 'Open My Files and press New folder.', ['@files', 'button:New folder']],
  ['space', 'How much space have I used?', 'storage full limit gigabytes files size', 'Open Settings, then Plan and usage. In My Files, See what uses space shows which files are the largest.', ['@settings', 'button:Plan and usage']],
  ['shared', 'Where are files colleagues shared with me?', 'shared documents sent given access with me', 'Open My Files, then Shared.', ['@files', 'button:Shared']],

  // Collab documents
  ['doc-make', 'How do I write a document with colleagues?', 'collab new document google docs word write together blank', 'Open Collab and press New document. Then use Share to invite people.', ['@collab', 'button:+ New document']],
  ['doc-share', 'How do I share a document?', 'collab link invite people edit access send', 'Open the document and press Share.', ['@doc', 'button:Share']],
  ['doc-suggest', 'How do I suggest changes in a document?', 'track changes suggesting viewing editing mode comment review', 'Open the document. Press the button that says Editing, then choose Suggesting or Viewing.', ['@doc', 'css:.cd-mode button | This button changes between Editing, Suggesting and Viewing.']],
  ['doc-history', 'How do I see earlier versions of a document?', 'version history restore undo changes old who changed', 'Open the document, then File, and choose Version history.', ['@doc', 'menu:File', 'item:Version history…']],
  ['doc-tabs', 'How do I move a document tab?', 'tabs order reorder drag up down outline add tab in document', 'Open the document. In the list of tabs on the left, drag the tab to its place. The menu beside it has Move up and Move down too.', ['@doc', 'css:.dn-tab-btn | Drag a tab from here, or open the menu beside it.']],
  ['comment-back', 'How do I get back a comment I deleted?', 'undo restore recover reply lost', 'Press Undo in the notice as soon as you delete it. The comment is restored with its replies. Once the notice has gone, you can’t restore the comment.', ['@doc', 'css:.cd-cmt | Your comments are here.']],
  ['doc-page', 'How do I change the margins or paper size?', 'page setup a4 letter landscape portrait margin document', 'Open the document, then File, and choose Page setup.', ['@doc', 'menu:File', 'item:Page setup…']],
  ['doc-header', 'How do I add page numbers?', 'header footer top bottom number pages document', 'Open the document, then Insert, and choose Header and footer.', ['@doc', 'menu:Insert', 'item:Header and footer']],
  ['doc-find', 'How do I find and replace words?', 'search change all document text swap', 'Open the document, then Edit, and choose Find and replace.', ['@doc', 'menu:Edit', 'item:Find and replace…']],
  ['doc-contents', 'How do I add a table of contents?', 'headings list index document', 'Open the document, then Insert, and choose Table of contents.', ['@doc', 'menu:Insert', 'item:Table of contents']],
  ['doc-cite', 'How do I add references?', 'cite source citation bibliography apa footnote academic', 'Open the document, then Insert, and choose Cite a source.', ['@doc', 'menu:Insert', 'item:Cite a source…']],
  ['doc-dictate', 'Can I speak instead of typing?', 'dictate dictation voice speech to text microphone', 'Yes. Open the document, then Tools, and choose Dictate.', ['@doc', 'menu:Tools', 'item:Dictate']],
  ['doc-merge', 'How do I write the same letter to every family?', 'mail merge certificates names parents reports letters', 'Open the document, then Tools, and choose Mail merge.', ['@doc', 'menu:Tools', 'item:Mail merge…']],

  // Flashcards
  ['cards-make', 'How do I make flashcards?', 'new set vocabulary words cards quizlet', 'Open Flashcards and press Blank set. Type a word and press Enter for the next one.', ['@flashcards', 'button:Blank set*']],
  ['cards-import', 'How do I add a list of words to flashcards?', 'import paste spreadsheet excel quizlet many cards at once', 'Open the set, then File, and choose Import cards. A list or two columns from a spreadsheet will do.', ['@cards', 'menu:File', 'item:Import cards…']],
  ['cards-class', 'How do I show flashcards in class?', 'big screen projector present wall practise together flashcards for class', 'Open the set, then Practise, and choose Show in class. The set needs at least one card.', ['@cards', 'menu:Practise', 'item:Show in class']],
  ['cards-print', 'How do I print flashcards?', 'cut-out cards word list paper', 'Open the set, then File and Print. Choose Cut-out cards or Word list. The set needs at least one card.', ['@cards', 'menu:File', 'item:Print']],
  ['cards-sound', 'How do I add pronunciation to flashcards?', 'ipa symbols voice accent british american hear cards', 'Open the set, then Language. Pronunciation adds the symbols, and the voices are in the same menu.', ['@cards', 'menu:Language', 'item:Pronunciation']],

  // Calendar and People
  ['session', 'How do I add a lesson to my calendar?', 'timetable session schedule meeting event plan time book', 'Open Calendar and press New. Choose a class, a day and a time.', ['@calendar', 'button:New']],
  ['repeat', 'How do I make a session repeat every week?', 'weekly recurring timetable regular same time class', 'Open Calendar and press New. In the session, open Repeat and choose Every week.', ['@calendar', 'button:New', 'button:Repeat']],
  ['call', 'How do I call a learner or a colleague?', 'video call phone ring audio talk online', 'Open Calendar and press Call a colleague or learner.', ['@calendar', 'button:Call a colleague or learner']],
  ['calendar-sync', 'Can I see my timetable in Google Calendar?', 'sync google outlook apple subscribe connect', 'Yes. Open Settings, then Calendar.', ['@settings', 'button:Calendar']],
  ['invite', 'How do I invite a colleague?', 'add teacher friend invitation link connect', 'Open People and press Invite a colleague.', ['@people', 'button:Invite a colleague*']],
  ['chat', 'How do I start a group chat?', 'message several people new chat group talk', 'Open People, press New and choose New group.', ['@people', 'button:New', 'item:New group']],

  // Recording and PDF
  ['record', 'How do I record a listening?', 'audio voice microphone make recording own', 'Open Media Editor and press Blank recording.', ['@media', 'button:Blank recording*']],
  ['speech', 'Can AI voices read my text?', 'text to speech dialogue ai voice read aloud listening generate', 'Yes. Open Media Editor and press Make a listening. In a lesson, Make a listening is in Add, under Sound or video.', ['@media', 'button:Make a listening*']],
  ['video', 'How do I make a video?', 'edit film clips captions subtitles', 'Open Media Editor and press Blank video.', ['@media', 'button:Blank video*']],
  ['record-together', 'How do I record with a colleague?', 'two voices together remote interview dialogue', 'Open Media Editor and press Record together.', ['@media', 'button:Record together*']],
  ['pdf', 'How do I write on a PDF?', 'upload annotate highlight coursebook page scan', 'Open PDF and press Upload a PDF. The tools for writing are above the page.', ['@pdf', 'button:Upload a PDF*']],
  ['pdf-join', 'How do I join PDFs together?', 'merge combine one file photos', 'Open PDF and press Join PDFs.', ['@pdf', 'button:Join PDFs*']],

  // Ready-made and other things to make
  ['hub', 'Where can I find ready-made lessons?', 'resource hub materials download free library topic level', 'Open the Resource Hub from All apps. You can copy a lesson into your class.', ['@hub']],
  ['survey', 'How do I make a survey?', 'questionnaire form poll needs analysis feedback ask parents colleagues end of course', 'Open Surveys and press New survey, or choose a ready-made one. Write your questions on the page. It saves on its own.', ['@surveys', 'button:+ New survey']],
  ['survey-share', 'How do I send a survey?', 'share questionnaire class colleagues parents link qr answer without account outside', 'Open the survey and press Send. Choose a class or colleagues, put it in a lesson, or turn on a link that anyone can answer without an account.', ['@surveys']],
  ['survey-languages', 'Can a survey be in more than one language?', 'survey translate translation bilingual two languages turkish arabic spanish parents mother tongue l1 choose language', 'Yes. Open the survey, then Survey on the right. Under Languages, add one. Translate with AI or write it yourself, then check it. When you press Send, choose who sees which language.', ['@surveys']],
  ['survey-translated-answers', 'Can I read survey answers in English?', 'survey translate answers written other language original translation english', 'Yes. AI translates written answers into English, if your organisation allows it. To change the language, open the survey, then Survey on the right, and find Languages.', ['@surveys']],
  ['survey-look', 'How do I change how a survey looks?', 'survey look style theme design professional cut paper bold colour letter picture colours prettier background', 'Open the survey, then Survey on the right. Under How it looks, choose Professional, Cut paper, Bold colour or Letter. You can change it at any time, even after people have answered.', ['@surveys']],
  ['survey-anonymous', 'Can a survey be anonymous?', 'names private who answered secret honest anonymous questionnaire', 'Yes. Open the survey, then Survey on the right, and choose Anonymous before the first answer. You see the results when you close it, if five people or more have answered.', ['@surveys']],
  ['minigame', 'How do I make a minigame?', 'game play words maze balloon fun', 'Open Minigames and press New minigame.', ['@minigames', 'button:+ New minigame']],
  ['pronunciation', 'How do I set pronunciation practice?', 'speak sounds record learners listen say accent', 'Open AI Language Feedback, press Make a speaking task and choose Pronunciation.', ['@feedback', 'button:Make a speaking task', 'button:Pronunciation*']],
  ['ai-talk', 'Can learners practise talking with AI?', 'conversation ai speaking partner chat roleplay robot chatbot students speak', 'Yes. Open AI Language Feedback, press Make a speaking task and choose A conversation.', ['@feedback', 'button:Make a speaking task', 'button:A conversation*']],
  ['writing-task', 'How do I set a writing task?', 'essay letter email feedback composition mark', 'Open AI Language Feedback and press Make a writing task.', ['@feedback', 'button:Make a writing task']],
  ['map', 'How do I draw a map?', 'directions town plan streets', 'Open the lesson, press Add to task and choose Map. You can start from a ready-made map or draw your own.', ['@lesson', 'button:Add to task']],
  ['chart', 'How do I make a chart?', 'graph bar pie line ielts data table', 'Open the lesson, press Add to task and choose Chart. Type your own figures, or start from a ready-made chart.', ['@lesson', 'button:Add to task']],
];

export const ANSWERS = [...A, ...MORE].map(([id, q, keys, a, show]) => ({ id, q, keys, a, show }));
export const answerOf = (id) => ANSWERS.find((x) => x.id === id) ?? null;
