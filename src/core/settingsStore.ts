import { kvGet, kvSet } from "./db";
import type { Mh3njThemeName } from "@/theme/mh3njPalettes";

export type CoreThemeName =
  | "dark"
  | "light"
  | "midnight"
  | "ocean"
  | "forest"
  | "coffee"
  | "frost"
  | "sunrise";

export type ThemeName = CoreThemeName | Mh3njThemeName;

const THEME_KEY = "themeName";

export async function getTheme(): Promise<ThemeName> {
  return (await kvGet<ThemeName>(THEME_KEY)) ?? "dark";
}

export async function setTheme(theme: ThemeName): Promise<void> {
  await kvSet(THEME_KEY, theme);
}

export interface AudioDefaults {
  wpm: number;
  farnsworthWpm: number | null;
  frequency: number;
  volume: number; // 0-1
}

// Recommended starting point for new learners: characters are sent at a
// real rhythm (20 WPM) while the gaps between them stay long (10 WPM),
// so the ear learns each letter's sound instead of a slow pattern.
export const DEFAULT_AUDIO_DEFAULTS: AudioDefaults = {
  wpm: 20,
  farnsworthWpm: 10,
  frequency: 600,
  volume: 0.25,
};

const AUDIO_KEY = "audioDefaults";

export async function getAudioDefaults(): Promise<AudioDefaults> {
  const stored = await kvGet<Partial<AudioDefaults>>(AUDIO_KEY);
  return { ...DEFAULT_AUDIO_DEFAULTS, ...stored };
}

export async function setAudioDefaults(defaults: AudioDefaults): Promise<void> {
  await kvSet(AUDIO_KEY, defaults);
}

export type TextSize = "small" | "default" | "large";

export interface AccessibilitySettings {
  highContrast: boolean;
  textSize: TextSize;
  /** null = follow the OS reduce-motion setting; true/false explicitly
   * overrides it. On RN the OS side comes from the accessibility info
   * API rather than a CSS media query — resolved live in
   * theme/ThemeContext.tsx (`useReducedMotion`). */
  reducedMotionOverride: boolean | null;
}

export const DEFAULT_ACCESSIBILITY_SETTINGS: AccessibilitySettings = {
  highContrast: false,
  textSize: "default",
  reducedMotionOverride: null,
};

const ACCESSIBILITY_KEY = "accessibilitySettings";

export async function getAccessibilitySettings(): Promise<AccessibilitySettings> {
  const stored = await kvGet<Partial<AccessibilitySettings>>(ACCESSIBILITY_KEY);
  return { ...DEFAULT_ACCESSIBILITY_SETTINGS, ...stored };
}

export async function setAccessibilitySettings(settings: AccessibilitySettings): Promise<void> {
  await kvSet(ACCESSIBILITY_KEY, settings);
}
