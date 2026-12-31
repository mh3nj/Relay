# Third-Party Notices

Relay uses third-party packages, fonts and icons. This file is an inventory, not a full license audit. Check `package-lock.json`, `pubspec.lock` and the upstream packages before you redistribute the project.

## Web runtime dependencies

| Package | License |
| --- | --- |
| i18next | MIT |
| jspdf | MIT |
| lucide-react | ISC |
| react | MIT |
| react-dom | MIT |
| react-i18next | MIT |

## Web build and test dependencies

| Package | License |
| --- | --- |
| vite | MIT |
| typescript | Apache-2.0 |
| tailwindcss | MIT |
| @tailwindcss/vite | MIT |
| @vitejs/plugin-react | MIT |
| esbuild | MIT |
| @types/react | MIT |
| @types/react-dom | MIT |

Versions are listed in `package.json` and `package-lock.json`.

## Fonts

The web app loads Plus Jakarta Sans, DM Sans and JetBrains Mono from Google Fonts. These families are published under the SIL Open Font License 1.1. Check the font directories for the full text and copyright lines.

## Icons and artwork

Icons come from Lucide (ISC). The Relay name, Parsegan logo paths and brand images belong to their owners and are not covered by the licenses above. Character mnemonic artwork under `public/map/` and `flutter/assets/map/` belongs to the Relay project.

## Flutter app dependencies

The Flutter app declares `provider`, `shared_preferences` (with `shared_preferences_android` pinned to 2.4.27), `audioplayers`, `http`, `file_picker`, `share_plus`, `path_provider`, `path`, `flutter_localizations` and `cupertino_icons`. Each package keeps its own license. Check `flutter/pubspec.lock` and the package pages for the exact terms.

## Before a release

- Review the lockfiles.
- Keep required copyright and license notices with any distributed copy.
- Confirm the origin and terms of any image or audio asset added to the project.
