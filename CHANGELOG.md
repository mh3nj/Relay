# Changelog

Notable changes to Relay. Version 3.0.0 is the current version for web and Android.

## [3.0.0] - 2026-12-31

### Changed

- Aligned the web app and the Flutter Android app at version `3.0.0`, with Android build number `3.0.0+1`.
- Split the Flutter Android project into its own repository at [github.com/mh3nj/Relay-mobile](https://github.com/mh3nj/Relay-mobile). This repository holds the web app and shared documentation.
- Updated README, security policy, case studies and repository ignore rules for the 3.0.0 release.
- Made the platform scope explicit: Relay ships as a React web app and a Flutter Android app. There is no desktop build.

### Removed

- Removed generated build output, local tool folders, duplicate lockfiles, IDE files and build logs from version control.

## [2.0.0] - 2026-12-31

### Added

- Daily Coach on web and Android: a guided five-phase session with warm-up, spaced review, listening copy, radio copy and sending with key timing feedback.
- Weekly report, weekly missions with XP rewards, a shareable challenge code and a five-chapter story campaign in the Daily Coach.
- Shared weekly leaderboard for the challenge code. Scores publish to a public JSON bin and rank by accuracy, then correct answers, then the earlier score. The board keeps 50 entries for each of the last 10 weeks.
- Personal leaderboard name and device id saved under `leaderboardProfile` and carried in snapshots.
- 13 new coach keys across all 11 locale files in both apps.
- Repository documentation: README with fresh screenshots, contributing guide, security policy, code of conduct, support guide, privacy guide, third-party notices, changelog, `.gitignore`, `.gitattributes` and a web test runner.

### Changed

- New learners start at 20 WPM characters with gaps like 10 WPM.
- Web and Flutter locale files stay byte identical.
- The Daily Coach card sits on the Dashboard, and the Coach opens as its own view.
- Web app version is 2.0.0 to match the Android app.

### Fixed

- The Daily Coach kept the graded task on screen until Next, and the header shows the number of the task on screen.
- The Flutter Coach next handler repaints before it plays the next prompt.
- A wrong key press in a sending task grades at once with a timing chip for each element.
- The Flutter finished-plan title wraps on long translations instead of squeezing the header.
- The Flutter story button moves to the Learn tab before it closes the Coach.
- `shared_preferences_android` is pinned to 2.4.27 in `pubspec.yaml` because 2.5.0 crashed on release builds and reset saved data.
- `normalizeCoachState` on Flutter builds the default week from the injected time.
- Leaderboard score strings use `{{name}}` placeholders, matched by locale parity tests.
- The leaderboard error state no longer shows an empty-board line below it.

## Earlier work

- 9-tab workspace with 42 themes and 11 languages on web and Android.
- Academy: curriculum roadmap, keyer studio, QSO radio simulator and timing lab.
- Practice modes, games, translator, encyclopedia, progress analytics, JSON backup and LAN sync.
