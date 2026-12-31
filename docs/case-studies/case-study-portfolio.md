# Relay: Engineering and Product Case Study (Technical Portfolio)

**Author:** Mohsen Jafari ([mh3n.com](https://mh3n.com))  
**Studio:** Dahgan ([dahgan.com](https://dahgan.com))  
**Brand Identity:** Parsegan ([parsegan.com](https://parsegan.com))  
**Source Repository:** [github.com/mh3nj/relay](https://github.com/mh3nj/relay)

---

## Architecture

Relay is a **local-first Morse Code Academy and CW Signal Engineering Workbench** that ships on two platforms from one data model: a **React web app** and a **Flutter Android app (v3.0.0)**. Both apps use the same storage keys, the same pure domain rules, the same snapshot format and the same 42-theme and 11-locale systems, so a learner can start on the desktop browser, continue on the phone, and move progress between them with a JSON backup or LAN sync.

The code keeps strict separation between pure deterministic domain engines (`src/core/*`, `lib/core/*`) and reactive presentation layers (`src/screens/*`, `lib/screens/*`). Audio synthesis, timing physics, curriculum progression, spaced repetition, the Daily Coach planner and the weekly leaderboard all live in pure modules that are tested directly under Node or `flutter test` with no DOM, AudioContext or widget mocks.

- **Pure Domain Core (web `src/core/`, Flutter `lib/core/`):** Timing derivations (`morse.ts` / `morse.dart`), Koch curriculum and keyer classification (`academyEngine.ts`), binary prefix tree (`morseTree.ts`), weighted drill selection (`practiceEngine.ts`), spaced-repetition tiering (`mastery.ts`), 16-bit PCM WAV synthesis (`audioEngine.ts`), hybrid 13-script transliteration (`transliteration.ts`), **Daily Coach** (`coach.ts` / `coach.dart`), **weekly leaderboard** (`leaderboard.ts`, `leaderboardClient.ts` / `leaderboard.dart`), XP, streaks, badges, session log and snapshots.
- **Platform Adapters (web):** WebAudio oscillator and bandpass QRM noise scheduler (`audioPlayer.ts`), RMS-envelope WAV decoder (`audioDecoder.ts`), CSS-variable theme engine (`ThemeContext.tsx`), namespaced persistence (`db.ts`, `relay:kv:*`), File System Access backup writer (`syncedFolder.ts`), lazy-loaded jsPDF reference export (`exportUtils.ts`).
- **Platform Adapters (Flutter):** `audioplayers` playback and scheduling (`morse_audio_player.dart`), `shared_preferences` key-value store (`db.dart`), `provider` controllers, `file_picker` / `share_plus` backup export and import, Material 3 theme controller (`theme_controller.dart`).
- **Optional LAN Sync (bundled, no cloud):** `sync-server.mjs` is a small Node HTTP relay (`/snapshot`, `/health`) with a bearer token, UDP broadcast discovery on port `41234` and a persisted `sync-data.json`. The web app (`sync.ts`), the Flutter app (`sync.dart`) and the mobile web build all read and write the same snapshot format (`schemaVersion: 2`, `{ schemaVersion, app: "relay", exportedAt, data }`).
- **One Shared Online Service:** the weekly leaderboard uses a free public JSON bin on `jsonstorage.com`. There is no server of ours: the app reads the bin with `GET`, merges its own score, and writes it back with `PUT` plus a bin key.
- **Adaptive Responsive Shell (`Shell.tsx`, `tab_shell.dart`):** A 9-tab workspace with a persistent sidebar on desktop (`≥768px`) and a bottom navigation rail on mobile (`<768px`), with automatic RTL layout flipping (`dir="rtl"`) for Persian and Arabic. The Daily Coach opens as its own view from the Dashboard instead of taking a tenth tab.

---

## Stack

**Web app**

- **Languages:** TypeScript 5.6 (strict mode), CSS3 custom properties, SVG vector paths
- **Frameworks:** React 18.3, Vite 6.0, Tailwind CSS 4.0 (`@tailwindcss/vite`)
- **Libraries:** `i18next` 24 + `react-i18next` 15 (11 locales), `lucide-react`, `jspdf` 4.2 (loaded only when a PDF reference is exported), native Web Audio API
- **Database / Storage:** Local-first key-value store over `window.localStorage` (`relay:kv:*`), with JSON snapshot export/import, automatic local backup and optional LAN sync
- **Infrastructure:** Static SPA bundle (`dist/`) that runs offline on any static host, plus the optional `node sync-server.mjs` for LAN sync

**Android app (Flutter)**

- **Language / SDK:** Dart 3 (SDK `>=3.3.0 <4.0.0`), Flutter, Material 3, app version `3.0.0+1`
- **Packages:** `provider`, `shared_preferences` (Android backend pinned to `2.4.27`), `audioplayers`, `http`, `file_picker`, `share_plus`, `path_provider`, `path`, `flutter_localizations`
- **Storage:** the same key-value names as the web app, so a snapshot moves between web and Android without translation
- **Output:** release APK, `com.relay.relay`

**Shared contracts**

- **Storage keys:** `learnProgress`, `totalXp`, `activeDays`, `dailyChallenge`, `sessionLog`, `customDictionaries`, `audioDefaults`, `themeName`, `language`, `coachState`, `leaderboardProfile`, and more
- **Snapshot:** `{ schemaVersion: 2, app: "relay", exportedAt, data }`; `aiSettings`, `autoBackupSnapshot` and `lastAutoBackupAt` are never included
- **Coach state:** `{ schemaVersion: 1, srs, plan, week, challenge }`
- **Leaderboard document:** `{ v: 1, weeks: { "2026-W53": [ { id, name, accuracy, correct, at } ] } }`

---

## Core Features

1. **Structured Morse Academy (`AcademyScreen`):**
   - **Curriculum Roadmap:** 5-stage Koch mastery tracks (Foundations to Operator Fluency) wired to live character accuracy statistics with deep links into targeted drills.
   - **Telegraph Keyer Studio:** Dual-mode live key supporting Straight Key (`Space` or pointer hold) and Iambic Dual Paddle (`ArrowLeft` / `ArrowRight` or touch paddles) with real-time sidetone, pulse oscilloscope strip, measured WPM, rhythm score and automatic ITU decoding.
   - **QSO Radio Contact Simulator:** 5 amateur radio contacts (CQ response, RST 599 exchange, QRS slow-down, SOTA `/P`, sign-off) with bandpass QRM noise, head-copy text concealment, hints and token-level reply grading.
   - **Timing & Farnsworth Physics Lab:** Live breakdown of exact millisecond durations (`1u` dit, `3u` dah, `1u` intra-character, `3u` inter-character, `7u` word spacing) with Farnsworth stretch visualisation and synchronized audio.
2. **Guided Learn & Adaptive Practice:** Inline WPM control (`5–35 WPM`), millisecond pulse classification (`DIT`/`DAH`), mnemonics, flashcards, hear-and-type, read-and-type, speed runs, memory mode, endless drill, confusion-pair tracking and the interactive binary **Morse Tree Explorer**.
3. **Daily Coach (new):** A guided daily session in five phases: weak-letter warm-up, spaced review, head-copy listening with hidden text, radio callsign and signal-report copy, and sending with key timing feedback. Around it sit a weekly report card, weekly missions that pay XP, a shareable weekly challenge code, a **shared weekly leaderboard** and a 5-chapter story campaign tied to lesson progress. Progress is saved under `coachState`, so backups and sync carry it between web and Android.
4. **13-Script Translator & Custom Dictionaries:** Bi-directional plain text to Morse to WAV export with greedy hybrid lexicon transliteration (Persian, Arabic, Korean, Japanese, Russian, Chinese Pinyin, German, French, Spanish, Turkish, Greek, Hebrew), dictionary import/export and an offline `.wav` audio decoder.
5. **Encyclopedia & Printable Reference:** Filterable ITU/prosign reference and character artwork cards, plus a printable Morse reference PDF generated in the browser with lazy-loaded jsPDF.
6. **CW Arcade & Analytics:** 5 games (Morse Invaders, Signal Rush, Morse Match, Decode & Translate, Emergency Relay), XP and streak progression, badges, daily challenge, confusion-pair notebook, session log, calendar heatmap and WPM trend charts.
7. **42-Theme Studio & Full 11-Locale i18n:** 8 Relay palettes plus 34 Mh3nj VS Code themes (17 families in light and dark), dynamic Parsegan logo tinting, and full localisation across `en`, `fa`, `de`, `ko`, `zh`, `ja`, `ar`, `es`, `fr`, `ru` and `tr`. Both web and Flutter carry the same 42 palettes and the same 11 locale files (byte-identical JSON).
8. **Sync & Backup:** JSON snapshot export/import, copy/paste backup, automatic local backup, "save to cloud-synced folder" (File System Access API on web; file picker and share sheet on Android), and optional LAN sync through the bundled Node relay. Sync compares revisions, shows a conflict notice when both sides changed, and merges at key level.
9. **Shared Weekly Leaderboard (new):** The weekly challenge code can still be shared and compared by hand, and it now also feeds a real weekly ranking. Each app publishes the learner's weekly accuracy and correct-answer count to the shared board, shows the ranked list for the current week and highlights the learner's own row. Ranking is accuracy first, then more correct answers, then the earlier score. The board keeps the top 50 per week and the last 10 weeks, and every read passes through a validator that drops bad entries.

---

## UI / UX

Relay rejects playful pill-badge clutter in favour of a disciplined **instrumentation workspace**:

- **Typographic Hierarchy:** `Plus Jakarta Sans` for display headings, `DM Sans` for prose across Latin and extended scripts, and `JetBrains Mono` with `.tabular-nums` on every WPM readout, millisecond timer, XP counter and Morse sequence (`·` / `—`), so live counters never cause layout jitter.
- **Dynamic Parsegan Identity (`AppLogo.tsx`):** Exact vector paths from the Parsegan master assets, bound to `var(--on-surface)` and `var(--primary)` so the brand mark adapts to all 42 palettes.
- **Browser & Android Parity:** Every Academy lab, theme filter and keyboard/touch control works on `1440px` browser sidebars and `390px` mobile viewports with no horizontal overflow and large touch targets.
- **Calm, Labeled States:** The Coach and leaderboard never hide errors or invent data. An unreachable leaderboard shows a clear message next to the Refresh button; an empty week says so; a finished session says "come back tomorrow". The layout uses wrapping headers and truncation so long translations and names never squeeze titles or send rows off screen.
- **Right-to-Left and CJK:** Full mirroring for Persian and Arabic on both platforms, plus CJK, Cyrillic, Greek and Hebrew transliteration.

Web Coach plan:

![Web Daily Coach plan](../images/screenshots/web-coach-plan.png)

Android Dashboard with the Coach entry card:

![Android dashboard with the Daily Coach card](../images/screenshots/android-dashboard.png)

---

## Components

**Web (`src/`)**

- `Shell.tsx`, `navigation.tsx`: 9-tab navigation (Dashboard, Academy, Learn, Practice, Translator, Games, Progress, Encyclopedia, Settings), desktop rail, mobile bottom bar, RTL flipping, footer attribution.
- `AcademyScreen.tsx`: Segmented 4-workbench container (Curriculum, Keyer Studio, QSO Radio, Timing Lab) driven by `academyEngine.ts`.
- `DashboardScreen.tsx`: Mastery, streak, XP level, due reviews, daily challenge, "Open Daily Coach" card and quick actions.
- `CoachScreen.tsx`: Today's plan, task runner (letter, word, callsign, signal report, send), weekly report, missions, challenge code, leaderboard, story campaign.
- `LearnScreen.tsx`, `PracticeScreen.tsx`, `TranslatorScreen.tsx`, `GamesScreen.tsx`, `ProgressScreen.tsx`, `EncyclopediaScreen.tsx`.
- `SettingsScreen.tsx`: 42-palette grid with search and family filters, language, audio and timing, accessibility, backup, LAN sync, shortcuts.
- Core modules: `coach.ts`, `leaderboard.ts`, `leaderboardClient.ts`, `sync.ts`, `snapshot.ts`, `syncedFolder.ts`, `useAutoBackup.ts`, `exportUtils.ts`, `charImages.ts`, among 53 files in `src/core/`.

**Flutter (`lib/`)**

- `tab_shell.dart` + `tab_navigation_controller.dart`: 9-tab Material 3 shell.
- `screens/`: `dashboard_screen.dart`, `academy_screen.dart`, `learn_screen.dart`, `practice_screen.dart`, `translator_screen.dart`, `games_screen.dart`, `progress_screen.dart`, `encyclopedia_screen.dart`, `settings_screen.dart`, `coach_screen.dart`.
- `core/`: 45 Dart modules mirroring the web engines (`coach.dart`, `leaderboard.dart`, `sync.dart`, `morse.dart`, `mastery.dart`, `practice_engine.dart`, `transliteration.dart`, `backup.dart`, `theme_controller.dart`, ...).
- `widgets/settings/`: Appearance, Audio & Timing, Accessibility, Data & Backup, LAN Sync, Keyboard Shortcuts, Language sections.

---

## Data Flow

```text
User Input (Keyboard Space/Arrows | Pointer Hold | File Upload | Drill Answer | Coach Answer)
   │
   ├─► Pure Domain Engines (both platforms)
   │      ├─ Keyer hold (ms) ──► classifyKeyPress() ──► "." | "-" + accuracy + WPM estimate
   │      ├─ Coach answer    ──► gradeCoachTask()   ──► SRS due date + weekly counters + plan index
   │      │                       └─ send task      ──► keyFeedback() ──► good / long / short %
   │      ├─ Weekly score    ──► makeLeaderboardEntry() ──► mergeLeaderboardEntry() ──► ranked list
   │      ├─ Learner answer  ──► mastery.ts / xp.ts / streak.ts ──► tiers + confusion pairs + XP
   │      ├─ Phrase + WPM    ──► timingForWpm() ──► millisecond tone/silence schedule
   │      └─ Snapshot        ──► buildSnapshot() / merge ──► key-level merge on conflict
   │
   ├─► Platform Adapters
   │      ├─ audioPlayer.ts / morse_audio_player.dart ──► oscillator + QRM noise (hardware clock)
   │      ├─ audioEngine.ts ──► 44.1 kHz 16-bit mono PCM WAV Blob
   │      ├─ db.ts / db.dart ──► localStorage "relay:kv:*" / SharedPreferences
   │      └─ leaderboardClient.ts / leaderboard.dart ──► GET jsonstorage.com bin ──► merge ──► PUT (X-Bin-Key)
   │
   └─► Reactive Subscribers (ThemeContext / ThemeController, controllers, i18next)
          └─► CSS variables or Material 3 ThemeData + re-render
```

---

## Algorithms

### 1. PARIS & Farnsworth Timing Solver (`timingForWpm`)

Morse speed is calibrated around the 50-unit word `PARIS`: `ditMs = 1200 / wpm`. With **Farnsworth spacing**, character elements and intra-character gaps (`31` units per word) stay at the fast target `wpm`, while the remaining `19` inter-character and word-spacing units absorb the extra delay needed for the slower `farnsworthWpm`:

$$\text{spacingUnitMs} = \frac{\max\left(50 \cdot \frac{1200}{w_{\text{eff}}} - 31 \cdot \frac{1200}{w_{\text{char}}},\; 19 \cdot \frac{1200}{w_{\text{char}}}\right)}{19}$$

New learners now start at **20 WPM character speed with gaps like 10 WPM**, which keeps authentic character rhythm while giving time to copy.

### 2. Keyer Classification, Adaptive WPM and Send Timing Feedback

- **Keyer studio (`classifyKeyPress`, `estimateKeyedWpm`):** Each key-up measures hold time against `(ditMs + dahMs) / 2`; accuracy scales with deviation from the ideal duration; rolling WPM divides ITU units across the last 12 elements by elapsed tone time.
- **Coach send tasks (`keyFeedback`):** Each press is compared to the expected dit or dah length. A ratio within `0.6–1.55` counts as good; outside it the learner sees "long +N%" or "short -N%", per element. A pressed sequence stops at the first element that cannot match the target code and is graded wrong at once, so the learner is never stuck.

### 3. Daily Coach Planner and Spaced Review

- **Deterministic plan (`buildTasks`):** The day's task list is seeded by `hash(dateKey + "|" + week.sessions)` through `mulberry32`, so the same day and data give the same plan again. Warm-up picks weak letters (accuracy under 0.9), confused pairs, due reviews, then random reached letters. Review picks due, confused, weak, then the rest. Listening uses random groups of 3–4 reached letters. Radio builds a callsign inside a CQ call and a signal report (`599` or `5NN`) inside a short exchange. Sending picks weak and confused letters.
- **Spaced repetition (`gradeCoachTask`, `srsIntervalDays`):** Correct answers advance the symbol through intervals of 1, 3, 7 and 21 days. A wrong answer resets the streak and sets a retry 10 minutes later. Skipping a task advances the plan without counting an answer or touching review data.
- **Weekly report and missions:** Weekly counters (sessions, correct, total) roll over on ISO week change; missions (active days, sessions, correct answers) are claimable once per week for XP; the report aggregates the session log, active days, weakest letters and due count.

### 4. Shared Weekly Leaderboard (`leaderboard.ts` / `leaderboard.dart`)

- **Ranking:** accuracy descending, then correct answers descending, then earlier submission, then name and id for a stable order.
- **Validation on every read (`normalizeLeaderboardDoc`):** weeks must match `YYYY-Wnn`; ids must match `[A-Za-z0-9_-]{4,40}`; names are stripped of control and bidirectional-override characters, whitespace is collapsed, and names are cut to 16 characters; accuracy is clamped to `0–100`; correct answers are clamped to `0–100000`; duplicate ids keep the better score; each week is capped at 50 entries and only the 10 newest weeks are kept.
- **Publish (`pushLeaderboardEntry`):** `GET` the shared document, merge this player's entry (the same device id replaces its old score), `PUT` the whole document with `X-Bin-Key`, return the merged week. The same device id is stored once under `leaderboardProfile` and survives in backups, so a learner keeps one row across edits.

### 5. Hybrid Abjad Lexicon + Greedy Transliteration (`transliterateHybrid`)

Persian and Arabic omit short vowels in everyday writing, so plain substitution would turn `سلام` into `SLM`. Relay runs two stages: common words resolve through curated phonetic lexicons (`PERSIAN_LEXICON`, `ARABIC_LEXICON` to `SALAM`), while unseen words fall back to a greedy longest-match table (`SH`, `KH`, `GH`, `AA`) before ITU encoding.

### 6. Envelope RMS Audio Decoder (`decodeMorseAudioFile`)

Uploaded recordings are decoded with `AudioContext.decodeAudioData()`, cut into **10 ms** frames and reduced to RMS energy values. Adaptive thresholding (`0.25 * maxEnergy`) segments tone and silence runs, short and long tones are split at `(minTone + maxTone) / 2`, letter gaps at `>= 2.1 * estDit` and word gaps at `>= 5 * estDit`, then tokens map through `MORSE_TO_CHAR` with a confidence score.

### 7. Snapshot Merge for LAN Sync

A snapshot is the full `relay:kv:*` store minus network and backup bookkeeping keys. On sync, the app compares the last-seen revision with the server, sends its local snapshot when the server is stale, and pulls when the remote is newer. If both sides moved, the merge works key by key: identical keys stay, changed keys are ordered by the newest value, and shared keys that both sides changed trigger a conflict prompt instead of a silent overwrite.

---

## Performance

- **Audio scheduling jitter:** Tone envelopes (`5 ms` linear fade) are scheduled on the WebAudio hardware clock (`ctx.currentTime + 0.015`), keeping acoustic timing independent of JavaScript frame drops; Flutter uses the native `audioplayers` scheduler with the same timing model.
- **Unit test speed:** 41 web assertions across 8 suites (timing, mastery, coach, leaderboard, shortcuts, palettes, character maps, locale parity) finish in a few seconds under Node 26; 40 Flutter tests plus 3 skipped server tests finish in about 2 seconds.
- **Theme switching latency:** Any of the 42 palettes applies its CSS variables synchronously on `document.documentElement.style` with no stylesheet rebuild or tree unmount; Flutter swaps `ThemeData` through `ThemeController`.
- **Leaderboard size:** The capped shared document stays small (50 entries × 10 weeks, roughly 50 KB at the cap against the bin's 100 KB limit), and the full list is read and written in one round trip pair.
- **Build times:** Web `tsc --noEmit` plus Vite production build completes in about 4–5 seconds on the project machine; Flutter release APK build completes in about 30–55 seconds.

---

## Optimization

1. **Automated Theme Contrast Derivation:** The 34 Mh3nj VS Code themes were compiled into `mh3njPalettes.ts` with W3C relative luminance calculation (`contrastOn`), so `onPrimary`, `onSecondary` and `onError` always stay readable regardless of the editor theme's token colours. The same 42 palettes are mirrored in `lib/theme/palettes.dart`.
2. **Pre-Computed Binary Tree Caching (`getMorseTree`):** The 62-symbol ITU tree builds lazily once and caches its root, giving `O(L)` navigation (`L ≤ 6`) in the Keyer and the Morse Tree Explorer.
3. **Pure PCM Synthesis Splitting:** Raw sample math (`renderTone`, `encodeWav`, manual bit-shift base64) is separate from `AudioContext`, removing platform lock-in and polyfill dependencies.
4. **Lazy PDF Chunk:** `exportUtils.ts` imports `jspdf` only when the reference PDF is requested, keeping the initial bundle light.
5. **One Engine, Two Runners:** The Coach, leaderboard, sync snapshot and mastery rules were written once per language with identical field names and covered by mirror tests, so a rule change lands on both platforms with the same expected values.
6. **No Mocked Network in Logic Tests:** Leaderboard merge and publish tests inject a fake `fetch` (web) or `MockClient` (Flutter), so the request order, headers and merged document are verified without touching the live bin.

---

## Problems

1. **ITU Extended Latin Code Collisions:** `Ä` and `Æ` share `.-.-`; `Å` and `À` share `.--.-`. JavaScript object insertion order made `MORSE_TO_CHAR` and `morseTree.ts` disagree silently.
2. **VS Code Alpha-Tint Button Contrast Inversion:** In themes such as *Kahroba Dark*, VS Code stored translucent amber tints (`#ecbe831f`) with white labels. Stripping alpha to opaque `#ecbe83` produced unreadable white-on-gold buttons.
3. **Keyer Race Conditions on Rapid Replay:** Overlapping timeouts and unstopped `AudioScheduledSourceNode` handles caused phantom highlights and stale `onDone` callbacks when keys were tapped quickly or WPM changed mid-phrase.
4. **Domain Type Drift (`SymbolStat` Scale):** Early telemetry mixed integer error counters and `0..100` assumptions with `SymbolStat` (`attempts`, `correct`) returning `0..1` ratios.
5. **Coach Feedback Followed the Wrong Task:** Grading advances the plan index, so the runner rendered the next task with the previous task's feedback. On Flutter the next tap sometimes did not repaint, so the old feedback seemed to stick.
6. **Sending Task Dead End:** In a Coach send task, a pressed element that did not match the target code kept waiting for more elements and could never complete. The learner had to skip.
7. **Flutter Squeezed Title on Finished Plan:** When the plan was done, a long "done today" message in the same row crushed the "Today's plan" title into a narrow column on German text.
8. **Flutter Release Crash Resetting All Data:** `shared_preferences_android` 2.5.0 switched to JNI bindings that threw `NoSuchMethodError` for every key-value call in the release APK. Theme, language, lesson progress, XP and streaks silently reset on every launch.
9. **Week Key Ignored Injected Time:** `normalizeCoachState` on Flutter defaulted a missing week from the real clock instead of the `nowMs` argument, so tests and saved-state migrations could land in the wrong week.
10. **Translation Placeholders Not Filled:** The first leaderboard score text used `{accuracy}` while both i18next and the Flutter locale controller replace `{{accuracy}}`. The UI showed that literal text.
11. **Free JSON Bin Constraints:** The leaderboard bin needs an API key to write, expires after 30 days without a write and has a 100 KB cap. The write key must live in the client, so the board is public and trust-based, and two simultaneous publishes can overwrite each other.

---

## Debugging

- **Deterministic Unit Assertions:** Node `node:test` suites and Flutter tests isolated timing and progress math (`computeStageProgress`, `classifyKeyPress`, `evaluateQsoReply`, `gradeCoachTask`, `keyFeedback`, leaderboard rank and merge) before UI integration, catching the `0..1` accuracy mismatch and the week-key default.
- **Token-Monotonic Playback Auditing:** Instrumenting `playMorse` showed that shared mutable timer arrays fired callbacks from cancelled runs; a `playToken` guard around every `setTimeout` removed ghost callbacks.
- **Real Device and Browser Passes:** Headless Chromium at `1440×900` and `390×844` checked RTL alignment, overflow and canvas transitions. On a real Android emulator I walked the Coach plan, answered a letter, revealed and answered a listening task, sent a letter with timing chips, finished the plan, read the weekly report, and checked the story button. A second emulator session with airplane mode on and off tested the leaderboard error state and recovery.
- **Live Two-Device Leaderboard Check:** I published "Maria" from the web page, confirmed the Flutter app loaded it from the internet, published "Leon" from the emulator, confirmed the web page re-ranked both, and then checked the shared bin JSON directly. That exposed the literal `{accuracy}` placeholder and a contradictory "no scores yet" line under the offline error, both fixed the same pass.
- **Release-Only Fault Isolation:** The data-reset crash existed only in release builds. Reading the Android log and the package changelog pointed to the new JNI backend; pinning `shared_preferences_android` to `2.4.27` and documenting the reason in `pubspec.yaml` fixed it.

---

## Solution

- **Explicit Collision Table (`AMBIGUOUS_MORSE_CODES`):** Canonical winners (`".-.-": "Ä"`, `".--.-": "Å"`) declared once and forced onto tree nodes after insertion, keeping string decoding and tree traversal identical.
- **Luminance-Computed `onPrimary`:** Replaced scraped VS Code foreground strings with WCAG luminance selection (`luminance(bg) > 0.42 ? "#141416" : "#ffffff"`).
- **Token-Guarded Audio Teardown:** `stopMorse()` increments `playToken`, clears pending timers and stops/disconnects active oscillators and noise sources before scheduling new playback.
- **Graded Task Held Until Next:** The runner keeps showing the graded task until the learner presses Next, the header shows the number of the task on screen, and the Flutter next handler repaints before playing the next prompt.
- **Immediate Wrong-Element Grading:** A send press that cannot match the target code is graded wrong at once, and the feedback shows each element's timing chip.
- **Wrapping Plan Header:** The finished-plan message moved into a `Wrap`, so the title stays readable in every language.
- **Pinned Android Storage Backend:** `shared_preferences_android: 2.4.27` via `dependency_overrides`, with the reason in a comment next to it.
- **Time-Aware Normalisation:** `normalizeCoachState` builds the default week from `nowMs`, matching the web engine.
- **One Placeholder Format:** All interpolated coach keys use `{{name}}`, checked by the locale parity tests and the score text verified in both apps.
- **Validated, Capped, Merged Board:** Every board read passes through `normalizeLeaderboardDoc`; writes merge by device id before upload; the UI shows a clear error with a Refresh button when the network is missing and never shows both an error and an empty-board message.

---

## Compatibility

- **Web:** Windows, macOS, Linux, iOS/iPadOS and Android through any modern browser; Chromium (Chrome, Edge, Brave, Arc), Firefox, Safari 16+ (Web Audio API, CSS custom properties). "Save to synced folder" uses the File System Access API and appears only where the browser supports it.
- **Android App:** Built with Flutter, package `com.relay.relay`, version `3.0.0+1`. Uses HTTPS only for the leaderboard and plain HTTP on the local network for LAN sync.
- **LAN Sync Server:** `node sync-server.mjs` on the desktop with Node (tested on Node 26), HTTP port `3001` by default, UDP discovery `41234`, token authentication, data in `sync-data.json`.
- **Hardware:** Physical keyboards (`Space` straight key, `ArrowLeft`/`ArrowRight` dual-paddle, shortcuts), touchscreens, standard audio output.
- **Localisation:** Full 11-language coverage on both platforms, RTL mirroring for `fa` and `ar`, and CJK, Cyrillic, Greek and Hebrew transliteration.
- **Shared Data:** Web and Android use the same storage keys and the same snapshot format (`schemaVersion: 2`), so a backup or a LAN sync moves Coach, leaderboard profile, progress, themes and language between platforms.

---

## Security

- No `eval()`, dynamic code execution or raw HTML injection (`dangerouslySetInnerHTML`); SVG geometry and localised strings render through JSX or Flutter widgets.
- External links enforce `rel="noopener noreferrer"`, and Flutter opens links through the platform browser.
- Uploaded `.wav` files are decoded in memory by the native audio sandbox and never uploaded.
- The LAN sync server compares its bearer token with `timingSafeEqual`, binds only on the local network, and keeps the token and sync URL out of the `relay:kv:` namespace so they never appear in snapshots or backups.
- The leaderboard bin is public read and key-protected write. The write key ships inside the client, so it is **not a secret**: the board is trust-based, the app validates and caps every document, and the docs state plainly that a modified client could post an arbitrary score. The bin id and key can be replaced at build time (`VITE_LEADERBOARD_BIN_ID` / `VITE_LEADERBOARD_BIN_KEY`, or `--dart-define=LEADERBOARD_BIN_ID=...` / `LEADERBOARD_BIN_KEY=...`).
- Display names on the board are public. They are cleaned of control and bidi characters and limited to 16 characters before upload.

---

## Offline / Privacy

- **Core Learning Is Fully Local:** Lessons, Academy labs, drills, games, Daily Coach, history and settings live in `localStorage` on web and `SharedPreferences` on Android. The two network features are optional: LAN sync (only to a server on your own network) and the weekly leaderboard (only when the learner publishes or refreshes).
- **No Telemetry, No Accounts:** No analytics beacons, no login, no ad SDK. The only outbound request in normal use is the leaderboard read/write to `jsonstorage.com`, and only from the Coach screen.
- **User-Owned Backups:** JSON snapshots stay in the learner's hands: file download, clipboard, auto-backup slot, or a folder the learner picks.
- **Leaderboard Privacy Note:** Publishing sends the chosen display name, accuracy and correct-answer count for the current week to the public bin. The name field is free text, the app keeps it locally for reuse, and nothing else leaves the device.

---

## Build / Deployment

**Web**

```bash
npm install
npm run dev       # local dev server on :3000
npm run lint      # tsc --noEmit (strict)
npm run build     # tsc --noEmit && vite build -> dist/
node sync-server.mjs   # optional LAN sync relay on :3001
```

- 8 test suites (41 assertions) cover Academy timing, mastery, Daily Coach, leaderboard ranking and publish flow, shortcuts, palettes, character artwork mapping and locale key parity across all 11 locales. With Node 26 the locale test runs directly under `node --test`; suites with extensionless imports are bundled with esbuild and then run under `node --test`.

**Android (Flutter)**

```bash
flutter pub get
flutter analyze                 # 0 errors, 0 warnings
flutter test                    # 40 passed, 3 skipped (server tests)
flutter build apk --release     # build/app/outputs/flutter-apk/app-release.apk
```

- 4 test files cover the ported core (18 tests), Daily Coach (13), leaderboard (9) and sync server expectations (3, skipped without a bundled server).
- Leaderboard target override: `--dart-define=LEADERBOARD_BIN_ID=... --dart-define=LEADERBOARD_BIN_KEY=...`.

---

## Final Product

- **Web App:** Static SPA (`dist/`) with 9 tabs plus the Daily Coach view, 42 palettes, 11 locales, local-first data, JSON backup, optional LAN sync and the weekly leaderboard.
- **Android App:** Material 3 Flutter build (`app-release.apk`) with the same 9 tabs, Daily Coach, sync and leaderboard, verified on an Android emulator in German, English and RTL tests on web.
- **Optional LAN Sync Relay:** `sync-server.mjs` for desktop-to-phone sync with UDP discovery.

Web weekly leaderboard (shared board, Spanish UI):

![Web weekly leaderboard](../images/screenshots/web-leaderboard.png)

Android leaderboard after publishing a score and receiving another device's score:

![Android weekly leaderboard](../images/screenshots/android-leaderboard.png)

Android finished Coach plan:

![Android finished Coach plan](../images/screenshots/android-coach-done.png)

---

## Repository

**Source Code:** [https://github.com/mh3nj/relay](https://github.com/mh3nj/relay)  
**Developed by:** Mohsen Jafari ([mh3n.com](https://mh3n.com)) from Dahgan ([dahgan.com](https://dahgan.com)) with brand identity by Parsegan ([parsegan.com](https://parsegan.com)).
