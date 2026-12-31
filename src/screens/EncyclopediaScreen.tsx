import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookOpen, Search, Volume2, Square, Sparkles, Radio, FileDown, Target, Lightbulb } from "lucide-react";
import { DEFAULT_ALPHABET, KOCH_ORDER, timingForWpm, type MorseSymbol } from "@/core/morse";
import { downloadMorseReferencePdf } from "@/core/exportUtils";
import {
  ABBREVIATIONS,
  ENCYCLOPEDIA_HISTORY_TEXT,
  NATO_PHONETIC,
  PROSIGNS,
} from "@/core/encyclopediaData";
import { getMnemonic } from "@/core/mnemonics";
import { getCharImageSrc } from "@/core/charImages";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { useMorsePlayer } from "@/core/useMorsePlayer";
import { useNavigation } from "@/core/navigation";
import { useTheme } from "@/theme/ThemeContext";
import { LIGHT_THEMES } from "@/theme/palettes";

type CategoryFilter = "all" | "letter" | "number" | "punctuation" | "prosign";
type EncyclopediaItem = MorseSymbol & { phonetic?: string; meaning?: string };

const CATEGORIES: CategoryFilter[] = ["all", "letter", "number", "punctuation", "prosign"];

function SymbolInspectorCard({
  item,
  isPlaying,
  isLightTheme,
  ditMs,
  onTogglePlay,
  onPractice,
}: {
  item: EncyclopediaItem;
  isPlaying: boolean;
  isLightTheme: boolean;
  ditMs: number;
  onTogglePlay: () => void;
  onPractice: () => void;
}) {
  const { t } = useTranslation();
  const [imgErrored, setImgErrored] = useState(false);

  useEffect(() => {
    setImgErrored(false);
  }, [item.char, isLightTheme]);

  const imgSrc = item.category !== "prosign" ? getCharImageSrc(item.char, isLightTheme) : null;
  const mnemonic = item.category !== "prosign" ? getMnemonic(item.char) : null;
  const inKoch = KOCH_ORDER.includes(item.char);

  return (
    <section className="bg-surface-container rounded-2xl border border-primary/35 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-primary">
          {t("encyclopedia.detailTitle")}
        </span>
        <span className="font-mono text-[11px] text-on-surface-variant tabular-nums">
          1u = {Math.round(ditMs)}ms
        </span>
      </div>

      <div className="flex items-center gap-4">
        {imgSrc && !imgErrored ? (
          <img
            src={imgSrc}
            alt={item.char}
            onError={() => setImgErrored(true)}
            className="h-20 w-20 object-contain rounded-xl shrink-0"
          />
        ) : (
          <div className="h-20 w-20 rounded-xl bg-waveform-well border border-outline-variant/40 flex items-center justify-center text-3xl font-bold text-sky-300 shrink-0">
            {item.char}
          </div>
        )}
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-baseline gap-2.5">
            <span className="text-3xl font-bold text-on-surface">{item.char}</span>
            <span className="font-mono text-base font-semibold text-primary tracking-wider" dir="ltr">
              {item.code}
            </span>
          </div>
          {(item.phonetic || item.meaning) && (
            <div className="text-xs font-medium text-on-surface-variant truncate">
              {item.phonetic ?? item.meaning}
            </div>
          )}
        </div>
      </div>

      {mnemonic && mnemonic.hint !== "No mnemonic yet for this symbol." && (
        <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-3 flex items-start gap-2 text-xs text-on-surface-variant">
          <Lightbulb className="w-3.5 h-3.5 text-tertiary shrink-0 mt-0.5" />
          <span>{t(`mnemonics.${item.char}.hint`, { defaultValue: mnemonic.hint })}</span>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onTogglePlay}
          className={`flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
            isPlaying ? "bg-error text-on-error" : "bg-primary text-on-primary hover:opacity-90"
          }`}
        >
          {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-3.5 h-3.5" />}
          <span>{isPlaying ? t("common.stop") : t("common.play")}</span>
        </button>

        {inKoch && (
          <button
            type="button"
            onClick={onPractice}
            className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-primary/40 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition cursor-pointer"
          >
            <Target className="w-3.5 h-3.5" />
            <span>{t("encyclopedia.practiceSymbol", { char: item.char })}</span>
          </button>
        )}
      </div>
    </section>
  );
}

export function EncyclopediaScreen() {
  const { t } = useTranslation();
  const { navigate } = useNavigation();
  const { theme } = useTheme();
  const isLightTheme = LIGHT_THEMES.has(theme);
  const audioDefaults = useAudioDefaults();
  const { play, stop, isPlaying, activeSymbolIndex } = useMorsePlayer(audioDefaults.wpm, {
    farnsworthWpm: audioDefaults.farnsworthWpm ?? undefined,
    frequency: audioDefaults.frequency,
    volume: audioDefaults.volume,
  });

  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>("letter-K");

  const allSymbols = useMemo<EncyclopediaItem[]>(() => {
    const base = DEFAULT_ALPHABET.map((s) => ({
      ...s,
      phonetic: NATO_PHONETIC[s.char],
    }));
    const prosigns = PROSIGNS.map((p) => ({
      char: p.name,
      code: p.code,
      category: "prosign" as const,
      meaning: p.meaning,
    }));
    return [...base, ...prosigns];
  }, []);

  const filteredSymbols = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSymbols.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (!q) return true;
      return (
        item.char.toLowerCase().includes(q) ||
        item.code.includes(q) ||
        (item.phonetic && item.phonetic.toLowerCase().includes(q)) ||
        (item.meaning && item.meaning.toLowerCase().includes(q))
      );
    });
  }, [allSymbols, category, query]);

  const selectedItem = useMemo(() => {
    return (
      allSymbols.find((s) => `${s.category}-${s.char}` === selectedId) ??
      filteredSymbols[0] ??
      allSymbols[0]
    );
  }, [allSymbols, filteredSymbols, selectedId]);

  const timing = useMemo(
    () => timingForWpm(audioDefaults.wpm, audioDefaults.farnsworthWpm ?? undefined),
    [audioDefaults.farnsworthWpm, audioDefaults.wpm]
  );

  const handleTogglePlay = (id: string, code: string, selectId?: string) => {
    if (selectId) setSelectedId(selectId);
    if (isPlaying && playingId === id) {
      stop();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    play(code);
  };

  const activeId = isPlaying ? playingId : null;
  const inspectorKey = `${selectedItem.category}-${selectedItem.char}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
            {t("encyclopedia.title")}
          </h1>
          <p className="text-sm text-on-surface-variant">{t("encyclopedia.description")}</p>
        </div>
        <button
          type="button"
          onClick={() => void downloadMorseReferencePdf()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high transition cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <FileDown className="w-4 h-4 text-primary" />
          <span>{t("translator.referencePdf")}</span>
        </button>
      </header>

      {/* Search & Category Filters */}
      <div className="bg-surface-container rounded-2xl border border-outline-variant/40 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-on-surface-variant absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("encyclopedia.searchPlaceholder")}
            className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/60 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? "bg-primary text-on-primary"
                    : "bg-surface-container-high text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {t(`encyclopedia.categories.${cat}`)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Symbol Inspector */}
      <div className="lg:hidden">
        <SymbolInspectorCard
          item={selectedItem}
          isPlaying={activeId === inspectorKey}
          isLightTheme={isLightTheme}
          ditMs={timing.ditMs}
          onTogglePlay={() => handleTogglePlay(inspectorKey, selectedItem.code)}
          onPractice={() => navigate("practice", { focusChars: [selectedItem.char] })}
        />
      </div>

      {/* Main Grid + Sidebars */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {filteredSymbols.length === 0 ? (
            <div className="bg-surface-container rounded-2xl border border-outline-variant/40 p-10 text-center text-sm text-on-surface-variant">
              {t("encyclopedia.noResults")}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {filteredSymbols.map((item) => {
                const id = `${item.category}-${item.char}`;
                const itemPlaying = activeId === id;
                const isSelected = selectedId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleTogglePlay(id, item.code, id)}
                    aria-label={t("common.playMorseFor", { char: item.char })}
                    className={`group text-start rounded-2xl border p-4 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      itemPlaying
                        ? "bg-primary/15 border-primary shadow-sm"
                        : isSelected
                          ? "bg-surface-container-high border-primary/70"
                          : "bg-surface-container border-outline-variant/40 hover:border-primary/60 hover:bg-surface-container-high"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-2xl font-bold text-on-surface leading-none">
                        {item.char}
                      </span>
                      <span
                        className={`p-1.5 rounded-lg transition-colors ${
                          itemPlaying
                            ? "bg-primary text-on-primary"
                            : "bg-surface-container-high text-on-surface-variant group-hover:text-primary"
                        }`}
                      >
                        {itemPlaying ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" />
                        )}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center gap-1 flex-wrap" dir="ltr">
                        {item.code.split("").map((sym, idx) => {
                          const isCurrentSym = itemPlaying && activeSymbolIndex === idx;
                          return (
                            <span
                              key={idx}
                              className={`inline-block rounded-full transition-all ${
                                sym === "-" ? "w-5 h-2" : "w-2 h-2"
                              } ${
                                isCurrentSym
                                  ? "bg-tertiary scale-125"
                                  : itemPlaying
                                    ? "bg-primary"
                                    : "bg-primary/80"
                              }`}
                            />
                          );
                        })}
                      </div>
                      <div className="font-mono text-xs text-on-surface-variant" dir="ltr">
                        {item.code}
                      </div>
                      {(item.phonetic || item.meaning) && (
                        <div className="text-xs text-on-surface-variant/80 truncate">
                          {item.phonetic ?? item.meaning}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Prosigns Table */}
          <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Radio className="w-4 h-4 text-primary" />
              <h2 className="text-base font-semibold text-on-surface">
                {t("encyclopedia.prosignsTitle")}
              </h2>
            </div>
            <div className="divide-y divide-outline-variant/30">
              {PROSIGNS.map((p) => {
                const id = `table-${p.name}`;
                const prosignSelectId = `prosign-${p.name}`;
                const rowPlaying = activeId === id;
                return (
                  <div
                    key={p.name}
                    className="py-2.5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-sm font-bold text-primary w-10 shrink-0">
                        {p.name}
                      </span>
                      <span className="font-mono text-xs text-on-surface-variant shrink-0" dir="ltr">
                        {p.code}
                      </span>
                      <span className="text-sm text-on-surface truncate">{p.meaning}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleTogglePlay(id, p.code, prosignSelectId)}
                      aria-label={t("common.playMorseFor", { char: p.name })}
                      className={`p-2 rounded-lg shrink-0 cursor-pointer transition-colors ${
                        rowPlaying
                          ? "bg-primary text-on-primary"
                          : "bg-surface-container-high text-on-surface-variant hover:text-primary"
                      }`}
                    >
                      {rowPlaying ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Sidebar: Desktop Inspector + Abbreviations & History */}
        <aside className="space-y-6">
          <div className="hidden lg:block">
            <SymbolInspectorCard
              item={selectedItem}
              isPlaying={activeId === inspectorKey}
              isLightTheme={isLightTheme}
              ditMs={timing.ditMs}
              onTogglePlay={() => handleTogglePlay(inspectorKey, selectedItem.code)}
              onPractice={() => navigate("practice", { focusChars: [selectedItem.char] })}
            />
          </div>

          <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-tertiary" />
              <h2 className="text-base font-semibold text-on-surface">
                {t("encyclopedia.abbreviationsTitle")}
              </h2>
            </div>
            <div className="divide-y divide-outline-variant/30">
              {ABBREVIATIONS.map((item) => (
                <div key={item.abbr} className="py-2 flex items-baseline justify-between gap-3">
                  <span className="font-mono text-sm font-bold text-primary shrink-0">
                    {item.abbr}
                  </span>
                  <span className="text-xs text-on-surface-variant text-end">
                    {item.meaning}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-surface-container rounded-2xl border border-outline-variant/40 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-primary" />
              <h2 className="text-base font-semibold text-on-surface">
                {t("encyclopedia.historyTitle")}
              </h2>
            </div>
            <p className="text-sm text-on-surface-variant leading-relaxed">
              {t("encyclopedia.historyText", { defaultValue: ENCYCLOPEDIA_HISTORY_TEXT })}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

