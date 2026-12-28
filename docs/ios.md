# The iPhone and iPad app: the day at the Mac

The app is the website, packed inside an app with Capacitor. `src/lib/native.ts` says what is different in the app,
`src/native/` holds the phone's parts, and `ios-app/` is the Xcode project. The website never fetches any of it.

Nothing in `ios-app/ios` has been compiled yet: it was prepared on Linux. Expect to fix small things in Xcode the first time.

**Written for a MacBook Air with the M1 chip.** It can do all of this. Memory (perhaps 8 GB) and free space are the limits.

## 1. Before you sit down

These take days, not minutes. Start them first.

1. **Apple Developer Program**, as an organisation: the legal name, a D-U-N-S Number, a work email and a website at the
   organisation's own domain, and somebody who may sign for the organisation. The legal name is shown as the seller.
2. **The app's id.** `com.eltsuite.app` is a placeholder. It can't be changed after the first upload, so decide now. To change
   it: `appId` in `ios-app/capacitor.config.json` and `PRODUCT_BUNDLE_IDENTIFIER` (twice) in
   `ios-app/ios/App/App.xcodeproj/project.pbxproj`. `node --test test/native-app.test.mjs` checks that they agree.
3. **Reporting, blocking and filtering in Messages, and asking before AI is used.** Apple's rules (1.2 and 5.1.2) need them. They
   are not built yet. TestFlight with your own team can come before them. The App Store can't.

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

1. **Apple** (developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → +): an App ID with the id from step 1. Turn on
   Push Notifications, Sign in with Apple and Associated Domains.
2. **Firebase** (Project settings → Your apps → Add app → iOS): the same id. Download `GoogleService-Info.plist` and put it in
   `ios-app/ios/App/App/`. **Without this file the app closes as soon as it opens.** Git ignores it.
3. **Notifications:** in Apple's Keys, make a key with Apple Push Notifications service. It downloads once: keep it somewhere safe.
   Upload it in Firebase → Project settings → Cloud Messaging → Apple app configuration.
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
# GoogleService-Info.plist is in ios/App/App/ by now
npm run setup -- <your Team ID>   # the team, Google's return address and the file for links
npm run sync                      # builds the site into dist-ios and copies it into the app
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
   You should see Push Notifications, Sign in with Apple and Associated Domains, with no red text.
3. Connect your iPhone by cable and tap Trust. On the phone, turn on Settings → Privacy & Security → Developer Mode. It restarts.
4. Choose your iPhone at the top, then press Run (the triangle).
5. If something doesn't compile, look first at our own files: `PaperPlugin.swift`, `SuiteViewController.swift`, `App.swift` and `AppDelegate.swift`.
6. To see the page's own errors: on the phone, Settings → Apps → Safari → Advanced → Web Inspector. On the Mac, Safari → Develop → your iPhone.

## 6. What to try on a real phone

Nothing here is proven yet. The first five decide whether the app works at all.

- [ ] It opens, shows the launch screen once and then the sign-in page. The top of the page isn't under the clock, in light and dark.
- [ ] Sign in with email and a password. Close the app fully and open it: you're still signed in.
- [ ] Google and Apple: a teacher you know, a new person without an invitation (refused, in plain words) and one with an invitation.
- [ ] A learner signs in with a class code and a PIN, does a task, and the teacher sees the answer.
- [ ] A lesson with sound, a video, a YouTube video, a map and handwriting. YouTube may refuse to play inside the app.
- [ ] Join a video call as a teacher and as a learner. Turn on the camera and the microphone. Lock the phone and come back.
- [ ] Record a sound in the Media Editor. Send a voice note. Speak in a minigame.
- [ ] Take a photo for a task. Choose one from Photos.
- [ ] Notifications: turn them on, close the app, send yourself a message, tap the notification. Turn them off. Sign out: no more arrive.
- [ ] Tap a class link, an invitation link and an emailed sign-in link in Mail. The app opens at the right place.
- [ ] Download a PDF, a Word file, a recording and a CSV file. The share window opens with the right name.
- [ ] Print a lesson, a test and cut-out cards, on A4 and Letter. Save one as a PDF and compare it with the website's.
- [ ] Write in a document, a chat and a long answer. The keyboard doesn't cover the line you're writing.
- [ ] Turn off Wi-Fi in the middle of a lesson. Nothing is lost when it returns.
- [ ] On an iPad: both ways up, half the screen, Teach live with AirPlay to a screen, and a keyboard.
- [ ] VoiceOver and larger text on the sign-in page and in a lesson.
- [ ] Delete an account that was made with Apple. ELT Suite is gone from Settings → your name → Sign in with Apple.
- [ ] Nobody sees prices, or a link to them.

**Different in the app, on purpose:** the teaching panel can't open in a window of its own; a super admin can't “sign in as” somebody; pages about
what ELT Suite is and costs aren't there; an incoming call is an ordinary notification, not a ringing screen.

## 7. TestFlight

1. In App Store Connect → Apps → +, make the app: its name, British English, the app's id and a private code of your own (SKU).
2. In Xcode choose **Any iOS Device (arm64)** at the top, then Product → Archive. On an M1 with 8 GB this takes a while: close everything else.
3. In the Organizer: Distribute App → App Store Connect → Upload.
4. App Store Connect asks about encryption. The app uses only the phone's and the web's usual encryption (HTTPS). Read the question before you answer.
5. TestFlight → Internal Testing: add your own team (no review). Outside testers need a short review by Apple first.
6. For the next upload, raise **Build** in the App target → General. Each upload needs a new number.

Notifications from TestFlight and the App Store use Apple's live service. Xcode changes that by itself when it uploads.

## 8. The App Store

1. Reporting, blocking, filtering and the AI question are built and live (step 1).
2. Fill in the listing, the age rating and the privacy answers. They must match the Trust pages.
3. Give Apple a demo teacher and a demo learner that always work, in a class with made-up learners. Put the passwords only in App Store Connect.
4. Don't choose the Kids category, and don't write “for kids” or “for children” anywhere in the listing.
5. For the EU, Apple needs your trader status, with an address and a phone number it shows to people.
6. Add the screenshots, choose the build and send it for review.

**After that:** the site is inside the app, so a change to the website reaches the app only with a new upload. Changes on the server reach
both at once. Before a server change, remember that older apps are still out there.

Rules we worked from, read on 28 December 2026:
[App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) ·
[Xcode versions](https://developer.apple.com/support/xcode/) ·
[Upcoming requirements](https://developer.apple.com/news/upcoming-requirements/) ·
[Deleting an account](https://developer.apple.com/support/offering-account-deletion-in-your-app/) ·
[Enrolment](https://developer.apple.com/programs/enroll/)
