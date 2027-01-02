import { inApp } from '../lib/native';
import { UiIcon } from '../components/UiIcon';
import { COMPANY } from './company';
import { openLanguages } from '../../functions/surveys/languages.js';
import { RECORDING_DAYS } from '../../functions/learning/recording-days.js';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PublicLayout } from './PublicSite';
import './trust.css';

// The trust pages: privacy, terms, storage, accessibility, security and the services we use.
// Each page starts with a short version in plain words, then the detail. Keep them true to the
// code: when a service, a stored item or a retention period changes, change it here too.

export const TRUST_UPDATED = '2 January 2027';
const MAIL = 'arda@eltsuite.com';
const Mail = ({ subject }: { subject?: string }) => <a href={`mailto:${MAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`}>{MAIL}</a>;

// Who runs ELT Suite and where: the law asks these pages to say it (company.ts).
const RunBy = () => <p>Our postal address is {COMPANY.name}, {COMPANY.address}.{COMPANY.ico ? ` We’re registered with the Information Commissioner’s Office (${COMPANY.ico}).` : ''}</p>;

type Section = { id: string; h: string; body: ReactNode };
type TrustDoc = { path: string; nav: string; kicker: string; title: string; lede: string; short: string[]; sections: Section[]; review?: boolean };

export const TRUST: TrustDoc[] = [
  {
    path: '/privacy', nav: 'Privacy notice', kicker: 'Privacy', title: 'How we look after your information',
    lede: 'This notice is for teachers, organisations’ admins and anyone who visits eltsuite.com. There’s a separate, shorter notice for learners.',
    short: [
      'We keep what ELT Suite needs to work: your account, your classes and the materials you make.',
      'We don’t sell information, show adverts or use tracking cookies.',
      'Learners’ work belongs to their teacher’s class. We look after it for the teacher or the organisation.',
      'AI tools send only what a task needs to the service that does it.',
      'You can download your lessons, documents and files from My Files. You can delete your account in Settings.',
    ],
    review: true,
    sections: [
      { id: 'who', h: 'Who we are', body: <><p>ELT Suite is a teaching space for English language teachers. In this notice “we” means ELT Suite. Email us at <Mail subject="Privacy" />.</p><RunBy /><p>For your own account and the materials you make, we decide how information is used, so we’re the controller. For learners’ information, the teacher or organisation that runs the class decides, and we act on their behalf. Our page <Link to="/data-processing">For schools: how we handle data</Link> explains this in more detail.</p></> },
      { id: 'what', h: 'What we keep', body: <>
        <h3>About teachers and admins</h3>
        <ul><li>Your name, email address and profile picture, and how you sign in.</li><li>Your settings, such as the apps you use, your language, your appearance choices and the time zone your browser gives us, so times are right.</li><li>Whether you chose to get ELT Suite news and tips, and when and where you chose.</li><li>What you make and share: classes, lessons, documents, flashcards, recordings, videos, PDFs, messages, voice notes and comments.</li><li>Recordings of words and sentences that you make or add for a minigame. Anyone who can play the game can hear them. If you record your own voice, that is what they hear.</li><li>Your signature, if you ask us to keep it when you add it to a PDF. Only you can read the saved signature, and you can delete it in the PDF editor. A signature on a page is seen by everyone who can open that PDF.</li><li>The PDF as you uploaded it, also after you change its words with Edit text. People you share the file with may still be able to get it, so don’t use Edit text to hide private details.</li><li>When you delete, move, turn or clean up pages in a PDF, we keep the pages as they were for 30 days, so Undo works. After that, we delete them the next time someone who can edit the PDF opens it. People you share the file with may still be able to get them until then.</li><li>If you print a lesson with sound or video, its QR code. The code keeps the lesson’s name and which recordings it opens. Anyone with the paper can play them without signing in, and the page says who made the material. The code stops working when the recording, the lesson or your account is deleted.</li><li>What you add to a class notebook: notes, drawings, pictures, sound, video and files, with your name.</li><li>Quick notes you write to yourself while you teach, with the class and the lesson. Only you can read them, and you can delete them in the lesson.</li><li>Your own list of automatic corrections in Collab, with your account.</li><li>We never keep or receive a password you put on a Word file or PDF you download from Collab, or type to open one. It’s used on your device.</li><li>If you join another teacher’s class as a learner, a private link from your account to that class. Only you can see it. The class’s teacher and learners don’t see your teacher account. Take the class off your page and the link goes. Your work stays with the class.</li><li>Your organisation, your role in it and your invitation.</li><li>Our team can keep a short private note about your account, for example about your plan or a question you asked us. Only super admins can read it, and it’s deleted with your account. You can ask us to see it.</li><li>How much space, AI allowance and call time you use, so we can show it to you and keep within limits.</li><li>A record of your visits, once you’ve signed in: when you came, your browser and kind of device, each page you open and each thing you press. For what you press, we keep the first words on it. They can be the name of a class, a file or a person, or the start of a message in your list. We never keep what you type into a box.</li></ul>
        <h3>About learners</h3>
        <ul><li>How old the learners in a class are, as one answer for the whole class: under 13, 13 to 17 or adults. The teacher gives this answer when they make the class. It is kept with the class and sets how messages start. We don’t ask a learner for it.</li><li>The name the teacher enters, and a profile picture if the learner chooses one.</li><li>A PIN or password for signing in to the class. A teacher can’t see one the learner chose, but can give the learner a new PIN. The learner is told.</li><li>What a teacher sets to help one learner in their class: a clearer font, larger text, the script with sound and video, a simple look for minigames, and extra time. We keep only what is on, never a reason, and there is nowhere to write one. Only the teachers who can edit the class and the learner can see it. It’s deleted when the teachers turn it off, and with the learner, the class or the account.</li><li>In a lesson joined with a lesson code, the name they type. We make a sign-in for them that works in that browser tab only.</li><li>In a minigame opened from its link, the nickname they type, their score, their time and the words they missed. They don’t have an account, and we ask them not to use their full name.</li><li>Answers, recordings, board posts, messages, feedback and marks. When a learner does work again, the answers and score of the first try too.</li><li>Extra time in a test, if a teacher gives it to a learner. The teachers who can edit the class and that learner can see it, and nobody else in the class can. We don’t ask for a reason. It is deleted with the test or the learner.</li><li>How many times they’ve played a recording that has a number of plays. Their teachers can see this.</li><li>The moments they mark with “I didn’t catch that” in a recording, if their teacher turns this on. The class’s teachers see them with the learner’s name. Other learners can’t. They are never a score and never go in a report. A learner clears one with “Got it”, and they are deleted with the lesson, the learner or the class. (A deleted lesson waits 30 days first.) Exams don’t have this button.</li><li>Which sentences of a recording a class plays again, as totals for the whole class: “9 of 12 played this sentence again”. We don’t keep who it was, or when. Teachers see the totals once at least three learners have played the recording. Exams don’t have this. The totals are deleted with the lesson or the class.</li><li>In a minigame someone sends them in a message: their best score, their time and how many times they played. The sender sees these results. The others in the chat see the best score after they play, if the sender allows it. The results are kept with the chat.</li><li>What they add to the class notebook: notes, drawings and pictures, with their name.</li><li>What their teacher records about them: attendance, private notes, and learning reports made from their work. Attendance comes from teaching live, or the teacher ticks who was there. Learners don’t see private notes.</li><li>One line about what the class did in a lesson, if the teacher writes it beside the attendance. Only the class’s teachers can read it. It’s deleted with the lesson or the class.</li><li>An email address or a Google sign-in, if their class allows it and they add one.</li><li>Which flashcards they know and which they’re still learning, how they answered (on their own, with help, or by saying they know it), how long they practised and their Test score, when a teacher gives them a set to study on their own. Answers in a flashcards race or a card game are kept apart from this and don’t change which cards they know. When a team shares one device, it isn’t recorded for any one learner.</li><li>Where they are in a live lesson, so the teacher can follow along.</li><li>When they came to ELT Suite, with their browser, their kind of device and the first page they opened. We don’t record what they open or press after that.</li><li>Their voice, picture and shared screen in a recording of an online lesson, if their teacher records it. See <a href="#recordings">Recordings of online lessons</a>.</li></ul>
        <h3>About surveys</h3>
        <p>Teachers can send a survey to a class, to colleagues or to anyone with a link. Before you start, the survey says if it is anonymous or with names. With names, we keep your answers, your name, the class you are in and when you sent them. The teacher who made the survey can read them. When it’s anonymous, we don’t keep your name, your account, your connection’s address or the time with your answers. We keep only the day, the class or group you answered from and, if the survey is in more than one language, the language you chose. We keep who has answered apart, in a scrambled form, so nobody can answer twice. The teacher sees no answers while an anonymous survey is open. When it closes, they see all the answers together, if five people or more have answered. If fewer have, nobody sees the answers. Before then, we may tell the teacher that at least a certain number of people have answered. That number changes once a day at most, and by five people or more. When answers are compared by class or language, we don’t show a group of fewer than five, or a class where everybody gave the same answer. Anonymous has limits. If everybody chooses the same answer, the teacher knows that you chose it too. The teacher reads what you write word for word, so don’t write your name in it, or anything that shows who you are. When you answer from a link, we also count how often your connection asks, with its address scrambled, and delete that count within a day.</p>
        <p>A teacher can show the dashboard of a survey to colleagues or by a link. It has totals only, never who answered. What people wrote is on it only if the teacher adds it. If the teacher sorts the answers into themes, the names of the themes can show there too.</p>
        <h3>About visitors</h3>
        <p>When a teacher invites you by email to a lesson or a meeting in their calendar, we keep your email address and what we last told you, so we can send you any change. If you open a lesson’s link as a visitor, we keep the name you type, and the teacher sees it. Visitors join only the video.</p>
        <p>When you visit eltsuite.com, our hosting keeps short technical records (such as your IP address and browser) to deliver the page and keep the service safe. When you ask for an invitation, we keep the name, email address and place of work you give us, so we can write to you. They stay until we delete your request, and you can ask us to do that at any time. When you sign in by email, ask for an invitation or join with a code, we also use your IP address to stop too many tries. When you open a minigame from its link, we use a scrambled form of it for the same reason, and delete that within two days. The record of visits above starts only when someone signs in. We don’t use other companies’ analytics or advertising tools.</p>
      </> },
      { id: 'why', h: 'Why we use it', body: <>
        <table className="tr-table"><thead><tr><th>What for</th><th>Our reason under data protection law</th></tr></thead><tbody>
          <tr><td>Running your account and the tools you use</td><td>To provide the service you asked for (contract)</td></tr>
          <tr><td>Looking after learners’ work for a teacher or organisation</td><td>On their instructions, as their processor</td></tr>
          <tr><td>Emails you need, such as invitations and sign-in links</td><td>To provide the service (contract)</td></tr>
          <tr><td>ELT Suite news and tips by email</td><td>Your consent. These emails are off unless you say yes. You can tick a box when you make your account, or switch them on in Settings at any time. The box is never ticked for you, and your account works the same without it. Each email has a link that stops them. To send what fits you, we use what your account already shows: when you joined and last came, your plan and organisation, your time zone, and how many classes, learners and lessons you have and which tools you’ve used. Learners never get them.</td></tr>
          <tr><td>Keeping ELT Suite safe and fixing problems</td><td>Our legitimate interest in a secure, working service</td></tr>
          <tr><td>Testing a better AI model for a job, for a short agreed time</td><td>Our legitimate interest in better results. It uses copies of some teachers’ requests, deleted after 14 days. Learners’ speaking, learning reports and what a teacher is typing for AI suggestions are never copied for this.</td></tr>
          <tr><td>Keeping records the law requires</td><td>Legal obligation</td></tr>
        </tbody></table>
      </> },
      { id: 'see', h: 'Who can see it', body: <ul>
        <li>You decide who sees your files. Sharing a document, class or folder lets those people see it.</li>
        <li>A teacher sees the work of learners in their classes. Learners see their own work and what the teacher shares with the class.</li>
        <li>Teacher’s notes in a lesson can be read by every teacher of the class, and by teachers you share the lesson with. Learners can’t see them.</li>
        <li>Everyone in a class can see its class notebook. While they have it open, they also see who else is there and where they’re writing. Teachers can hide pages and sections from learners.</li>
        <li>Your organisation’s admins can see its teachers, its classes with their class lists, and usage, as set in Organisation admin. They can add learners to those classes, and see, change and print their PINs.</li>
        <li>Comments in a Collab document, or on a PDF, a lesson, flashcards or another file you share, can be read by everyone who can comment, suggest changes or edit in it. People who can only view it don’t get its comments. A learner can always read the comments on their own copy of a class document, and a group on its copy.</li>
        <li>When a teacher is away, they or their organisation’s admins can choose another teacher of the organisation to cover a class for set days. On those days the cover teacher can see the class, its learners’ work, the teacher’s notes in its lessons and its chats, and teach it. They can’t see PINs. After the last day they can’t open the class.</li>
        <li>A small number of the ELT Suite team can see account information to give support or keep the service safe. We look only when we need to. To help with a problem, a super admin can open ELT Suite as a teacher or learner sees it. We keep a record each time.</li>
        <li>Only you can see your quick notes to yourself. Your learners, your colleagues, your organisation’s admins and super admins can’t open them in ELT Suite. When you delete your account or the class, we delete them. When you delete a lesson, its notes wait 30 days with the lesson, then we delete them.</li>
        <li>Only ELT Suite’s super admins can see the record of your visits. Your organisation’s admins and your colleagues can’t.</li>
        <li>From the records of calls, we work out how many hours each teacher taught by video each month, how many people were in the calls and what the calls cost us. Only ELT Suite’s super admins can see this. Learners are counted, never named.</li>
        <li>The services we use to run ELT Suite process information for us. They’re listed on <Link to="/services-we-use">Services we use</Link>.</li>
      </ul> },
      { id: 'ai', h: 'AI tools', body: <>
        <p>AI tools are switched on by your organisation or by us, and each one has a clear job. When you use one, we send what that job needs, such as your request, the material you chose and the level of the class. We don’t send learners’ names unless the job is about a learner’s work, such as speaking feedback, a first draft of feedback on writing or a learning report. When AI writes feedback for a learner, their teacher reads it first, changes what they like and decides what to send. The learner can’t see it before that.</p>
        <p>When you make a practice task from what learners got wrong, we send the questions you tick, the right answers and the common wrong answers, or the short corrections you’ve already sent. We also send the class’s level and age group. We don’t send who made a mistake, and we take learners’ names and email addresses out of the words. What only a learner who has turned AI off wrote isn’t sent.</p>
        {openLanguages.size > 1 && <p>A teacher can ask AI to translate a survey into other languages. We send only the words of the survey. The teacher checks every line before anyone can answer in that language.</p>}
        <p>AI also translates what people write in a survey, so the teacher can read it in English or in another language they choose. An organisation’s admins turn this on first, and the teacher can turn it off for a survey. The survey tells people before they start. It happens by itself, a little after an answer comes in. For an anonymous survey, it happens only after the survey closes, and only if five people or more have answered. We send the words people wrote, up to 40 answers at a time. We take out email addresses, links, long numbers and the names we know. We don’t send who wrote an answer, their class or the name of the survey. We don’t send what somebody who has turned AI off wrote. We don’t send an answer that is clearly in English when the teacher reads in English. Translations by AI can be wrong, so they’re marked, and the teacher can see the original. In an anonymous survey, the language somebody wrote in could show who they are. So we don’t say which answers were translated, and we keep the originals back unless every language was used by five people or more.</p>
        <p>A teacher can ask AI to sort what people wrote in a survey into themes. An organisation’s admins turn this on first. The survey tells people before they start that AI may help to sort the answers. If the answers were translated, the themes are made from the translations. We send the question and up to 400 answers, in no order. We take out email addresses, links, long numbers and the names we know: the class, the colleagues asked and the teacher. We don’t send who wrote an answer or which class it came from. What somebody who has turned AI off wrote isn’t sent. A name we don’t know could still be in an answer, so we ask people not to write names in an anonymous survey. The teacher checks the themes before anyone else sees them.</p>
        <p>We ask each teacher once, before their words or their work first go to an AI service: “Agree” or “Not now”. The answer is for the teacher and for the classes they own. Nothing is sent to one before the teacher agrees. If you choose “Not now”, everything else works, and you can change your answer in Settings at any time. We keep your answer and its date with your account. We don’t ask learners to agree, because they can be young children. We tell them once that a computer is helping, and they can turn AI off for the activities they do themselves. When a teacher uses AI with a learner’s work, the teacher’s answer counts. Pressing Listen doesn’t ask, unless it reads your own document aloud.</p>
        <p>We ask the services that write text for us not to store requests. A service may still keep a copy for a short time to check for misuse, as its own terms say. We choose services whose business terms say they don’t use what we send to train their models. Read more in <Link to="/ai-and-your-teaching">AI and your teaching</Link>.</p>
        <p>When you or a learner presses Listen, an AI voice says the words: in a lesson, a dictation, a flashcard, a minigame, or for a computer player. We also get the sounds a little earlier, so Listen works at once. Only the words go to the voice service, sometimes with the sentence around them, so the voice says each word the right way, never a name or account. We check each new sound with a transcription service. Then we keep the sound for everyone who needs the same words. We keep the sound without the words, and without who asked for the sound. Your own recordings are played as they are.</p>
        <p>Read aloud in Collab works the same way, a few sentences at a time: the part you listen to, and the part after it, go to the voice service. We don’t keep the sound of a document. We don’t keep the sound of a longer passage you choose in a lesson either. We count how many new sounds you ask for in a day, so nobody uses too many sounds.</p>
        <p>When you ask for the words of a recording, its sound goes to ElevenLabs, or to OpenAI if ElevenLabs can’t answer. The service writes down what is said and who says it. It gets the sound only, without your name or the recording’s title.</p>
        <p>When you dictate in Collab, short pieces of what you say go to a service that writes the words down. It’s the same one as for recordings. We don’t keep the sound. The microphone is on only while you dictate.</p>
        <p>When you send a voice note in Messages, its sound goes to one of the transcription services on <Link to="/services-we-use">Services we use</Link>, which writes down what is said, in the language it is said in, if a teacher has agreed to AI for themselves and their classes. If not, the note is sent all the same, without its words. We send the sound only, without a name. When the service isn’t sure of a word, a small AI model from OpenAI, or another AI company we choose, looks at the note’s words, the last few messages in the chat and the first names of the people in it, to see if another word was said. It only gets messages and names of people who let us use AI. In a teacher’s note the word is put right, and the first one can be put back. In a learner’s note nothing is changed: the other word is only suggested. The people in the chat can play the note and read its words. The words can be wrong. An organisation’s admins can turn off voice notes, or only the writing down, and then no sound goes to a service.</p>
        <p>Predictive typing suggests the rest of a word or sentence as a teacher writes. It learns from what they write, and from their own recent lessons and Collab documents, in their browser. It doesn’t read chats, comments, teacher’s notes, learners’ answers or anything a colleague can edit. What it learns isn’t sent to us or anyone else. Teachers can turn it off, or clear what it has learned, in Settings.</p>
        <p>AI suggestions are a separate switch in Settings, and they’re off until a teacher turns them on. Then, when predictive typing has nothing of its own to suggest, the last few sentences before the cursor go to our AI provider as the teacher types: 600 characters at most, with the level and topic of the lesson. We leave out email addresses, links, long numbers and names we recognise: the learners in the teacher’s classes, their colleagues, their class and their organisation. A name we don’t recognise may be included, for example one written without a capital letter that isn’t in their classes. We don’t keep this text, and it’s never copied for testing AI models. We only count how many suggestions were asked for and what they cost. It never happens for learners, or in chats, comments, teacher’s notes or answers.</p>
        <p>When a teacher makes a task and doesn’t choose its Interaction (on their own, in groups or whole class), ELT Suite chooses it. It reads the instruction in the browser first. If that doesn’t say, and the teacher has agreed to AI, some of the task goes to our AI provider by itself: its title, its instruction, the kinds of exercise in it and up to 600 characters of its words. It does the same once to check a choice the teacher made. We send nothing about the teacher, the class or its learners, and we leave out any of these parts that has the name of a learner in the class. We keep the answer with the teacher’s account for up to 90 days, with a code made from the words, not the words themselves.</p>
        <p>When a teacher who has agreed to AI opens an empty task, ELT Suite suggests what it could be. For that, some of the lesson goes to our AI provider by itself: the lesson’s name, its level and the learners’ ages, and up to three tasks before and two after it. From each task we send its title, its instruction, the kinds of exercise in it and up to 500 characters of its words. We send nothing about the teacher or the learners, and we leave out any of these parts that has the name of a learner in the class. We keep the suggestions with the teacher’s account for up to 90 days, with a code made from the words, not the words themselves. “Hide these” turns the suggestions off, and then nothing is sent for them. Finishing or checking a task, its answer key and a new version are made only when the teacher asks.</p>
        <p>Schwa, the guide in the bar for teachers, looks for the answer to a question on your device first. If it isn’t sure, the question goes to a service that writes text for us, with our own help facts and nothing about you, your classes or your learners. The question before it goes too, so you can ask “and on paper?”. The window forgets both when it closes. The service chooses one of our answers, or writes a short one from the facts we send. If the facts don’t answer the question, Schwa says so, and we keep the question for up to 90 days, so we can add the answer. We keep it without your name, email address, account or organisation, and we take out email addresses, links and numbers first.</p>
        <p>Schwa sometimes gives a tip first, such as a quicker way to do something. Your device counts a few presses to know when, such as moving files one by one, and the counts stay on that device. It doesn’t read what you write. We keep with your account which tips you’ve seen, used or put away, and your choices. You can turn tips off, or put Schwa away, in Settings.</p>
        <p>In pronunciation practice, a learner records a sentence for their teacher. The learner and the class’s teachers can play it. We can turn on suggested feedback for teachers. It’s off until we do. When it’s on and a teacher asks for a suggestion, that recording and its sentence go to Microsoft’s speech service, without the learner’s name, to find which sounds were clear. We ask the service only for that result, and don’t ask it to keep the recording. The teacher checks and changes the feedback before the learner sees it. While it’s off, no recording goes to Microsoft.</p>
        <p>In a game against the computer, a learner can speak instead of typing. Their browser turns what they say into words. Some browsers do this on the device, and some send the sound to the company that makes the browser, so we say so before the first time. We never receive the sound or keep it, and the learner can always tap or type.</p>
        <p>“Use your own AI” copies your request, our guide to how tasks are written and the task or lesson you choose, so you can paste them into an AI chat you already use. We don’t send anything to that chat: the links only open it in a new tab. That chat isn’t part of ELT Suite and follows its own terms. Don’t paste learners’ names or answers into it.</p>
      </> },
      { id: 'where', h: 'Where it’s stored', body: <p>ELT Suite runs on Google Cloud (Firebase), in the United States. What needs to update live is kept in Google’s Singapore data centre: the text of documents people write together, what’s written and drawn in class notebooks, shared answers and where people are in a live lesson, quiz games, who is online, and who is in a call on our own call tool while it lasts. Most of our other providers are in the United States. When information leaves the UK or the European Economic Area, we rely on the safeguards the law provides, such as the UK–US data bridge, the EU–US Data Privacy Framework or standard contractual clauses. When a teacher searches stock pictures and videos, our server sends the search words and nothing about who asked. We keep the results for 24 hours, without the teacher’s name, then delete them, usually within a day. We also count how many searches each teacher makes in an hour, and delete that soon after. When you finish a video, we may turn it into an MP4 on our own servers. It goes to no other company for this, and the copies made on the way are deleted within a day.</p> },
      { id: 'recordings', h: 'Recordings of online lessons', body: <>
        <p>Recording is off unless we turn it on and, for a teacher in an organisation, the organisation’s admins turn it on too. While it’s off, no lesson can be recorded. Where it’s on, a teacher can record an online lesson they’re teaching.</p>
        <ul>
          <li><b>What’s recorded:</b> the sound, cameras and shared screens in the class’s main video room. Group rooms are never recorded.</li>
          <li><b>Everyone is told:</b> “This lesson is being recorded” shows in the call the whole time, including for people who join later.</li>
          <li><b>Who can watch it:</b> the class’s teachers. Learners can watch it only if their teacher shares it with the class.</li>
          <li><b>Where it’s kept:</b> with Daily, the service that runs our video calls.</li>
          <li><b>How long:</b> {RECORDING_DAYS} days, then it’s deleted for good. The teacher can delete it sooner. We keep the lesson’s name and the length of the recording with it, and a note of the minutes recorded for up to 40 days after the lesson, to count them.</li>
        </ul>
        <p>The teacher or organisation decides whether to record, and should have a good reason and any permission their school or local law requires.</p>
      </> },
      { id: 'keep', h: 'How long we keep it', body: <ul>
        <li>Your account and work: for as long as you have an account. When you delete your account, your classes, lessons, files and learners’ work are removed from the service.</li>
        <li>What stays after you delete your account: messages you sent to other people, work you added to other people’s files and classes, and records of calls. Ask us if you want these removed too.</li>
        <li>A group’s room in an online lesson: we keep when the room was used, which teacher opened it and how many minutes everyone spent there together, to work out what calls cost us. This count has no learners’ names, and we delete it after 13 months.</li>
        <li>A call on our own call tool: we note who was in it, when, and how much data it used, and delete that note after 30 days. The sound and pictures are never kept. The record of the call that its teachers see stays, as for every call.</li>
        <li>A voice note: the sound and its words stay as long as the message. When you delete the message, both are deleted a minute or two later, so you have time to undo it. (In a chat with a teacher and a learner in it, a hidden copy stays for 30 days: see below.) If someone forwarded it to another chat, that copy stays there. A teacher in the chat can also save a voice note to My Files. The saved copy stays until the teacher deletes it.</li>
        <li>A deleted or changed message in a chat with a teacher and a learner in it: our servers keep a hidden copy of what it said, with its pictures, voice note or file, for 30 days. Then the copy is deleted for good. We do this so that a message can still be reported after someone deletes it. Nobody can open these copies in ELT Suite: not the teacher, the learner, the organisation’s admins or us. If someone reports the message, or the person from that chat, the copies become part of the report. The copies are deleted sooner if the chat or the class is deleted for good, or the account of the person who wrote them. A report keeps its own. Chats between teachers only have no hidden copies.</li>
        <li>A report: until it’s closed, and 90 days after that. The people who read it can choose to keep it longer, when there’s a good reason, such as a safeguarding record. Then it stays until they turn that off. They can also download it for their school’s own records. It keeps a copy of the message and the two before it, with their pictures, sound and files, or of the post. If a message was deleted or changed in the 30 days before the report, the report shows what it said before. This copy stays until then even if the message is deleted. It also keeps who sent the report, who it’s about, what they wrote, what was done, by whom and when, and a note from the person who closed it.</li>
        <li>Who you’ve blocked: until you unblock them.</li>
        <li>A message you write to send later: we keep it until it’s sent or you delete it. Only you can see it before that. It’s deleted with your account, and with the chat.</li>
        <li>A file a learner sends in a message: the file stays as long as the message. When the learner deletes the message, the file is deleted a minute or two later. If a teacher is in the chat too, a hidden copy stays for 30 days.</li>
        <li>A class: until the teacher deletes it. A deleted class waits in Recently deleted for 30 days, then it’s deleted for good.</li>
        <li>A lesson in a class, or anything else you delete from the class’s lessons: it waits in the class’s Recently deleted for 30 days with its tasks, your learners’ answers, recordings and marks, and your notes. Learners can’t open it. A teacher of the class can restore the lesson, or delete it for good sooner. After 30 days, we delete the lesson for good. A task you delete from a lesson waits there in the same way, and comes back with your learners’ answers. In a lesson in My Files, deleted tasks wait under File, Recently deleted. If you delete the class for good or your account, its deleted lessons go at once. If you remove a learner from the class, their voice recordings go from there too.</li>
        <li>Chats of a class (the class chat, groups with its learners, and chats between a teacher and a learner): as long as the class. When a class is archived, its learners can still read their lessons, work and feedback, but they can’t answer any more. When a class is archived or deleted, people can only read its chats. When the class is deleted for good, its chats are deleted with it, with their messages, voice notes, pictures and files. When a class is archived or deleted, a teacher of the class can delete its class chat and groups for good sooner. Nobody can delete a chat between a teacher and a learner for both of them. If one of them deletes the chat, it goes only from their own list, and the other keeps it.</li>
        <li>A teacher who stops teaching a class can’t open the class’s chats any more, or their own chats with its learners. The learner can still read their chat with that teacher.</li>
        <li>A class notebook: as long as its class. A page someone deletes waits in the notebook’s bin for 30 days, where teachers can put it back. Then it’s deleted for good, with its pictures and files. Sound and video on a page are kept with the class, as in a lesson. While people write on a page, we also keep it as it was every ten minutes. Teachers can see these earlier versions, go back to one or delete them, and each one is deleted after 30 days. So what someone takes off a page can stay in its earlier versions until then. What a learner added stays in the notebook if they leave the class.</li>
        <li>A file you delete in My Files: it waits in Recently deleted for 30 days, or until you delete it for good there. A recording or song then goes with the separate tracks it was made from, usually within the hour. A track that another recording, video, lesson or shared copy still uses is kept.</li>
        <li>A picture or sound in a lesson you share: we keep a copy with the lesson, so that the people you share it with can see and hear it. If you delete the picture or sound from My Files, the copy stays until you delete the lesson for good.</li>
        <li>A comment you delete: it disappears from everyone’s screen straight away. For an hour we keep it where nobody can read it, so that Undo can bring it back. After that it’s deleted for good within a day.</li>
        <li>A lesson taught live with a lesson code: the learners’ sign-ins are removed a few minutes after the lesson ends. The names they typed and their answers stay with the teacher for 30 days after it ends, then they’re deleted with the copy of the lesson.</li>
        <li>Something taught in a video call: the same. Everyone in the call takes part with the name they have in the call. Who was a teacher in the call is deleted two days after it.</li>
        <li>A minigame shared with a link: each nickname, score and time, with the words missed, stays with the teacher for 30 days, then it’s deleted. The teacher can delete them sooner. The link stops when the teacher turns it off, deletes the game or closes their account.</li>
        <li>Answers to a survey: until the teacher who made it deletes the survey or their account. Then the answers, their translations, the totals, the themes and the dashboard go too. If a learner or a class is deleted, their answers with names go, with the translations. Anonymous answers stay in the totals, because nobody can tell whose they are.</li>
        <li>Recordings of online lessons: {RECORDING_DAYS} days, or until the teacher deletes them.</li>
        <li>In an online lesson’s call: whether a learner’s microphone works, how good their connection is, and who in their group has dropped out. Only their teacher sees it, and it’s deleted when they leave or the lesson ends.</li>
        <li>ELT Suite news and tips: which of these emails we sent you and when, and if you stopped them after one. We keep this until we delete that email from our list, or until you delete your account. We don’t track whether you open an email.</li>
        <li>An email you send with a lesson or a file: we pass it to our email provider and don’t keep the addresses, the message or the copy. For two days we keep a note that it was sent and how many you sent that day, so nothing goes twice. Our email provider keeps its own delivery records. The person who gets the email keeps it, and can see your name and email address.</li>
        <li>Invitations: until they’re used or withdrawn.</li>
        <li>A picture you send from your phone to import a task: we keep the picture only until your computer has it, usually a few seconds. The code for your phone works for 10 minutes. We delete the code, the lesson’s name with it and any picture your computer didn’t get within about 20 minutes.</li>
        <li>The email address of someone invited to a lesson or a meeting in the calendar: we delete it the night after 30 days have passed since the lesson or meeting, or since its last time if it repeats. If it repeats without an end, we keep the address until the teacher ends it or takes the person off. If the teacher cancels it or takes the person off, we delete the address once we’ve told them. Our email provider keeps its own delivery records. For two or three days we also keep how many invitations a teacher sent that day, to stop bulk email.</li>
        <li>The name a visitor types to join a lesson’s video: we delete it from the list at the door one to two days after the lesson. If they joined, the record of who was in the call keeps it, as for everyone in a call.</li>
        <li>AI test copies: 14 days, and only during an agreed testing window.</li>
        <li>Questions Schwa had no answer for: up to 90 days, with nothing to say who asked.</li>
        <li>A problem you report: 90 days, or until you delete your account. When a teacher uses Report a problem, we keep what they wrote, their name and email address, the kind of page they were on, the time, their browser, the size of their screen, the version of ELT Suite and the reference of an error that had just happened. The window shows all of this before you send it. We don’t add the page’s address or title, or anything about learners. Only super admins at ELT Suite can read it. We also count how many reports a teacher sends in a day.</li><li>Errors: 90 days after the error last happened. When something breaks on ELT Suite, our own server keeps which page it was, the browser, and the error’s own words. We take out names, email addresses, links, numbers and anything in quotation marks first. We count how many people had the error with a mark that doesn’t show who it was. If a teacher reports a problem just after an error, we keep which report it was with the error.</li>
        <li>The record of your visits: each visit is deleted after 90 days. The date you last came and how many times you’ve come stay longer. A teacher’s record is deleted with their account.</li>
        <li>How much AI a teacher has used, and what for: as long as we need it to run the AI limits and check our costs. The record of each week is deleted with the teacher’s account.</li>
        <li>The credit of a stock or Wikimedia Commons picture or video: as long as the lesson, file or video that uses it.</li>
        <li>Backups: we copy our databases every day, so we can bring work back if something goes wrong. We keep each copy for up to 30 days. Something you delete can stay in these copies until then, and we don’t open the copies for any other reason.</li>
        <li>Technical and security records: only as long as we need them to keep the service safe.</li>
      </ul> },
      { id: 'rights', h: 'Your rights', body: <>
        <p>You can ask us for a copy of your information, ask us to correct it, delete it or limit how we use it, and object to how we use it. You can download your lessons, documents and files yourself from My Files, one at a time or a folder at a time. Download my work in Settings puts them in one file, with your learners’ marks and your archived classes. You can delete your account in Settings.</p>
        <p>If you’re a learner, or a learner’s parent or carer, ask the teacher or school first, as they decide about the class. We’ll help them answer.</p>
        <p>To ask about your rights, email <Mail subject="Privacy request" />. We’ll reply within one month.</p>
      </> },
      { id: 'complain', h: 'If you’re not happy', body: <p>Email <Mail subject="Privacy complaint" /> and say what went wrong. We’ll tell you we have your complaint within 30 days, look into it and tell you the result as soon as we can. You can also complain to the Information Commissioner’s Office (ico.org.uk) or your local data protection authority at any time. In Hong Kong, see <a href="#hong-kong">If you’re in Hong Kong</a>.</p> },
      { id: 'hong-kong', h: 'If you’re in Hong Kong', body: <>
        <p>Hong Kong’s Personal Data (Privacy) Ordinance protects your information too. This part adds to the rest of this notice. In the words of that law, we’re the data user for your own account. For learners’ information, the teacher or school is the data user and we’re its data processor.</p>
        <ul>
          <li><b>What you need to give us.</b> A teacher account needs your name, your email address and, for now, an invitation. A learner needs a name and a way to sign in. Without these, we can’t make the account or open the class. Everything else, such as a picture, is your choice. If you leave it out, only the tool that uses it won’t work.</li>
          <li><b>What we use it for, and who gets it.</b> Only what’s under <a href="#why">Why we use it</a>, and only the people and services under <a href="#see">Who can see it</a>.</li>
          <li><b>No direct marketing.</b> We don’t use your information for direct marketing or give it to anyone else for theirs. If that ever changes, we’ll ask you first, and you can say no.</li>
          <li><b>Kept outside Hong Kong.</b> Your information is stored in the United States and Singapore, as <a href="#where">Where it’s stored</a> explains. Our contracts with the services that handle it ask them to keep it safe.</li>
          <li><b>Seeing it and putting it right.</b> You can ask if we have information about you, ask for a copy, and ask us to correct it. We aim to reply within one month, and always within 40 days. If we can’t do what you ask in that time, we’ll write to you and say why. A parent, or someone else with parental responsibility, can ask for a child under 18. We may need to check who they are first.</li>
          <li><b>Who to ask.</b> Write to the ELT Suite privacy contact at <Mail subject="Privacy request (Hong Kong)" />, or by post at {COMPANY.name}, {COMPANY.address}. If you’re a learner, ask your teacher or school first.</li>
          <li><b>If something goes wrong.</b> If a security problem could harm you, we’ll tell you and Hong Kong’s Privacy Commissioner as soon as we can.</li>
          <li><b>If you’re not happy.</b> Please tell us first, so we can try to put it right. You can also complain in writing to the Office of the Privacy Commissioner for Personal Data (pcpd.org.hk).</li>
        </ul>
      </> },
      { id: 'children', h: 'Children', body: <p>Some learners are children. They join a class only through a teacher or school. We don’t show them adverts, sell anything about them or build profiles of them for our own use. Teachers and schools decide whether a parent or carer needs to agree first.</p> },
      { id: 'changes', h: 'Changes to this notice', body: <p>When we change this notice, we update the date at the top. If a change matters to how your information is used, we’ll tell you in ELT Suite or by email first.</p> },
    ],
  },
  {
    path: '/privacy/learners', nav: 'For learners', kicker: 'Privacy for learners', title: 'Your work and your privacy',
    lede: 'This page is for learners. It says what ELT Suite keeps about you, in simple words.',
    short: [
      'Your teacher makes your class. Your teacher can see your work.',
      'We keep your name, your answers and the things you make in class.',
      'We don’t sell anything about you. There are no adverts.',
      'Questions? Ask your teacher.',
    ],
    sections: [
      { id: 'keep', h: 'What we keep', body: <ul><li>Your name, as your teacher typed it.</li><li>Your picture, if you choose one.</li><li>Your PIN or password, kept safe. Your teacher can’t see one you chose. If you forget it, your teacher can give you a new PIN.</li><li>What your teacher turns on to help you, such as larger text or more time. Only you and your teachers can see it. We don’t keep a reason.</li><li>Your answers, recordings, posts, messages, voice notes and files you send in your class.</li><li>What you write, draw or add in the class notebook, with your name.</li><li>Your answers to a survey. The survey tells you first if your teacher sees your name. If it is anonymous, we don’t keep your name with your answers. Your teacher sees the answers when the survey closes, and reads what you write word for word.</li><li>What you write, highlight or draw on a PDF from your teacher, and your teacher’s marks on it.</li><li>Extra time in a test, if your teacher gives you some. Your classmates can’t see it.</li><li>How many times you’ve played a recording, if you can only play it a set number of times.</li><li>The moments you mark with “I didn’t catch that” in a recording. Only you and your teachers can see them. They are not a score. Press “Got it” to clear one. If your teacher deletes the lesson, they are deleted too, 30 days later.</li><li>Which sentences of a recording your class plays again. We only count how many learners did. We don’t keep your name with the number, and your teacher can’t see who it was. We never count in an exam.</li><li>What your teacher writes about your work, and when you were in class.</li><li>Your email address, if you add it.</li><li>If you join a lesson with a lesson code, the name you type and your answers. We delete them 30 days after the lesson.</li><li>If you play a minigame from a link, the nickname you type, your score, your time and the words you missed. Don’t use your full name. We delete them after 30 days. They are not marks.</li><li>In an online lesson, your teacher can see if your microphone and connection work. This information is deleted when you leave the lesson.</li><li>When you come to ELT Suite, and if you use a phone or a computer. We delete each visit after 90 days. We keep the last date and the number of visits for longer.</li></ul> },
      { id: 'need', h: 'What you need to give', body: <p>You need a name and a way to sign in, such as a PIN. Without them, you can’t join the class. Your picture and your email address are your choice. We keep your information on computers in the United States and Singapore.</p> },
      { id: 'say', h: 'When you practise pronunciation', body: <p>You can record a sentence and try again as often as you like. Your tries stay on your device until you send one or delete them, or for 30 days. Only the ones you send go to your teacher. You and your class’s teachers can play it. If your teacher asks for help with feedback, a speech service can listen to it too, without your name. Your teacher checks the feedback before you see it. When your teacher deletes the lesson, nobody can play your recording. We delete it 30 days later.</p> },
      { id: 'voice', h: 'When you send a voice note', body: <p>You can send your voice in a message. The people in the chat can play it. If your teacher uses AI, a computer service listens to it and writes the words. We don’t send your name with the sound. If the service isn’t sure of a word, another one looks at the words, the last messages in the chat and first names. It can suggest a different word, but it never changes yours. The words can be wrong. You can delete your voice note, and then the sound and the words are deleted too. If a teacher is in the chat, we keep a hidden copy of the sound for 30 days. If someone sent it to another chat, that copy stays. Your teacher can save your voice note. If you don’t want your teacher to keep it, ask your teacher to delete it. Your school can turn voice notes off.</p> },
      { id: 'deleted', h: 'When you delete a message', body: <p>You can delete or change a message you sent. If a teacher is in the chat, we keep a hidden copy of the old message for 30 days. This is to keep people safe. Your teacher, your classmates and your school can’t see the copy. If someone reports the message or reports you, the people who read the report can see it. After 30 days we delete the copy.</p> },
      { id: 'recording', h: 'When a lesson is recorded', body: <p>Some teachers can record an online lesson. If your teacher does this, you see “This lesson is being recorded” in the call. The recording can have your voice and your camera in it. You can turn off your camera and microphone. Your teacher can watch it, and can share it with your class. We delete it after {RECORDING_DAYS} days.</p> },
      { id: 'see', h: 'Who can see it', body: <ul><li>Your teacher can see your work in the class.</li><li>If your teacher is away, another teacher can teach your class for a few days. They can see your work on those days only.</li><li>Your classmates can see things you share with the class, such as board posts.</li><li>Everyone in your class and your teachers can see and change what you write in the class notebook. The words you choose to practise are only on your own Home.</li><li>Everyone in your class and your teachers can read what you write in the class chat.</li><li>If a teacher stops teaching your class, they can’t read your chat with them any more. You can.</li><li>When you do a task together in a live lesson, the others can see your answers, what you point at and the words you select.</li><li>If you play a minigame from a link, the teacher who shared it can see your nickname and score. Other players can’t.</li><li>If your teacher turns on a leaderboard for a game, your class can see your first name and your score.</li><li>Your teacher may let a visitor into the video of an online lesson. The visitor can see and hear you in the video and see your first name. They can’t see your answers or your work.</li><li>Everyone in your class can see the class notebook. They can see what you add to it.</li><li>If you delete something from the notebook, your teacher can still see it for 30 days.</li><li>Your school can see your class.</li><li>A few people at ELT Suite can look if there is a problem to fix. They can also see when you came.</li><li>Other people can’t see your work, unless you or your teacher share it.</li></ul> },
      { id: 'ai', h: 'Computers that help', body: <p>Some activities use a computer helper (AI). Your teacher chooses if your class uses AI. We tell you the first time. You can turn AI off for yourself in Settings. For example, AI can listen to your speaking or read your writing, and suggest tips. Your teacher checks the tips before you see them. Your teacher can also use AI to make new practice from questions many learners got wrong, or to translate and sort the answers to a survey. The AI doesn’t get your name. It gets only what it needs for that activity. When you press Listen, an AI voice says the words. The AI voice doesn’t get your name. AI can be wrong. Ask your teacher if you’re not sure.</p> },
      { id: 'report', h: 'When you report or block someone', body: <p>You can report a message or a person. Your teacher and your school read your report and a copy of the message. You can also report a message that someone deleted, for 30 days. If you have no school here, the ELT Suite team reads it too. If it is about your teacher, your teacher doesn’t see it. The person isn’t told that it was you. We delete the report 90 days after it is closed. Your school or the ELT Suite team can keep it longer if they need it. You can also block a person. They aren’t told.</p> },
      { id: 'games', h: 'When you speak in a game', body: <p>In some games you can ask a question with your voice. Your web browser changes your voice into words. Some browsers send the sound to the company that makes the browser. We tell you before the first time. ELT Suite doesn’t get the sound or keep it. You can always tap or type.</p> },
      { id: 'help', h: 'If you have a question', body: <p>Talk to your teacher. They can change your name. They can delete what you wrote in Discussion and the class notebook. They can ask us to delete the rest. You can ask to see what we keep about you. If something is wrong, you can ask to change it. A parent or carer can ask your school too.</p> },
    ],
  },
  {
    path: '/terms', nav: 'Terms of use', kicker: 'Terms', title: 'Terms of use',
    lede: 'These terms are the agreement between you and ELT Suite when you use the service.',
    short: [
      'Use ELT Suite for teaching, learning and professional development.',
      'What you make is yours. You give us permission to store and show it so the service works.',
      'You’re responsible for what you add and for the learners you invite.',
      'ELT Suite is open by invitation while we build it, and some tools are still changing.',
    ],
    review: true,
    sections: [
      { id: 'who', h: 'The two sides of this agreement', body: <><p>These terms are between you and ELT Suite. If you use ELT Suite for a school or organisation, you confirm that you’re allowed to agree to them for it.</p><RunBy /></> },
      { id: 'account', h: 'Your account', body: <ul><li>A teacher account needs an invitation for now. Keep your sign-in details to yourself.</li><li>If you join through an organisation, its admins can manage your place in it, and its rules apply too.</li><li>Tell us straight away if you think someone else is using your account.</li></ul> },
      { id: 'content', h: 'Your content', body: <>
        <p>Lessons, documents, recordings and anything else you make stay yours. You give us a licence to store, copy and display them only so that you and the people you share them with can use ELT Suite.</p>
        <p>Only add material you have the right to use. Pictures from Wikimedia Commons and from stock libraries keep their licence and credit. They’re for your lessons: don’t sell them or pass them on by themselves. Material in the Resource Hub can be used with your classes as each item says.</p>
      </> },
      { id: 'learners', h: 'Learners in your classes', body: <p>When you invite learners, you confirm that you’re allowed to, and that you or your school have told them (and their parents or carers, where needed) how ELT Suite is used. You decide what goes into a class and you can remove it. We look after learners’ information for you under our <Link to="/data-processing">data processing terms</Link>, which are part of this agreement.</p> },
      { id: 'ai', h: 'AI tools', body: <p>AI tools can make mistakes. Check what they make before you use it with learners. You’re responsible for how you use the result. Don’t use AI tools to make anything that breaks our <Link to="/acceptable-use">acceptable use rules</Link>.</p> },
      { id: 'plans', h: 'Plans, limits and payment', body: <p>Your plan or your organisation sets limits on space, classes, learners, calls and AI use. {!inApp() && <>Our plans are on <Link to="/pricing">Pricing</Link>. </>}AI use can have a limit for each day or each week. When there’s a weekly limit, Settings shows how much of it you’ve used. Paid plans aren’t open yet. When they open, the price, what’s included and how to cancel will be shown before you pay.</p> },
      { id: 'availability', h: 'Changes and availability', body: <p>We’re still building ELT Suite. We may change, add or retire tools. We’ll give notice before removing something you rely on, and a way to download your work. We work hard to keep ELT Suite running, but we can’t promise it will never be unavailable.</p> },
      { id: 'ending', h: 'Ending your use', body: <p>You can stop using ELT Suite and delete your account at any time in Settings. We may suspend an account that breaks these terms or puts others at risk. Where we can, we’ll tell you why first and give you time to download your work.</p> },
      { id: 'liability', h: 'Responsibility', body: <p>Nothing in these terms limits responsibility that can’t be limited by law. Otherwise, we’re not responsible for losses we couldn’t reasonably foresee, or for how material made with ELT Suite is used.</p> },
      { id: 'changes', h: 'Changes to these terms', body: <p>We may change these terms. If a change matters to you, we’ll tell you in ELT Suite or by email before it starts. If you don’t agree, you can stop using ELT Suite and delete your account.</p> },
      { id: 'law', h: 'The law that applies', body: <p>These terms are governed by the law of England and Wales. If you live elsewhere in the UK or in the EU, you keep the protections of your local law.</p> },
    ],
  },
  {
    path: '/acceptable-use', nav: 'Acceptable use', kicker: 'Acceptable use', title: 'Keeping ELT Suite a good place to teach',
    lede: 'These rules apply to everyone who uses ELT Suite: teachers, learners, admins and visitors to shared files.',
    short: ['Be kind and respectful.', 'Keep learners safe.', 'Share only what you have the right to share.', 'Don’t try to break or misuse the service.'],
    sections: [
      { id: 'dont', h: 'Please don’t', body: <ul>
        <li>Bully, harass or threaten anyone, or post hateful material.</li>
        <li>Share sexual material, or anything that puts a child at risk.</li>
        <li>Share other people’s personal information without a good reason and their permission.</li>
        <li>Upload material you don’t have the right to use.</li>
        <li>Use AI tools to make material that is misleading, harmful or pretends to be a real person.</li>
        <li>Try to get into accounts, classes or files you haven’t been given, or test our security without asking.</li>
        <li>Send spam, or use ELT Suite to sell things to learners.</li>
        <li>Overload the service or get round its limits.</li>
      </ul> },
      { id: 'classes', h: 'In classes', body: <p>Teachers can remove posts on their class boards. Messages between people are private. The person who sent a message can delete it. In a chat with a teacher and a learner in it, we keep a hidden copy of a deleted or changed message for 30 days, and the copy is only read if someone reports it. A teacher and a learner can each delete their chat from their own list, but not for the other. When a class is archived or deleted, its teachers can delete its class chat and groups for good. When someone reports a message, the people who read the report can take it down. We can stop messages with hateful or very rude words that are on our list. This is for chats with a learner in them, and for learners’ posts in class discussions and on boards. A message we stop isn’t sent, and nobody else is told. In the written words of a voice note, a word on our list shows as dots. No list has every word, so please report what worries you. In Class settings, a teacher chooses who their learners can write to and call, what learners can send, and when they can write. Their organisation can set limits. Each class can have a class chat. Everyone in the class and its teachers can read the messages in the class chat. If something worries you about a learner’s safety, read <Link to="/safeguarding">Safeguarding</Link>.</p> },
      { id: 'report', h: 'Tell us about a problem', body: <><p>You can report a message, a person, a call, or a post on a class board or in a class discussion. Open the menu beside it and choose “Report”. If the report is about a learner, the class’s teachers read it, and so do your organisation’s admins. A teacher never reads a report about themselves. We read it if there’s no organisation, if it’s about an admin or someone from outside, or if nobody answers in 24 hours. The person you report isn’t told who sent the report.</p><p>The people who read a report can take the message down, or stop someone writing for 1, 7 or 30 days. Before they close it, they write down what they did. You hear the result, but not the note.</p><p>You can also block someone, so you can’t write to each other or call each other. They aren’t told. You can unblock them in Settings.</p><p>If something on ELT Suite doesn’t work, teachers can choose “Report a problem” in the account menu.</p><p>For anything else, email <Mail subject="Report a problem" /> with a link to what you saw. We’ll look at every report and may remove material or suspend an account.</p></> },
    ],
  },
  {
    path: '/safeguarding', nav: 'Safeguarding', kicker: 'Safeguarding', title: 'Helping to keep learners safe',
    lede: 'Learners should feel safe when they learn. This page says what we do, what teachers and schools do, and how to tell us about a worry.',
    short: ['If someone is in danger now, call 999 or your local emergency number.', 'Tell us about any worry. We look at safety reports before anything else.', 'Teachers and schools decide who joins a class and who can write to whom.', 'Young learners and adults use ELT Suite. We build it with children in mind.'],
    review: true,
    sections: [
      { id: 'now', h: 'If someone is in danger now', body: <><p>Call 999 in the UK or Hong Kong, or the emergency number where you are. Don’t wait for us.</p><ul><li>Children and young people in the UK can call <b>Childline</b> free on 0800 1111, at any time, or visit childline.org.uk.</li><li>Adults worried about a child in the UK can call the <b>NSPCC Helpline</b> on 0808 800 5000.</li><li>In another country, contact your local child protection service or the police.</li></ul></> },
      { id: 'report', h: 'Tell us about a worry', body: <><p>In ELT Suite, you can report a message, a post, a call or a person from the menu beside it. A report about a learner goes to the class’s teachers and your organisation’s admins, or to us when there’s no organisation. <Link to="/acceptable-use#report">How reports work</Link> says more.</p><p>You can also email <Mail subject="Safeguarding" />. Say what you saw, where it is and when it happened. You don’t need to be sure. Please don’t send pictures or videos that show harm to a child: tell us where they are.</p><p>When you tell us, we will:</p><ul><li>look at it before our other work</li><li>remove or lock what could cause harm, and stop an account if we need to</li><li>keep a record of what we find</li><li>tell the school, the police or child protection services when a child may be at risk.</li></ul><p>We keep what you tell us as private as we can. We can’t promise to keep it secret if someone may be in danger.</p></> },
      { id: 'we', h: 'What we do', body: <ul>
        <li>Learners join through their teacher or school, with a class or lesson code. There is no public list of learners.</li>
        <li>A learner’s class page, answers and profile picture aren’t open to the public.</li>
        <li>In a lesson, video is only for online lessons. A teacher can also call a learner or a colleague. Each class has a setting for who its learners can call: nobody, only their teachers, or anyone they can message. In a class of under 13s, learners can never call each other. Their teacher chooses between teachers and nobody, and the organisation can’t allow more. Everyone can turn off their camera and microphone.</li>
        <li>When a lesson is recorded, everyone in the call sees that it is. Group rooms are never recorded.</li>
        <li>When a teacher listens to a group, the group sees that they’re there.</li>
        <li>Anyone can report or block someone who writes to them. A learner can’t block their own teacher, but can report them.</li>
        <li>GIF search in messages shows only GIFs rated for everyone.</li>
        <li>We don’t show adverts to learners.</li>
      </ul> },
      { id: 'teachers', h: 'What teachers and schools do', body: <ul>
        <li>Know who is in your class, and remove people who shouldn’t be there.</li>
        <li>Choose who learners can write to, in Class settings: nobody, only their teachers, groups you set up, or each other. For children, we suggest “Only with their teachers”. Classes for under 13s start that way.</li>
        <li>Teach and write to learners in ELT Suite, not in private accounts.</li>
        <li>Record a lesson only when you have a good reason and any permission you need.</li>
        <li>Follow your school’s safeguarding policy, and tell its safeguarding lead about any worry. If you teach on your own, have a policy of your own.</li>
      </ul> },
      { id: 'limits', h: 'What you should know', body: <><p>We want to be open about what we don’t do.</p><ul><li>We don’t carry out background checks on teachers. Schools, parents and carers should make their own checks, such as a DBS check in England and Wales.</li><li>Messages between learners are private. Teachers can’t read them, and we don’t watch them. We can stop messages with words on our list. A computer does this, not a person. When someone reports a message, the people who read the report see a copy of it and the two messages before it. The class’s teachers read reports about their learners. If a report is about someone else, they’re told only that there is one. They aren’t told about a report about themselves.</li><li>We don’t check everything people upload. We act when someone tells us.</li></ul></> },
      { id: 'learners', h: 'If you’re a learner', body: <p>If a message, a picture or a person makes you feel worried or unsafe, stop and tell an adult you trust. This can be your teacher, a parent or a carer. It isn’t your fault. You can report the message or the person too: open the menu beside it and choose “Report”. You can block the person, and they aren’t told. You can also email us.</p> },
    ],
  },
  {
    path: '/cookies', nav: 'Cookie policy', kicker: 'Cookie policy', title: 'What your browser remembers',
    lede: 'This is our cookie policy. ELT Suite keeps a few things in your browser so it works and remembers your choices. We don’t use advertising or tracking cookies.',
    short: ['Only what ELT Suite needs to work and to remember your choices.', 'No adverts and no tracking cookies.', 'Clearing site data signs you out. Check your work is saved first.'],
    sections: [
      { id: 'what', h: 'What we keep in your browser', body: <><table className="tr-table"><thead><tr><th>What</th><th>Why</th><th>How long</th></tr></thead><tbody>
        <tr><td>Sign-in (Firebase)</td><td>Keeps you signed in, and remembers your email while you open a sign-in link</td><td>Until you sign out</td></tr>
        <tr><td>Lesson code sign-in</td><td>When you join a live lesson with its code: your name, the lesson and its code, so you can follow your teacher. It stays in that one tab.</td><td>Until you leave the lesson or close the tab</td></tr>
        <tr><td>A class you’re a learner in</td><td>For teachers in another teacher’s class: a second sign-in, in that one tab, while the class is open. Your own sign-in stays as it is.</td><td>Until you go back to your classes or close the tab</td></tr>
        <tr><td>Your place in a lesson</td><td>For learners: the task you’re in, so you’re still there if the page reloads</td><td>In a live lesson, until it ends or for six hours. On your own, until you close the tab</td></tr>
        <tr><td>Survey answers you haven’t sent</td><td>What you’ve written in a survey, and your name if the survey asks for it, so you can leave and go on later. Kept on this device only. They aren’t sent to anyone until you press Send. “Start again” deletes them. On a shared device, the next person to open the same survey link can see them, so send them or choose “Start again” before you go.</td><td>Until you send them, choose “Start again” or sign out, or the survey closes. If you opened the survey from a link, for up to 7 days. If you’re signed in, for up to 30 days</td></tr>
        <tr><td>Your place in a PDF</td><td>On a phone: the part of the page you were on and how large the page was, so the PDF opens there again. Kept on this device only.</td><td>The latest 30 PDFs, or until you clear site data</td></tr>
        <tr><td>A minigame from a link</td><td>Your nickname, so your score has a name. It’s only on that page. We don’t keep it in your browser.</td><td>Until you close the page</td></tr>
        <tr><td>Your place in a recording</td><td>Where you were in a recording of a minute or longer, so it goes on from there. Not in an exam, or when you can play it a set number of times. Kept on this device only, apart for each person who signs in.</td><td>The latest 50 recordings, until you play one to its end or clear site data</td></tr>
        <tr><td>Your choices</td><td>Appearance, paper size, sound volume, toolbar layout, the size of windows you pop out, whether a recording counts you in, whether the Play button is large while you teach, whether learners can mark what they didn’t catch in the recordings you add, that you’ve read who sees what you mark, which sentences of a recording you were already counted for playing again, whether your phone vibrates, that you’ve read the note about dictation, your keyboard shortcuts and which notes about them you’ve seen, the sounds you added last, the emoji you used last and their skin tone, and similar settings</td><td>Until you change them or clear site data</td></tr>
        <tr><td>Your start pages</td><td>Whether the row of templates in Lessons, Collab and PDF is open or folded, and whether your files show as a list or as cards. Also kept with your account, so they follow you.</td><td>Until you change them or clear site data</td></tr>
        <tr><td>What you add most</td><td>The things you starred in the Add window and the last six you added, so they come first. Also kept with your account, so they follow you.</td><td>Until you change them or clear site data</td></tr>
        <tr><td>Drafts and recovery</td><td>Keeps unsaved work safe if your connection drops</td><td>Until the work is saved</td></tr>
        <tr><td>Recording drafts</td><td>What you’ve just changed in a recording, with its tracks, script and title, so you can carry on if the tab closes. A recording goes to My Files by itself when you stop recording and after each change. Also a voice you recorded with colleagues, for a video or as a voice note, until it has been sent. Also a learner’s recordings in a pronunciation task, until they send one or delete them, apart for each person who signs in. And a listening or song you’re making with AI: what you asked for, its words and the sounds already made. Kept in this browser on this computer only.</td><td>Until it’s in My Files or you start again, or for 30 days</td></tr>
        <tr><td>A lesson in a video call</td><td>Your place in it, so that opening the page again keeps your answers</td><td>Until you close the tab, or the lesson ends</td></tr>
        <tr><td>A lesson you downloaded</td><td>When you open the file: that you’ve closed its note about whose work it is, the last timer you set and how wide its task list is. If it has flashcards or a dictation, how far you got. Kept in the browser that opens it. The file sends nothing to us or anyone else.</td><td>Until you clear your browser’s data</td></tr>
        <tr><td>A game you downloaded</td><td>When you open the file: how far you got in the game, your answers in it and your best score. Kept in the browser that opens it. The file sends nothing to us or anyone else.</td><td>Until you clear your browser’s data</td></tr>
        <tr><td>Minigames on a phone</td><td>Which games have shown you how to play, and your best score in each game. The score is only for you: it isn’t a mark, and your teacher doesn’t get it. Kept on this device only.</td><td>Your latest 200 best scores, or until you clear site data</td></tr>
        <tr><td>Music in minigames</td><td>That you turned the music off. Kept on this device only.</td><td>Until you turn it on again or clear site data</td></tr>
        <tr><td>Search</td><td>Words from your messages, lessons, documents, PDFs and class notebooks, for quicker search. Kept on this device only.</td><td>Updated as you work</td></tr>
        <tr><td>Predictive typing</td><td>For teachers: sentences you’ve written in your tasks and Collab documents, and from your own recent lessons, so we can suggest the rest as you type. Also which suggestions you used or turned down, and whether it and AI suggestions are on, which is kept with your account too. We leave out names we recognise, numbers, email addresses and links. If AI suggestions are on, the names of your learners and colleagues are kept too, so we can leave them out. All of this is kept on this device only, apart for each person who signs in.</td><td>The latest 1,500 sentences or so, until you clear them in Settings or clear site data</td></tr>
        <tr><td>Classes you haven’t told</td><td>When you change a class’s sessions in Calendar: the times and places your learners know, so we can write the message for “Tell the class”. Kept on this device only, apart for each person who signs in.</td><td>One day after your last change</td></tr>
        <tr><td>What waits to be checked</td><td>Whether something waited for you when you last opened AI Language Feedback, so the page doesn’t move as it opens. Kept on this device only, apart for each person who signs in.</td><td>Until nothing waits for you there, or you clear site data</td></tr>
        <tr><td>Your saved comments</td><td>Short comments you’ve written, so we can offer the ones you write again. Kept on this device only, apart for each person who signs in.</td><td>Until you clear your browser’s data</td></tr>
        <tr><td>Words we leave alone</td><td>Words you put back after we fixed a typo, words you told the spelling check to ignore and ones you added in Settings, so we never change them again. Kept on this device only, apart for each person who signs in.</td><td>The latest 500, until you remove them in Settings or clear site data</td></tr>
        <tr><td>Schwa’s tips</td><td>How many times you’ve done a few things, such as moving files one by one, so a tip comes when it’s useful. When the last tip came. Kept on this device only.</td><td>Until you clear site data</td></tr>
        <tr><td>Your next lesson on Home</td><td>Pictures of the lesson’s first two printed pages, to open Home faster. Kept on this device only.</td><td>Until another lesson is next, or you clear site data</td></tr>
        <tr><td>Your lessons’ first pages</td><td>A small picture of the first page of lessons you’ve seen in My Files and Lessons, so their cards show at once. Kept on this device only, apart for each person who signs in.</td><td>The latest 300, or until you clear site data</td></tr>
        <tr><td>Flashcard progress</td><td>Which cards you know and which you’re still learning, your last few answers to each card, your best time in Match and your last Test score, so you can carry on where you stopped. When a teacher runs a flashcards race, the answers stay in that browser tab until it’s closed. On a shared device, each person’s progress is kept apart, and practice in pairs or groups stays on that device. In a class, your own progress is also kept with the class so the teacher can see it.</td><td>Until you start the set again or clear site data</td></tr>
        <tr><td>Notifications</td><td>A small background script that shows message and call notifications, if you allow them</td><td>Until you turn them off</td></tr>
      </tbody></table><p>The record of your visits is kept with your account, not in your browser. Our <Link to="/privacy">Privacy notice</Link> says what’s in it.</p></> },
      { id: 'third', h: 'Other services', body: <p>Typefaces load from Google Fonts, which receives your IP address to send them. GIF search in Messages uses GIPHY, and video calls use Daily. Where we turn on our own call tool, calls between two people, the calls of some small classes and Record together can go through Cloudflare. Cloudflare then sees the internet addresses of the devices in the call. With a learner in the call, neither person’s device sees the other’s address. In a call between teachers, and in Record together, the devices can connect to each other directly, so each can see the other’s address. While a teacher looks at stock pictures and videos, the small pictures and previews load from the stock library, so it sees that computer’s IP address. What they choose is copied to ELT Suite, so learners’ devices never contact the library. A YouTube video in a lesson comes from YouTube, which can store its own things in your browser when the video loads. Making a Teams meeting link opens Microsoft’s sign-in. These services only see what they need to do their job. We don’t use any of them for advertising.</p> },
      { id: 'control', h: 'Your control', body: <p>Because everything here is needed for ELT Suite to work or was set by your own choice, we don’t ask for cookie consent. You can clear this site’s data in your browser settings at any time. You’ll be signed out, and work that hasn’t been saved yet could be lost.</p> },
    ],
  },
  {
    path: '/accessibility', nav: 'Accessibility', kicker: 'Accessibility', title: 'Accessibility statement',
    lede: 'We want every teacher and learner to be able to use ELT Suite, whatever device, settings or assistive technology they use.',
    short: ['We aim to meet WCAG 2.2 at level AA.', 'We test main screens with automated checks and by keyboard.', 'Some editors still need a computer and a mouse or trackpad.', 'Tell us about any barrier and we’ll work on it.'],
    sections: [
      { id: 'can', h: 'What you can do', body: <ul>
        <li>Use ELT Suite with a keyboard or a screen reader, and with your browser’s zoom on a computer or a tablet.</li>
        <li>Zoom pictures, PDFs and documents with two fingers on a phone.</li>
        <li>Choose light or dark appearance, or follow your device.</li>
        <li>Use a clearer typeface (Atkinson Hyperlegible) for printed worksheets.</li>
        <li>Turn on captions for videos and recordings that have a script.</li>
        <li>Stop moving pictures: we follow your device’s reduced motion setting.</li>
      </ul> },
      { id: 'test', h: 'How we test', body: <p>Every change runs through journeys that use the main screens as teachers and learners do. They check accessibility with axe in light and dark appearance. We also check new screens by keyboard.</p> },
      { id: 'known', h: 'What we know isn’t fully accessible yet', body: <ul>
        <li>Media Editor, Record together and the task editor need a computer. They work best with a mouse or trackpad.</li>
        <li>On a phone, the app’s own screens can’t be zoomed with two fingers. You can make the text of a lesson larger under Text size and reading, but menus and lists don’t get larger yet.</li>
        <li>Drawing and placing things freely on PDFs and maps needs a pointer.</li>
        <li>Drawing in a class notebook needs a pointer. A screen reader says what kind of drawing it is and its colour, but not what it shows. Notes, pictures, files and drawings can be moved and deleted by keyboard.</li>
        <li>Some older uploaded PDFs and pictures don’t have text descriptions. Scanned PDFs are read with OCR when someone who can change them opens them on a computer, which adds a text layer. It works best in English and can get words wrong.</li>
      </ul> },
      { id: 'feedback', h: 'Tell us about a barrier', body: <p>Email <Mail subject="Accessibility" /> with the page or activity, what you were trying to do and, if you’re happy to share it, your device, browser and assistive technology. We’ll reply as soon as we can. If you’re not happy with our reply, you can contact the Equality Advisory and Support Service (EASS).</p> },
    ],
  },
  {
    path: '/security', nav: 'Security', kicker: 'Security', title: 'How we keep ELT Suite secure',
    lede: 'A short account of how we protect your work and learners’ information.',
    short: ['Everything travels encrypted, and it’s encrypted where it’s stored.', 'Access rules on our database decide who can read and change each thing.', 'Secrets and keys stay on our servers, never in your browser.', 'Found a problem? Tell us and we’ll fix it.'],
    sections: [
      { id: 'how', h: 'How we protect information', body: <ul>
        <li>ELT Suite runs on Google Cloud (Firebase). Data is encrypted in transit (HTTPS) and at rest.</li>
        <li>Database access rules check every read and write: who you are, which class or organisation you belong to and what you’ve been given.</li>
        <li>Teacher accounts need an invitation. Super admins need a verified email address.</li>
        <li>Shared document links are made and checked on our servers, and turning a link off removes everyone who joined with it.</li>
        <li>Keys for the services we use are kept in Google Secret Manager.</li>
        <li>Scanned PDFs are read (OCR) in your browser, usually by themselves when you open one you can change. The pages aren’t sent anywhere to be read. The words found are saved with the file, for the people it is shared with.</li>
      </ul> },
      { id: 'team', h: 'Our team', body: <p>Only the people who need it for support or to keep the service running can see account information. We keep that group as small as possible.</p> },
      { id: 'incidents', h: 'If something goes wrong', body: <p>If a security problem affects your information, we’ll tell you and, where the law asks, the Information Commissioner’s Office, without undue delay.</p> },
      { id: 'report', h: 'Report a vulnerability', body: <p>Email <Mail subject="Security report" /> with what you found and how to see it. Please give us time to fix it before you tell anyone else, and don’t access or change other people’s information while you look. We’ll thank you, keep you updated and won’t take action against good-faith research.</p> },
    ],
  },
  {
    path: '/services-we-use', nav: 'Services we use', kicker: 'Services we use', title: 'The services that help run ELT Suite',
    lede: 'These companies help us provide the parts of ELT Suite listed here.',
    short: ['Each service gets only what it needs to do its job.', 'YouTube, Microsoft and GIPHY also follow their own privacy notices when you use them.', 'We’ll update this list before we add a new one.'],
    sections: [
      { id: 'list', h: 'The list', body: <table className="tr-table"><thead><tr><th>Service</th><th>What it does for ELT Suite</th><th>Where</th></tr></thead><tbody>
        <tr><td>Google Cloud (Firebase)</td><td>Hosting, sign-in, the database, files, server tasks and notifications</td><td>United States. Live lessons and shared writing: Singapore</td></tr>
        <tr><td>OpenAI</td><td>AI text, pictures, speech and transcription. For teachers who turn on AI suggestions, it gets the words just before the cursor as they type. It gets some of a task’s words to choose its Interaction. It gets some of the words of the tasks around an empty task to suggest what the task could be. It gets the words of a survey a teacher translates, and what people write in surveys, without names, to translate it. It writes down what a learner says in an AI conversation</td><td>United States</td></tr>
        <tr><td>ElevenLabs</td><td>Writing down recordings, dictation in Collab and voice notes. AI voices and songs, where we choose ElevenLabs for the job. An ElevenLabs voice can say words when you press Listen</td><td>United States</td></tr>
        <tr><td>Anthropic and Google Cloud’s AI models</td><td>AI text, where we choose them for the job. Google Cloud’s AI voice also says words, sentences and what you choose to have read aloud</td><td>United States</td></tr>
        <tr><td>Google (Gemini API)</td><td>Songs made with AI</td><td>United States</td></tr>
        <tr><td>Runway</td><td>Short video clips made with AI</td><td>United States</td></tr>
        <tr><td>Daily</td><td>Video calls and class rooms, and recordings of online lessons where they’re turned on</td><td>United States</td></tr>
        <tr><td>Cloudflare, where we turn it on</td><td>Passing on the sound and pictures of calls between two people, of some small classes and of Record together. In calls between two people and in Record together they’re encrypted between the devices, so Cloudflare can’t hear or see them. In a class call they’re encrypted on the way to Cloudflare and on the way from it to each person. We don’t record these calls or ask Cloudflare to keep anything from them</td><td>Its nearest data centre to each person</td></tr>
        <tr><td>Our email provider</td><td>Invitation and sign-in emails, ELT Suite news and tips for teachers who said yes to them, and emails a teacher sends with a lesson or a file: the addresses, the message and any copy attached</td><td>Varies</td></tr>
        <tr><td>GIPHY</td><td>GIF search in Messages (G-rated only)</td><td>United States</td></tr>
        <tr><td>Google Fonts</td><td>Typefaces</td><td>United States</td></tr>
        <tr><td>YouTube</td><td>Videos a teacher adds from YouTube</td><td>United States</td></tr>
        <tr><td>Microsoft</td><td>Making a Teams meeting link, if you ask for one. Listening to a learner’s pronunciation recording, where suggested feedback is turned on and a teacher asks for it</td><td>Varies</td></tr>
        <tr><td>GitHub</td><td>Runs scheduled jobs for us, such as message emails and counting space</td><td>United States</td></tr>
        <tr><td>Wikipedia and Wikimedia Commons</td><td>Searching free pictures and checking facts (search words only)</td><td>United States</td></tr>
        <tr><td>Pixabay, and Pexels if we turn it on</td><td>Searching stock pictures and videos (search words only, sent from our servers). The small pictures and previews in the results load from the library, so it sees the teacher’s IP address then</td><td>Varies</td></tr>
        <tr><td>Tatoeba and Sketch Engine</td><td>Example sentences and word data in Linguistics (your search words only)</td><td>EU and UK</td></tr>
      </tbody></table> },
      { id: 'data', h: 'Open data we use', body: <p>The dates of public holidays in Calendar come from <a href="https://github.com/commenthol/date-holidays">date-holidays</a> by commenthol and its contributors, which relies on Wikipedia. Its data is shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>. We left some days out, joined others and translated some names. <a href="/holidays/LICENSE.txt">Our version</a> has the same licence. We keep the dates in files of our own, so no service learns your country from us.</p> },
      { id: 'changes', h: 'Changes', body: <p>Organisations that use ELT Suite can ask to be told before we add or change a service. Email <Mail subject="Services we use" />.</p> },
    ],
  },
  {
    path: '/data-processing', nav: 'For schools', kicker: 'For schools and organisations', title: 'How we handle your school’s data',
    lede: 'For schools, training centres and teaching teams that use ELT Suite with their learners.',
    short: ['Your organisation is the controller of learners’ information. We’re your processor.', 'We act only on your instructions and keep the information confidential.', 'We delete it when you ask or when you leave, after you’ve had time to download it.', 'The data processing terms below apply to every teacher and organisation. You don’t need to sign anything.'],
    review: true,
    sections: [
      { id: 'roles', h: 'Who decides', body: <p>When an organisation uses ELT Suite, it decides which learners join and what happens in its classes. That makes it the controller of learners’ information, and ELT Suite its processor. For an independent teacher, the teacher is the controller of their learners’ information.</p> },
      { id: 'promise', h: 'What we promise', body: <ul>
        <li>We use learners’ information only to provide ELT Suite to you.</li>
        <li>Our team keeps it confidential.</li>
        <li>We protect it as described on <Link to="/security">Security</Link>.</li>
        <li>We use only the services on <Link to="/services-we-use">Services we use</Link>, under contracts that protect it in the same way.</li>
        <li>We help you answer requests from learners and families, and tell you without undue delay about a security problem that affects your data.</li>
        <li>When you leave, we delete your organisation’s data, after giving you time to download it.</li>
      </ul> },
      { id: 'controls', h: 'Controls for admins', body: <><p>In Organisation admin you can choose which apps teachers use, how learners’ names and emails are handled, who can share outside the organisation, whether teachers can search stock pictures and videos, whether teachers can record online lessons (off until we turn it on for ELT Suite and you turn it on for your teachers). We set your organisation’s limits for space, teachers, classes, learners and calls with you, and you can see there how much of each is used.</p>
        <p>Searches for stock pictures and videos go through our servers with Pixabay’s safe search always on. No filter is perfect, so teachers check what they add before learners see it.</p></> },
      { id: 'dpa', h: 'Data processing terms', body: <>
        <p>These terms are part of our <Link to="/terms">Terms of use</Link>. They apply whenever we handle learners’ information for a teacher or an organisation (“you”). You’re the controller and ELT Suite is your processor, as UK data protection law uses those words.</p>
        <h3>What we handle</h3>
        <table className="tr-table"><tbody>
          <tr><th scope="row">Why</th><td>To provide ELT Suite: classes, lessons, self-practice, messages, calls and reports</td></tr>
          <tr><th scope="row">Whose information</th><td>Learners in your classes, who may be children, and parents or carers if you add their details</td></tr>
          <tr><th scope="row">What kind</th><td>Names, pictures, sign-in details, when they came and on what kind of device, answers, recordings, messages, attendance, notes, marks and reports. Please don’t add health information or other sensitive details unless you need to.</td></tr>
          <tr><th scope="row">How long</th><td>For as long as you use ELT Suite, and as set out in “How long we keep it” in our <Link to="/privacy">Privacy notice</Link></td></tr>
        </tbody></table>
        <h3>What we agree to do</h3>
        <ol>
          <li><b>Your instructions.</b> We use the information only on your instructions, including when we send it to another country. These terms, your settings and what you do in ELT Suite are your instructions. If the law makes us do something else, we’ll tell you first unless the law stops us. We’ll tell you if we think an instruction breaks data protection law.</li>
          <li><b>Confidentiality.</b> Everyone on our team who can see the information must keep it confidential.</li>
          <li><b>Security.</b> We protect it with the measures on <Link to="/security">Security</Link>, and keep them suited to the risk.</li>
          <li><b>Other services.</b> You agree that we can use the services on <Link to="/services-we-use">Services we use</Link>. We update that page before we add or replace one, and email organisations that ask to be told. If you have a good reason to object, tell us. If we can’t find an answer, you can stop using ELT Suite. We have contracts with the services that handle learners’ information for us, asking for the same protection. We stay responsible to you for what they do.</li>
          <li><b>People’s rights.</b> We help you answer when someone asks to see, correct or delete their information. If they ask us, we pass it on to you.</li>
          <li><b>Security problems.</b> If learners’ information is lost, changed or seen by someone who shouldn’t see it, we tell you without undue delay and give you what we know, so you can meet your own duties.</li>
          <li><b>Assessments.</b> We help you with data protection impact assessments, and with questions from a regulator, such as the Information Commissioner’s Office or Hong Kong’s Privacy Commissioner.</li>
          <li><b>When you leave.</b> You choose whether we return the information or delete it. We then delete our copies, unless the law asks us to keep them.</li>
          <li><b>Checks.</b> We give you what you need to see that we keep to these terms. We allow and help with an audit by you or someone you choose, at a time we agree together.</li>
        </ol>
        <h3>If you teach in Hong Kong</h3>
        <p>These terms also cover Hong Kong’s Personal Data (Privacy) Ordinance. In its words, you’re the data user and we’re your data processor. That means:</p>
        <ul>
          <li>We keep learners’ information only as long as we need it to provide ELT Suite to you, then delete it as set out above.</li>
          <li>We protect it from being seen, used, changed, lost or deleted by accident or by someone who shouldn’t. We ask the same of the services we use.</li>
          <li>We help you answer a request to see or correct information within the 40 days the law allows.</li>
          <li>If there’s a security problem, we give you what you need to tell the people affected and the Privacy Commissioner.</li>
          <li>You tell learners, or their parents, that their information is stored outside Hong Kong. You can use our <Link to="/privacy">Privacy notice</Link> to do this.</li>
        </ul>
        <h3>What you agree to do</h3>
        <ul>
          <li>Have a lawful reason to use learners’ information, and tell learners, parents and carers how it’s used.</li>
          <li>Add only what you need, and keep it correct.</li>
          <li>Choose who can see the information, and remove people who no longer need access.</li>
        </ul>
        <p>Need a signed copy, your own agreement or a supplier questionnaire? Email <Mail subject="Data processing agreement" /> and we’ll work through it with you.</p>
      </> },
    ],
  },
];

const ORDER = ['/trust', ...TRUST.map((d) => d.path)];
export const TRUST_TITLES: Record<string, string> = Object.fromEntries([['/trust', 'Trust and privacy'], ...TRUST.map((d) => [d.path, d.title])]);

function TrustNav() {
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);
  // On a phone the pages are one scrolling row: bring the current one into view.
  useEffect(() => {
    const el = nav.current, cur = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (el && cur && el.scrollWidth > el.clientWidth) el.scrollLeft = cur.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2;
  }, [pathname]);
  return (
    <nav ref={nav} className="tr-nav" aria-label="Trust and privacy pages">
      <Link to="/trust" aria-current={pathname === '/trust' ? 'page' : undefined}>Overview</Link>
      {TRUST.map((d) => <Link key={d.path} to={d.path} aria-current={pathname === d.path ? 'page' : undefined}>{d.nav}</Link>)}
    </nav>
  );
}

export function TrustPage({ path }: { path: string }) {
  const doc = TRUST.find((d) => d.path === path);
  if (!doc) return <TrustHub />;
  const i = ORDER.indexOf(path);
  const next = TRUST.find((d) => d.path === ORDER[i + 1]);
  return (
    <PublicLayout>
      <main id="public-main" className="tr">
        <header className="tr-hero">
          <span className="tr-k">{doc.kicker}</span>
          <h1>{doc.title}</h1>
          <p className="tr-lede">{doc.lede}</p>
          <p className="tr-date">Last updated {TRUST_UPDATED}{doc.review ? ' · We’re reviewing this page with legal advice and may make small changes.' : ''}</p>
        </header>
        <div className="tr-body">
          <TrustNav />
          <article className="tr-article">
            <section className="tr-short" aria-labelledby="tr-short-h">
              <h2 id="tr-short-h">The short version</h2>
              <ul>{doc.short.map((s) => <li key={s}>{s}</li>)}</ul>
            </section>
            {doc.sections.length > 3 && (
              <nav className="tr-toc" aria-label="On this page">
                <span>On this page</span>
                <ol>{doc.sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.h}</a></li>)}</ol>
              </nav>
            )}
            {doc.sections.map((s) => <section key={s.id} id={s.id} className="tr-sec"><h2>{s.h}</h2>{s.body}</section>)}
            <footer className="tr-foot">
              <p>Questions about this page? Email <Mail subject={doc.nav} />.</p>
              {next && <Link className="tr-next" to={next.path}>Next: {next.nav} <UiIcon name="next" size={18} /></Link>}
            </footer>
          </article>
        </div>
      </main>
    </PublicLayout>
  );
}

const HUB_ABOUT: Record<string, string> = {
  '/privacy': 'What we keep, why, who sees it and your rights.',
  '/privacy/learners': 'A simpler version for learners.',
  '/terms': 'The agreement for using ELT Suite.',
  '/acceptable-use': 'The rules that keep ELT Suite a good place to teach.',
  '/safeguarding': 'How we help keep learners safe, and how to report a concern.',
  '/cookies': 'What we keep in your browser. No tracking.',
  '/accessibility': 'How we make ELT Suite usable for everyone, and what we still need to do.',
  '/security': 'How we protect your work, and how to report a problem.',
  '/services-we-use': 'The companies that help run ELT Suite.',
  '/data-processing': 'Roles, promises and agreements for organisations.',
};

export function TrustHub() {
  return (
    <PublicLayout>
      <main id="public-main" className="tr">
        <header className="tr-hero">
          <span className="tr-k">Trust and privacy</span>
          <h1>Your work, your learners, your choices</h1>
          <p className="tr-lede">How we look after teachers’ and learners’ information. Every page starts with a short version.</p>
        </header>
        <div className="tr-hub">
          <ul className="tr-points">
            {[['No adverts, no selling', 'We don’t sell information or show adverts, and we don’t use tracking cookies.'], ['Learners’ work stays in the class', 'A teacher or school decides about their learners. We look after the work for them.'], ['AI with limits', 'AI tools get only what a task needs, and providers don’t train on it.'], ['Yours to take away', 'Download your work and delete your account whenever you want.']].map(([h, p]) => <li key={h}><strong>{h}</strong><span>{p}</span></li>)}
          </ul>
          <div className="tr-cards">
            {TRUST.map((d) => (
              <Link key={d.path} to={d.path} className="tr-card"><strong>{d.nav}</strong><span>{HUB_ABOUT[d.path]}</span><UiIcon name="next" size={18} /></Link>
            ))}
            <Link to="/ai-and-your-teaching" className="tr-card"><strong>AI and your teaching</strong><span>What each AI tool does and the information it uses.</span><UiIcon name="next" size={18} /></Link>
          </div>
          <p className="tr-ask">Something not covered here? Email <Mail subject="Trust and privacy" />.</p>
        </div>
      </main>
    </PublicLayout>
  );
}

export const trustRoutes = ORDER;
