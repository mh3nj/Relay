import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  DEFAULT_SHORTCUTS,
  findShortcutConflicts,
  getShortcuts,
  setShortcuts as persistShortcuts,
  type ShortcutAction,
  type ShortcutBinding,
  type ShortcutMap,
} from "./shortcuts";

interface ShortcutsContextValue {
  shortcuts: ShortcutMap;
  conflicts: Record<ShortcutAction, ShortcutAction[]>;
  loaded: boolean;
  updateShortcut: (action: ShortcutAction, binding: ShortcutBinding) => Promise<void>;
  resetShortcut: (action: ShortcutAction) => Promise<void>;
  resetAllShortcuts: () => Promise<void>;
  swapShortcut: (action: ShortcutAction, other: ShortcutAction) => Promise<void>;
}

const ShortcutsContext = createContext<ShortcutsContextValue | null>(null);

export function ShortcutsProvider({ children }: { children: ReactNode }) {
  const [shortcuts, setShortcutsState] = useState<ShortcutMap>(DEFAULT_SHORTCUTS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void getShortcuts().then((stored) => {
      if (!active) return;
      setShortcutsState(stored);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const updateShortcut = useCallback(async (action: ShortcutAction, binding: ShortcutBinding) => {
    setShortcutsState((prev) => {
      const next: ShortcutMap = { ...prev, [action]: binding };
      void persistShortcuts(next);
      return next;
    });
  }, []);

  const resetShortcut = useCallback(async (action: ShortcutAction) => {
    setShortcutsState((prev) => {
      const next: ShortcutMap = { ...prev, [action]: DEFAULT_SHORTCUTS[action] };
      void persistShortcuts(next);
      return next;
    });
  }, []);

  const resetAllShortcuts = useCallback(async () => {
    setShortcutsState({ ...DEFAULT_SHORTCUTS });
    await persistShortcuts({ ...DEFAULT_SHORTCUTS });
  }, []);

  const swapShortcut = useCallback(async (a: ShortcutAction, b: ShortcutAction) => {
    setShortcutsState((prev) => {
      const next: ShortcutMap = { ...prev, [a]: prev[b], [b]: prev[a] };
      void persistShortcuts(next);
      return next;
    });
  }, []);

  const conflicts = useMemo(() => findShortcutConflicts(shortcuts), [shortcuts]);

  const value = useMemo<ShortcutsContextValue>(
    () => ({
      shortcuts,
      conflicts,
      loaded,
      updateShortcut,
      resetShortcut,
      resetAllShortcuts,
      swapShortcut,
    }),
    [shortcuts, conflicts, loaded, updateShortcut, resetShortcut, resetAllShortcuts, swapShortcut]
  );

  return <ShortcutsContext.Provider value={value}>{children}</ShortcutsContext.Provider>;
}

export function useShortcuts(): ShortcutsContextValue {
  const ctx = useContext(ShortcutsContext);
  if (!ctx) {
    throw new Error("useShortcuts must be used within ShortcutsProvider");
  }
  return ctx;
}
