# InkLucus for Android and iPhone

The apps are thin native shells built with [Capacitor](https://capacitorjs.com). Each one opens
**https://inklucus.com** in a full-screen web view. Everything runs on your existing server, so:

- there is **one codebase**: every update you deploy with `scripts/update-server.sh` reaches the apps
  straight away, with no new app-store release;
- accounts, libraries, wallets and reading progress are shared between the website and the apps;
- you only publish a new app version when the shell changes (icon, name, native plugins).

What the shell adds on top of the website:

| Feature | How |
|---|---|
| App icon, splash screen, full screen | Generated from `assets/` (the InkLucus logo) |
| Read-aloud on Android and iPhone | Uses the phone's own speech engine (`@capacitor-community/text-to-speech`); Android web views have no built-in speech |
| Offline page | `www/offline.html` appears if the phone has no connection when the app opens |
| App-store payment rules | The app adds `InkLucusApp` to its User-Agent; the site then hides buying, top-ups, transfers and gift cards (see below) |

## Why buying is hidden in the apps

Apple (App Review Guideline 3.1.1) and Google Play (Payments policy) require digital content sold
**inside** an app (books, chapters, audiobooks, videos, wallet credit) to go through their own
billing, which takes 15–30%. They allow "reader apps" where people use content they bought elsewhere.
InkLucus therefore works as a reader app: people log in and read, listen and watch everything they own,
and they buy on the website. The app does not link to the website's buy pages, which is also
required by Apple in most countries. If you later want in-app buying, it has to be built with
Apple In-App Purchase and Google Play Billing; that is a separate project.

## Test the Android app on your phone (no installs needed)

1. Push to GitHub (already done for you). The **Android app** workflow runs automatically.
   (If GitHub Actions is unavailable, use [Build the Android app on your own Windows computer](#build-the-android-app-on-your-own-windows-computer-no-github-actions-needed) instead.)
2. On GitHub: **Actions → Android app → the latest run → Artifacts → inklucus-debug-apk**. Download it
   and unzip it on your phone.
3. Open `app-debug.apk` and allow "Install unknown apps" when Android asks.

## Publish on Google Play

One-off costs: a Google Play developer account (US$25, once).

1. Create the account at https://play.google.com/console. Personal accounts created after
   November 2023 must run a **closed test with at least 12 testers for 14 days** before going public;
   an organisation account (needs a D-U-N-S number) skips this.
2. Create an upload key on any computer with Java installed and keep it safe (losing it means asking
   Google to reset it):
   ```bash
   keytool -genkeypair -v -keystore inklucus-upload.jks -alias inklucus -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 inklucus-upload.jks > inklucus-upload.b64   # macOS: base64 -i inklucus-upload.jks -o inklucus-upload.b64
   ```
3. In GitHub: **Settings → Secrets and variables → Actions → New repository secret** and add
   `ANDROID_KEYSTORE_BASE64` (the contents of `inklucus-upload.b64`), `ANDROID_KEYSTORE_PASSWORD`,
   `ANDROID_KEY_ALIAS` (`inklucus`) and `ANDROID_KEY_PASSWORD`.
4. **Actions → Android app → Run workflow.** The run now also produces `inklucus-release-aab`.
5. In Play Console: **Create app** → fill in the store listing (use `assets/icon-only.png` for the
   icon, take screenshots on your phone), the content rating questionnaire, the data-safety form
   (you collect email, name, date of birth and purchase history; data is encrypted in transit; users can
   ask for deletion) and a privacy policy link (`https://inklucus.com/privacy` if you add one).
6. **Testing → Closed testing** (or **Production**) → **Create release** → upload the `.aab`.
   Turn on Play App Signing when asked.

## Build the Android app on your own Windows computer (no GitHub Actions needed)

Use this when GitHub Actions isn't available. It is Google's own tool and everything, including the
signing key, stays on your computer. You need Windows 10/11 with 8 GB RAM and about 10 GB free.

**One-off installs**

1. **Node.js:** https://nodejs.org → download the **LTS** version → install with the defaults.
2. **Android Studio:** https://developer.android.com/studio → install with the defaults. Open it once
   and let the setup wizard download the Android SDK (choose **Standard**).

**Get the code and prepare it** (repeat whenever the app shell changes)

1. On https://github.com/Prince-M-M/-InkLucus click **Code → Download ZIP** and unzip it, e.g. to
   `C:\InkLucus`.
2. Open the `mobile` folder inside it, click the address bar, type `cmd` and press Enter. In the black
   window run:
   ```
   npm ci
   npx cap sync android
   ```
3. Android Studio → **Open** → choose the `mobile\android` folder. Wait until the bottom bar stops
   ("Gradle sync finished"); the first time this downloads a lot and can take 10–20 minutes.

**Test on your phone (optional)**

Turn on **Developer options → USB debugging** on the phone, connect it with a cable, pick it at the top
of Android Studio and press the green ▶ button.

**Make the file for Google Play**

The Android app ID is `za.android.InkLucus` (set in `android/app/build.gradle`), matching the app registered
in Play Console. Play rejects an upload whose ID differs, and the ID can never change after the first upload.

1. **Build → Generate Signed App Bundle or APK… → Android App Bundle → Next.**
2. The first time, click **Create new…** under *Key store path*:
   - save it as e.g. `C:\InkLucus-keys\inklucus-upload.jks` (**not** inside the code folder);
   - choose a password, alias `inklucus`, validity 25 years, and your name and country;
   - **back up this file and both passwords** (e.g. a USB stick and a password manager). You need the
     same key for every future update.
3. Choose **release** → **Create**. When it finishes, click **locate**: the file is
   `mobile\android\app\release\app-release.aab`. Upload that to Play Console.

**Every later update:** open `mobile\android\gradle.properties`, add 1 to `inklucusVersionCode`
(and change `inklucusVersionName`, e.g. to 1.1), then repeat **Make the file for Google Play** with
the same key. Remember most updates don't need this at all: changes to the website reach the app
immediately.

## Publish on the App Store (iPhone and iPad)

One-off and yearly costs: Apple Developer Program (US$99 per year). Building an iPhone app needs a Mac
with Xcode. If you don't have one, use a cloud Mac service (e.g. Codemagic, which has a free tier, or
MacinCloud) and follow the same steps there.

1. Enrol at https://developer.apple.com/programs/ (as an organisation if you want "InkLucus" shown as
   the seller; that needs a D-U-N-S number).
2. On the Mac: install Xcode from the App Store and Node.js 22, then:
   ```bash
   git clone https://github.com/Prince-M-M/-InkLucus.git && cd -InkLucus/mobile
   npm ci && npx cap sync ios && npx cap open ios
   ```
3. In Xcode: select the **App** target → **Signing & Capabilities** → choose your team (bundle id
   `com.inklucus.app`).
4. **Product → Archive**, then **Distribute App → App Store Connect → Upload**.
5. At https://appstoreconnect.apple.com: create the app, fill in the listing, screenshots (6.7" and
   6.5" iPhone, 13" iPad), age rating, privacy details and review notes. In the notes, give Apple a
   **demo reader account** that already owns a book, and explain: "InkLucus is a reader app. Content is
   bought on our website; the app lets customers read and listen to what they own."
6. Submit for review. Apple often asks for apps to offer something beyond the website; read-aloud with
   native voices, offline reading and the app experience help, and the notes above address the payment rules.

## Developing the shell

```bash
cd mobile
npm ci
npx cap sync                 # after changing capacitor.config.ts, plugins or www/
npx cap open android         # Android Studio (needs the Android SDK)
INKLUCUS_URL=http://10.0.2.2:3000 npx cap sync android   # point an emulator at your local `npm run dev`
```

- Icons and splash screens: replace the files in `assets/` and run `npm run assets`.
- Version numbers: Android uses the GitHub run number automatically; on iOS bump the version and build
  in Xcode before each upload.
- The iOS app lists `inklucus.com` in `WKAppBoundDomains` (ios/App/App/Info.plist) so the site's offline
  service worker works in the app. Add any other domain the app must open inside itself there.
