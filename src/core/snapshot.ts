import { kvExportAll, kvImportAll } from "./db";
import i18n, { SUPPORTED_LANGUAGES, setAppLanguage } from "../i18n";

export interface RelaySnapshot {
  schemaVersion: 2;
  app: "relay";
  exportedAt: string;
  data: Record<string, unknown>;
}

const EXCLUDED_FROM_SNAPSHOT = new Set([
  "aiSettings",
  "autoBackupSnapshot",
  "lastAutoBackupAt",
]);

function sanitizeData(
  data: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!EXCLUDED_FROM_SNAPSHOT.has(key)) out[key] = value;
  }
  return out;
}

export async function buildSnapshot(): Promise<RelaySnapshot> {
  const data = sanitizeData(await kvExportAll());
  data.language = i18n.language;
  return {
    schemaVersion: 2,
    app: "relay",
    exportedAt: new Date().toISOString(),
    data,
  };
}

export function parseSnapshotText(text: string): RelaySnapshot | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (
      parsed &&
      typeof parsed === "object" &&
      (parsed as RelaySnapshot).app === "relay" &&
      (parsed as RelaySnapshot).data &&
      typeof (parsed as RelaySnapshot).data === "object"
    ) {
      return parsed as RelaySnapshot;
    }
  } catch {
    // Not JSON / not a Relay snapshot.
  }
  return null;
}

export function serializeSnapshot(snapshot: RelaySnapshot): string {
  return JSON.stringify(snapshot);
}

export async function applySnapshotToStorage(
  snapshot: RelaySnapshot,
): Promise<void> {
  const data = { ...snapshot.data };
  const language = data.language;
  delete data.language;
  await kvImportAll(sanitizeData(data));
  if (
    typeof language === "string" &&
    SUPPORTED_LANGUAGES.some((l) => l.code === language)
  ) {
    await setAppLanguage(language);
  }
}