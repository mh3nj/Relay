import {
  applySnapshotToStorage,
  buildSnapshot,
  type RelaySnapshot,
} from "./snapshot";

const URL_KEY = "relaySyncUrl";
const TOKEN_KEY = "relaySyncToken";
const LAST_KEY = "relaySyncLastSnapshot";
const REVISION_KEY = "relaySyncLastRevision";

export interface RemoteState {
  revision: number;
  snapshot: RelaySnapshot | null;
  updatedAt: string | null;
}

export function getSyncUrl(): string {
  const saved = localStorage.getItem(URL_KEY);
  if (saved) return saved;
  return `http://${window.location.hostname}:3001`;
}

export function getSyncToken(): string {
  return localStorage.getItem(TOKEN_KEY) ?? "";
}

export function saveSyncConfig(url: string, token: string): void {
  localStorage.setItem(URL_KEY, url);
  localStorage.setItem(TOKEN_KEY, token);
}

export function loadLastSynced(): RelaySnapshot | null {
  try {
    const raw = localStorage.getItem(LAST_KEY);
    return raw ? (JSON.parse(raw) as RelaySnapshot) : null;
  } catch {
    return null;
  }
}

export function saveLastSynced(
  snapshot: RelaySnapshot,
  revision: number,
): void {
  localStorage.setItem(LAST_KEY, JSON.stringify(snapshot));
  localStorage.setItem(REVISION_KEY, String(revision));
}

async function request(path: string, init: RequestInit = {}): Promise<any> {
  const token = getSyncToken();
  const response = await fetch(`${getSyncUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(`Sync server responded ${response.status}`);
  }
  return response.json();
}

export async function fetchRemote(): Promise<RemoteState> {
  return request("/snapshot");
}

export async function pushSnapshot(
  snapshot: RelaySnapshot,
): Promise<{ revision: number }> {
  return request("/snapshot", {
    method: "POST",
    body: JSON.stringify({ snapshot }),
  });
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries
    .map(([key, value]) => `${JSON.stringify(key)}:${stableStringify(value)}`)
    .join(",")}}`;
}

export function computeConflicts(
  base: RelaySnapshot | null,
  local: RelaySnapshot,
  remote: RelaySnapshot | null,
): string[] {
  const baseData = base?.data ?? local.data;
  const remoteData = remote?.data ?? {};
  const keys = new Set([
    ...Object.keys(baseData),
    ...Object.keys(local.data),
    ...Object.keys(remoteData),
  ]);
  const conflicts: string[] = [];
  for (const key of keys) {
    const localChanged =
      stableStringify(baseData[key]) !== stableStringify(local.data[key]);
    const remoteChanged =
      stableStringify(baseData[key]) !== stableStringify(remoteData[key]);
    if (localChanged && remoteChanged) conflicts.push(key);
  }
  return conflicts;
}

export function mergeSnapshots(
  base: RelaySnapshot,
  local: RelaySnapshot,
  remote: RelaySnapshot | null,
  choices: Record<string, "local" | "remote">,
): RelaySnapshot {
  const baseData = base.data;
  const remoteData = remote?.data ?? {};
  const mergedData: Record<string, unknown> = { ...remoteData };
  const keys = new Set([
    ...Object.keys(baseData),
    ...Object.keys(local.data),
    ...Object.keys(remoteData),
  ]);

  for (const key of keys) {
    const localHas = Object.prototype.hasOwnProperty.call(local.data, key);
    const remoteHas = Object.prototype.hasOwnProperty.call(remoteData, key);
    if (!localHas && !remoteHas) continue;
    if (!localHas) {
      mergedData[key] = remoteData[key];
      continue;
    }
    if (!remoteHas) {
      mergedData[key] = local.data[key];
      continue;
    }

    const localChanged =
      stableStringify(baseData[key]) !== stableStringify(local.data[key]);
    const remoteChanged =
      stableStringify(baseData[key]) !== stableStringify(remoteData[key]);

    if (localChanged && !remoteChanged) {
      mergedData[key] = local.data[key];
    } else if (remoteChanged && !localChanged) {
      mergedData[key] = remoteData[key];
    } else if (localChanged && remoteChanged) {
      mergedData[key] =
        (choices[key] ?? "remote") === "local"
          ? local.data[key]
          : remoteData[key];
    } else {
      mergedData[key] = remoteData[key] ?? local.data[key];
    }
  }

  return {
    schemaVersion: 2,
    app: "relay",
    exportedAt: new Date().toISOString(),
    data: mergedData,
  };
}

export async function syncNow(
  onConflict: (
    local: RelaySnapshot,
    remote: RelaySnapshot,
    base: RelaySnapshot,
    conflicts: string[],
  ) => void,
): Promise<{ applied: RelaySnapshot; revision: number } | null> {
  const local = await buildSnapshot();
  const remoteState = await fetchRemote();
  const base = loadLastSynced() ?? local;

  if (!remoteState.snapshot) {
    await applySnapshotToStorage(local);
    const result = await pushSnapshot(local);
    saveLastSynced(local, result.revision);
    return { applied: local, revision: result.revision };
  }

  const conflicts = computeConflicts(base, local, remoteState.snapshot);
  if (conflicts.length > 0) {
    onConflict(local, remoteState.snapshot, base, conflicts);
    return null;
  }

  const merged = mergeSnapshots(base, local, remoteState.snapshot, {});
  await applySnapshotToStorage(merged);
  const result = await pushSnapshot(merged);
  saveLastSynced(merged, result.revision);
  return { applied: merged, revision: result.revision };
}

export async function resolveConflict(
  base: RelaySnapshot,
  local: RelaySnapshot,
  remote: RelaySnapshot,
  choices: Record<string, "local" | "remote">,
): Promise<{ applied: RelaySnapshot; revision: number }> {
  const merged = mergeSnapshots(base, local, remote, choices);
  await applySnapshotToStorage(merged);
  const result = await pushSnapshot(merged);
  saveLastSynced(merged, result.revision);
  return { applied: merged, revision: result.revision };
}