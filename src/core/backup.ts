import { kvExportAll, kvImportAll, kvGet, kvSet, kvClearAll } from "./db";
import i18n, { SUPPORTED_LANGUAGES, setAppLanguage } from "../i18n";

/**
 * Ported from the web app's src/lib/backup.ts. Only the storage-only
 * half of that file is ported here — buildBackup/restoreBackup/
 * factoryReset/the auto-backup snapshot all just move data between
 * this device's own KV store, so they need nothing new.
 *
 * Transport: two, sharing everything below. The clipboard (expo-clipboard,
 * also used by the Translator): serializeBackup() for "Copy Backup",
 * parseBackupText() for "Restore From Clipboard". A real file
 * (core/backupFile.ts — expo-sharing for web's "Download Backup Now",
 * expo-document-picker for "Restore From File"), which also ends in
 * parseBackupText(). Everything else here (build / validate / sanitize /
 * restore) is transport-independent.
 */

// "language" is excluded because RN stores it as a bare string directly in
// AsyncStorage (i18n/index.ts), not as a JSON record through the KV layer
// — so export already skips it (JSON.parse fails), but a file that
// *contained* one would be written back JSON-quoted ("fa" with quotes) and
// the language loader couldn't read it. Flutter keeps language inside the
// KV store, so a Flutter-made backup would otherwise carry it. Web keeps it
// in localStorage and never backs it up; this matches web.
const EXCLUDED_FROM_BACKUP = new Set(["aiSettings", "autoBackupSnapshot", "lastAutoBackupAt"]);

/** Drop the keys buildBackup deliberately never exports. Applied on
 * *import* too: a backup file is user-supplied input, and without this a
 * hand-edited or downloaded file could overwrite "aiSettings" wholesale
 * (provider, custom endpoint, enabled flag, key) — the exclusion list
 * would only have protected the export direction. (Same fix as web's
 * lib/backup.ts, where the gap was found.) */
export function sanitizeBackupData(data: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!EXCLUDED_FROM_BACKUP.has(key)) out[key] = value;
  }
  return out;
}

export interface BackupFile {
  schemaVersion: 2;
  app: "relay";
  exportedAt: string;
  data: Record<string, unknown>;
}

export async function buildBackup(): Promise<BackupFile> {
  const all = await kvExportAll();
  const data = sanitizeBackupData(all);
  data.language = i18n.language;
  return {
    schemaVersion: 2,
    app: "relay",
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function isValidBackupFile(value: unknown): value is BackupFile {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return v.app === "relay" && typeof v.data === "object" && v.data !== null && !Array.isArray(v.data);
}

/** The text that goes on the clipboard. Compact JSON, not pretty-printed
 * — it's pasted back by a program, not read, and compact is roughly half
 * the size (a deliberately extreme backup is ~63 KB compact). */
export function serializeBackup(file: BackupFile): string {
  return JSON.stringify(file);
}

/** Turn pasted/clipboard text into a validated backup, or null if it isn't
 * one (empty, not JSON, or JSON that isn't a Relay backup). Tolerates
 * surrounding whitespace and a leading byte-order mark, since text often
 * picks those up on its way through other apps (String.trim() already
 * strips U+FEFF — it counts as whitespace in JS — so no separate BOM
 * handling is needed; the tests keep that behaviour pinned). */
export function parseBackupText(text: string): BackupFile | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isValidBackupFile(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function restoreBackup(file: BackupFile): Promise<void> {
  const data = { ...file.data };
  const language = data.language;
  delete data.language;
  await kvImportAll(sanitizeBackupData(data));
  if (typeof language === "string" && SUPPORTED_LANGUAGES.some((l) => l.code === language)) {
    await setAppLanguage(language);
  }
}

export async function factoryReset(): Promise<void> {
  await kvClearAll();
}

const LAST_AUTO_BACKUP_KEY = "lastAutoBackupAt";
const AUTO_BACKUP_SNAPSHOT_KEY = "autoBackupSnapshot";

export async function getLastAutoBackupTime(): Promise<string | undefined> {
  return kvGet<string>(LAST_AUTO_BACKUP_KEY);
}

/** Silently snapshot current progress into the KV store itself (not a
 * file), same as web — safe to run on an interval with no user-visible
 * dialog. */
export async function runAutoBackupSnapshot(): Promise<void> {
  const backup = await buildBackup();
  await kvSet(AUTO_BACKUP_SNAPSHOT_KEY, backup);
  await kvSet(LAST_AUTO_BACKUP_KEY, backup.exportedAt);
}
