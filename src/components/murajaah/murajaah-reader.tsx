"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Keyboard,
  Mic,
  MicOff,
  Pause,
  RotateCcw,
  Volume2,
} from "lucide-react";
import type { QuranVerse } from "@/lib/quran-api";
import { toArabicDigits } from "@/lib/quran-api";
import type {
  LetterRecitationStatus,
  VerseSessionPhase,
} from "@/lib/murajaah-types";
import {
  extractNormalizedSpokenLetters,
  groupUnitsByWord,
  matchSequentialRecitationStep,
  tokenizeArabicUnits,
  type ArabicLetterUnit,
} from "@/lib/murajaah-arabic";
import {
  createArabicSpeechRecognizer,
  detectSpeechCapabilities,
  type ArabicSpeechRecognizer,
  type SpeechEngineStatus,
  type SpeechTranscriptEvent,
} from "@/lib/murajaah-speech";
import MurajaahProgress from "@/components/murajaah/murajaah-progress";

export interface MurajaahVerseOutcome {
  verseKey: string;
  verseNumber: number;
  totalUnits: number;
  completedUnits: number;
  mistakesCount: number;
  transcript: string;
  isCompleted: boolean;
}

interface MurajaahReaderProps {
  verse: QuranVerse;
  verseOrder: number;
  totalVerses: number;
  completedVersesCount: number;
  scaleClass: string;
  showTranslation: boolean;
  hasNextVerse: boolean;
  initialCompleted?: boolean;
  onVerseCompleted: (outcome: MurajaahVerseOutcome) => void;
  onMarkNeedsReview: (outcome: MurajaahVerseOutcome) => void;
  onResetVerse?: (verseNumber: number) => void;
  onNextVerse: () => void;
  onFinishSession: () => void;
}

export default function MurajaahReader({
  verse,
  verseOrder,
  totalVerses,
  completedVersesCount,
  scaleClass,
  showTranslation,
  hasNextVerse,
  initialCompleted = false,
  onVerseCompleted,
  onMarkNeedsReview,
  onResetVerse,
  onNextVerse,
  onFinishSession,
}: MurajaahReaderProps) {
  const units = useMemo(() => tokenizeArabicUnits(verse.arabic), [verse.arabic]);
  const wordGroups = useMemo(() => groupUnitsByWord(units), [units]);

  // State pembacaan bertahap per huruf
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    initialCompleted ? units.length : 0
  );
  const [hasError, setHasError] = useState<boolean>(false);
  const [mistakesCount, setMistakesCount] = useState<number>(0);
  const [spokenLog, setSpokenLog] = useState<string[]>([]);
  const [statusFeedback, setStatusFeedback] = useState<string>(
    initialCompleted
      ? "Ayat ini telah selesai dibaca."
      : "Tekan Mulai Membaca dan lafadzkan ayat secara bertahap."
  );

  // State Speech Recognition / Mikrofon
  const [speechStatus, setSpeechStatus] = useState<SpeechEngineStatus>("idle");
  const [speechMessage, setSpeechMessage] = useState<string>("");
  const [showManualFallback, setShowManualFallback] = useState<boolean>(false);
  const [manualInput, setManualInput] = useState<string>("");

  // State Audio Referensi Qari
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Refs untuk menjaga konsistensi callback Speech Recognition tanpa stale closure
  const recognizerRef = useRef<ArabicSpeechRecognizer | null>(null);
  const activeIndexRef = useRef<number>(activeIndex);
  const unitsRef = useRef<ArabicLetterUnit[]>(units);
  const consumedSlotLettersRef = useRef<Map<number, number>>(new Map());
  const interimErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedEmittedRef = useRef<boolean>(initialCompleted);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    unitsRef.current = units;
  }, [units]);

  const capabilities = useMemo(() => detectSpeechCapabilities(), []);

  const clearInterimTimer = () => {
    if (interimErrorTimerRef.current) {
      clearTimeout(interimErrorTimerRef.current);
      interimErrorTimerRef.current = null;
    }
  };

  // Bersihkan resource mikrofon & audio saat ganti ayat atau keluar halaman
  useEffect(() => {
    return () => {
      clearInterimTimer();
      recognizerRef.current?.dispose();
      recognizerRef.current = null;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const isCompleted = units.length > 0 && activeIndex >= units.length;
  const isListening =
    speechStatus === "listening" || speechStatus === "starting";

  const versePhase: VerseSessionPhase = isCompleted
    ? "completed"
    : hasError
    ? "incorrect"
    : isListening
    ? "listening"
    : "waiting";

  // Emisi event ke parent ketika seluruh huruf pada ayat selesai dibaca
  useEffect(() => {
    if (isCompleted && !completedEmittedRef.current) {
      completedEmittedRef.current = true;
      recognizerRef.current?.stop();
      clearInterimTimer();
      onVerseCompleted({
        verseKey: verse.key,
        verseNumber: verse.number,
        totalUnits: units.length,
        completedUnits: units.length,
        mistakesCount,
        transcript: spokenLog.join(" "),
        isCompleted: true,
      });
    }
  }, [
    isCompleted,
    mistakesCount,
    onVerseCompleted,
    spokenLog,
    units.length,
    verse.key,
    verse.number,
  ]);

  const applySpokenInput = useCallback(
    (
      rawAlternatives: string[],
      options: { slotIndex?: number; isFinal: boolean }
    ) => {
      const currentUnits = unitsRef.current;
      const currentIdx = activeIndexRef.current;

      if (currentIdx >= currentUnits.length) return;

      const slotIndex = options.slotIndex;
      const alreadyConsumed =
        slotIndex !== undefined
          ? consumedSlotLettersRef.current.get(slotIndex) ?? 0
          : 0;

      const targetNorm = currentUnits[currentIdx]?.normalizedChar;

      // Pilih alternatif transkripsi terbaik yang cocok dengan target berurutan dari activeIndex
      let chosenMatch = null as ReturnType<
        typeof matchSequentialRecitationStep
      > | null;
      let chosenDeltaSpeech = "";
      let chosenTotalLetters = 0;

      for (const candidateRaw of rawAlternatives) {
        if (!candidateRaw.trim()) continue;
        const allLetters = extractNormalizedSpokenLetters(
          candidateRaw,
          targetNorm
        );
        if (allLetters.length === 0) continue;

        const deltaLetters =
          slotIndex !== undefined
            ? allLetters.slice(alreadyConsumed)
            : allLetters;
        if (deltaLetters.length === 0) continue;

        const deltaText = deltaLetters.join("");
        const result = matchSequentialRecitationStep(
          currentUnits,
          currentIdx,
          deltaText
        );

        if (
          !chosenMatch ||
          result.matchedIndices.length > chosenMatch.matchedIndices.length ||
          (result.outcome !== "incorrect" && chosenMatch.outcome === "incorrect")
        ) {
          chosenMatch = result;
          chosenDeltaSpeech = deltaText;
          chosenTotalLetters = allLetters.length;
        }
      }

      if (!chosenMatch || chosenMatch.outcome === "empty") {
        return;
      }

      // Kasus 1: Minimal ada huruf yang cocok berurutan dari activeIndex
      if (chosenMatch.matchedIndices.length > 0) {
        clearInterimTimer();
        const nextIdx = chosenMatch.nextIndex;
        activeIndexRef.current = nextIdx;
        setActiveIndex(nextIdx);

        if (slotIndex !== undefined) {
          if (chosenMatch.incorrectIndex === null) {
            consumedSlotLettersRef.current.set(slotIndex, chosenTotalLetters);
          } else {
            // Hanya konsumsi huruf sampai sebelum titik ketidaksesuaian
            consumedSlotLettersRef.current.set(
              slotIndex,
              alreadyConsumed + chosenMatch.matchedIndices.length
            );
          }
        }

        setSpokenLog((prev) =>
          chosenDeltaSpeech ? [...prev, chosenDeltaSpeech] : prev
        );

        if (chosenMatch.outcome === "completed") {
          setHasError(false);
          setStatusFeedback("Alhamdulillah, bacaan selesai.");
          return;
        }

        if (chosenMatch.outcome === "partial_then_incorrect") {
          setHasError(true);
          setMistakesCount((c) => c + 1);
          setStatusFeedback(
            `Sebagian huruf benar, berhenti pada huruf ${
              chosenMatch.expectedDisplay ?? ""
            } (${chosenMatch.receivedChar ?? "?"}). Silakan ulangi.`
          );
          return;
        }

        setHasError(false);
        setStatusFeedback(
          `Bagus! Lanjut ke huruf berikutnya (${nextIdx + 1} / ${
            currentUnits.length
          }).`
        );
        return;
      }

      // Kasus 2: Tidak ada kecocokan pada huruf aktif (`incorrect`)
      if (chosenMatch.outcome === "incorrect") {
        const markIncorrectNow = () => {
          setHasError(true);
          setMistakesCount((c) => c + 1);
          setStatusFeedback(
            `Belum tepat pada huruf ke-${currentIdx + 1}. Ulangi huruf yang berwarna merah.`
          );
        };

        if (options.isFinal) {
          clearInterimTimer();
          if (slotIndex !== undefined) {
            consumedSlotLettersRef.current.set(slotIndex, chosenTotalLetters);
          }
          markIncorrectNow();
        } else {
          // Tunggu sebentar untuk interim agar engine sempat menyempurnakan suku kata Arab
          clearInterimTimer();
          interimErrorTimerRef.current = setTimeout(() => {
            if (activeIndexRef.current === currentIdx) {
              markIncorrectNow();
            }
          }, 600);
        }
      }
    },
    []
  );

  const handleToggleListening = async () => {
    if (isCompleted) return;

    if (isListening) {
      clearInterimTimer();
      recognizerRef.current?.stop();
      setStatusFeedback("Bacaan dijeda. Tekan Mulai Membaca untuk melanjutkan.");
      return;
    }

    // Hentikan audio Qari bila sedang diputar agar mikrofon tidak menangkap audio speaker
    if (audioRef.current && isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    }

    consumedSlotLettersRef.current.clear();

    if (!recognizerRef.current) {
      recognizerRef.current = createArabicSpeechRecognizer({
        onStatusChange: (status, message) => {
          setSpeechStatus(status);
          if (message) setSpeechMessage(message);
          if (
            status === "unsupported" ||
            status === "permission_denied" ||
            status === "mic_unavailable"
          ) {
            setShowManualFallback(true);
          }
        },
        onTranscript: (ev: SpeechTranscriptEvent) => {
          const candidates =
            ev.alternatives.length > 0 ? ev.alternatives : [ev.transcript];
          applySpokenInput(candidates, {
            slotIndex: ev.slotIndex,
            isFinal: ev.isFinal,
          });
        },
        onSilence: () => {
          setStatusFeedback(
            "Suara belum terdengar jelas. Silakan baca huruf target dengan jelas."
          );
        },
      });
    }

    await recognizerRef.current.start();
  };

  const handleRepeatVerse = () => {
    clearInterimTimer();
    recognizerRef.current?.stop();
    consumedSlotLettersRef.current.clear();
    completedEmittedRef.current = false;
    activeIndexRef.current = 0;
    setActiveIndex(0);
    setHasError(false);
    setMistakesCount(0);
    setSpokenLog([]);
    setManualInput("");
    setStatusFeedback(
      "Ayat diulang dari huruf pertama. Tekan Mulai Membaca untuk memulai."
    );
    onResetVerse?.(verse.number);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim() || isCompleted) return;
    applySpokenInput([manualInput], { isFinal: true });
    setManualInput("");
  };

  const toggleReferenceAudio = () => {
    if (!verse.audioUrl) return;
    if (!audioRef.current) {
      audioRef.current = new Audio(verse.audioUrl);
      audioRef.current.onended = () => setIsPlayingAudio(false);
      audioRef.current.onerror = () => setIsPlayingAudio(false);
    }

    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      if (isListening) {
        recognizerRef.current?.stop();
      }
      audioRef.current
        .play()
        .then(() => setIsPlayingAudio(true))
        .catch(() => setIsPlayingAudio(false));
    }
  };

  const resolveUnitStatus = (unitIndex: number): LetterRecitationStatus => {
    if (isCompleted || unitIndex < activeIndex) return "correct";
    if (unitIndex === activeIndex) {
      if (hasError) return "incorrect";
      if (isListening) return "listening";
      return "waiting";
    }
    return "waiting";
  };

  const statusBadgeConfig = {
    waiting: {
      label: "Menunggu Bacaan",
      className: "bg-background text-muted border-border",
    },
    listening: {
      label: "Mendengarkan...",
      className: "bg-primary/10 text-primary border-primary/25",
    },
    incorrect: {
      label: "Ulangi Huruf Ini",
      className: "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700",
    },
    completed: {
      label: "Bacaan Selesai",
      className: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700",
    },
  }[versePhase];

  return (
    <section
      aria-label={`Latihan Murajaah Ayat ${verse.number}`}
      className="bg-surface border border-border rounded-2xl overflow-hidden"
    >
      {/* Header Ayat & Status */}
      <div className="px-4 sm:px-6 py-4 border-b border-border/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-primary text-white">
            <span>Ayat {verse.number}</span>
            <span className="opacity-80 font-normal">
              ({toArabicDigits(verse.number)})
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadgeConfig.className}`}
          >
            {versePhase === "listening" && (
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            )}
            {versePhase === "completed" && (
              <CheckCircle2 size={13} className="shrink-0" />
            )}
            {versePhase === "incorrect" && (
              <AlertCircle size={13} className="shrink-0" />
            )}
            <span>{statusBadgeConfig.label}</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {verse.audioUrl && (
            <button
              type="button"
              onClick={toggleReferenceAudio}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                isPlayingAudio
                  ? "bg-primary text-white border-primary"
                  : "bg-background text-muted hover:text-primary border-border"
              }`}
            >
              {isPlayingAudio ? <Pause size={13} /> : <Volume2 size={13} />}
              <span>{isPlayingAudio ? "Jeda Qari" : "Dengar Qari"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleRepeatVerse}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-background hover:bg-border/40 text-muted hover:text-text border border-border transition-colors cursor-pointer"
            title="Ulangi ayat ini dari huruf awal"
          >
            <RotateCcw size={13} />
            <span className="hidden sm:inline">Ulangi</span>
          </button>
        </div>
      </div>

      {/* Progress Per Huruf */}
      <div className="px-4 sm:px-6 py-3.5 bg-background/40 border-b border-border/60">
        <MurajaahProgress
          completedUnitsCount={activeIndex}
          totalUnitsCount={units.length}
          hasActiveError={hasError}
          currentVerseOrder={verseOrder}
          totalVersesCount={totalVerses}
          completedVersesCount={completedVersesCount}
        />
      </div>

      {/* Area Bacaan Bertahap Per Huruf (RTL) */}
      <div className="px-4 sm:px-8 py-8 sm:py-10">
        {isCompleted ? (
          <div className="space-y-6 text-center">
            <p
              className={`quran-arabic ${scaleClass} text-emerald-700 dark:text-emerald-400 !text-center select-text leading-[2.2]`}
              lang="ar"
              dir="rtl"
            >
              {verse.arabic}
            </p>

            <div className="max-w-lg mx-auto rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-5 space-y-4">
              <div className="space-y-1">
                <p className="text-base font-bold text-emerald-800 dark:text-emerald-300">
                  Alhamdulillah, bacaan selesai.
                </p>
                <p className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                  {units.length} huruf terbaca berurutan •{" "}
                  {mistakesCount === 0
                    ? "Tanpa kesalahan"
                    : `${mistakesCount} kali koreksi ulang`}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {hasNextVerse && (
                  <button
                    type="button"
                    onClick={onNextVerse}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-semibold bg-primary hover:bg-primary-light text-white transition-colors cursor-pointer"
                  >
                    <span>Lanjut Ayat</span>
                    <ChevronRight size={16} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRepeatVerse}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-surface hover:bg-background text-text border border-border transition-colors cursor-pointer"
                >
                  <RotateCcw size={15} />
                  <span>Ulangi</span>
                </button>

                <button
                  type="button"
                  onClick={onFinishSession}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium bg-surface hover:bg-primary/[0.06] text-primary border border-primary/25 transition-colors cursor-pointer"
                >
                  <CheckCircle2 size={15} />
                  <span>Selesai</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Token huruf bertahap per kata (tidak membocorkan teks sebelum dibaca) */}
            <div
              dir="rtl"
              lang="ar"
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-4 py-2"
              aria-live="polite"
            >
              {wordGroups.map((group) => (
                <div
                  key={group.wordIndex}
                  className="inline-flex items-center gap-1.5"
                >
                  {group.units.map((unit) => {
                    const status = resolveUnitStatus(unit.index);
                    const isCurrentSlot = unit.index === activeIndex;

                    if (status === "correct") {
                      return (
                        <span
                          key={unit.index}
                          data-letter-status="correct"
                          className={`quran-arabic ${scaleClass} inline-flex items-center justify-center min-w-[2.25rem] px-2 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 !leading-[1.8]`}
                        >
                          {unit.display}
                        </span>
                      );
                    }

                    if (status === "incorrect") {
                      return (
                        <span
                          key={unit.index}
                          data-letter-status="incorrect"
                          aria-label={`Huruf salah ke-${unit.index + 1}`}
                          className={`quran-arabic ${scaleClass} inline-flex items-center justify-center min-w-[2.5rem] px-2.5 py-1 rounded-xl border-2 border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 !leading-[1.8]`}
                        >
                          {unit.display}
                        </span>
                      );
                    }

                    // WAITING / LISTENING: huruf tetap tersembunyi (_)
                    return (
                      <span
                        key={unit.index}
                        data-letter-status={status}
                        aria-label={
                          isCurrentSlot
                            ? `Menunggu huruf ke-${unit.index + 1}`
                            : `Huruf belum dibaca ke-${unit.index + 1}`
                        }
                        className={`inline-flex items-center justify-center min-w-[2.1rem] h-11 sm:h-12 px-2 rounded-xl border text-lg sm:text-xl font-bold select-none transition-colors ${
                          isCurrentSlot
                            ? isListening
                              ? "border-primary bg-primary/[0.08] text-primary ring-2 ring-primary/20"
                              : "border-primary/50 bg-primary/[0.04] text-primary"
                            : "border-border/80 bg-background text-muted/40"
                        }`}
                      >
                        _
                      </span>
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Pesan Status Real-Time */}
            <div className="text-center space-y-1">
              <p
                className={`text-xs sm:text-sm font-medium ${
                  hasError ? "text-rose-600 dark:text-rose-400" : "text-muted"
                }`}
              >
                {statusFeedback}
              </p>
              {speechMessage && (
                <p className="text-xs text-muted/90">{speechMessage}</p>
              )}
            </div>

            {/* Kontrol Utama Mikrofon */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleToggleListening}
                className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                  isListening
                    ? "bg-rose-600 hover:bg-rose-700 text-white"
                    : "bg-primary hover:bg-primary-light text-white"
                }`}
              >
                {isListening ? <MicOff size={17} /> : <Mic size={17} />}
                <span>
                  {isListening ? "Berhenti Membaca" : "Mulai Membaca"}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onMarkNeedsReview({
                    verseKey: verse.key,
                    verseNumber: verse.number,
                    totalUnits: units.length,
                    completedUnits: activeIndex,
                    mistakesCount,
                    transcript: spokenLog.join(" "),
                    isCompleted: false,
                  })
                }
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-xs sm:text-sm font-medium bg-background hover:bg-amber-50 text-amber-800 border border-amber-200 transition-colors cursor-pointer"
              >
                <AlertCircle size={15} />
                <span>Tandai Perlu Diulang</span>
              </button>

              <button
                type="button"
                onClick={() => setShowManualFallback((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3.5 py-3 rounded-xl text-xs font-medium bg-background hover:bg-border/40 text-muted border border-border transition-colors cursor-pointer"
                title="Buka input teks Arab alternatif bila mikrofon/speech recognition tidak tersedia"
              >
                <Keyboard size={14} />
                <span>Input Alternatif</span>
              </button>
            </div>

            {/* Mode Alternatif Jujur (bila Speech Recognition tidak didukung atau izin mikrofon ditolak) */}
            {showManualFallback && (
              <div className="max-w-lg mx-auto p-4 rounded-xl bg-background border border-border space-y-2.5">
                <p className="text-xs text-muted leading-relaxed">
                  {!capabilities.webSpeechSupported
                    ? "Browser/WebView ini belum mendukung pengenalan suara Arab langsung. Kamu dapat menguji pencocokan bertahap per huruf dengan mengetik huruf/kata Arab di bawah:"
                    : "Mode input teks Arab alternatif (menggunakan normalizer & pencocok urutan yang sama):"}
                </p>
                <form onSubmit={handleManualSubmit} className="flex gap-2">
                  <input
                    type="text"
                    dir="rtl"
                    lang="ar"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Ketik huruf atau kata Arab..."
                    className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-sm text-text focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-primary hover:bg-primary-light text-white cursor-pointer shrink-0"
                  >
                    Periksa
                  </button>
                </form>
              </div>
            )}

            <p className="text-[11px] text-center text-muted/80 max-w-md mx-auto">
              Catatan: Pengenalan suara browser saat ini mencocokkan urutan huruf Arab,
              dan belum menilai makhraj atau hukum tajwid secara penuh.
            </p>
          </div>
        )}

        {/* Terjemahan (opsional) */}
        {showTranslation && (
          <div className="mt-8 pt-4 border-t border-border/70">
            <p className="text-xs uppercase tracking-wider font-semibold text-muted mb-1">
              Terjemahan
            </p>
            <p className="text-sm text-muted leading-relaxed">
              {verse.translation}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
