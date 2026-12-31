import type { BadgeDef } from "./badges";
import type { XpProgress } from "./xp";
import type { WpmDataPoint, WpmRange } from "./wpmHistory";

export interface WeakSymbol {
  char: string;
  code: string;
  accuracy: number; // 0-100
}

export interface DashboardStats {
  streakDays: number;
  currentLessonChar: string;
  currentLessonCode: string;
  overallMasteryPct: number;
  dailyChallenge: {
    labelKey: string;
    target: number;
    done: number;
    total: number;
  };
  weakSymbols: WeakSymbol[];
  badges: BadgeDef[];
  wpmHistoryByRange: Record<WpmRange, WpmDataPoint[]>;
  xpProgress: XpProgress;
}
