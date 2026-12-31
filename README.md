<div align="center">

  <img src="public/icons/Relay-1.png" alt="Relay app icon" width="104" />

  <h1>Relay</h1>

  <p><strong>Learn Morse code by ear, key by hand, and track the progress.</strong></p>
  <p>A local-first Morse code academy and CW signal workbench for the web and Android.</p>

  <p>
    <img src="https://img.shields.io/badge/version-3.0.0-blue" alt="Version 3.0.0" />
    <img src="https://img.shields.io/badge/React-18-149ECA" alt="React 18" />
    <img src="https://img.shields.io/badge/TypeScript-5.6-3178C6" alt="TypeScript 5.6" />
    <img src="https://img.shields.io/badge/Flutter-3-02569B" alt="Flutter 3" />
    <img src="https://img.shields.io/badge/license-source--available-orange" alt="Source-available license" />
  </p>

</div>

Relay ships as a React web app and a Flutter Android app built on one data model. Both apps use the same storage keys, snapshot format, 42 colour themes and 11 languages, so a learner can start on a desktop browser, continue on a phone, and move progress with a JSON backup or an optional LAN sync server.

There is no account, no telemetry and no backend of our own. Lessons, practice, games and the Daily Coach work offline. The shared weekly leaderboard is the only online feature, and it runs only when the learner publishes or refreshes a score.

![Relay dashboard on the web](docs/images/screenshots/web-dashboard.png)

## Features

| Area | What it does |
| --- | --- |
| Academy | Five-stage Koch roadmap, straight key and dual-paddle keyer studio, QSO radio contacts and a PARIS/Farnsworth timing lab |
| Learn | Step-by-step lessons with 20 WPM characters and 10 WPM gaps, mnemonics, flashcards and the Morse tree explorer |
| Practice | Hear and type, read and type, speed runs, memory mode, endless drill and confusion-pair tracking |
| Daily Coach | A guided session in five phases: warm-up, spaced review, listening, radio copy and sending with key timing feedback |
| Weekly leaderboard | Publish the week's accuracy to a shared board and compare ranks from the web and Android apps |
| Translator and audio | Translation for 13 writing systems, custom dictionaries, WAV export and in-browser audio decoding |
| Games | Morse Invaders, Signal Rush, Morse Match, Decode and Translate, and Emergency Relay |
| Progress | XP, levels, streaks, badges, mastery grid, mistake notebook, calendar heatmap and WPM trend |
| Encyclopedia | Searchable ITU and prosign reference, character artwork and a printable reference PDF |
| Themes and languages | 42 colour themes and 11 languages, with full right-to-left layouts for Persian and Arabic |
| Backup and sync | JSON export and import, clipboard backup, auto backup, a folder the learner picks, and optional LAN sync |

## Screenshots

All screenshots were captured from the current builds at 1440 x 900 for the web and on a 1080 x 2400 Android emulator for the app.

### Web

| Dashboard | Academy | Daily Coach |
| --- | --- | --- |
| ![Web dashboard](docs/images/screenshots/web-dashboard.png) | ![Web Academy](docs/images/screenshots/web-academy.png) | ![Web Daily Coach plan](docs/images/screenshots/web-coach-plan.png) |

| Weekly leaderboard | Progress | Settings |
| --- | --- | --- |
| ![Web weekly leaderboard](docs/images/screenshots/web-leaderboard.png) | ![Web progress](docs/images/screenshots/web-progress.png) | ![Web settings](docs/images/screenshots/web-settings.png) |

| Learn | Practice | Translator |
| --- | --- | --- |
| ![Web Learn](docs/images/screenshots/web-learn.png) | ![Web Practice](docs/images/screenshots/web-practice.png) | ![Web Translator](docs/images/screenshots/web-translator.png) |

| Games | Encyclopedia | Coach session |
| --- | --- | --- |
| ![Web Games](docs/images/screenshots/web-games.png) | ![Web Encyclopedia](docs/images/screenshots/web-encyclopedia.png) | ![Web Coach session](docs/images/screenshots/web-coach-session.png) |

The leaderboard, progress and Coach screenshots use sample learner data for the picture.

### Android

| Dashboard | Academy | Daily Coach | Settings |
| --- | --- | --- | --- |
| ![Android dashboard](docs/images/screenshots/android-dashboard.png) | ![Android Academy](docs/images/screenshots/android-academy.png) | ![Android Daily Coach](docs/images/screenshots/android-coach.png) | ![Android settings](docs/images/screenshots/android-settings.png) |

## Getting started

### Web app

Requirements: a current Node.js LTS release (tested on Node 26) and npm.

```bash
npm install
npm run dev       # development server on port 3000
npm test          # bundles and runs the web test suites
npm run lint      # TypeScript check (tsc --noEmit)
npm run build     # type check and production build in dist/
npm run preview   # serve the production build on port 3000
```

The development and preview scripts bind to all network interfaces so a phone on the same network can open the app with the computer's address.

To point the leaderboard at another JSON bin, set `VITE_LEADERBOARD_BIN_ID` and `VITE_LEADERBOARD_BIN_KEY` at build time.

### LAN sync server (optional)

```bash
npm run sync      # node sync-server.mjs
```

The server listens on HTTP port `3001` and announces itself over UDP port `41234`. Each launch creates a random bearer token and prints it with the local address. Enter the address and token in Settings, LAN Sync on both devices. The snapshot is stored in `sync-data.json` next to the server.

| Variable | Default | Purpose |
| --- | --- | --- |
| `SYNC_PORT` | `3001` | HTTP port |
| `SYNC_UDP_PORT` | `41234` | UDP discovery port |
| `SYNC_DATA` | `sync-data.json` | Snapshot file |
| `SYNC_TOKEN` | random per launch | Fixed bearer token |

Run the server only on a network you trust. It has no user accounts and uses one shared token.

### Android app

The Flutter project builds the Android app at version `3.0.0+1` with package name `com.relay.relay`. It mirrors the web screens and shares the same storage keys and snapshot format. The Android source lives in its own repository at [github.com/mh3nj/Relay-mobile](https://github.com/mh3nj/Relay-mobile).

```bash
cd flutter
flutter pub get
flutter analyze
flutter test
flutter build apk --release
```

The release APK is written to `build/app/outputs/flutter-apk/app-release.apk`. To use another leaderboard bin, pass `--dart-define=LEADERBOARD_BIN_ID=...` and `--dart-define=LEADERBOARD_BIN_KEY=...` to the build.

There is no desktop build. The web app runs in a desktop or mobile browser, and Relay for Android runs on Android devices.

## Project layout

```text
.
├── src/
│   ├── core/            domain engines, storage, sync, coach and leaderboard logic, plus tests
│   ├── screens/         one screen per tab and the Daily Coach screen
│   ├── components/      app shell, navigation and logo
│   ├── i18n/            i18next setup and 11 locale files
│   └── theme/           42 colour palettes
├── public/              icons, branding and artwork
├── docs/
│   ├── case-studies/    portfolio case study, studio case study and the template
│   ├── images/          screenshots used in the docs
│   └── PRIVACY.md       what stays on the device and what leaves it
├── scripts/run-tests.mjs
├── src/**/*.test.ts     web test suites
├── sync-server.mjs      optional LAN sync relay
├── package.json
└── vite.config.ts
```

## Tests

| Target | Command | Current result |
| --- | --- | --- |
| Web | `npm test` | 8 test files, 41 tests passing |
| Android (Flutter) | `flutter test` in the Flutter project | 40 tests passing, 3 skipped (sync server checks that need a running server) |
| Types | `npm run lint` | passes with strict TypeScript |
| Static analysis | `flutter analyze` | 0 errors, 0 warnings |

The web suites cover Academy timing and keyer classification, mastery, Daily Coach planning and grading, leaderboard ranking and publish flow, keyboard shortcuts, palettes, character artwork mapping and locale key parity. The Flutter tests cover the ported core, Daily Coach and leaderboard with the same expected values.

## Architecture

Domain rules live in pure modules under `src/core/` and their Flutter ports under `lib/core/`. The screens subscribe to those modules, and platform adapters handle storage (`localStorage` on web, `SharedPreferences` on Android), audio and files. This keeps the rules testable without a browser or a widget tree, and it keeps both apps on the same behaviour.

Snapshots use one format across platforms: `{ schemaVersion: 2, app: "relay", exportedAt, data }`. Network and backup bookkeeping keys stay out of snapshots.

The weekly leaderboard is one small public JSON document on `jsonstorage.com`. The document keeps 50 entries for each of the last 10 weeks, is validated on every read, and merges scores by device id. The bin write key ships in the client, so the board is public and trust-based. Read [PRIVACY.md](docs/PRIVACY.md) and [SECURITY.md](SECURITY.md) for the details.

## Documentation

- [Technical case study](docs/case-studies/case-study-portfolio.md): architecture, algorithms, bugs found in testing and the fixes.
- [Studio case study](docs/case-studies/case-study-studio.md): shorter product overview for clients and studios.
- [Case study template](docs/case-studies/case-study-template.md): the section structure used for both documents.
- [Privacy and data handling](docs/PRIVACY.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Support](SUPPORT.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

## License

Relay is source-available under the Relay Personal-Use and Non-Commercial Sharing License. It is not an OSI-approved open-source license. Read [LICENSE](LICENSE) before you use, copy, modify or share the project. Commercial licensing requests go to anoushzadparsi@gmail.com.

Third-party packages, fonts and assets keep their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Credits

Developed by Mohsen Jafari ([mh3n.com](https://mh3n.com)) from Dahgan ([dahgan.com](https://dahgan.com)), with brand identity by Parsegan ([parsegan.com](https://parsegan.com)).
