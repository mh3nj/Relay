# Privacy and Data Handling

Relay works locally on the device. There is no Relay account, no analytics SDK and no advertising. This page lists what is stored, what can leave the device and when.

## Data stored on the device

Web stores app data in `localStorage` under the `relay:kv:` prefix. Android stores the same keys in `SharedPreferences`. The keys hold lesson progress, symbol statistics, confusion pairs, XP, active days, session log, daily challenge, custom dictionaries, audio defaults, theme, language, Daily Coach state, keyboard shortcuts and the leaderboard profile.

Browser storage belongs to the browser profile and site address. Clearing site data, removing the profile, eviction under storage pressure or losing the device can remove it. Export a JSON backup from Settings before you clear anything.

## Data that leaves the device

| Feature | When it runs | What it sends |
| --- | --- | --- |
| Shared weekly leaderboard | Only when the learner presses Publish my score or Refresh in the Daily Coach | Publishing sends the display name, weekly accuracy and correct-answer count to `jsonstorage.com`. Refresh reads the public board. |
| LAN sync | Only when the learner connects from Settings, LAN Sync | Sends a full snapshot (all keys above except network and backup bookkeeping keys) to a server on the local network. That server stores it in `sync-data.json`. |
| Google Fonts (web only) | When the web page loads | A request to `fonts.googleapis.com` and `fonts.gstatic.com` for the interface fonts. |

No other network request is made in normal use.

### Leaderboard details

The leaderboard bin is public: anyone with its address can read every entry. The display name is free text. Relay removes control and bidirectional-override characters, collapses whitespace and cuts the name to 16 characters before upload, but the learner decides what to type. Do not publish a real full name. The profile (device id and name) stays in local storage under `leaderboardProfile` and can be included in snapshots and backups.

The bin expires after 30 days without a write. The bin id and write key ship inside the client, so the board is trust-based. See [SECURITY.md](../SECURITY.md).

### LAN sync details

The sync server runs on a computer chosen by the learner. It keeps the latest snapshot in `sync-data.json`. The bearer token is created at server start or set with `SYNC_TOKEN`, is printed in the server console and is saved on the devices that connect. It is not part of snapshots or backups.

## Backups

JSON snapshots go where the learner puts them: a downloaded file, the clipboard, an automatic backup slot in local storage, or a folder the learner picks on supported browsers. Treat backups as personal data. Import only snapshots you trust.

## Audio files

Uploaded `.wav` files for decoding are read in memory by the browser or the app. They are not uploaded anywhere.

## Third-party services

The hosting provider, the browser or Android system, Google Fonts and `jsonstorage.com` have their own privacy terms. This page covers Relay only.

## Reporting a privacy concern

Use the private route in [SECURITY.md](../SECURITY.md). Do not post backups, tokens or personal data in a public issue.
