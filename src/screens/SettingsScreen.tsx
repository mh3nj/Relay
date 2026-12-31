import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  Palette,
  Globe,
  Volume2,
  Eye,
  Database,
  Keyboard,
  Download,
  Upload,
  Copy,
  ClipboardPaste,
  RotateCcw,
  Trash2,
  Check,
  AlertTriangle,
  Search,
  Info,
  ExternalLink,
  Clock,
  FolderSync,
  Wifi,
  RefreshCw,
  X,
} from "lucide-react";
import { useTheme } from "@/theme/ThemeContext";
import { PALETTES } from "@/theme/palettes";
import { MH3NJ_THEME_META } from "@/theme/mh3njPalettes";
import {
  DEFAULT_AUDIO_DEFAULTS,
  getAudioDefaults,
  setAudioDefaults,
  type AudioDefaults,
  type CoreThemeName,
  type TextSize,
  type ThemeName,
} from "@/core/settingsStore";
import {
  buildBackup,
  factoryReset,
  parseBackupText,
  restoreBackup,
  serializeBackup,
} from "@/core/backup";
import { useAutoBackup } from "@/core/useAutoBackup";
import {
  getSyncToken,
  getSyncUrl,
  resolveConflict,
  saveSyncConfig,
  syncNow,
} from "@/core/sync";
import type { RelaySnapshot } from "@/core/snapshot";
import { isFileSystemAccessSupported, saveJsonToSyncedFolder } from "@/core/syncedFolder";
import { playMorse } from "@/core/audioPlayer";
import { setAppLanguage, SUPPORTED_LANGUAGES } from "@/i18n";
import { AppLogo } from "@/components/AppLogo";
import { useShortcuts } from "@/core/ShortcutsContext";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  bindingFromEvent,
  bindingSignature,
  formatBinding,
  type ShortcutAction,
} from "@/core/shortcuts";

const CORE_THEME_IDS: CoreThemeName[] = [
  "dark",
  "light",
  "midnight",
  "ocean",
  "forest",
  "coffee",
  "frost",
  "sunrise",
];

type ThemeFilter = "all" | "core" | "mh3nj-dark" | "mh3nj-light";

const TEXT_SIZES: TextSize[] = ["small", "default", "large"];

function syncLabel(key: string): string {
  const labels: Record<string, string> = {
    language: "Language",
    themeName: "Theme",
    audioDefaults: "Audio defaults",
    accessibilitySettings: "Accessibility",
    keyboardShortcuts: "Keyboard shortcuts",
    learnProgress: "Progress",
    totalXp: "XP",
    activeDays: "Active days",
    dailyChallenge: "Daily challenge",
    sessionLog: "Session log",
    totalPracticeSeconds: "Practice time",
    customDictionaries: "Custom dictionaries",
    activeDictionaryId: "Active dictionary",
    gamesPlayed: "Games played",
    bestScore: "Best score",
    focusChars: "Focus characters",
    streak: "Streak",
  };
  if (key.startsWith("highScore:")) return `High score: ${key.slice("highScore:".length)}`;
  return labels[key] ?? key;
}

interface SettingsScreenProps {
  onDataResetOrRestore: () => void;
}

export function SettingsScreen({ onDataResetOrRestore }: SettingsScreenProps) {
  const { t, i18n } = useTranslation();
  const { theme, setTheme, accessibility, updateAccessibility } = useTheme();

  const [themeFilter, setThemeFilter] = useState<ThemeFilter>("all");
  const [themeQuery, setThemeQuery] = useState("");
  const [audio, setAudio] = useState<AudioDefaults>(DEFAULT_AUDIO_DEFAULTS);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pastedText, setPastedText] = useState("");
  const [savingFolder, setSavingFolder] = useState(false);
  const [syncUrl, setSyncUrl] = useState(getSyncUrl);
  const [syncToken, setSyncToken] = useState(getSyncToken);
  const [syncStatus, setSyncStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [conflict, setConflict] = useState<{
    local: RelaySnapshot;
    remote: RelaySnapshot;
    base: RelaySnapshot;
    conflicts: string[];
  } | null>(null);
  const [choices, setChoices] = useState<Record<string, "local" | "remote">>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { lastBackupAt } = useAutoBackup();
  const {
    shortcuts,
    conflicts,
    updateShortcut,
    resetShortcut,
    resetAllShortcuts,
    swapShortcut,
  } = useShortcuts();
  const [recordingAction, setRecordingAction] = useState<ShortcutAction | null>(null);

  useEffect(() => {
    void getAudioDefaults().then(setAudio);
  }, []);

  useEffect(() => {
    if (!recordingAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setRecordingAction(null);
        return;
      }
      const next = bindingFromEvent(e);
      void updateShortcut(recordingAction, next);
      setRecordingAction(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingAction, updateShortcut]);

  const themeItems = useMemo(() => {
    const core = CORE_THEME_IDS.map((id) => ({
      id: id as ThemeName,
      label: t(`settings.appearance.themes.${id}`),
      group: "core" as const,
      isLight: id === "light" || id === "frost" || id === "sunrise",
    }));

    const mh3nj = MH3NJ_THEME_META.map((m) => ({
      id: m.id as ThemeName,
      label: m.label,
      group: m.isLight ? ("mh3nj-light" as const) : ("mh3nj-dark" as const),
      isLight: m.isLight,
    }));

    const combined = [...core, ...mh3nj];
    const q = themeQuery.trim().toLowerCase();
    return combined.filter((item) => {
      if (themeFilter !== "all" && item.group !== themeFilter) return false;
      if (!q) return true;
      return item.label.toLowerCase().includes(q) || item.id.toLowerCase().includes(q);
    });
  }, [t, themeFilter, themeQuery]);

  const updateAudio = (patch: Partial<AudioDefaults>) => {
    setAudio((prev) => {
      const next = { ...prev, ...patch };
      if (next.farnsworthWpm !== null && next.farnsworthWpm > next.wpm) {
        next.farnsworthWpm = next.wpm;
      }
      void setAudioDefaults(next);
      return next;
    });
  };

  const handleResetAudio = () => {
    setAudio(DEFAULT_AUDIO_DEFAULTS);
    void setAudioDefaults(DEFAULT_AUDIO_DEFAULTS);
  };

  const handleTestTone = () => {
    playMorse(".-.", {
      wpm: audio.wpm,
      farnsworthWpm: audio.farnsworthWpm ?? undefined,
      frequency: audio.frequency,
      volume: audio.volume,
    });
  };

  const handleDownloadBackup = async () => {
    try {
      const backup = await buildBackup();
      const json = serializeBackup(backup);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `relay-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setStatusMessage({ type: "error", text: t("settings.backup.transferError") });
    }
  };

  const handleSaveToFolder = async () => {
    setSavingFolder(true);
    try {
      const backup = await buildBackup();
      const dateStr = new Date().toISOString().slice(0, 10);
      const result = await saveJsonToSyncedFolder(backup, `relay-backup-${dateStr}.json`);
      if (result === "saved") {
        setStatusMessage({ type: "success", text: t("settings.backup.backupCopied") });
      }
    } catch {
      setStatusMessage({ type: "error", text: t("settings.backup.transferError") });
    } finally {
      setSavingFolder(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupText(text);
      if (!parsed) {
        setStatusMessage({ type: "error", text: t("settings.backup.restoreFailed") });
        return;
      }
      await restoreBackup(parsed);
      setStatusMessage({ type: "success", text: t("settings.backup.restoreSuccess") });
      onDataResetOrRestore();
    } catch {
      setStatusMessage({ type: "error", text: t("settings.backup.restoreFailed") });
    }
  };

  const handleCopyBackup = async () => {
    try {
      const backup = await buildBackup();
      await navigator.clipboard.writeText(serializeBackup(backup));
      setStatusMessage({ type: "success", text: t("settings.backup.backupCopied") });
    } catch {
      setStatusMessage({ type: "error", text: t("settings.backup.transferError") });
    }
  };

  const handleRestoreClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parsed = parseBackupText(text);
      if (!parsed) {
        setStatusMessage({ type: "error", text: t("settings.backup.restoreClipboardInvalid") });
        return;
      }
      await restoreBackup(parsed);
      setStatusMessage({ type: "success", text: t("settings.backup.restoreSuccess") });
      onDataResetOrRestore();
    } catch {
      setShowPasteBox(true);
    }
  };

  const handleRestorePasted = async () => {
    const parsed = parseBackupText(pastedText);
    if (!parsed) {
      setStatusMessage({ type: "error", text: t("settings.backup.restoreClipboardInvalid") });
      return;
    }
    await restoreBackup(parsed);
    setPastedText("");
    setShowPasteBox(false);
    setStatusMessage({ type: "success", text: t("settings.backup.restoreSuccess") });
    onDataResetOrRestore();
  };

  const handleFactoryReset = async () => {
    try {
      await factoryReset();
      setConfirmReset(false);
      onDataResetOrRestore();
    } catch {
      setStatusMessage({ type: "error", text: t("settings.backup.resetFailed") });
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncStatus(null);
    try {
      saveSyncConfig(syncUrl.trim(), syncToken.trim());
      const result = await syncNow((local, remote, base, conflicts) => {
        setConflict({ local, remote, base, conflicts });
        setChoices(
          Object.fromEntries(conflicts.map((key) => [key, "local" as const])),
        );
        setSyncStatus({
          type: "success",
          text: t("settings.sync.conflictDescription"),
        });
      });
      if (result) {
        setConflict(null);
        setSyncStatus({ type: "success", text: t("settings.sync.synced") });
        onDataResetOrRestore();
      }
    } catch (error) {
      setSyncStatus({
        type: "error",
        text: `${t("settings.sync.failed")} ${
          error instanceof Error ? error.message : ""
        }`,
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleResolveConflict = async () => {
    if (!conflict) return;
    try {
      await resolveConflict(conflict.base, conflict.local, conflict.remote, choices);
      setConflict(null);
      setSyncStatus({ type: "success", text: t("settings.sync.resolved") });
      onDataResetOrRestore();
    } catch (error) {
      setSyncStatus({
        type: "error",
        text: `${t("settings.sync.failed")} ${
          error instanceof Error ? error.message : ""
        }`,
      });
    }
  };

  const setChoice = (key: string, value: "local" | "remote") => {
    setChoices((current) => ({ ...current, [key]: value }));
  };

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
          {t("settings.title")}
        </h1>
        <p className="text-sm text-on-surface-variant">
          {t("settings.description")}
        </p>
      </header>

      {/* Appearance: 42 Themes (8 Core + 34 Mh3nj VS Code Themes) */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-on-surface">
              {t("settings.sections.appearance")}
            </h2>
            <span className="text-xs text-on-surface-variant tabular-nums">
              · {themeItems.length}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-on-surface-variant absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={themeQuery}
              onChange={(e) => setThemeQuery(e.target.value)}
              placeholder={t("settings.appearance.searchThemes")}
              className="w-full ps-8 pe-3 py-1.5 rounded-xl bg-surface-container-low border border-outline-variant/50 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["all", t("settings.appearance.filterAll")],
              ["core", t("settings.appearance.filterCore")],
              ["mh3nj-dark", t("settings.appearance.filterMh3njDark")],
              ["mh3nj-light", t("settings.appearance.filterMh3njLight")],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setThemeFilter(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                themeFilter === key
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container-high text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-[380px] overflow-y-auto pe-1">
          {themeItems.map((item) => {
            const p = PALETTES[item.id] ?? PALETTES.dark;
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => void setTheme(item.id)}
                className={`p-3 rounded-xl border text-start transition-all cursor-pointer flex flex-col gap-2 ${
                  active
                    ? "border-primary bg-primary/12 ring-1 ring-primary"
                    : "border-outline-variant/50 bg-surface-container-low hover:border-outline"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span
                      className="w-4 h-4 rounded-full border border-black/20"
                      style={{ backgroundColor: p.surface }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-black/20"
                      style={{ backgroundColor: p.primary }}
                    />
                    <span
                      className="w-4 h-4 rounded-full border border-black/20"
                      style={{ backgroundColor: p.tertiary }}
                    />
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-on-surface truncate">
                    {item.label}
                  </div>
                  <div className="text-[10px] text-on-surface-variant">
                    {item.group === "core" ? "Relay" : "mh3nj-themes"} ·{" "}
                    {item.isLight ? t("settings.appearance.lightTag") : t("settings.appearance.darkTag")}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Language */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-on-surface">
              {t("settings.sections.language")}
            </h2>
          </div>
          <span className="text-xs text-on-surface-variant">
            {t("settings.language.description")}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const active = i18n.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => void setAppLanguage(lang.code)}
                className={`px-3.5 py-2.5 rounded-xl border text-start transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                  active
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-outline-variant/50 bg-surface-container-low text-on-surface hover:bg-surface-container-high"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{lang.nativeLabel}</div>
                  <div className="text-xs opacity-75 truncate">{lang.label}</div>
                </div>
                {active && <Check className="w-4 h-4 shrink-0" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Audio & Timing */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-5">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-on-surface">
              {t("settings.sections.audio")}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestTone}
              className="px-3 py-1.5 rounded-xl bg-primary/15 text-primary text-xs font-semibold hover:bg-primary/25 transition-colors cursor-pointer"
            >
              {t("common.play")}
            </button>
            <button
              type="button"
              onClick={handleResetAudio}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container-high text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t("settings.audioSettings.reset")}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <label className="space-y-2 block">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-on-surface">
                {t("settings.audioSettings.wpm")}
              </span>
              <span className="font-mono font-bold text-primary tabular-nums">{audio.wpm} WPM</span>
            </div>
            <input
              type="range"
              min={5}
              max={40}
              step={1}
              value={audio.wpm}
              onChange={(e) => updateAudio({ wpm: Number(e.target.value) })}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <label className="space-y-2 block">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-on-surface">
                {t("settings.audioSettings.frequency")}
              </span>
              <span className="font-mono font-bold text-primary tabular-nums">{audio.frequency} Hz</span>
            </div>
            <input
              type="range"
              min={300}
              max={1000}
              step={25}
              value={audio.frequency}
              onChange={(e) => updateAudio({ frequency: Number(e.target.value) })}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <label className="space-y-2 block">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-on-surface">
                {t("settings.audioSettings.volume")}
              </span>
              <span className="font-mono font-bold text-primary tabular-nums">
                {Math.round(audio.volume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={audio.volume}
              onChange={(e) => updateAudio({ volume: Number(e.target.value) })}
              className="w-full accent-primary cursor-pointer"
            />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-on-surface">
                {t("settings.audioSettings.farnsworth")}
              </span>
              <button
                type="button"
                onClick={() =>
                  updateAudio({
                    farnsworthWpm:
                      audio.farnsworthWpm === null ? Math.min(12, audio.wpm) : null,
                  })
                }
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  audio.farnsworthWpm !== null
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant"
                }`}
              >
                {audio.farnsworthWpm !== null
                  ? `${audio.farnsworthWpm} WPM`
                  : t("common.off")}
              </button>
            </div>
            {audio.farnsworthWpm !== null ? (
              <input
                type="range"
                min={5}
                max={audio.wpm}
                step={1}
                value={audio.farnsworthWpm}
                onChange={(e) => updateAudio({ farnsworthWpm: Number(e.target.value) })}
                className="w-full accent-primary cursor-pointer"
              />
            ) : (
              <p className="text-xs text-on-surface-variant">
                {t("settings.audioSettings.farnsworthOff")}
              </p>
            )}
          </div>
        </div>
        <p className="text-xs text-on-surface-variant">
          {t("settings.audioSettings.farnsworthHelp")}
        </p>
      </section>

      {/* Accessibility */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-5">
        <div className="flex items-center gap-2">
          <Eye className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-on-surface">
            {t("settings.sections.accessibility")}
          </h2>
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-on-surface">
              {t("settings.accessibility.highContrast")}
            </div>
            <div className="text-xs text-on-surface-variant">
              {t("settings.accessibility.highContrastHelp")}
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void updateAccessibility({ highContrast: !accessibility.highContrast })
            }
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
              accessibility.highContrast
                ? "bg-primary text-on-primary"
                : "bg-surface-container-high text-on-surface-variant"
            }`}
          >
            {accessibility.highContrast ? t("common.on") : t("common.off")}
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium text-on-surface">
            {t("settings.accessibility.textSize")}
          </div>
          <div className="flex flex-wrap gap-2">
            {TEXT_SIZES.map((sz) => {
              const active = accessibility.textSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => void updateAccessibility({ textSize: sz })}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {t(`settings.accessibility.textSizes.${sz}`)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-sm font-medium text-on-surface">
            {t("settings.accessibility.reducedMotion")}
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { value: null, label: t("settings.accessibility.reducedMotionAuto") },
              { value: true, label: t("settings.accessibility.reducedMotionOn") },
              { value: false, label: t("settings.accessibility.reducedMotionOff") },
            ].map((opt) => {
              const active = accessibility.reducedMotionOverride === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => void updateAccessibility({ reducedMotionOverride: opt.value })}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-high text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Data & Backup */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-on-surface">
            {t("settings.sections.backup")}
          </h2>
        </div>
        <p className="text-sm text-on-surface-variant">{t("settings.backup.description")}</p>

        {statusMessage && (
          <div
            className={`rounded-xl px-4 py-3 text-sm ${
              statusMessage.type === "success"
                ? "bg-primary/15 text-primary border border-primary/40"
                : "bg-error-container/50 text-error border border-error/40"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 px-4 py-3 flex items-center gap-3">
          <Clock className="w-4 h-4 text-primary shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-on-surface">
              {t("settings.backup.autoBackup")}
            </div>
            <div className="text-xs text-on-surface-variant truncate">
              {lastBackupAt
                ? t("settings.backup.lastBackup", {
                    time: new Date(lastBackupAt).toLocaleString(),
                  })
                : t("settings.backup.neverBackedUp")}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => void handleDownloadBackup()}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {t("settings.backup.downloadNow")}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-surface-container-high text-on-surface text-sm font-semibold hover:bg-surface-container-highest transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            {t("settings.backup.restoreFromFile")}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => void handleCopyBackup()}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-on-surface text-sm font-medium hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <Copy className="w-4 h-4" />
            {t("settings.backup.copyBackup")}
          </button>

          <button
            type="button"
            onClick={() => void handleRestoreClipboard()}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-on-surface text-sm font-medium hover:bg-surface-container-high transition-colors cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4" />
            {t("settings.backup.restoreFromClipboard")}
          </button>

          {isFileSystemAccessSupported() && (
            <button
              type="button"
              disabled={savingFolder}
              onClick={() => void handleSaveToFolder()}
              className="sm:col-span-2 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-outline-variant/60 bg-surface-container-low text-on-surface text-sm font-medium hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-50"
            >
              <FolderSync className="w-4 h-4 text-primary" />
              {t("settings.backup.saveToFolder")}
            </button>
          )}
        </div>

        {!isFileSystemAccessSupported() && (
          <p className="text-xs text-on-surface-variant">
            {t("settings.backup.saveToFolderUnsupported")}
          </p>
        )}

        {showPasteBox && (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-3">
            <p className="text-xs text-on-surface-variant">
              {t("settings.backup.restoreClipboardHint")}
            </p>
            <textarea
              rows={3}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder='{"schemaVersion":1,"app":"relay",...}'
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/60 p-3 text-xs font-mono text-on-surface focus:outline-none focus:border-primary"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRestorePasted()}
                className="px-3.5 py-1.5 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
              >
                {t("common.confirm")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPasteBox(false);
                  setPastedText("");
                }}
                className="px-3.5 py-1.5 rounded-xl bg-surface-container-high text-on-surface-variant text-xs font-semibold cursor-pointer"
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        )}

        <div className="pt-3 border-t border-outline-variant/40">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-error-container/40 text-error border border-error/40 text-sm font-semibold hover:bg-error-container/60 transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {t("settings.backup.factoryReset")}
            </button>
          ) : (
            <div className="rounded-xl bg-error-container/30 border border-error/50 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-sm text-error">
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{t("settings.backup.factoryResetWarning")}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleFactoryReset()}
                  className="px-4 py-2 rounded-xl bg-error text-on-error text-xs font-bold cursor-pointer"
                >
                  {t("settings.backup.factoryResetConfirm")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-4 py-2 rounded-xl bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer"
                >
                  {t("common.cancel")}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* LAN Sync */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Wifi className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-semibold text-on-surface">
            {t("settings.sync.title")}
          </h2>
        </div>
        <p className="text-sm text-on-surface-variant">
          {t("settings.sync.description")}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs font-semibold text-on-surface-variant">
            {t("settings.sync.serverUrl")}
            <input
              type="text"
              value={syncUrl}
              onChange={(e) => setSyncUrl(e.target.value)}
              placeholder="http://192.168.1.50:3001"
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/60 px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
            />
          </label>
          <label className="space-y-1 text-xs font-semibold text-on-surface-variant">
            {t("settings.sync.token")}
            <input
              type="password"
              value={syncToken}
              onChange={(e) => setSyncToken(e.target.value)}
              placeholder={t("settings.sync.tokenPlaceholder")}
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/60 px-3 py-2 text-xs text-on-surface focus:outline-none focus:border-primary"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleSyncNow()}
            disabled={syncing}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-on-primary text-sm font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? t("settings.sync.syncing") : t("settings.sync.now")}
          </button>
          {syncStatus && (
            <span
              className={`text-sm ${
                syncStatus.type === "success" ? "text-primary" : "text-error"
              }`}
            >
              {syncStatus.text}
            </span>
          )}
        </div>

        <p className="text-xs text-on-surface-variant">
          {t("settings.sync.hint")}
        </p>
      </section>

      {/* Keyboard Shortcuts (Customizable) */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Keyboard className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold text-on-surface">
                {t("settings.shortcuts.title")}
              </h2>
            </div>
            <p className="text-xs text-on-surface-variant">
              {t("settings.shortcuts.description")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setRecordingAction(null);
              void resetAllShortcuts();
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-container-high text-on-surface-variant hover:text-on-surface text-xs font-semibold transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {t("settings.shortcuts.resetAll")}
          </button>
        </div>

        <div className="divide-y divide-outline-variant/30 text-sm">
          {SHORTCUT_ACTIONS.map((meta) => {
            const binding = shortcuts[meta.id];
            const defaultBinding = DEFAULT_SHORTCUTS[meta.id];
            const isDefault = bindingSignature(binding) === bindingSignature(defaultBinding);
            const isRecording = recordingAction === meta.id;
            const actionConflicts = conflicts[meta.id] ?? [];

            return (
              <div key={meta.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-on-surface">{t(meta.labelKey)}</span>
                    <span className="text-xs text-on-surface-variant">{t(meta.contextKey)}</span>
                  </div>
                  {actionConflicts.length > 0 && (
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-error">
                      <span className="inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        {t("settings.shortcuts.conflictWith", {
                          other: actionConflicts
                            .map((id) => {
                              const found = SHORTCUT_ACTIONS.find((a) => a.id === id);
                              return found ? t(found.labelKey) : id;
                            })
                            .join(", "),
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => void swapShortcut(meta.id, actionConflicts[0])}
                        className="underline font-semibold cursor-pointer hover:opacity-80"
                      >
                        {t("settings.shortcuts.swap")}
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    aria-label={t(meta.labelKey)}
                    onClick={() => setRecordingAction(isRecording ? null : meta.id)}
                    className={`min-w-[120px] px-3 py-1.5 rounded-lg border font-mono text-xs font-semibold transition-all cursor-pointer ${
                      isRecording
                        ? "border-primary bg-primary text-on-primary ring-2 ring-primary/40 animate-pulse"
                        : actionConflicts.length > 0
                          ? "border-error bg-error-container/30 text-error hover:border-error"
                          : "border-outline-variant/60 bg-surface-container-high text-primary hover:border-primary"
                    }`}
                  >
                    {isRecording ? t("settings.shortcuts.pressAnyKey") : formatBinding(binding)}
                  </button>
                  <button
                    type="button"
                    title={t("settings.shortcuts.unbind")}
                    aria-label={`${t("settings.shortcuts.unbind")} ${t(meta.labelKey)}`}
                    onClick={() => {
                      if (isRecording) setRecordingAction(null);
                      void updateShortcut(meta.id, { code: "UNBOUND" });
                    }}
                    className="px-2 py-1.5 rounded-lg text-xs text-on-surface-variant hover:text-error hover:bg-error-container/20 transition-colors cursor-pointer"
                  >
                    ×
                  </button>
                  <div className="w-7 flex items-center justify-center">
                    {!isDefault && (
                      <button
                        type="button"
                        title={t("settings.audioSettings.reset")}
                        aria-label={`${t("settings.audioSettings.reset")} ${t(meta.labelKey)}`}
                        onClick={() => {
                          if (isRecording) setRecordingAction(null);
                          void resetShortcut(meta.id);
                        }}
                        className="p-1.5 rounded-lg text-on-surface-variant hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* About & Credits */}
      <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-on-surface">
              {t("settings.sections.about")}
            </h2>
          </div>
          <AppLogo variant="lockup" size={26} />
        </div>

        <p className="text-sm text-on-surface leading-relaxed">
          {t("settings.about.developedBy")}
        </p>

        <div className="flex flex-wrap gap-2.5 text-xs">
          <a
            href="https://mh3n.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/50 text-on-surface hover:border-primary transition-colors"
          >
            <span>Mohsen Jafari · mh3n.com</span>
            <ExternalLink className="w-3 h-3 text-primary" />
          </a>
          <a
            href="https://dahgan.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/50 text-on-surface hover:border-primary transition-colors"
          >
            <span>Dahgan · dahgan.com</span>
            <ExternalLink className="w-3 h-3 text-primary" />
          </a>
          <a
            href="https://parsegan.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/50 text-on-surface hover:border-primary transition-colors"
          >
            <span>Parsegan · parsegan.com</span>
            <ExternalLink className="w-3 h-3 text-primary" />
          </a>
          <a
            href="/relay-landing.html"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-low border border-outline-variant/50 text-on-surface hover:border-primary transition-colors"
          >
            <span>{t("settings.about.website")}</span>
            <ExternalLink className="w-3 h-3 text-primary" />
          </a>
          <a
            href="https://github.com/mh3nj/relay"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/15 border border-primary/40 text-primary font-semibold hover:bg-primary/25 transition-colors"
          >
            <span>github.com/mh3nj/relay</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </section>

      {conflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col space-y-4 rounded-2xl border border-outline-variant/60 bg-surface-container p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-on-surface">
                  {t("settings.sync.conflictTitle")}
                </h2>
                <p className="mt-1 text-sm text-on-surface-variant">
                  {t("settings.sync.conflictDescription")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConflict(null)}
                aria-label={t("settings.sync.cancel")}
                className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setChoices(
                    Object.fromEntries(
                      conflict.conflicts.map((key) => [key, "local" as const]),
                    ),
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer"
              >
                {t("settings.sync.useMineAll")}
              </button>
              <button
                type="button"
                onClick={() =>
                  setChoices(
                    Object.fromEntries(
                      conflict.conflicts.map((key) => [key, "remote" as const]),
                    ),
                  )
                }
                className="px-3 py-1.5 rounded-xl bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer"
              >
                {t("settings.sync.useTheirsAll")}
              </button>
            </div>

            <div className="space-y-2 overflow-y-auto">
              {conflict.conflicts.map((key) => (
                <div
                  key={key}
                  className="flex flex-col gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="text-sm font-medium text-on-surface">
                    {syncLabel(key)}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setChoice(key, "local")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        choices[key] === "local"
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-high text-on-surface-variant"
                      }`}
                    >
                      {t("settings.sync.mine")}
                    </button>
                    <button
                      type="button"
                      onClick={() => setChoice(key, "remote")}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        choices[key] === "remote"
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-high text-on-surface-variant"
                      }`}
                    >
                      {t("settings.sync.theirs")}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConflict(null)}
                className="px-4 py-2 rounded-xl bg-surface-container-high text-on-surface text-xs font-semibold cursor-pointer"
              >
                {t("settings.sync.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleResolveConflict()}
                className="px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-bold cursor-pointer"
              >
                {t("settings.sync.resolve")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
