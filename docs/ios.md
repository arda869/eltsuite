# The iPhone and iPad apps: the day at the Mac

There are two apps, made from one project: **ELT Suite** for teachers and **ELT Suite Learner**. Each is the website, packed inside an
app with Capacitor. `src/lib/native.ts` says what is different in the apps, `src/native/` holds the phone's parts, and `ios-app/` is
the Xcode project. The website never fetches any of it.

| | ELT Suite | ELT Suite Learner |
| --- | --- | --- |
| Target in Xcode | App | Learner |
| Id | `com.eltsuite.app` | `com.eltsuite.learner` |
| Under the icon | ELT Suite | ELT Learner |
| Opens on | Signing in as a teacher | The class code |
| Opens links to | eltsuite.com | learn.eltsuite.com |

Everything else is shared: the Swift files, the copy of the site, `Info.plist`, the version. What differs is in the project's build
settings (`APP_NAME`, `APP_KIND`, `GOOGLE_RETURN`, the id, the icon, the entitlements). The app tells the site which one it is before
the page loads (`window.ELT_APP`, read by `whichApp()`). Someone who signs in to the wrong app is told which app they need.
A saved notification address says which app it came from (`app` on `pushTokens`).

Nothing in `ios-app/ios` has been compiled yet: it was prepared on Linux. Expect to fix small things in Xcode the first time.

**Written for a MacBook Air with the M1 chip.** It can do all of this. Memory (perhaps 8 GB) and free space are the limits.

## 1. Before you sit down

These take days, not minutes. Start them first.

1. **Apple Developer Program**, as an organisation: the legal name, a D-U-N-S Number, a work email and a website at the
   organisation's own domain, and somebody who may sign for the organisation. The legal name is shown as the seller.
2. **The two ids**, `com.eltsuite.app` and `com.eltsuite.learner`. They can't be changed after the first upload, so say yes to them now.
   They are in the project, in `ios-app/scripts/setup.mjs` and in `ios-app/capacitor.config.json` (the teachers' only).
   `node --test test/native-app.test.mjs` checks the project.
3. **Reporting, blocking, the word list and the AI question live on the website.** Apple's rules (1.2 and 5.1.2) need them.
   The word list must have words in it. TestFlight with your own team can come before them. The App Store can't.

## 2. What to install

| What | Which | Why |
| --- | --- | --- |
| macOS | Tahoe 26.6 or later, or macOS 27 | Xcode 27.3 needs it. Both run on an M1 |
| Xcode | 27.3 (App Store) | Capacitor 9 needs 27 or later. Apple takes uploads made with 26 or later |
| Node | 24 (nodejs.org, the macOS arm64 installer) | Capacitor 9 needs 24 |

Capacitor is 9.2.1, chosen to match Xcode 27. Its parts come through Swift Package Manager, so you don't need CocoaPods.

**Space.** Have about 60 GB free before you start (our estimate). Look in System Settings → General → Storage.

- When Xcode first opens and offers platforms, choose **iOS only**.
- In Xcode → Settings → Components, keep one iOS version. In Window → Devices and Simulators, keep **one iPhone and one iPad**.
- Low on space later? Close Xcode and delete `~/Library/Developer/Xcode/DerivedData`. Xcode makes it again.

**Memory.** Use your own iPhone rather than a simulator: it's faster, and calls, the camera and notifications only work
properly on a real phone. Close the browser and other apps while Xcode builds. Never run two simulators together. The first
build is slow, because it builds Firebase. Later ones are much shorter.

## 3. Accounts and keys

Never put a key or an Apple ID in the repository: it's public.

1. **Apple** (developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → +): two App IDs, with the ids from step 1.
   In each, turn on Push Notifications, Sign in with Apple and Associated Domains.
2. **Firebase** (Project settings → Your apps → Add app → iOS): add two apps, one for each id. Each has a file called
   `GoogleService-Info.plist`. The teachers' goes in `ios-app/ios/App/App/`, the learners' in `ios-app/ios/App/Learner/`.
   **Without its file an app doesn't build, or closes as soon as it opens.** Git ignores both.
3. **Notifications:** in Apple's Keys, make a key with Apple Push Notifications service. It downloads once: keep it somewhere safe.
   Upload it in Firebase → Project settings → Cloud Messaging → Apple app configuration, **for both apps**. It's the same key.
4. **Sign in with Apple:** in Firebase → Authentication → Sign-in method, turn on Apple. For the website too, Apple also needs a Services ID
   (return address `https://<the Firebase auth domain>/__/auth/handler`) and a key with Sign in with Apple.
   Put the Team ID, the Key ID and the key in Firebase.
5. **Private email:** Apple can hide a person's address. Register `eltsuite.com` and the address our emails come from under Sign in with Apple
   for Email Communication, or our emails to those people don't arrive.
6. **The web key's limits:** if the Firebase web API key only accepts certain websites (Google Cloud → APIs & Services → Credentials), the app's
   requests may be refused, because its address is `capacitor://localhost`. Check this first if sign-in fails.

Then turn the buttons on in `src/lib/native.ts`: `SIGN_IN.appGoogle` and `SIGN_IN.appApple` together (Apple's rule 4.8), and
`webApple` when step 4 is done for the website. A teacher who joins with Apple in the app needs that button on the website too.
Update the Trust pages in the same change: Apple is a new service, for sign-in and notifications.

## 4. The commands, in order

```sh
git clone <this repository> eltsuite && cd eltsuite
npm ci
cd ios-app
npm ci --legacy-peer-deps
# both GoogleService-Info.plist files are in their folders by now
npm run setup -- <your Team ID>   # the team, Google's return addresses and the file for links
npm run sync                      # builds the site into dist-ios and copies it in, for both apps
npm run open                      # opens Xcode
```

`--legacy-peer-deps` is right: the Firebase parts ask for a newer Firebase than the site uses, but we use only their iPhone half.
npm 12 may ask before it runs a package's own scripts: allow them in the first `npm ci`.

`npm run setup` changes `firebase.json`, `public/apple-app-site-association` and the project. Commit those: the Team ID isn't a secret.
Links open the app only after the website with that file is live.

After any change to the site: `npm run sync`, then press Run again. After pulling a change to `ios-app/package.json`: `npm ci --legacy-peer-deps` first.

**Kept in git:** everything in `ios-app/` that we wrote or changed. **Made again each time:** `dist-ios`, `ios/App/App/public`,
`capacitor.config.json` inside `ios/`, and `node_modules`. `CapApp-SPM/Package.swift` is written by `sync` but is kept.

## 5. In Xcode

1. Wait until the packages have loaded (the bar at the top).
2. Click **App** at the top left, then the App target → **Signing & Capabilities**. “Automatically manage signing” is on. Choose your team.
   Do the same for the **Learner** target. In each you should see Push Notifications, Sign in with Apple and Associated Domains, with no red text.
3. Connect your iPhone by cable and tap Trust. On the phone, turn on Settings → Privacy & Security → Developer Mode. It restarts.
4. At the top, choose the app (**App** or **Learner**), then your iPhone, then press Run (the triangle). Do App first. Both can be on one phone.
5. If something doesn't compile, look first at our own files: `PaperPlugin.swift`, `SuiteViewController.swift`, `App.swift` and `AppDelegate.swift`.
6. To see the page's own errors: on the phone, Settings → Apps → Safari → Advanced → Web Inspector. On the Mac, Safari → Develop → your iPhone.

**The icons.** `ios-app/scripts/icons.mjs` draws them. Each app has a layered icon (`AppIcon.icon`, `LearnerIcon.icon`: a tile, and the E
over it) for the glass look of iOS 26 and later, and three pictures in `Assets.xcassets` for older phones. They were written without
Apple's Icon Composer, so look at them first:

1. Open each `.icon` file in Icon Composer (Xcode → Open Developer Tool). Look at Default, Dark and Mono.
2. On the phone's home screen, hold an empty place → Edit → Customise. Try Light, Dark, Tinted and Clear. The two apps must be easy to
   tell apart in all four: ELT Suite has the darker tile, except in Light, where it is orange. The learners' is white, light or black.
3. If Clear makes the learners' tile too thin to tell apart, make that tile more solid in Icon Composer and save.
4. If Xcode refuses a `.icon` file, make it again in Icon Composer from `Assets/E.svg` and the colours in `icons.mjs`. Or take the two
   `.icon` files out of the project: the pictures work alone, without glass.
5. If an iPhone with iOS 18 shows a wrong picture, developers use the build setting Other Asset Catalog Flags with
   `--enable-icon-stack-fallback-generation=disabled`. Apple hasn't written about it, so use it only if you need it.

These icons are for the App Store and the phone only. The logo inside the apps, on the launch screen and on the website stays as it is.

**The new look of iOS.** The site fills the window and draws its own buttons, so building with the newest Xcode doesn't change our screens.
These come from the phone, and take its new look by themselves: the share window, the print window, the phone's questions about the
camera and notifications, menus on selected text, the photo picker, the keyboard with its bar, and the player when a video fills the
screen. The clock strip and the launch screen are ours and are plain colour. Nothing of this needs changing.

## 6. What to try on a real phone

Nothing here is proven yet. The first five decide whether the app works at all.

- [ ] It opens, shows the launch screen once and then the sign-in page. The top of the page isn't under the clock, in light and dark.
- [ ] Sign in with email and a password. Close the app fully and open it: you're still signed in.
- [ ] Google and Apple: a teacher you know, a new person without an invitation (refused, in plain words) and one with an invitation.
- [ ] In ELT Suite Learner, a learner signs in with a class code and a PIN and does a task. The teacher sees the answer.
- [ ] The names under the icons aren't cut off, also with larger text and on the smallest iPhone you have: “ELT Suite” and “ELT Learner”.
- [ ] Sign in to the wrong app, both ways round. The page says which app you need, and its button opens that app.
- [ ] A lesson with sound, a video, a YouTube video, a map and handwriting. YouTube may refuse to play inside the app.
- [ ] Join a video call as a teacher and as a learner. Turn on the camera and the microphone. Lock the phone and come back.
- [ ] Record a sound in the Media Editor. Send a voice note. Speak in a minigame.
- [ ] Take a photo for a task. Choose one from Photos.
- [ ] Notifications: turn them on, close the app, send yourself a message, tap the notification. Turn them off. Sign out: no more arrive.
- [ ] In Mail, tap a class link (the learners' app opens), an invitation link and an emailed sign-in link (the teachers' app opens).
- [ ] With both apps on one phone, a learner's message comes only to the learners' app and a teacher's only to the teachers'.
- [ ] Report a message, block a person and unblock them, in both apps.
- [ ] On an iPhone nothing offers to start teaching live. A lesson that is already on opens. On an iPad you can start one.
- [ ] Download a PDF, a Word file, a recording and a CSV file. The share window opens with the right name.
- [ ] Print a lesson, a test and cut-out cards, on A4 and Letter. Save one as a PDF and compare it with the website's.
- [ ] Write in a document, a chat and a long answer. The keyboard doesn't cover the line you're writing.
- [ ] Turn off Wi-Fi in the middle of a lesson. Nothing is lost when it returns.
- [ ] On an iPad: both ways up, half the screen, Teach live with AirPlay to a screen, and a keyboard.
- [ ] VoiceOver and larger text on the sign-in page and in a lesson.
- [ ] Delete an account that was made with Apple. ELT Suite is gone from Settings → your name → Sign in with Apple.
- [ ] Nobody sees prices, or a link to them.

**Feel the vibration.** Both apps have the phone's own vibration (`@capacitor/haptics`, called by `src/lib/buzz.ts`). A simulator can't show it, so
use the iPhone. Settings → Sounds & Haptics → System Haptics must be on.

- [ ] Hold a chat message until its menu opens: one light tick.
- [ ] Drag a chat row slowly to the side, past the point where letting go does something, and back: a tick each way.
- [ ] Carry a word to a gap: one as you pick the word up, one over each new gap, one as you put it down.
- [ ] Press Check with everything right, then with something wrong: the two feel different.
- [ ] In an exam, hand in with right answers and with wrong ones: they feel the same.
- [ ] Settings → Vibration off: nothing vibrates. Turn vibration on again.

**Different in the apps, on purpose:** the teaching panel can't open in a window of its own; a super admin can't “sign in as” somebody; pages about
what ELT Suite is and costs aren't there; an incoming call is an ordinary notification, not a ringing screen.

## 7. TestFlight

1. In App Store Connect → Apps → +, make both apps: the name (ELT Suite, ELT Suite Learner), British English, the id and a private code
   of your own (SKU).
2. In Xcode choose the app and **Any iOS Device (arm64)** at the top, then Product → Archive. Do steps 2 and 3 again for the other app. On an M1 with 8 GB this takes a while: close everything else.
3. In the Organizer: Distribute App → App Store Connect → Upload.
4. App Store Connect asks about encryption. The app uses only the phone's and the web's usual encryption (HTTPS). Read the question before you answer.
5. TestFlight → Internal Testing: add your own team (no review). Outside testers need a short review by Apple first.
6. For the next upload, raise **Build** in both targets → General. Each upload needs a new number.

Notifications from TestFlight and the App Store use Apple's live service. Xcode changes that by itself when it uploads.

## 8. The App Store

Each app has its own page, texts, pictures, age rating and privacy answers. Send the teachers' app first. When Apple has said yes, send the
learners' one: it asks harder questions, because its users can be children.

1. Reporting, blocking, filtering and the AI question are live, and the word list has words in it (step 1).
2. Fill in the listing, the age rating and the privacy answers. They must match the Trust pages.
3. In the notes for the reviewer, say why there are two apps: rule 4.3 is against sending one app twice. These two have different people,
   different screens and different privacy answers.
4. Give Apple a demo teacher and a demo learner that always work, in a class with made-up learners. Put the passwords only in App Store Connect.
5. Don't choose the Kids Category, and don't write “for kids” or “for children” anywhere in either listing (rule 2.3.8).
6. No iPhone picture or sentence shows starting a live lesson.
7. For the EU, Apple needs your trader status, with an address and a phone number it shows to people.
8. Add the screenshots, choose the build and send it for review.

### Why the learners' app isn't in the Kids Category

Learners can be any age, from young children to adults. The category isn't required for an app that children use. It is for apps made for
children, and its rules (1.3, read on 28 December 2026) don't fit a class:

- no links out of the app, except behind a step for a grown-up. Teachers put links in lessons, and some calls open in Zoom or Teams;
- nothing that identifies a person or a device may go to other companies. Calls, YouTube and notifications can't work without that;
- an app that joins must keep those rules afterwards, even if it leaves the category.

Rule 5.1.4 still counts, in any category: a privacy policy, the children's privacy laws of each country, and no outside analytics or adverts in an
app made mainly for children. We have no analytics or adverts from anybody else.

**We never ask learners their age.** Apple lets an app ask only to follow those laws. The teacher or school lets the learner in.

**To check before sending:** the age form's exact questions about “social media”, “contests” and AI; the final privacy report from Xcode; whether
the learners' privacy page is enough as the app's privacy address; the lawyer's answers about children and about app stores' age checks in some US states.

**After that:** the site is inside the app, so a change to the website reaches the app only with a new upload. Changes on the server reach
both at once. Before a server change, remember that older apps are still out there.

Rules we worked from, read on 28 December 2026:
[App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) ·
[Xcode versions](https://developer.apple.com/support/xcode/) ·
[Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/) ·
[Deleting an account](https://developer.apple.com/support/offering-account-deletion-in-your-app/) ·
[Enrolment](https://developer.apple.com/programs/enroll/)
