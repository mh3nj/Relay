/**
 * Mnemonic hints and example words for each character, ported from the
 * web app's src/i18n/locales/en.json "mnemonics" section (English only —
 * the web version reads this through i18next for translation; this project
 * has no i18n layer yet, so it's a plain lookup for now, same deliberate
 * simplification as the hardcoded day labels elsewhere. Covers letters and
 * numbers, same as web — punctuation/accented characters fall back to the
 * same generic hint web shows for them too, not a gap introduced here.
 */

export interface Mnemonic {
  hint: string;
  examples: string[];
}

const FALLBACK_HINT = "No mnemonic yet for this symbol.";

const MNEMONICS: Record<string, Mnemonic> = {
  "0": { hint: "Five dashes \u2014 the longest number.", examples: ["Zero"] },
  "1": { hint: "One dot, four dashes.", examples: ["First"] },
  "2": { hint: "Two dots, three dashes.", examples: ["Second"] },
  "3": { hint: "Three dots, two dashes.", examples: ["Third"] },
  "4": { hint: "Four dots, one dash.", examples: ["Fourth"] },
  "5": { hint: "Five dots \u2014 all short.", examples: ["Fifth"] },
  "6": { hint: "One dash, four dots.", examples: ["Sixth"] },
  "7": { hint: "Two dashes, three dots.", examples: ["Seventh"] },
  "8": { hint: "Three dashes, two dots.", examples: ["Eighth"] },
  "9": { hint: "Four dashes, one dot.", examples: ["Ninth"] },
  "A": { hint: "A short dot, then a long dash \u2014 like saying 'a-BOUT'.", examples: ["Apple", "Around", "Ago"] },
  "B": { hint: "One long dash, then three short dots.", examples: ["Banana", "Bottle", "Beacon"] },
  "C": { hint: "Dash dot dash dot \u2014 a rhythmic, rocking pattern.", examples: ["Coconut", "Circle", "Compass"] },
  "D": { hint: "One dash, two dots \u2014 'DAH-dit-dit'.", examples: ["Dog", "Delta", "Drum"] },
  "E": { hint: "The shortest, sharpest sound \u2014 just one dot.", examples: ["Echo", "Egg", "Elephant"] },
  "F": { hint: "Dot dot dash dot \u2014 fast and fluttery.", examples: ["Falcon", "Forest", "Flute"] },
  "G": { hint: "Two dashes, then a dot \u2014 'GAH-gah-dit'.", examples: ["Garden", "Guitar", "Galaxy"] },
  "H": { hint: "Four quick dots in a row \u2014 like a giggle.", examples: ["Harbor", "Hello", "Horizon"] },
  "I": { hint: "Two short dots \u2014 brief and light.", examples: ["Island", "Ice", "Igloo"] },
  "J": { hint: "One dot, three dashes \u2014 starts short, stays long.", examples: ["Jungle", "Jupiter", "Journey"] },
  "K": { hint: "Dash dot dash \u2014 'KAH-dit-DAH'.", examples: ["Kite", "Koala", "Kettle"] },
  "L": { hint: "Dot dash dot dot \u2014 a lilting little run.", examples: ["Lantern", "Lighthouse", "Lemon"] },
  "M": { hint: "Two dashes \u2014 'MAH-dah', slow and heavy.", examples: ["Mountain", "Moon", "Music"] },
  "N": { hint: "One dash, one dot \u2014 'NAH-dit'.", examples: ["Nest", "North", "Nova"] },
  "O": { hint: "Three long dashes \u2014 the roundest, heaviest letter.", examples: ["Ocean", "Orbit", "Oasis"] },
  "P": { hint: "Dot dash dash dot \u2014 bookended by dots.", examples: ["Puzzle", "Planet", "Piano"] },
  "Q": { hint: "Dash dash dot dash \u2014 mostly long, one short.", examples: ["Quartz", "Quest", "Quiet"] },
  "R": { hint: "Dot dash dot \u2014 a little arch shape.", examples: ["River", "Rocket", "Rainbow"] },
  "S": { hint: "Three quick dots \u2014 'dit-dit-dit', like a snake hiss.", examples: ["Sunset", "Silver", "Star"] },
  "T": { hint: "A single dash \u2014 the longest, simplest sound.", examples: ["Tree", "Thunder", "Torch"] },
  "U": { hint: "Dot dot dash \u2014 two short, one long.", examples: ["Umbrella", "Universe", "Uphill"] },
  "V": { hint: "Dot dot dot dash \u2014 Beethoven's Fifth Symphony.", examples: ["Valley", "Violet", "Voyage"] },
  "W": { hint: "Dot dash dash \u2014 starts short, ends long.", examples: ["Waterfall", "Wonder", "Willow"] },
  "X": { hint: "Dash dot dot dash \u2014 long, short, short, long.", examples: ["Xylophone", "Xenon"] },
  "Y": { hint: "Dash dot dash dash \u2014 mostly dashes.", examples: ["Yellow", "Yonder", "Yoga"] },
  "Z": { hint: "Dash dash dot dot \u2014 heavy start, light end.", examples: ["Zephyr", "Zigzag", "Zenith"] },
};

export function getMnemonic(char: string): Mnemonic {
  const key = char.toUpperCase();
  return MNEMONICS[key] ?? { hint: FALLBACK_HINT, examples: [] };
}
