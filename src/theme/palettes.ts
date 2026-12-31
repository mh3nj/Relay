import type { CoreThemeName, ThemeName } from "@/core/settingsStore";
import { MH3NJ_PALETTES, MH3NJ_THEME_META } from "./mh3njPalettes";

export interface ThemeColors {
  surface: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;
  surfaceVariant: string;

  onSurface: string;
  onSurfaceVariant: string;

  outline: string;
  outlineVariant: string;

  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;

  secondary: string;
  onSecondary: string;
  secondaryContainer: string;

  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;

  error: string;
  onError: string;
  errorContainer: string;

  background: string;
  onBackground: string;

  waveformWell: string;
}

/**
 * Every value here is copied directly from the web app's real
 * src/index.css `@theme`/`:root[data-theme="..."]` blocks — exact hex,
 * not approximated — so all three apps actually match. Per web's own
 * comment there: "Secondary, tertiary, and error tokens are left at
 * their dark-mode defaults for consistency; only surface, primary, and
 * outline shift per theme" — that's why those 10 keys are identical
 * across every palette below (copy-pasted from `dark`, not derived).
 * `light` is the one exception that also shifts a couple of extra
 * tokens (surfaceDim/surfaceContainer* differ from a simple invert),
 * matching web's light-mode override block exactly.
 */
const DARK_ONLY_TOKENS = {
  secondary: "#b9c8de",
  onSecondary: "#233143",
  secondaryContainer: "#39485a",
  tertiary: "#ffb783",
  onTertiary: "#4f2500",
  tertiaryContainer: "#d97721",
  onTertiaryContainer: "#452000",
  error: "#ffb4ab",
  onError: "#690005",
  errorContainer: "#93000a",
} as const;

export const CORE_PALETTES: Record<CoreThemeName, ThemeColors> = {
  dark: {
    surface: "#13131b",
    surfaceDim: "#13131b",
    surfaceBright: "#393841",
    surfaceContainerLowest: "#0d0d15",
    surfaceContainerLow: "#1b1b23",
    surfaceContainer: "#1f1f27",
    surfaceContainerHigh: "#292932",
    surfaceContainerHighest: "#34343d",
    surfaceVariant: "#34343d",
    onSurface: "#e4e1ed",
    onSurfaceVariant: "#c7c4d7",
    outline: "#908fa0",
    outlineVariant: "#464554",
    primary: "#c0c1ff",
    onPrimary: "#1000a9",
    primaryContainer: "#8083ff",
    onPrimaryContainer: "#0d0096",
    background: "#13131b",
    onBackground: "#e4e1ed",
    waveformWell: "#0f172a",
    ...DARK_ONLY_TOKENS,
  },
  light: {
    surface: "#fbfaff",
    surfaceDim: "#dbd9e0",
    surfaceBright: "#fbfaff",
    surfaceContainerLowest: "#ffffff",
    surfaceContainerLow: "#f5f3fa",
    surfaceContainer: "#efedf5",
    surfaceContainerHigh: "#e9e7ef",
    surfaceContainerHighest: "#e3e1ea",
    surfaceVariant: "#e3e1ea",
    onSurface: "#1c1b23",
    onSurfaceVariant: "#47454f",
    outline: "#78767f",
    outlineVariant: "#c7c4d0",
    primary: "#494bd6",
    onPrimary: "#ffffff",
    primaryContainer: "#e1e0ff",
    onPrimaryContainer: "#0d0096",
    background: "#fbfaff",
    onBackground: "#1c1b23",
    waveformWell: "#0f172a",
    ...DARK_ONLY_TOKENS,
  },
  midnight: {
    surface: "#0a0e1a",
    surfaceDim: "#0a0e1a",
    surfaceBright: "#2a3350",
    surfaceContainerLowest: "#060811",
    surfaceContainerLow: "#101524",
    surfaceContainer: "#141a2c",
    surfaceContainerHigh: "#1c2338",
    surfaceContainerHighest: "#262d47",
    surfaceVariant: "#262d47",
    onSurface: "#dde3ff",
    onSurfaceVariant: "#b6bede",
    outline: "#7d87ae",
    outlineVariant: "#3a4262",
    primary: "#8ab4ff",
    onPrimary: "#002c6b",
    primaryContainer: "#4d7dcf",
    onPrimaryContainer: "#001c47",
    background: "#0a0e1a",
    onBackground: "#dde3ff",
    waveformWell: "#050810",
    ...DARK_ONLY_TOKENS,
  },
  ocean: {
    surface: "#0d1b1e",
    surfaceDim: "#0d1b1e",
    surfaceBright: "#24444a",
    surfaceContainerLowest: "#081213",
    surfaceContainerLow: "#122224",
    surfaceContainer: "#16292c",
    surfaceContainerHigh: "#1d3337",
    surfaceContainerHighest: "#263f43",
    surfaceVariant: "#263f43",
    onSurface: "#cdeced",
    onSurfaceVariant: "#a9c7ca",
    outline: "#74999c",
    outlineVariant: "#2f4e52",
    primary: "#4dd0e1",
    onPrimary: "#00363d",
    primaryContainer: "#1f8b9a",
    onPrimaryContainer: "#001f24",
    background: "#0d1b1e",
    onBackground: "#cdeced",
    waveformWell: "#071214",
    ...DARK_ONLY_TOKENS,
  },
  forest: {
    surface: "#0e1712",
    surfaceDim: "#0e1712",
    surfaceBright: "#2a3d2f",
    surfaceContainerLowest: "#090f0b",
    surfaceContainerLow: "#131f18",
    surfaceContainer: "#17251c",
    surfaceContainerHigh: "#1f2f24",
    surfaceContainerHighest: "#29392e",
    surfaceVariant: "#29392e",
    onSurface: "#d7ecdb",
    onSurfaceVariant: "#b0c9b4",
    outline: "#7ea184",
    outlineVariant: "#33473a",
    primary: "#7cd992",
    onPrimary: "#023917",
    primaryContainer: "#3f9c5b",
    onPrimaryContainer: "#012109",
    background: "#0e1712",
    onBackground: "#d7ecdb",
    waveformWell: "#081009",
    ...DARK_ONLY_TOKENS,
  },
  coffee: {
    surface: "#1a1410",
    surfaceDim: "#1a1410",
    surfaceBright: "#453427",
    surfaceContainerLowest: "#120d0a",
    surfaceContainerLow: "#211a15",
    surfaceContainer: "#271e18",
    surfaceContainerHigh: "#33281f",
    surfaceContainerHighest: "#40332a",
    surfaceVariant: "#40332a",
    onSurface: "#f0dfd0",
    onSurfaceVariant: "#d0bba8",
    outline: "#a08b76",
    outlineVariant: "#4d3d30",
    primary: "#d9a066",
    onPrimary: "#402100",
    primaryContainer: "#a86f34",
    onPrimaryContainer: "#2a1400",
    background: "#1a1410",
    onBackground: "#f0dfd0",
    waveformWell: "#120c08",
    ...DARK_ONLY_TOKENS,
  },
  frost: {
    surface: "#eef4fa",
    surfaceDim: "#d5dee6",
    surfaceBright: "#eef4fa",
    surfaceContainerLowest: "#ffffff",
    surfaceContainerLow: "#e6edf4",
    surfaceContainer: "#dfe8f0",
    surfaceContainerHigh: "#d6e1ea",
    surfaceContainerHighest: "#ccdae4",
    surfaceVariant: "#ccdae4",
    onSurface: "#16232e",
    onSurfaceVariant: "#46545f",
    outline: "#75838e",
    outlineVariant: "#c1cdd6",
    primary: "#3a76b0",
    onPrimary: "#ffffff",
    primaryContainer: "#cfe2f3",
    onPrimaryContainer: "#072943",
    background: "#eef4fa",
    onBackground: "#16232e",
    waveformWell: "#0f172a",
    ...DARK_ONLY_TOKENS,
  },
  sunrise: {
    surface: "#fff8f0",
    surfaceDim: "#ecdfd0",
    surfaceBright: "#fff8f0",
    surfaceContainerLowest: "#ffffff",
    surfaceContainerLow: "#fbefe0",
    surfaceContainer: "#f6e6d2",
    surfaceContainerHigh: "#f0dcc3",
    surfaceContainerHighest: "#ead2b4",
    surfaceVariant: "#ead2b4",
    onSurface: "#2e1f11",
    onSurfaceVariant: "#5c4a38",
    outline: "#8c7860",
    outlineVariant: "#dcc4a4",
    primary: "#e8703a",
    onPrimary: "#ffffff",
    primaryContainer: "#ffd9c4",
    onPrimaryContainer: "#401800",
    background: "#fff8f0",
    onBackground: "#2e1f11",
    waveformWell: "#1a1410",
    ...DARK_ONLY_TOKENS,
  },
};

export const PALETTES: Record<ThemeName, ThemeColors> = {
  ...CORE_PALETTES,
  ...MH3NJ_PALETTES,
};

/** Themes whose background uses dark text (light-mode palettes). */
export const LIGHT_THEMES = new Set<ThemeName>([
  "light",
  "frost",
  "sunrise",
  ...MH3NJ_THEME_META.filter((m) => m.isLight).map((m) => m.id),
]);
