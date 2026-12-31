# Relay: Morse Code Learning Academy and Signal Workbench

**Client / Studio Product:** [Dahgan](https://dahgan.com)  
**Lead Engineer:** Mohsen Jafari ([mh3n.com](https://mh3n.com))  
**Brand Identity:** Parsegan ([parsegan.com](https://parsegan.com))  
**Repository:** [github.com/mh3nj/relay](https://github.com/mh3nj/relay)

---

## Architecture

Relay is a local-first learning product that ships as a **React web app** and a **Flutter Android app**, both built on one pure TypeScript/Dart domain model. All Morse timing, curriculum rules, Daily Coach logic, spaced repetition, snapshots and leaderboard ranking run as pure engines without a backend of our own. The two apps share storage keys, the same snapshot format and the same 42-theme and 11-locale systems, so a learner can move between a desktop browser and a phone without losing progress. Two optional network features exist: LAN sync through a small bundled Node relay, and a shared weekly leaderboard stored in a free public JSON bin.

---

## Stack

**Web**

- **Languages:** TypeScript (strict), CSS3, SVG
- **Frameworks:** React 18, Vite 6, Tailwind CSS 4
- **Libraries:** i18next / react-i18next, Lucide icons, lazy jsPDF, Web Audio API
- **Database:** LocalStorage key-value store (`relay:kv:*`) with JSON export/restore
- **Infrastructure:** Static zero-backend SPA, plus optional `node sync-server.mjs`

**Android**

- **Language / SDK:** Dart 3, Flutter, Material 3, version `3.0.0+1`
- **Libraries:** provider, shared_preferences, audioplayers, http, file_picker, share_plus
- **Database:** SharedPreferences using the same key names as the web app
- **Infrastructure:** Release APK (`com.relay.relay`, about 56.8 MB)

---

## Core Features

- **5-Stage Morse Academy:** Koch progression roadmap, Telegraph Keyer Studio (Straight Key and Dual-Paddle), QSO Radio contacts with HF static (`QRM`), and a PARIS/Farnsworth Timing Lab.
- **Adaptive Practice & Games:** 7 practice modes including the binary Morse Tree Explorer, plus 5 arcade games with mistake tracking.
- **Daily Coach:** A guided daily session (weak-letter warm-up, spaced review, head-copy listening, radio call copying, sending with key timing feedback) with a weekly report, weekly missions that pay XP, a challenge code, a 5-chapter story campaign and a **shared weekly leaderboard**. New learners start at 20 WPM with gaps like 10 WPM.
- **13-Script Translator & Audio Decoder:** Two-way text/Morse translation with hybrid Persian and Arabic vowel lexicons, downloadable `.wav` export, dictionary import/export and in-browser audio decoding.
- **Encyclopedia & Printable Reference:** Filterable ITU and prosign reference, character artwork and a printable Morse PDF.
- **42 Themes & 11 Locales:** 8 native palettes plus 34 Mh3nj VS Code themes, Parsegan vector branding, full LTR/RTL localisation on both platforms.
- **Backup & Sync:** JSON snapshot import/export, clipboard backup, automatic local backup, save to a cloud-synced folder, and optional LAN sync between a computer and a phone with revision checks, conflict notice and key-level merge.

---

## UI / UX

Built as a calm, high-contrast engineering instrument rather than a toy app. WPM and millisecond readouts use tabular monospace figures so live counters never shift. Wide-screen sidebar and Android bottom bar share the same 9 tabs, and the Daily Coach opens from the Dashboard. The layout handles long translations by wrapping headers and truncating names. Errors are explicit: an unreachable leaderboard shows a message next to Refresh, and a finished Coach session says "come back tomorrow" instead of hiding the plan. Persian and Arabic mirror the whole layout.

Web Daily Coach plan:

![Web Daily Coach](../images/screenshots/web-coach-plan.png)

Android Dashboard:

![Android dashboard](../images/screenshots/android-dashboard.png)

---

## Components

**Web:** `Shell` and `navigation` (9-tab shell, RTL flipping), `AcademyScreen` (Curriculum, Keyer Studio, QSO Radio, Timing Lab), `DashboardScreen` (telemetry, daily challenge, Coach entry), `CoachScreen` (plan, runner, report, missions, challenge, leaderboard, story), `LearnScreen`, `PracticeScreen`, `TranslatorScreen`, `GamesScreen`, `ProgressScreen`, `EncyclopediaScreen`, `SettingsScreen` (themes, language, audio, accessibility, backup, sync, shortcuts).

**Flutter:** `TabShell` and one screen per tab plus `CoachScreen`, backed by 45 core modules that mirror the web engines, and settings sections split into Appearance, Audio & Timing, Accessibility, Data & Backup, LAN Sync, Keyboard Shortcuts and Language.

---

## Data Flow

Key holds, drill answers, Coach answers and audio files flow into pure evaluators (`academyEngine`, `mastery`, `coach`, `morse`), which update state saved under `relay:kv:*` (web) or SharedPreferences (Flutter). The same state drives hardware-scheduled audio, theme variables, the weekly report and the leaderboard entry. Snapshots bundle those keys into `{ schemaVersion: 2, app: "relay", exportedAt, data }` for backup and LAN sync. The only online call is the leaderboard: read the shared JSON document, merge this device's score, write it back with the bin key, and show the ranked list for the current week.

---

## Algorithms

- **Farnsworth Timing Solver:** Keeps character cadence at `1200 / wpm` while stretching inter-character and word gaps to the slower reading speed.
- **Hybrid Abjad Transliteration:** Resolves Arabic and Persian words phonetically through lexicons before greedy digraph substitution into ITU Morse.
- **RMS Envelope Decoder:** Segments uploaded audio in 10 ms windows with adaptive thresholding to rebuild text and a confidence score offline.
- **Daily Coach Planner and SRS:** A seeded planner builds the day's five-phase session from weak letters, confused pairs and due reviews; correct answers advance review intervals of 1, 3, 7 and 21 days, and wrong answers retry after 10 minutes.
- **Key Timing Feedback:** Sending presses are compared to the expected dit/dah length; the learner sees "good", "long +N%" or "short -N%" for each element, and a wrong element grades the task at once.
- **Leaderboard Rank and Merge:** Accuracy first, then correct answers, then the earlier entry. The same device id replaces its old score. Every read is validated (week keys, id format, cleaned 16-character names, clamped numbers, top 50 per week, last 10 weeks).

---

## Performance

- Hardware-clock WebAudio scheduling and native `audioplayers` playback remove timer drift across 5–45 WPM.
- Theme switching across 42 palettes on both platforms repaints without layout thrash.
- 41 web assertions run in a few seconds; 40 Flutter tests run in about 2 seconds.
- The capped leaderboard document stays around 50 KB at most against the bin's 100 KB limit.

---

## Optimization

- Programmatic palette compiler derives readable contrast pairs across all 34 imported editor themes for web and Flutter.
- Cached binary Morse tree (`O(L)` lookup) and isolated pure WAV encoder keep audio and tree features fast and portable.
- Daily Coach, leaderboard and snapshot rules are shared as identical pure modules on both platforms, with mirrored tests using the same expected values.
- jsPDF is loaded only when a reference PDF is exported.

---

## Problems

1. Extended ITU Morse collisions (`Ä`/`Æ`, `Å`/`À`) made string decoding and binary-tree decoding disagree.
2. Translucent dark VS Code button tints gave unreadable labels when turned into opaque fills.
3. Rapid audio triggers left stale timer callbacks that changed active highlights.
4. Coach grading advanced the plan while the screen still showed the previous task's feedback; on Flutter the next tap sometimes did not repaint.
5. A wrong key press in a Coach sending task never completed, so the learner got stuck.
6. A long "done today" message squeezed the "Today's plan" title into a one-letter column on Flutter.
7. `shared_preferences_android` 2.5.0 crashed on release builds and reset all saved data every launch.
8. The leaderboard score text showed `{accuracy}` literally because the web and Flutter translation engines expect `{{accuracy}}`.
9. The free public leaderboard bin has a client-side write key, expires after 30 days without a write, and can lose one of two simultaneous publishes.

---

## Debugging

Node `node:test` suites and `flutter test` verified timing and mastery math directly. Token guards and headless Chromium runs at `1440px` and `390px` isolated playback races and contrast regressions. On a real Android emulator I walked the whole Coach flow, then ran a live two-device leaderboard check: published from the web, read it on the phone, published from the phone, and re-ranked on the web. That pass caught the literal placeholder text and a contradictory empty-board line under the offline error. The release-only data reset was traced through the Android log and the package changelog to the new JNI backend of `shared_preferences_android`.

---

## Solution

- Canonical collision overrides (`AMBIGUOUS_MORSE_CODES`) shared by map and tree decoders.
- Automated luminance contrast selection for all generated palettes.
- Atomic `playToken` invalidation and WebAudio node teardown on every playback change.
- Graded task held on screen until Next, with the header showing the on-screen task number; Flutter repaints before playing the next prompt.
- Wrong send elements graded immediately, with per-element timing chips.
- Finished-plan header uses a `Wrap`; long translations can no longer crush titles.
- `shared_preferences_android` pinned to `2.4.27`, with the reason documented in `pubspec.yaml`.
- All placeholder strings use `{{name}}`, enforced by locale parity tests.
- Leaderboard reads are validated and capped, writes merge by device id, and the UI shows an error with Refresh instead of fake data. The write key can be swapped for another bin at build time.

---

## Compatibility

- **Web:** Windows, macOS, Linux, iOS/iPadOS and Android browsers; Chrome, Edge, Brave, Arc, Firefox, Safari 16+. "Save to synced folder" appears only where the File System Access API exists.
- **Android:** Flutter app, package `com.relay.relay`, version `3.0.0+1`, built as a release APK.
- **LAN Sync:** Node `sync-server.mjs`, HTTP `:3001`, UDP discovery `41234`, token auth, LAN only.
- **Hardware:** Physical keyboards, touchscreens, standard audio output.
- **Shared Data:** Same keys and snapshot format across web and Android, so backups and LAN sync move Coach, leaderboard profile, progress, theme and language between them.

---

## Security

No backend attack surface for learning data, no dynamic HTML injection, and strict `noopener noreferrer` on outbound studio and repository links. Audio decoding runs in client memory. The LAN sync relay uses timing-safe token comparison and keeps its token outside snapshots. The public leaderboard bin is read-only without its key; the key ships inside the client, so scores are trust-based. Names are cleaned of control and bidi characters and capped at 16 characters, and the board document is validated and limited on every read.

---

## Offline / Privacy

Core learning is 100% private and offline-capable on both platforms. History, WPM curves, Coach progress and dictionaries stay on the device and move only through user-owned JSON snapshots or an optional LAN sync server. There is no telemetry and no account. The only online call is the weekly leaderboard, from the Coach screen: publishing sends the chosen display name, accuracy and correct-answer count for the current week to a public JSON bin. Without the network, the Coach shows a clear message and everything else keeps working.

---

## Build / Deployment

- **Web:** `npm run lint` (`tsc --noEmit`), `npm run build` (Vite static bundle in `dist/`), 41 tests across 8 suites run with Node's test runner. Optional `node sync-server.mjs` for LAN sync. Leaderboard bin override with `VITE_LEADERBOARD_BIN_ID` and `VITE_LEADERBOARD_BIN_KEY`.
- **Android:** `flutter analyze` (0 errors, 0 warnings), `flutter test` (40 passed, 3 skipped), `flutter build apk --release`. Leaderboard bin override with `--dart-define=LEADERBOARD_BIN_ID=...` and `--dart-define=LEADERBOARD_BIN_KEY=...`.

---

## Final Product

A unified Morse Code learning academy and telemetry suite on web and Android: 9 tabs plus the Daily Coach, 42 palettes, 11 locales, local-first data, optional LAN sync and a shared weekly leaderboard that works from both apps.

Shared weekly leaderboard on the web:

![Web leaderboard](../images/screenshots/web-leaderboard.png)

The same week's ranking on Android after both apps published a score:

![Android leaderboard](../images/screenshots/android-leaderboard.png)

---

## Repository

[https://github.com/mh3nj/relay](https://github.com/mh3nj/relay)
