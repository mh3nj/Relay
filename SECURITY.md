# Security Policy

## Supported versions

Security fixes are evaluated against the latest code on the default branch. The current app release is 3.0.0.

## Reporting a vulnerability

Do not post exploitable issues, tokens, personal backups or personal data in public issues. Use GitHub private vulnerability reporting if it is enabled for the repository, or send a short report to anoushzadparsi@gmail.com. Include the affected file or feature, the impact, steps to reproduce and a possible fix if you have one.

This project is maintained by one person. Response times are not guaranteed.

## What ships in the client

Read this before you treat a key as a secret.

- The weekly leaderboard bin id and write key are part of the web bundle and the APK. Anyone can read them. The board is public and trust-based, so a modified client can publish any score. Every read validates and caps the document, but scores are not proof of work.
- The leaderboard publishes only the display name, weekly accuracy and correct-answer count that the learner chooses to send.
- The LAN sync server uses one bearer token per launch, compares it with a timing-safe function and stores snapshots in `sync-data.json` on the computer that runs it. The token is not saved in snapshots or backups.
- Learning data stays in `localStorage` on web and `SharedPreferences` on Android. Snapshots are plain JSON files that the learner owns.

## Secrets

Never commit environment files, signing keys (`*.jks`, `*.keystore`, `key.properties`), tokens or real learner backups. If a credential leaks, revoke or rotate it with the provider.
