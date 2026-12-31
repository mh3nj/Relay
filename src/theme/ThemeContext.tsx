import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_ACCESSIBILITY_SETTINGS,
  getAccessibilitySettings,
  getTheme,
  setAccessibilitySettings,
  setTheme as persistTheme,
  type AccessibilitySettings,
  type TextSize,
  type ThemeName,
} from "@/core/settingsStore";
import { LIGHT_THEMES, PALETTES, type ThemeColors } from "./palettes";

export const TEXT_SIZE_SCALES: Record<TextSize, number> = {
  small: 0.9,
  default: 1,
  large: 1.15,
};

interface ThemeContextValue {
  theme: ThemeName;
  colors: ThemeColors;
  isLight: boolean;
  setTheme: (theme: ThemeName) => Promise<void>;
  accessibility: AccessibilitySettings;
  scale: number;
  reducedMotion: boolean;
  updateAccessibility: (patch: Partial<AccessibilitySettings>) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyPaletteToDom(theme: ThemeName, colors: ThemeColors, a11y: AccessibilitySettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = LIGHT_THEMES.has(theme) ? "light" : "dark";
  root.style.fontSize = `${Math.round(16 * TEXT_SIZE_SCALES[a11y.textSize])}px`;
  if (a11y.highContrast) {
    root.dataset.highContrast = "true";
  } else {
    delete root.dataset.highContrast;
  }

  root.style.setProperty("--surface", colors.surface);
  root.style.setProperty("--surface-dim", colors.surfaceDim);
  root.style.setProperty("--surface-bright", colors.surfaceBright);
  root.style.setProperty("--surface-container-lowest", colors.surfaceContainerLowest);
  root.style.setProperty("--surface-container-low", colors.surfaceContainerLow);
  root.style.setProperty("--surface-container", colors.surfaceContainer);
  root.style.setProperty("--surface-container-high", colors.surfaceContainerHigh);
  root.style.setProperty("--surface-container-highest", colors.surfaceContainerHighest);
  root.style.setProperty("--surface-variant", colors.surfaceVariant);
  root.style.setProperty("--on-surface", colors.onSurface);
  root.style.setProperty("--on-surface-variant", colors.onSurfaceVariant);
  root.style.setProperty("--outline", a11y.highContrast ? colors.onSurfaceVariant : colors.outline);
  root.style.setProperty("--outline-variant", a11y.highContrast ? colors.outline : colors.outlineVariant);
  root.style.setProperty("--primary", colors.primary);
  root.style.setProperty("--on-primary", colors.onPrimary);
  root.style.setProperty("--primary-container", colors.primaryContainer);
  root.style.setProperty("--on-primary-container", colors.onPrimaryContainer);
  root.style.setProperty("--secondary", colors.secondary);
  root.style.setProperty("--on-secondary", colors.onSecondary);
  root.style.setProperty("--secondary-container", colors.secondaryContainer);
  root.style.setProperty("--tertiary", colors.tertiary);
  root.style.setProperty("--on-tertiary", colors.onTertiary);
  root.style.setProperty("--tertiary-container", colors.tertiaryContainer);
  root.style.setProperty("--on-tertiary-container", colors.onTertiaryContainer);
  root.style.setProperty("--error", colors.error);
  root.style.setProperty("--on-error", colors.onError);
  root.style.setProperty("--error-container", colors.errorContainer);
  root.style.setProperty("--background", colors.background);
  root.style.setProperty("--on-background", colors.onBackground);
  root.style.setProperty("--waveform-well", colors.waveformWell);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeName>("dark");
  const [accessibility, setAccessibilityState] = useState<AccessibilitySettings>(
    DEFAULT_ACCESSIBILITY_SETTINGS
  );
  const [osReducedMotion, setOsReducedMotion] = useState(false);

  useEffect(() => {
    void getTheme().then((t) => setThemeState(t));
    void getAccessibilitySettings().then((a) => setAccessibilityState(a));

    if (typeof window !== "undefined" && window.matchMedia) {
      const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      setOsReducedMotion(mq.matches);
      const listener = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
      mq.addEventListener("change", listener);
      return () => mq.removeEventListener("change", listener);
    }
  }, []);

  const colors = PALETTES[theme] ?? PALETTES.dark;
  const isLight = LIGHT_THEMES.has(theme);
  const reducedMotion = accessibility.reducedMotionOverride ?? osReducedMotion;

  useEffect(() => {
    applyPaletteToDom(theme, colors, accessibility);
  }, [theme, colors, accessibility]);

  const setTheme = useCallback(async (next: ThemeName) => {
    setThemeState(next);
    await persistTheme(next);
  }, []);

  const updateAccessibility = useCallback(async (patch: Partial<AccessibilitySettings>) => {
    setAccessibilityState((prev) => {
      const next = { ...prev, ...patch };
      void setAccessibilitySettings(next);
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      colors,
      isLight,
      setTheme,
      accessibility,
      scale: TEXT_SIZE_SCALES[accessibility.textSize],
      reducedMotion,
      updateAccessibility,
    }),
    [theme, colors, isLight, setTheme, accessibility, reducedMotion, updateAccessibility]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}
