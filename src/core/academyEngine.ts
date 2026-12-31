import { timingForWpm, KOCH_ORDER, CHAR_TO_MORSE } from "./morse";
import { accuracyFor } from "./mastery";
import type { SymbolStat } from "./types";

export interface AcademyStage {
  id: string;
  stageNumber: number;
  titleKey: string;
  descriptionKey: string;
  characters: string[];
  targetWpm: number;
}

export const ACADEMY_STAGES: AcademyStage[] = [
  {
    id: "foundations",
    stageNumber: 1,
    titleKey: "academy.stages.foundations.title",
    descriptionKey: "academy.stages.foundations.description",
    characters: ["E", "T", "I", "M", "A", "N"],
    targetWpm: 12,
  },
  {
    id: "core-letters",
    stageNumber: 2,
    titleKey: "academy.stages.coreLetters.title",
    descriptionKey: "academy.stages.coreLetters.description",
    characters: ["S", "O", "R", "K", "D", "U", "W", "G"],
    targetWpm: 15,
  },
  {
    id: "extended-alpha",
    stageNumber: 3,
    titleKey: "academy.stages.extendedAlpha.title",
    descriptionKey: "academy.stages.extendedAlpha.description",
    characters: KOCH_ORDER.slice(14, 26),
    targetWpm: 18,
  },
  {
    id: "digits-prosigns",
    stageNumber: 4,
    titleKey: "academy.stages.digitsProsigns.title",
    descriptionKey: "academy.stages.digitsProsigns.description",
    characters: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", ".", ",", "?", "/"],
    targetWpm: 20,
  },
  {
    id: "operator-fluency",
    stageNumber: 5,
    titleKey: "academy.stages.operatorFluency.title",
    descriptionKey: "academy.stages.operatorFluency.description",
    characters: KOCH_ORDER.slice(0, 12),
    targetWpm: 25,
  },
];

export interface StageProgressSummary {
  masteredCount: number;
  totalCount: number;
  percent: number;
  nextRecommendedChar: string | null;
}

export function computeStageProgress(
  stage: AcademyStage,
  stats: Record<string, SymbolStat>
): StageProgressSummary {
  const totalCount = stage.characters.length;
  let masteredCount = 0;
  let nextRecommendedChar: string | null = null;

  for (const ch of stage.characters) {
    const stat = stats[ch];
    const acc = accuracyFor(stat);
    const total = stat ? stat.attempts : 0;
    if (total >= 3 && acc >= 0.8) {
      masteredCount += 1;
    } else if (!nextRecommendedChar) {
      nextRecommendedChar = ch;
    }
  }

  return {
    masteredCount,
    totalCount,
    percent: totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0,
    nextRecommendedChar,
  };
}

export interface KeyPressClassification {
  symbol: "." | "-";
  durationMs: number;
  idealMs: number;
  accuracyScore: number; // 0-100
  feedback: "spotOn" | "slightlyFast" | "slightlySlow";
}

export function classifyKeyPress(durationMs: number, wpm: number): KeyPressClassification {
  const safeWpm = Math.max(5, Math.min(45, wpm));
  const timing = timingForWpm(safeWpm);
  const threshold = (timing.ditMs + timing.dahMs) / 2;
  const symbol: "." | "-" = durationMs < threshold ? "." : "-";
  const idealMs = symbol === "." ? timing.ditMs : timing.dahMs;
  const diff = durationMs - idealMs;
  const ratioError = Math.abs(diff) / Math.max(1, idealMs);
  const accuracyScore = Math.max(0, Math.min(100, Math.round((1 - Math.min(1, ratioError * 0.85)) * 100)));

  let feedback: KeyPressClassification["feedback"] = "spotOn";
  if (ratioError > 0.22) {
    feedback = diff < 0 ? "slightlyFast" : "slightlySlow";
  }

  return {
    symbol,
    durationMs: Math.round(durationMs),
    idealMs: Math.round(idealMs),
    accuracyScore,
    feedback,
  };
}

export function estimateKeyedWpm(samples: KeyPressClassification[]): number | null {
  if (samples.length === 0) return null;
  const recent = samples.slice(-12);
  let totalUnits = 0;
  let totalDuration = 0;
  for (const s of recent) {
    totalUnits += s.symbol === "." ? 1 : 3;
    totalDuration += Math.max(20, s.durationMs);
  }
  if (totalDuration <= 0) return null;
  const avgDitMs = totalDuration / totalUnits;
  return Math.max(5, Math.min(45, Math.round(1200 / avgDitMs)));
}

export function computeRhythmConsistency(samples: KeyPressClassification[]): number {
  if (samples.length === 0) return 0;
  const recent = samples.slice(-16);
  const sum = recent.reduce((acc, item) => acc + item.accuracyScore, 0);
  return Math.round(sum / recent.length);
}

export interface TimingBreakdown {
  ditMs: number;
  dahMs: number;
  intraCharGapMs: number;
  interCharGapMs: number;
  wordGapMs: number;
  effectiveWpm: number;
}

export function computeTimingBreakdown(wpm: number, farnsworthWpm?: number | null): TimingBreakdown {
  const safeWpm = Math.max(5, Math.min(45, wpm));
  const eff = farnsworthWpm && farnsworthWpm < safeWpm ? Math.max(5, farnsworthWpm) : safeWpm;
  const t = timingForWpm(safeWpm, eff < safeWpm ? eff : undefined);
  return {
    ditMs: Math.round(t.ditMs),
    dahMs: Math.round(t.dahMs),
    intraCharGapMs: Math.round(t.intraCharGapMs),
    interCharGapMs: Math.round(t.interCharGapMs),
    wordGapMs: Math.round(t.wordGapMs),
    effectiveWpm: eff,
  };
}

export interface QsoScenario {
  id: string;
  callsign: string;
  titleKey: string;
  contextKey: string;
  incomingText: string;
  expectedReply: string;
  hintText: string;
}

export const QSO_SCENARIOS: QsoScenario[] = [
  {
    id: "cq-response",
    callsign: "W1AW",
    titleKey: "academy.qso.scenarios.cq.title",
    contextKey: "academy.qso.scenarios.cq.context",
    incomingText: "CQ CQ DE W1AW W1AW K",
    expectedReply: "W1AW DE K7RLY K",
    hintText: "Reply with their callsign, DE, your callsign (K7RLY), and K (over).",
  },
  {
    id: "rst-report",
    callsign: "DL2HQ",
    titleKey: "academy.qso.scenarios.rst.title",
    contextKey: "academy.qso.scenarios.rst.context",
    incomingText: "UR RST 599 QTH BERLIN K",
    expectedReply: "R RST 599 TU",
    hintText: "Confirm receipt (R), return a signal report (RST 599), and thank them (TU).",
  },
  {
    id: "qrs-request",
    callsign: "JA1YVT",
    titleKey: "academy.qso.scenarios.qrs.title",
    contextKey: "academy.qso.scenarios.qrs.context",
    incomingText: "PSE COPY WX SUNNY 22C HW?",
    expectedReply: "QRS PSE R TU",
    hintText: "Ask the station to send more slowly using QRS PSE, confirm R TU.",
  },
  {
    id: "sota-summit",
    callsign: "EP3MJ",
    titleKey: "academy.qso.scenarios.sota.title",
    contextKey: "academy.qso.scenarios.sota.context",
    incomingText: "CQ SOTA DE EP3MJ/P K",
    expectedReply: "EP3MJ DE K7RLY 599 K",
    hintText: "Call the portable summit operator EP3MJ with RST 599.",
  },
  {
    id: "sign-off",
    callsign: "G3PLX",
    titleKey: "academy.qso.scenarios.signoff.title",
    contextKey: "academy.qso.scenarios.signoff.context",
    incomingText: "TNX FER QSO 73 DE G3PLX SK",
    expectedReply: "73 TU SK",
    hintText: "Send best regards (73), thank you (TU), and end of contact (SK).",
  },
];

export interface QsoEvaluation {
  exact: boolean;
  scorePct: number;
  matchedTokens: string[];
  missingTokens: string[];
}

export function normalizeQsoText(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9/\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function evaluateQsoReply(expected: string, actual: string): QsoEvaluation {
  const normExpected = normalizeQsoText(expected);
  const normActual = normalizeQsoText(actual);

  if (!normActual) {
    return {
      exact: false,
      scorePct: 0,
      matchedTokens: [],
      missingTokens: normExpected ? normExpected.split(" ") : [],
    };
  }

  const expectedTokens = normExpected.split(" ");
  const actualSet = new Set(normActual.split(" "));

  const matchedTokens = expectedTokens.filter((tok) => actualSet.has(tok));
  const missingTokens = expectedTokens.filter((tok) => !actualSet.has(tok));
  const scorePct =
    expectedTokens.length > 0
      ? Math.round((matchedTokens.length / expectedTokens.length) * 100)
      : 0;

  return {
    exact: normActual === normExpected || missingTokens.length === 0,
    scorePct,
    matchedTokens,
    missingTokens,
  };
}

export function codeForWord(word: string): string {
  return word
    .toUpperCase()
    .split("")
    .map((ch) => CHAR_TO_MORSE[ch] ?? "")
    .filter(Boolean)
    .join(" ");
}
