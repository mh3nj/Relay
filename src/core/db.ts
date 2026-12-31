const PREFIX = "relay:kv:";

export async function kvGet<T>(key: string): Promise<T | undefined> {
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${key}`);
    if (raw === null) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export async function kvSet<T>(key: string, value: T): Promise<void> {
  try {
    if (value === undefined || value === null) {
      window.localStorage.removeItem(`${PREFIX}${key}`);
    } else {
      window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function kvExportAll(): Promise<Record<string, unknown>> {
  const result: Record<string, unknown> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const fullKey = window.localStorage.key(i);
      if (!fullKey || !fullKey.startsWith(PREFIX)) continue;
      const key = fullKey.slice(PREFIX.length);
      const raw = window.localStorage.getItem(fullKey);
      if (raw !== null) {
        try {
          result[key] = JSON.parse(raw);
        } catch {
          // skip non-JSON
        }
      }
    }
  } catch {
    // ignore
  }
  return result;
}

export async function kvImportAll(data: Record<string, unknown>): Promise<void> {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const fullKey = window.localStorage.key(i);
      if (fullKey && fullKey.startsWith(PREFIX)) {
        toRemove.push(fullKey);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
    for (const [key, value] of Object.entries(data)) {
      window.localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(value));
    }
  } catch {
    // ignore
  }
}

export async function kvClearAll(): Promise<void> {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const fullKey = window.localStorage.key(i);
      if (fullKey && fullKey.startsWith(PREFIX)) {
        toRemove.push(fullKey);
      }
    }
    for (const k of toRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}
