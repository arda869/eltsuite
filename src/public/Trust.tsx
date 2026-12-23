import { RECORDING_DAYS } from '../../functions/learning/recording-days.js';
import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PublicLayout } from './PublicSite';
import './trust.css';

// The trust pages: privacy, terms, storage, accessibility, security and the services we use.
// Each page starts with a short version in plain words, then the detail. Keep them true to the
// code: when a service, a stored item or a retention period changes, change it here too.

export const TRUST_UPDATED = '23 December 2026';
const MAIL = 'arda@eltsuite.com';
const Mail = ({ subject }: { subject?: string }) => <a href={`mailto:${MAIL}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`}>{MAIL}</a>;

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
      'AI tools send only what a task needs to the service that does it. Those services don’t use it to train their models.',
      'You can download your work and delete your account in Settings.',
    ],
    review: true,
    sections: [
      { id: 'who', h: 'Who we are', body: <><p>ELT Suite is a teaching space for English language teachers. In this notice “we” means the ELT Suite team.</p><p>For your own account and the materials you make, we decide how information is used, so we’re the controller. For learners’ information, the teacher or organisation that runs the class decides, and we act on their behalf. Our page <Link to="/data-processing">For schools: how we handle data</Link> explains this in more detail.</p></> },
      { id: 'what', h: 'What we keep', body: <>
        <h3>About teachers and admins</h3>
        <ul><li>Your name, email address and profile picture, and how you sign in.</li><li>Your settings, such as the apps you use, your language and your appearance choices.</li><li>What you make and share: classes, lessons, documents, flashcards, recordings, videos, PDFs, messages and comments.</li><li>The PDF as you uploaded it, also after you change its words with Edit text. People you share the file with may still be able to get it, so don’t use Edit text to hide private details.</li><li>When you delete, move, turn or clean up pages in a PDF, we keep the pages as they were for 30 days, so Undo works. They go the next time someone who can edit the PDF opens it after that. People you share the file with may still be able to get them until then.</li><li>If you print a lesson with sound or video, its QR code. The code keeps the lesson’s name and which recordings it opens. Anyone with the paper can play them without signing in.</li><li>Your organisation, your role in it and the invitation you joined with.</li><li>How much space, AI allowance and call time you use, so we can show it to you and keep within limits.</li></ul>
        <h3>About learners</h3>
        <ul><li>The name the teacher enters, and a profile picture if the learner chooses one.</li><li>A PIN or password for signing in to the class.</li><li>In a lesson joined with a lesson code, the name they type. We make a sign-in for them that works in that browser tab only.</li><li>Answers, recordings, board posts, messages, feedback and marks.</li><li>Which flashcards they know and which they’re still learning, how they answered (on their own, with help, or by saying they know it), how long they practised and their Test score, when a teacher gives them a set to study on their own. Answers in a flashcards race or a card game are kept apart from this and don’t change which cards they know. When a team shares one device, nothing goes to any one learner.</li><li>Where they are in a live lesson, so the teacher can follow along.</li><li>Their voice, picture and shared screen in a recording of an online lesson, if their teacher records it. See <a href="#recordings">Recordings of online lessons</a>.</li></ul>
        <h3>About visitors</h3>
        <p>When you visit eltsuite.com, our hosting keeps short technical records (such as your IP address and browser) to deliver the page and keep the service safe. We don’t use analytics or advertising tools.</p>
      </> },
      { id: 'why', h: 'Why we use it', body: <>
        <table className="tr-table"><thead><tr><th>What for</th><th>Our reason under data protection law</th></tr></thead><tbody>
          <tr><td>Running your account and the tools you use</td><td>To provide the service you asked for (contract)</td></tr>
          <tr><td>Looking after learners’ work for a teacher or organisation</td><td>On their instructions, as their processor</td></tr>
          <tr><td>Emails you need, such as invitations and sign-in links</td><td>To provide the service (contract)</td></tr>
          <tr><td>Keeping ELT Suite safe and fixing problems</td><td>Our legitimate interest in a secure, working service</td></tr>
          <tr><td>Testing a better AI model for a job, for a short agreed time</td><td>Our legitimate interest in better results. Copies are deleted after 14 days.</td></tr>
          <tr><td>Keeping records the law asks for</td><td>Legal obligation</td></tr>
        </tbody></table>
      </> },
      { id: 'see', h: 'Who can see it', body: <ul>
        <li>You decide who sees your files. Sharing a document, class or folder lets those people see it.</li>
        <li>A teacher sees the work of learners in their classes. Learners see their own work and what the teacher shares with the class.</li>
        <li>Your organisation’s admins can see its teachers, classes and usage, as set in Organisation admin.</li>
        <li>A small number of the ELT Suite team can see account information to give support or keep the service safe. We look only when we need to.</li>
        <li>The services we use to run ELT Suite process information for us. They’re listed on <Link to="/services-we-use">Services we use</Link>.</li>
      </ul> },
      { id: 'ai', h: 'AI tools', body: <>
        <p>AI tools are switched on by your organisation or by us, and each one has a clear job. When you use one, we send what that job needs, such as your request, the material you chose and the level of the class. We don’t send learners’ names unless the job is about a learner’s work, such as speaking feedback or a learning report.</p>
        <p>We ask our AI providers not to store requests, and their business terms say they don’t use them to train their models. Read more in <Link to="/ai-and-your-teaching">AI and your teaching</Link>.</p>
        <p>“Use your own AI” copies your request, our SuiteScript guide and the task or lesson you choose, so you can paste them into an AI chat you already use. We don’t send anything to that chat: the links only open it in a new tab. That chat isn’t part of ELT Suite and follows its own terms. Don’t paste learners’ names or answers into it.</p>
      </> },
      { id: 'where', h: 'Where it’s stored', body: <p>ELT Suite runs on Google Cloud (Firebase). Some of our providers are in the United States. When information leaves the UK or the European Economic Area, we rely on the safeguards the law provides, such as the UK–US data bridge, the EU–US Data Privacy Framework or standard contractual clauses. When you finish a video, we may turn it into an MP4 on our own servers. It goes to no other company for this, and the copies made on the way are deleted within a day.</p> },
      { id: 'recordings', h: 'Recordings of online lessons', body: <>
        <p>Recording is off unless we turn it on and, for a teacher in an organisation, the organisation’s admins turn it on too. While it’s off, no lesson can be recorded. Where it’s on, a teacher can record an online lesson they’re teaching.</p>
        <ul>
          <li><b>What’s recorded:</b> the sound, cameras and shared screens in the class’s main video room. Group rooms are never recorded.</li>
          <li><b>Everyone is told:</b> “This lesson is being recorded” shows in the call the whole time, including for people who join later.</li>
          <li><b>Who can watch it:</b> the class’s teachers. Learners can watch it only if their teacher shares it with the class.</li>
          <li><b>Where it’s kept:</b> with Daily, the service that runs our video calls.</li>
          <li><b>How long:</b> {RECORDING_DAYS} days, then it’s deleted for good. The teacher can delete it sooner. We keep the lesson’s name and the length of the recording with it, and a note of the minutes recorded for up to 40 days after the lesson, to count them.</li>
        </ul>
        <p>The teacher or organisation decides whether to record, and should have a good reason and any permission their school or local law asks for.</p>
      </> },
      { id: 'keep', h: 'How long we keep it', body: <ul>
        <li>Your account and work: for as long as you have an account. When you delete your account, your classes, lessons and learners’ work are removed from the service.</li>
        <li>A class: until the teacher deletes it.</li>
        <li>A lesson taught live with a lesson code: the learners’ sign-ins are removed a few minutes after the lesson ends. The names they typed and their answers stay with the teacher for 30 days after it ends, then they’re deleted with the copy of the lesson.</li>
        <li>Recordings of online lessons: {RECORDING_DAYS} days, or until the teacher deletes them.</li>
        <li>In an online lesson’s call: whether a learner’s microphone works, how good their connection is, and who in their group has dropped out. Only their teacher sees it, and it goes when they leave or the lesson ends.</li>
        <li>Invitations: until they’re used or withdrawn.</li>
        <li>AI test copies: 14 days, and only during an agreed testing window.</li>
        <li>Technical and security records: only as long as we need them to keep the service safe.</li>
      </ul> },
      { id: 'rights', h: 'Your rights', body: <>
        <p>You can ask us for a copy of your information, ask us to correct it, delete it or limit how we use it, and object to how we use it. You can download most of your work yourself, and delete your account in Settings.</p>
        <p>If you’re a learner, or a learner’s parent or carer, ask the teacher or school first, as they decide about the class. We’ll help them answer.</p>
        <p>To ask about your rights, email <Mail subject="Privacy request" />. We’ll reply within one month. If you’re not happy with our answer, you can complain to the Information Commissioner’s Office (ico.org.uk) or your local data protection authority.</p>
      </> },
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
      { id: 'keep', h: 'What we keep', body: <ul><li>Your name, as your teacher typed it.</li><li>Your picture, if you choose one.</li><li>Your PIN or password, kept safe.</li><li>Your answers, recordings, posts and messages in your class.</li><li>If you join a lesson with a lesson code, the name you type and your answers. We delete them 30 days after the lesson.</li><li>In an online lesson, your teacher can see if your microphone and connection work. This goes when you leave the lesson.</li></ul> },
      { id: 'recording', h: 'When a lesson is recorded', body: <p>Some teachers can record an online lesson. If your teacher does this, you see “This lesson is being recorded” in the call. The recording can have your voice and your camera in it. You can turn off your camera and microphone. Your teacher can watch it, and can share it with your class. We delete it after {RECORDING_DAYS} days.</p> },
      { id: 'see', h: 'Who can see it', body: <ul><li>Your teacher can see your work in the class.</li><li>Your classmates can see things you share with the class, such as board posts.</li><li>Other people can’t see your work.</li></ul> },
      { id: 'ai', h: 'Computers that help', body: <p>Some activities use a computer helper (AI). For example, it can listen to your speaking and give tips. It gets only what it needs for that activity. It doesn’t keep your work.</p> },
      { id: 'help', h: 'If you have a question', body: <p>Talk to your teacher. They can change your name, remove your work or ask us for help. A parent or carer can ask your school too.</p> },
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
      { id: 'account', h: 'Your account', body: <ul><li>A teacher account needs an invitation for now. Keep your sign-in details to yourself.</li><li>If you join through an organisation, its admins can manage your place in it, and its rules apply too.</li><li>Tell us straight away if you think someone else is using your account.</li></ul> },
      { id: 'content', h: 'Your content', body: <>
        <p>Lessons, documents, recordings and anything else you make stay yours. You give us a licence to store, copy and display them only to run ELT Suite for you and the people you share them with.</p>
        <p>Only add material you have the right to use. Pictures from Wikimedia Commons keep their licence and credit line. Material in the Resource Hub can be used with your classes as each item says.</p>
      </> },
      { id: 'learners', h: 'Learners in your classes', body: <p>When you invite learners, you confirm that you’re allowed to, and that you or your school have told them (and their parents or carers, where needed) how ELT Suite is used. You decide what goes into a class and you can remove it.</p> },
      { id: 'ai', h: 'AI tools', body: <p>AI tools can make mistakes. Check what they make before you use it with learners. You’re responsible for how you use the result. Don’t use AI tools to make anything that breaks our <Link to="/acceptable-use">acceptable use rules</Link>.</p> },
      { id: 'plans', h: 'Plans, limits and payment', body: <p>Your plan or your organisation sets limits on space, classes, learners, calls and AI use. Paid plans and credit purchases aren’t open yet. When they open, the price, what’s included and how to cancel will be shown before you pay.</p> },
      { id: 'availability', h: 'Changes and availability', body: <p>We’re still building ELT Suite. We may change, add or retire tools. We’ll give notice before removing something you rely on, and a way to download your work. We work hard to keep ELT Suite running, but we can’t promise it will never be unavailable.</p> },
      { id: 'ending', h: 'Ending your use', body: <p>You can stop using ELT Suite and delete your account at any time in Settings. We may suspend an account that breaks these terms or puts others at risk. Where we can, we’ll tell you why first and give you time to download your work.</p> },
      { id: 'liability', h: 'Responsibility', body: <p>Nothing in these terms limits responsibility that can’t be limited by law. Otherwise, we’re not responsible for losses we couldn’t reasonably foresee, or for how material made with ELT Suite is used.</p> },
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
      { id: 'classes', h: 'In classes', body: <p>Teachers can remove posts and messages in their classes. If something worries you about a learner’s safety, follow your school’s safeguarding procedure first.</p> },
      { id: 'report', h: 'Tell us about a problem', body: <p>Email <Mail subject="Report a problem" /> with a link to what you saw. We’ll look at every report and may remove material or suspend an account.</p> },
    ],
  },
  {
    path: '/cookies', nav: 'Cookies and storage', kicker: 'Cookies and storage', title: 'What your browser remembers',
    lede: 'ELT Suite keeps a few things in your browser so it works and remembers your choices. We don’t use advertising or tracking cookies.',
    short: ['Only what ELT Suite needs to work and to remember your choices.', 'No adverts, no analytics, no tracking across other sites.', 'Clearing site data signs you out. Check your work is saved first.'],
    sections: [
      { id: 'what', h: 'What we keep in your browser', body: <table className="tr-table"><thead><tr><th>What</th><th>Why</th><th>How long</th></tr></thead><tbody>
        <tr><td>Sign-in (Firebase)</td><td>Keeps you signed in, and remembers your email while you open a sign-in link</td><td>Until you sign out</td></tr>
        <tr><td>Lesson code sign-in</td><td>When you join a live lesson with its code: your name, the lesson and its code, so you can follow your teacher. It stays in that one tab.</td><td>Until you leave the lesson or close the tab</td></tr>
        <tr><td>Your choices</td><td>Appearance, paper size, sound volume, toolbar layout, the size of windows you pop out, your organisation’s colour, whether a recording counts you in, the sounds you added last and similar settings</td><td>Until you change them or clear site data</td></tr>
        <tr><td>Your start pages</td><td>Whether the row of templates in Lessons, Collab and PDF is open or folded, and whether your files show as a list or as cards. Also kept with your account, so they follow you.</td><td>Until you change them or clear site data</td></tr>
        <tr><td>What you add most</td><td>The things you starred in the Add window and the last six you added, so they come first. Also kept with your account, so they follow you.</td><td>Until you change them or clear site data</td></tr>
        <tr><td>Drafts and recovery</td><td>Keeps unsaved work safe if your connection drops</td><td>Until the work is saved</td></tr>
        <tr><td>Recording drafts</td><td>A recording you haven’t saved yet, with its tracks, script and title, so you can carry on if the tab closes. Kept in this browser on this computer only, and never sent to us until you save.</td><td>Until you save, discard or start again, or for 30 days</td></tr>
        <tr><td>Search</td><td>Words from your messages and documents, so search is quick. Kept on this device only.</td><td>Updated as you work</td></tr>
        <tr><td>Flashcard progress</td><td>Which cards you know and which you’re still learning, your last few answers to each card, your best time in Match and your last Test score, so you can carry on where you stopped. When a teacher runs a flashcards race, the answers stay in that browser tab until it’s closed. On a shared device, each person’s progress is kept apart, and practice in pairs or groups stays on that device. In a class, your own progress is also kept with the class so the teacher can see it.</td><td>Until you start the set again or clear site data</td></tr>
        <tr><td>Notifications</td><td>A small background script that shows message and call notifications, if you allow them</td><td>Until you turn them off</td></tr>
      </tbody></table> },
      { id: 'third', h: 'Other services', body: <p>Typefaces load from Google Fonts, which receives your IP address to send them. GIF search in Messages uses GIPHY, and video calls use Daily. These services only see what they need to do their job. We don’t allow any of them to set advertising cookies through ELT Suite.</p> },
      { id: 'control', h: 'Your control', body: <p>Because everything here is needed for ELT Suite to work or was set by your own choice, we don’t ask for cookie consent. You can clear this site’s data in your browser settings at any time. You’ll be signed out, and work that hasn’t been saved yet could be lost.</p> },
    ],
  },
  {
    path: '/accessibility', nav: 'Accessibility', kicker: 'Accessibility', title: 'Accessibility statement',
    lede: 'We want every teacher and learner to be able to use ELT Suite, whatever device, settings or assistive technology they use.',
    short: ['We aim to meet WCAG 2.2 at level AA.', 'We test main screens with automated checks and by keyboard.', 'Some editors still need a computer and a mouse or trackpad.', 'Tell us about any barrier and we’ll work on it.'],
    sections: [
      { id: 'can', h: 'What you can do', body: <ul>
        <li>Use ELT Suite with a keyboard, a screen reader or your browser’s zoom.</li>
        <li>Choose light or dark appearance, or follow your device.</li>
        <li>Use a clearer typeface (Atkinson Hyperlegible) for printed worksheets.</li>
        <li>Turn on captions for videos and recordings that have a script.</li>
        <li>Stop moving pictures: we follow your device’s reduced motion setting.</li>
      </ul> },
      { id: 'test', h: 'How we test', body: <p>Every change runs through journeys that use the main screens as teachers and learners do. They check accessibility with axe in light and dark appearance. We also check new screens by keyboard.</p> },
      { id: 'known', h: 'What we know isn’t fully accessible yet', body: <ul>
        <li>Media Editor, Record together and the task editor need a computer. They work best with a mouse or trackpad.</li>
        <li>Drawing and placing things freely on PDFs and maps needs a pointer.</li>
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
    lede: 'These companies process information for us, only to provide the parts of ELT Suite listed here.',
    short: ['Each service gets only what its job needs.', 'None of them may use your information for their own purposes.', 'We’ll update this list before we add a new one.'],
    sections: [
      { id: 'list', h: 'The list', body: <table className="tr-table"><thead><tr><th>Service</th><th>What it does for ELT Suite</th><th>Where</th></tr></thead><tbody>
        <tr><td>Google Cloud (Firebase)</td><td>Hosting, sign-in, the database, files, server tasks and notifications</td><td>United States</td></tr>
        <tr><td>OpenAI</td><td>AI text, pictures, speech and transcription</td><td>United States</td></tr>
        <tr><td>Google (Gemini API)</td><td>Songs made with AI</td><td>United States</td></tr>
        <tr><td>Runway</td><td>Short video clips made with AI</td><td>United States</td></tr>
        <tr><td>Daily</td><td>Video calls and class rooms, and recordings of online lessons where they’re turned on</td><td>United States</td></tr>
        <tr><td>Our email provider</td><td>Invitation and sign-in emails</td><td>Varies</td></tr>
        <tr><td>GIPHY</td><td>GIF search in Messages (G-rated only)</td><td>United States</td></tr>
        <tr><td>Google Fonts</td><td>Typefaces</td><td>United States</td></tr>
        <tr><td>Wikimedia Commons</td><td>Searching free pictures (your search words only)</td><td>United States</td></tr>
        <tr><td>Tatoeba and Sketch Engine</td><td>Example sentences and word data in Linguistics (your search words only)</td><td>EU and UK</td></tr>
      </tbody></table> },
      { id: 'changes', h: 'Changes', body: <p>Organisations that use ELT Suite can ask to be told before we add or change a service. Email <Mail subject="Services we use" />.</p> },
    ],
  },
  {
    path: '/data-processing', nav: 'For schools', kicker: 'For schools and organisations', title: 'How we handle your school’s data',
    lede: 'For schools, training centres and teaching teams that use ELT Suite with their learners.',
    short: ['Your organisation is the controller of learners’ information. We’re your processor.', 'We act only on your instructions and keep the information confidential.', 'You can export it, and we delete it when you ask or when you leave.', 'Need an agreement or a supplier questionnaire? We’ll work through it with you.'],
    review: true,
    sections: [
      { id: 'roles', h: 'Who decides', body: <p>When an organisation uses ELT Suite, it decides which learners join and what happens in its classes. That makes it the controller of learners’ information, and ELT Suite its processor. For an independent teacher, the teacher is the controller of their learners’ information.</p> },
      { id: 'promise', h: 'What we promise', body: <ul>
        <li>We use learners’ information only to provide ELT Suite to you.</li>
        <li>Our team keeps it confidential.</li>
        <li>We protect it as described on <Link to="/security">Security</Link>.</li>
        <li>We use only the services on <Link to="/services-we-use">Services we use</Link>, under contracts that protect it in the same way.</li>
        <li>We help you answer requests from learners and families, and tell you without undue delay about a security problem that affects your data.</li>
        <li>When you leave, we delete your organisation’s data, after giving you time to export it.</li>
      </ul> },
      { id: 'controls', h: 'Controls for admins', body: <p>In Organisation admin you can choose which apps and AI tools teachers use, how learners’ names and emails are handled, who can share outside the organisation, whether teachers can record online lessons (off until we turn it on for ELT Suite and you turn it on for your teachers), and the limits for space, classes, learners and calls.</p> },
      { id: 'dpa', h: 'Data processing agreement', body: <p>If your school needs a data processing agreement or a supplier questionnaire, email <Mail subject="Data processing agreement" /> and we’ll work through it with you.</p> },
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
              {next && <Link className="tr-next" to={next.path}>Next: {next.nav} <span aria-hidden="true">→</span></Link>}
            </footer>
          </article>
        </div>
      </main>
    </PublicLayout>
  );
}

const HUB_ABOUT: Record<string, string> = {
  '/privacy': 'What we keep, why, who sees it and your rights.',
  '/privacy/learners': 'The same, in simple words for learners.',
  '/terms': 'The agreement for using ELT Suite.',
  '/acceptable-use': 'The rules that keep ELT Suite a good place to teach.',
  '/cookies': 'What your browser remembers. No tracking.',
  '/accessibility': 'How we make ELT Suite usable for everyone, and what’s still to do.',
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
          <p className="tr-lede">How ELT Suite looks after teachers’ and learners’ information, in plain words. Every page starts with a short version.</p>
        </header>
        <div className="tr-hub">
          <ul className="tr-points">
            {[['No adverts, no selling', 'We don’t sell information or show adverts, and we don’t use tracking cookies.'], ['Learners’ work stays in the class', 'A teacher or school decides about their learners. We look after the work for them.'], ['AI with limits', 'AI tools get only what a task needs, and providers don’t train on it.'], ['Yours to take away', 'Download your work and delete your account whenever you want.']].map(([h, p]) => <li key={h}><strong>{h}</strong><span>{p}</span></li>)}
          </ul>
          <div className="tr-cards">
            {TRUST.map((d) => (
              <Link key={d.path} to={d.path} className="tr-card"><strong>{d.nav}</strong><span>{HUB_ABOUT[d.path]}</span><i aria-hidden="true">→</i></Link>
            ))}
            <Link to="/ai-and-your-teaching" className="tr-card"><strong>AI and your teaching</strong><span>What each AI tool does and the information it uses.</span><i aria-hidden="true">→</i></Link>
          </div>
          <p className="tr-ask">Something not covered here? Email <Mail subject="Trust and privacy" />.</p>
        </div>
      </main>
    </PublicLayout>
  );
}

export const trustRoutes = ORDER;
