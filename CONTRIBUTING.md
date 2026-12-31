# Contributing to Relay

Contributions are welcome for review. The maintainer decides whether to accept, revise or decline a submission.

## Before you start

1. Read [LICENSE](LICENSE) and check what the personal-use and non-commercial terms allow.
2. Search existing issues and pull requests to avoid duplicate work.
3. Open an issue for a large change before you write code.
4. Never commit API keys, tokens, personal backups, snapshots or private data.

## Development setup

Requirements: Node.js 20 or newer with npm, and Flutter 3.24 or newer with the Android SDK for the app.

Web app:

```bash
npm install
npm run dev
```

Flutter project:

```bash
flutter pub get
flutter run
```

## Checks before a pull request

| Target | Command |
| --- | --- |
| Web tests | `npm test` |
| Web type check | `npm run lint` |
| Web build | `npm run build` |
| Flutter analysis | `flutter analyze` |
| Flutter tests | `flutter test` |

Run the checks that cover your change. If a check cannot run on your machine, say so in the pull request.

## Pull requests

- Keep one pull request on one topic.
- Describe the problem, the change and any trade-offs.
- Add or update tests when a rule in `src/core/` or `flutter/lib/core/` changes.
- Keep the web and Flutter engines in step when shared behaviour changes, and keep the locale files in both apps identical.
- Update translations for every new user-facing string.
- Do not commit build output, logs, `sync-data.json`, local environment files or signing keys.
- Keep keyboard access, reduced motion, right-to-left layout and mobile widths working.

## Licensing of contributions

Submit only work you wrote or have permission to submit. By sending a pull request you confirm you have the right to submit it and agree that it can be used, changed and shared as part of Relay under [LICENSE](LICENSE). Do not send third-party material unless its license allows this.

## Reporting bugs

Use GitHub Issues for reproducible bugs. Include the browser or Android version, steps to reproduce, expected result and actual result, with personal data removed. Report security problems through [SECURITY.md](SECURITY.md).
