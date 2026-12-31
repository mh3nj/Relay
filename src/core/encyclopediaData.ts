/**
 * Ported verbatim from the web app's src/lib/encyclopediaData.ts —
 * NATO phonetic alphabet, prosigns/special signals, and common
 * abbreviations shown on the Encyclopedia screen.
 */

export const NATO_PHONETIC: Record<string, string> = {
  A: "Alpha", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo",
  F: "Foxtrot", G: "Golf", H: "Hotel", I: "India", J: "Juliett",
  K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar",
  P: "Papa", Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango",
  U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee",
  Z: "Zulu",
};

export interface Prosign {
  name: string;
  code: string;
  meaning: string;
}

export const PROSIGNS: Prosign[] = [
  { name: "AR", code: ".-.-.", meaning: "End of message / over" },
  { name: "BT", code: "-...-", meaning: "New paragraph / break" },
  { name: "SK", code: "...-.-", meaning: "End of contact / out" },
  { name: "AS", code: ".-...", meaning: "Please wait / stand by" },
  { name: "KN", code: "-.--.", meaning: "Invite a specific station to transmit" },
  { name: "SOS", code: "...---...", meaning: "International distress signal" },
];

export interface Abbreviation {
  abbr: string;
  meaning: string;
}

export const ABBREVIATIONS: Abbreviation[] = [
  { abbr: "CQ", meaning: "Calling any station" },
  { abbr: "73", meaning: "Best regards" },
  { abbr: "88", meaning: "Love and kisses" },
  { abbr: "QRS", meaning: "Please send more slowly" },
  { abbr: "QRZ", meaning: "Who is calling me?" },
  { abbr: "QTH", meaning: "My location is…" },
  { abbr: "R", meaning: "Received / roger" },
  { abbr: "K", meaning: "Go ahead / over" },
  { abbr: "TU", meaning: "Thank you" },
  { abbr: "HW", meaning: "How do you copy?" },
];

/** Hardcoded English, same deliberate simplification as every other
 * screen until Phase 12's i18n pass — ported from web's
 * encyclopedia.historyText. */
export const ENCYCLOPEDIA_HISTORY_TEXT =
  "Morse code was developed in the 1830s and 40s by Samuel Morse and Alfred Vail for use on the electric telegraph. The original American Morse code was later refined into the International Morse code used today, standardizing timing and adding support for accented letters. Long after telegraphy faded, the code lived on in amateur radio, aviation, and maritime signaling — valued for how far a simple on/off signal can carry through noise that would drown out voice.";
