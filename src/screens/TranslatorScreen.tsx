import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  FileAudio,
  Plus,
  Play,
  Square,
  Trash2,
  Upload,
  Pencil,
  CopyPlus,
  FileText,
  Delete,
} from "lucide-react";
import { computeSignalMetrics } from "@/core/morse";
import {
  TRANSLITERATION_PRESETS,
  applyTransliteration,
  transliterateHybrid,
  reverseTransliterateHybrid,
} from "@/core/transliteration";
import { useTranslator } from "@/core/useTranslator";
import { useMorsePlayer } from "@/core/useMorsePlayer";
import { useAudioDefaults } from "@/core/useAudioDefaults";
import { useDictionaries } from "@/core/useDictionaries";
import { createMorseWavBlob } from "@/core/audioPlayer";
import { decodeMorseAudioFile, type AudioDecodeResult } from "@/core/audioDecoder";
import {
  exportDictionary,
  parseImportedDictionary,
  validateDictionary,
  type CustomDictionary,
} from "@/core/customDictionary";
import { downloadMorseReferencePdf } from "@/core/exportUtils";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function TranslatorScreen() {
  const { t } = useTranslation();
  const dictionaries = useDictionaries();
  const [langPreset, setLangPreset] = useState("default");

  const preset = TRANSLITERATION_PRESETS[langPreset] ?? TRANSLITERATION_PRESETS.default;

  const encodePreprocess = useCallback(
    (text: string) => {
      if (langPreset === "fa" || langPreset === "ar") {
        return transliterateHybrid(text, langPreset, preset.toLatin);
      }
      return applyTransliteration(text, preset.toLatin);
    },
    [langPreset, preset]
  );

  const decodePostprocess = useCallback(
    (text: string) => {
      if (langPreset === "fa" || langPreset === "ar") {
        return reverseTransliterateHybrid(text, langPreset, preset.fromLatin);
      }
      return applyTransliteration(text, preset.fromLatin);
    },
    [langPreset, preset]
  );

  const { plainText, morse, setPlainText, setMorseText, swap, clear, loadText, sourceMode } =
    useTranslator({
      encodeMap: dictionaries.encodeMap,
      decodeMap: dictionaries.decodeMap,
      encodePreprocess,
      decodePostprocess,
    });

  const audioDefaults = useAudioDefaults();
  const [wpm, setWpm] = useState(20);
  const [frequency, setFrequency] = useState(600);

  useEffect(() => {
    setWpm(audioDefaults.wpm);
    setFrequency(audioDefaults.frequency);
  }, [audioDefaults.wpm, audioDefaults.frequency]);

  const { play, stop, isPlaying, activeSymbolIndex } = useMorsePlayer(wpm, {
    frequency,
    volume: audioDefaults.volume,
    farnsworthWpm: audioDefaults.farnsworthWpm ?? undefined,
  });

  const [copiedField, setCopiedField] = useState<"plain" | "morse" | null>(null);
  const [decodeState, setDecodeState] = useState<{
    loading: boolean;
    error: string | null;
    result: AudioDecodeResult | null;
  }>({ loading: false, error: null, result: null });

  const [newDictName, setNewDictName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const editingDict = dictionaries.dictionaries.find((d) => d.id === editingId) ?? null;

  const [newChar, setNewChar] = useState("");
  const [newCode, setNewCode] = useState("");
  const [dictError, setDictError] = useState<string | null>(null);

  const handleCopy = async (field: "plain" | "morse", value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleAudioFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setDecodeState({ loading: false, error: t("translator.fileTooLarge"), result: null });
      return;
    }
    setDecodeState({ loading: true, error: null, result: null });
    try {
      const result = await decodeMorseAudioFile(file, dictionaries.decodeMap);
      if (!result.morse) {
        setDecodeState({ loading: false, error: t("translator.noSignalDetected"), result: null });
      } else {
        setDecodeState({ loading: false, error: null, result });
      }
    } catch {
      setDecodeState({ loading: false, error: t("translator.decodeFailed"), result: null });
    }
  };

  const handleExportTxt = () => {
    triggerDownload(
      new Blob([`Plain Text:\n${plainText}\n\nMorse Code:\n${morse}\n`], {
        type: "text/plain;charset=utf-8",
      }),
      "relay-translation.txt"
    );
  };

  const handleExportJson = () => {
    triggerDownload(
      new Blob([JSON.stringify({ plainText, morse, wpm, frequency, script: langPreset }, null, 2)], {
        type: "application/json",
      }),
      "relay-translation.json"
    );
  };

  const handleDownloadWav = () => {
    if (!morse.trim()) return;
    const blob = createMorseWavBlob(morse, {
      wpm,
      farnsworthWpm: audioDefaults.farnsworthWpm ?? undefined,
      frequency,
      volume: audioDefaults.volume,
    });
    triggerDownload(blob, "relay-morse.wav");
  };

  const handleCreateDict = async () => {
    const name = newDictName.trim();
    if (!name) return;
    const created = await dictionaries.create(name);
    setNewDictName("");
    setEditingId(created.id);
  };

  const handleImportDict = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedDictionary(text);
      if (!parsed) {
        setDictError(t("translator.dictionary.importFailed"));
        return;
      }
      await dictionaries.addImported(parsed);
      setDictError(null);
    } catch {
      setDictError(t("translator.dictionary.importFailed"));
    }
  };

  const handleAddEntry = async (dict: CustomDictionary) => {
    const ch = newChar.trim().toUpperCase();
    const c = newCode.trim();
    if (!ch || !c) return;
    if (!/^[.-]+$/.test(c)) {
      setDictError(t("translator.dictionary.invalidCode"));
      return;
    }
    setDictError(null);
    await dictionaries.updateEntries(dict.id, { ...dict.entries, [ch]: c });
    setNewChar("");
    setNewCode("");
  };

  const symbols = morse.split("");
  let toneIndex = 0;
  const signalMetrics = computeSignalMetrics(
    morse,
    wpm,
    audioDefaults.farnsworthWpm ?? undefined
  );

  const appendMorseToken = (token: "." | "-" | " " | " / ") => {
    if (token === " ") {
      setMorseText(morse.endsWith(" ") ? morse : `${morse} `);
    } else if (token === " / ") {
      setMorseText(`${morse.trimEnd()} / `);
    } else {
      setMorseText(`${morse}${token}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-on-surface">{t("translator.title")}</h1>
          <p className="text-sm text-on-surface-variant">{t("translator.description")}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
            {t("translator.script.title")}
          </label>
          <select
            value={langPreset}
            onChange={(e) => setLangPreset(e.target.value)}
            className="rounded-xl bg-surface-container border border-outline-variant px-3 py-2 text-sm text-on-surface outline-none focus:border-primary"
          >
            {Object.entries(TRANSLITERATION_PRESETS).map(([key, p]) => (
              <option key={key} value={key}>
                {t(`translator.script.${key}`, { defaultValue: p.name })}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bidirectional Panels */}
      <section className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] gap-4 items-stretch">
        {/* Plain Text */}
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {t("translator.plainText")}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleCopy("plain", plainText)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-high text-xs font-medium text-on-surface hover:text-primary cursor-pointer"
              >
                {copiedField === "plain" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedField === "plain" ? t("common.copied") : t("common.copy")}</span>
              </button>
            </div>
          </div>
          <textarea
            value={plainText}
            onChange={(e) => setPlainText(e.target.value)}
            placeholder={t("translator.textPlaceholder")}
            readOnly={sourceMode === "morse"}
            rows={5}
            className="w-full flex-1 rounded-xl bg-surface border border-outline-variant/60 p-3.5 text-sm text-on-surface placeholder:text-outline outline-none focus:border-primary resize-none"
          />
        </div>

        {/* Swap & Clear */}
        <div className="flex lg:flex-col items-center justify-center gap-2">
          <button
            type="button"
            onClick={swap}
            title={t("translator.swapDirection")}
            aria-label={t("translator.swapDirection")}
            className="p-3 rounded-xl bg-surface-container border border-outline-variant/60 text-primary hover:bg-surface-container-high transition cursor-pointer"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={clear}
            title={t("common.clearTranslation")}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-on-surface-variant hover:text-error cursor-pointer"
          >
            {t("common.clear")}
          </button>
        </div>

        {/* Morse Code */}
        <div className="rounded-2xl bg-surface-container border border-outline-variant/60 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-on-surface-variant">
              {t("translator.morseCode")}
            </span>
            <button
              type="button"
              onClick={() => handleCopy("morse", morse)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-high text-xs font-medium text-on-surface hover:text-primary cursor-pointer"
            >
              {copiedField === "morse" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedField === "morse" ? t("common.copied") : t("common.copy")}</span>
            </button>
          </div>
          <textarea
            value={morse}
            onChange={(e) => setMorseText(e.target.value)}
            placeholder={t("translator.morsePlaceholder")}
            readOnly={sourceMode === "text"}
            rows={4}
            dir="ltr"
            className="w-full flex-1 rounded-xl bg-surface border border-outline-variant/60 p-3.5 font-mono text-sm tracking-wider text-primary placeholder:text-outline outline-none focus:border-primary resize-none"
          />
          <div className="flex flex-wrap items-center gap-1.5 pt-1" dir="ltr">
            <button
              type="button"
              onClick={() => appendMorseToken(".")}
              className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant/50 hover:border-primary text-xs font-bold text-on-surface cursor-pointer"
            >
              • {t("learn.dot")}
            </button>
            <button
              type="button"
              onClick={() => appendMorseToken("-")}
              className="px-3 py-1.5 rounded-lg bg-surface-container-high border border-outline-variant/50 hover:border-primary text-xs font-bold text-on-surface cursor-pointer"
            >
              − {t("learn.dash")}
            </button>
            <button
              type="button"
              onClick={() => appendMorseToken(" ")}
              className="px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/50 hover:border-primary text-xs font-medium text-on-surface-variant cursor-pointer"
            >
              {t("academy.keyer.letterGap")}
            </button>
            <button
              type="button"
              onClick={() => appendMorseToken(" / ")}
              className="px-2.5 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant/50 hover:border-primary text-xs font-medium text-on-surface-variant cursor-pointer"
            >
              /
            </button>
            <button
              type="button"
              disabled={!morse}
              onClick={() => setMorseText(morse.slice(0, -1))}
              aria-label="Backspace"
              className="p-1.5 rounded-lg bg-surface-container-low border border-outline-variant/50 hover:border-primary disabled:opacity-40 text-on-surface-variant cursor-pointer ms-auto"
            >
              <Delete className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Signal Playback & Export Toolbar */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-on-surface-variant">
          <span className="font-semibold uppercase tracking-wider">{t("learn.signalAnalysis")}</span>
          {signalMetrics.characters > 0 && (
            <span className="font-mono text-primary tabular-nums">
              {t("translator.signalStats", {
                dits: signalMetrics.dits,
                dahs: signalMetrics.dahs,
                seconds: signalMetrics.estimatedSeconds,
              })}
            </span>
          )}
        </div>
        <div className="rounded-xl bg-waveform-well border border-outline-variant/40 p-4 min-h-[56px] flex items-center flex-wrap gap-1 font-mono text-base">
          {!morse.trim() ? (
            <span className="text-xs text-slate-400">{t("translator.typeToSeeSignal")}</span>
          ) : (
            symbols.map((ch, idx) => {
              const isTone = ch === "." || ch === "-";
              const myToneIdx = isTone ? toneIndex++ : -1;
              const active = isPlaying && isTone && myToneIdx === activeSymbolIndex;
              return (
                <span
                  key={idx}
                  className={`transition-transform ${
                    ch === "/"
                      ? "mx-1.5 text-slate-400"
                      : ch === " "
                        ? "w-1.5"
                        : active
                          ? "text-amber-300 scale-125 font-bold"
                          : "text-sky-300"
                  }`}
                >
                  {ch}
                </span>
              );
            })
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-on-surface-variant">
              <span>{t("translator.speedWpm")}</span>
              <span className="font-mono font-bold text-primary">{wpm} WPM</span>
            </div>
            <input
              type="range"
              min={5}
              max={40}
              value={wpm}
              onChange={(e) => setWpm(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-on-surface-variant">
              <span>{t("translator.toneHz")}</span>
              <span className="font-mono font-bold text-primary">{frequency} Hz</span>
            </div>
            <input
              type="range"
              min={300}
              max={1000}
              step={25}
              value={frequency}
              onChange={(e) => setFrequency(Number(e.target.value))}
              className="w-full accent-primary"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={!morse.trim()}
            onClick={() => (isPlaying ? stop() : play(morse))}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm disabled:opacity-40 cursor-pointer ${
              isPlaying ? "bg-error text-on-error" : "bg-primary text-on-primary"
            }`}
          >
            {isPlaying ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{isPlaying ? t("common.stop") : t("common.play")}</span>
          </button>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!morse.trim()}
              onClick={handleExportTxt}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("translator.exportTxt")}</span>
            </button>
            <button
              type="button"
              disabled={!morse.trim()}
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("translator.exportJson")}</span>
            </button>
            <button
              type="button"
              disabled={!morse.trim()}
              onClick={handleDownloadWav}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("translator.downloadWav")}</span>
            </button>
            <button
              type="button"
              onClick={() => void downloadMorseReferencePdf()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span>{t("translator.referencePdf")}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Decode Audio Recording */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-on-surface">{t("translator.decodeAudio")}</h2>
          <p className="text-xs text-on-surface-variant">{t("translator.decodeAudioDescription")}</p>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-outline-variant bg-surface p-6 cursor-pointer hover:border-primary transition">
          <FileAudio className="w-7 h-7 text-primary" />
          <span className="text-sm font-medium text-on-surface">
            {decodeState.loading ? t("translator.decoding") : t("translator.clickToUpload")}
          </span>
          <span className="text-xs text-on-surface-variant">{t("translator.fileSizeLimit")}</span>
          <input type="file" accept="audio/*" onChange={handleAudioFile} className="hidden" />
        </label>

        {decodeState.error && <p className="text-xs font-semibold text-error">{decodeState.error}</p>}

        {decodeState.result && (
          <div className="rounded-xl bg-surface-container-high border border-outline-variant/50 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-primary">
                {t("translator.decoded", { confidence: decodeState.result.confidence })}
              </span>
              <button
                type="button"
                onClick={() => loadText(decodeState.result!.text)}
                className="px-3 py-1 rounded-lg bg-primary text-on-primary font-semibold cursor-pointer"
              >
                {t("translator.useThisText")}
              </button>
            </div>
            <div className="text-sm font-bold text-on-surface">{decodeState.result.text}</div>
            <div className="font-mono text-xs text-on-surface-variant">{decodeState.result.morse}</div>
          </div>
        )}
      </section>

      {/* Custom Dictionaries */}
      <section className="rounded-2xl bg-surface-container border border-outline-variant/60 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-on-surface">{t("translator.dictionary.title")}</h2>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-outline-variant text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{t("translator.dictionary.import")}</span>
              <input type="file" accept=".json,application/json" onChange={handleImportDict} className="hidden" />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => dictionaries.selectDictionary(null)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
              dictionaries.activeId === null
                ? "bg-primary text-on-primary"
                : "bg-surface-container-high text-on-surface"
            }`}
          >
            {t("translator.dictionary.default")}
          </button>

          {dictionaries.dictionaries.map((d) => (
            <div
              key={d.id}
              className={`inline-flex items-center gap-1 rounded-xl px-2 py-1 border ${
                dictionaries.activeId === d.id
                  ? "bg-primary/15 border-primary text-primary"
                  : "bg-surface-container-high border-outline-variant/50 text-on-surface"
              }`}
            >
              <button
                type="button"
                onClick={() => dictionaries.selectDictionary(d.id)}
                className="px-2 py-1 text-xs font-semibold cursor-pointer"
              >
                {d.name}
              </button>
              <button
                type="button"
                onClick={() => setEditingId(editingId === d.id ? null : d.id)}
                title={t("translator.dictionary.editorTitle")}
                className="p-1 hover:text-primary cursor-pointer"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => dictionaries.duplicate(d.id)}
                title={t("translator.dictionary.duplicate")}
                className="p-1 hover:text-primary cursor-pointer"
              >
                <CopyPlus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    new Blob([exportDictionary(d)], { type: "application/json" }),
                    `${d.name.toLowerCase().replace(/\s+/g, "-")}.json`
                  )
                }
                title={t("translator.dictionary.export")}
                className="p-1 hover:text-primary cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (editingId === d.id) setEditingId(null);
                  void dictionaries.remove(d.id);
                }}
                title={t("translator.dictionary.delete")}
                className="p-1 hover:text-error cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2 max-w-md">
          <input
            type="text"
            value={newDictName}
            onChange={(e) => setNewDictName(e.target.value)}
            placeholder={t("translator.dictionary.namePlaceholder")}
            className="flex-1 rounded-xl bg-surface border border-outline-variant px-3 py-2 text-xs text-on-surface outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={handleCreateDict}
            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t("translator.dictionary.new")}</span>
          </button>
        </div>

        {dictError && <p className="text-xs text-error font-semibold">{dictError}</p>}

        {editingDict && (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-on-surface">
                {t("translator.dictionary.editorTitle")}: {editingDict.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                {t("common.close")}
              </button>
            </div>

            {validateDictionary(editingDict.entries).map((issue, idx) => (
              <p key={idx} className="text-xs text-tertiary">
                {issue.conflictsWith
                  ? t("translator.dictionary.conflictWarning", {
                      code: issue.code,
                      other: issue.conflictsWith,
                    })
                  : t("translator.dictionary.invalidCode")}
              </p>
            ))}

            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={newChar}
                onChange={(e) => setNewChar(e.target.value)}
                maxLength={2}
                placeholder={t("translator.dictionary.character")}
                className="w-24 rounded-lg bg-surface border border-outline-variant px-2.5 py-1.5 text-xs text-on-surface"
              />
              <input
                type="text"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder={t("translator.dictionary.code")}
                className="w-36 rounded-lg bg-surface border border-outline-variant px-2.5 py-1.5 font-mono text-xs text-primary"
              />
              <button
                type="button"
                onClick={() => handleAddEntry(editingDict)}
                className="px-3.5 py-1.5 rounded-lg bg-primary text-on-primary text-xs font-semibold cursor-pointer"
              >
                {t("translator.dictionary.addEntry")}
              </button>
            </div>

            {Object.keys(editingDict.entries).length === 0 ? (
              <p className="text-xs text-on-surface-variant">{t("translator.dictionary.noEntries")}</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(editingDict.entries).map(([ch, code]) => (
                  <div
                    key={ch}
                    className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-1.5 text-xs"
                  >
                    <span>
                      <strong className="text-on-surface">{ch}</strong>{" "}
                      <span className="font-mono text-primary">{code}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = { ...editingDict.entries };
                        delete next[ch];
                        void dictionaries.updateEntries(editingDict.id, next);
                      }}
                      className="text-on-surface-variant hover:text-error cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
