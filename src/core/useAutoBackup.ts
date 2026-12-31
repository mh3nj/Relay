import { useCallback, useEffect, useState } from "react";
import { getLastAutoBackupTime, runAutoBackupSnapshot } from "./backup";

const DEFAULT_INTERVAL_MINUTES = 15;

/**
 * Runs a silent local snapshot into storage on an interval while open so
 * progress stays protected without triggering browser download prompts.
 */
export function useAutoBackup(intervalMinutes: number = DEFAULT_INTERVAL_MINUTES) {
  const [lastBackupAt, setLastBackupAt] = useState<string | undefined>();

  const refreshLastBackupTime = useCallback(async () => {
    setLastBackupAt(await getLastAutoBackupTime());
  }, []);

  useEffect(() => {
    void refreshLastBackupTime();
  }, [refreshLastBackupTime]);

  useEffect(() => {
    const run = async () => {
      await runAutoBackupSnapshot();
      await refreshLastBackupTime();
    };
    const initial = setTimeout(() => {
      void run();
    }, 10_000);
    const interval = setInterval(() => {
      void run();
    }, intervalMinutes * 60_000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [intervalMinutes, refreshLastBackupTime]);

  return { lastBackupAt, refreshLastBackupTime };
}
