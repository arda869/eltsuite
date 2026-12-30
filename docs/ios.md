# The iPhone and iPad apps


## The shortest way: the teachers' app on your own iPhone

For somebody who has never used Terminal or Xcode. It costs nothing and needs no Apple membership. Do the steps in order. Each says what you
should see. If you see something else, stop and send us the last lines of the window.

**It can wait until later, and nothing below needs it:** the learners' app, notifications, Sign in with Apple and Google, links that open the app,
the Apple Developer Program, TestFlight and the App Store.

You need: a MacBook, Xcode, Node 24 (nodejs.org), your iPhone and its cable, and about an hour. Most of it is waiting.

**Once, in the browser: Firebase's file**

1. Open console.firebase.google.com and choose the ELT Suite project.
2. Press the gear at the top left, then **Project settings**. Go down to **Your apps**.
3. Press **Add app**, then the **iOS** sign (an apple).
4. In **Apple bundle ID** write exactly `com.eltsuite.app`. Leave the other boxes empty. Press **Register app**.
5. Press **Download GoogleService-Info.plist**. Leave the file in Downloads. Press **Next** until the end, and do nothing of what the pages say:
   that is done already.

**Once, in Xcode: your Apple Account**

6. Open Xcode. If it asks which platforms you want, choose **iOS** and wait until it has finished.
7. In the menu at the top: Xcode → **Settings** → **Accounts** (or **Apple Accounts**) → **+** → sign in with your Apple Account. Close the window.

**In Terminal**

8. Open **Terminal**: press ⌘ and the space bar, write Terminal, press Return. A window opens where you write a line and press Return.
   While a line is working, nothing new can be written. It has finished when a line that ends in `%` comes back.
9. Copy each of these lines, one at a time: paste it with ⌘V, press Return, and wait for the `%`.

```sh
node --version
```

It must say v24 or a higher number. If it says “command not found”, install Node 24 from nodejs.org, close Terminal and open it again.

```sh
git clone --depth 1 https://github.com/arda869/eltsuite.git ~/eltsuite
```

If a window asks to install the command line developer tools, press **Install**, wait, and do this line again.

```sh
cd ~/eltsuite && npm ci
```

A few minutes. Yellow lines that say “warn” are fine. A red line that says “ERR!” isn't.

```sh
cd ~/eltsuite/ios-app && npm ci --legacy-peer-deps
```

```sh
npm run first
```

This finds Firebase's file in Downloads, builds the site and opens Xcode. It takes several minutes, and the Mac may be slow. Close other programs first.

**In Xcode**

10. Wait until nothing is loading in the bar at the top. The first time, Xcode fetches Firebase's parts, which can take ten minutes.
11. At the left, press the blue **App** at the very top. In the middle, under **TARGETS**, press **App**, then **Signing & Capabilities**.
12. Under **Team**, choose your name with **(Personal Team)**. The red text goes after a moment.
    If you are in the Apple Developer Program already, choose the Personal Team all the same: this first app is only a try.
13. Connect the iPhone with the cable. On the phone, press **Trust** and write its code.
14. On the phone: Settings → Privacy & Security → **Developer Mode** (near the end) → on. The phone starts again. Press **Turn On**.
15. In Xcode, in the middle of the top bar, choose **App**, and beside it your iPhone.
16. Press the triangle (**Run**). The first time takes 10 to 20 minutes. If the Mac asks for a password for the keychain, it is the Mac's own: write it
    and press **Always Allow**.
17. If the phone says **Untrusted Developer**: Settings → General → **VPN & Device Management** → your name → **Trust**. Press the triangle again.
18. ELT Suite opens on the phone, on its sign-in page. Sign in with your email and password.

**Good to know**

- This first app is its own app (`com.eltsuite.app.first`), so it never uses up the real app's id. Delete it when you have the real one.
- With a free account the app stops opening after 7 days. Connect the phone and press the triangle again.
  ([Apple: a free account's limits](https://developer.apple.com/support/compare-memberships/))
- A free account can't have notifications, links that open the app or Sign in with Apple, so this app doesn't ask for them.
  ([Apple: what each account can have](https://developer.apple.com/help/account/reference/supported-capabilities-ios/))
- To get what is new: in Terminal, `cd ~/eltsuite && git checkout -- ios-app && git pull && npm ci && cd ios-app && npm run first`, then choose the team again (steps 11 and 12)
  and press the triangle.
- Never send us, or put in the repository, your Apple Account, a password or a file that ends in `.plist` or `.p8`.

## About the two apps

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

The project was prepared on Linux. `.github/workflows/ios-build.yml` builds both apps on a Mac of GitHub's and opens each in a simulator: start it by
hand in Actions, or look at its last run. It never signs, uploads or deploys anything.

**The teachers' app goes first.** The learners' one starts when Apple has approved it, and nothing of the teachers' app waits for it.

**Written for a MacBook Air with the M1 chip.** It can do all of this. Memory (perhaps 8 GB) and free space are the limits.

## 1. The Apple Developer Program

For the App Store, TestFlight, notifications and links. The owner joins **as an individual**, and the App Store shows their own legal name as the seller.

1. You need an Apple Account with two-factor authentication, and to be an adult where you live. Join in the Apple Developer app or on developer.apple.com.
   It is US$99 a year, in your own currency. ([Apple: enrolling](https://developer.apple.com/help/account/membership/program-enrollment))
2. Write your legal name exactly as it is in your documents: not a nickname and not a company's name, or approval takes longer.
   Pay with your own card: with somebody else's, Apple asks for your ID.
3. An individual needs **no D-U-N-S Number**, and Apple's page asks for no work email and no website. Those are for organisations.

What is different from an organisation's account:

- **The seller's name** on the App Store is your legal name, not ELT Suite.
- **Other people** can't be in your developer team. You can give up to 50 people access to App Store Connect, for the texts, the pictures and TestFlight.
  Certificates and keys stay with you. ([Apple: users](https://developer.apple.com/help/app-store-connect/manage-your-team/add-and-edit-users/))
- **In the EU**, if you are a trader, Apple shows an address or a P.O. Box, a phone number and an email address on the app's page. An individual writes them in and proves
  the phone and the email. An app that is somebody's business is usually a trader's: ask the lawyer. ([Apple: trader status](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/))
- **Rule 5.1.1(ix):** “Apps that provide services in highly regulated fields (such as banking and financial services, healthcare, gambling, legal cannabis use, air travel
  and crypto exchanges) or that require sensitive user information should be submitted by a legal entity that provides the services, and not by an individual developer.”
  Teaching isn't in that list. Whether learners' work counts as sensitive information is for the reviewer to say, most of all in the learners' app. So the choice is to go on
  as an individual and move the account if Apple says no, or to join as an organisation from the start. ([Apple: the rules](https://developer.apple.com/app-store/review/guidelines/#5.1.1))
- **Our website** says that ELT Suite is the name to write to, with a postal address (`src/public/company.ts`), and the App Store will name a person.
  Ask the lawyer whether that needs a line in either place.
- **Later** you can ask Apple to change the account to an organisation's. That needs a D-U-N-S Number, and you must be a founder.
  ([Apple: changing the account](https://developer.apple.com/help/account/membership/updating-your-account-information/))

**The teachers' id is `com.eltsuite.app`.** It can't be changed after the first upload. The learners' is `com.eltsuite.learner`: say yes to it when that app starts.
`node --test test/native-app.test.mjs` checks the project.

**Before the App Store**, reporting, blocking, the word list and the AI question must be on the live website, and the word list must have words in it: Apple's rules 1.2 and
5.1.2 need them. TestFlight with your own people can come before.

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

Never put a key, a password or Firebase's file in the repository: it's public. Do the teachers' app now. For the learners' app, do steps 1, 2 and 3 again with its own id when it starts.

1. **Apple** (developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → +): an App ID, `com.eltsuite.app`. Turn on Push Notifications,
   Sign in with Apple and Associated Domains.
2. **Firebase's file:** the one from the first build, `GoogleService-Info.plist` for `com.eltsuite.app`. `npm run first` has put it in `ios-app/ios/App/App/` already.
   The learners' goes in `ios-app/ios/App/Learner/`. **Without its file an app doesn't build.** Git ignores both.
3. **Notifications:** in Apple's Keys, make a key with Apple Push Notifications service. It downloads once: keep it somewhere safe.
   Upload it in Firebase → Project settings → Cloud Messaging → Apple app configuration, under the app. Both apps use the same key.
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

After the shortest way above, and with a Team ID (developer.apple.com → Account → Membership details):

```sh
cd ~/eltsuite && git checkout -- ios-app && git pull && npm ci
cd ios-app && npm ci --legacy-peer-deps
npm run setup -- <your Team ID>   # the real app's id, your team and the file for links
npm run sync                      # builds the site into dist-ios and copies it in
npm run open                      # opens Xcode
```

`--legacy-peer-deps` is right: the Firebase parts ask for a newer Firebase than the site uses, but we use only their iPhone half.
npm 12 may ask before it runs a package's own scripts: allow them in the first `npm ci`.

`npm run setup` needs only the teachers' Firebase file. Without the learners' one it says so and leaves that app alone: run it again when the file is there.
Your team and Google's return addresses go in `ios-app/ios/App/Mac.xcconfig`, which git ignores. Don't commit what Xcode changes in `App.xcodeproj` when you choose a team.

**Links that open the app** need two more files on the live website, which `setup` writes: `firebase.json` and `public/apple-app-site-association`. Apple needs the
second one to have the Team ID in it, where anybody can read it. That is how these links work for every app, and a Team ID opens nothing. Commit the two
files only when the owner has said yes to that. Until then everything else works, and links open the website.

After any change to the site: `npm run sync`, then press Run again.

**Kept in git:** everything in `ios-app/` that we wrote or changed. **Made again each time:** `dist-ios`, `ios/App/App/public`,
`capacitor.config.json` inside `ios/`, `Mac.xcconfig` and `node_modules`. `CapApp-SPM/Package.swift` is written by `sync` but is kept.

## 5. In Xcode

1. Wait until the packages have loaded (the bar at the top).
2. Click **App** at the top left, then the App target → **Signing & Capabilities**. “Automatically manage signing” is on. Choose your team.
   (Later, do the same for the **Learner** target.) You should see Push Notifications, Sign in with Apple and Associated Domains, with no red text.
3. Connect your iPhone by cable and tap Trust. On the phone, turn on Settings → Privacy & Security → Developer Mode. It restarts.
4. At the top, choose the app (**App** or **Learner**), then your iPhone, then press Run (the triangle). Both can be on one phone.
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
- [ ] Nobody sees prices, or a link to them: also in Settings → Plan and usage, in the menu under your picture, and when you ask Schwa what ELT Suite costs.
- [ ] As a learner: the devices open and work, side by side on an iPad and one at a time on a phone.
- [ ] An AI conversation: the partner is heard, hears you, and stops when you leave the page.
- [ ] In a class, open a file, a web link and a video. The link opens in the phone's browser.
- [ ] Words are suggested as you write, and the suggestion is where the cursor is.
- [ ] Share in another app… opens the phone's own window with the website's address.
- [ ] Every page without the bar along the bottom has a way back.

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

1. In App Store Connect → Apps → +, make the app: its name (ELT Suite; later ELT Suite Learner), British English, its id and a private code
   of your own (SKU).
2. In Xcode choose the app and **Any iOS Device (arm64)** at the top, then Product → Archive. On an M1 with 8 GB this takes a while: close everything else.
3. In the Organizer: Distribute App → App Store Connect → Upload.
4. App Store Connect asks about encryption. The app uses only the phone's and the web's usual encryption (HTTPS). Read the question before you answer.
5. TestFlight → Internal Testing: add your own team (no review). Outside testers need a short review by Apple first.
6. For the next upload, raise **Build** in the target → General. Each upload needs a new number.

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
7. For the EU, Apple needs your trader status first (step 1). Without it the app isn't sold in the EU.
8. **Every country:** App Store Connect → the app → Pricing and Availability → Availability → all countries or regions. Price: free.
9. Add the screenshots, choose the build and send it for review.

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
