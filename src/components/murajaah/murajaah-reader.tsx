"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Mic,
  MicOff,
  Pause,
  RotateCcw,
  Volume2,
} from "lucide-react";
import type { QuranVerse } from "@/lib/quran-api";
import { toArabicDigits } from "@/lib/quran-api";
import type { VerseSessionPhase } from "@/lib/murajaah-types";
import {
  extractSpokenArabicWords,
  matchContinuousRecitation,
  tokenizeAyahWords,
  type AyahWordToken,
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
  const words = useMemo(() => tokenizeAyahWords(verse.arabic), [verse.arabic]);

  // Progres bacaan real-time mengikuti suara pengguna
  const [matchedCount, setMatchedCount] = useState<number>(() =>
    initialCompleted ? words.length : 0
  );
  const [hasError, setHasError] = useState<boolean>(false);
  const [heardMismatchText, setHeardMismatchText] = useState<string>("");
  const [lastHeardSnippet, setLastHeardSnippet] = useState<string>("");
  const [mistakesCount, setMistakesCount] = useState<number>(0);
  const [spokenLog, setSpokenLog] = useState<string[]>([]);
  const [statusFeedback, setStatusFeedback] = useState<string>(
    initialCompleted
      ? "Ayat ini telah selesai dibaca."
      : "Teks ayat disembunyikan. Tekan Mulai Membaca lalu baca ayat secara normal."
  );

  // State Speech Recognition
  const [speechStatus, setSpeechStatus] = useState<SpeechEngineStatus>("idle");
  const [speechEngineInfo, setSpeechEngineInfo] = useState<string>("");
  const [fallbackArabicInput, setFallbackArabicInput] = useState<string>("");

  // Audio referensi Qari
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Refs untuk callback Speech Recognition tanpa stale closure
  const recognizerRef = useRef<ArabicSpeechRecognizer | null>(null);
  const matchedCountRef = useRef<number>(matchedCount);
  const wordsRef = useRef<AyahWordToken[]>(words);
  const consumedSlotWordsRef = useRef<Map<number, number>>(new Map());
  const interimErrorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const completedEmittedRef = useRef<boolean>(initialCompleted);

  useEffect(() => {
    matchedCountRef.current = matchedCount;
  }, [matchedCount]);

  useEffect(() => {
    wordsRef.current = words;
  }, [words]);

  const emptySubscribe = useCallback(() => () => {}, []);
  const activeEngineName = useSyncExternalStore(
    emptySubscribe,
    () => detectSpeechCapabilities().activeEngineName,
    () => "Memeriksa engine pengenalan suara..."
  );

  const clearInterimTimer = () => {
    if (interimErrorTimerRef.current) {
      clearTimeout(interimErrorTimerRef.current);
      interimErrorTimerRef.current = null;
    }
  };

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

  const isCompleted = words.length > 0 && matchedCount >= words.length;
  const isListening =
    speechStatus === "listening" || speechStatus === "starting";
  const isSpeechBlocked =
    speechStatus === "unsupported" ||
    speechStatus === "permission_denied" ||
    speechStatus === "mic_unavailable";

  const phase: VerseSessionPhase = isCompleted
    ? "completed"
    : isSpeechBlocked
    ? "unsupported"
    : hasError
    ? "incorrect"
    : isListening
    ? "listening"
    : "ready";

  useEffect(() => {
    if (isCompleted && !completedEmittedRef.current) {
      completedEmittedRef.current = true;
      recognizerRef.current?.stop();
      clearInterimTimer();
      onVerseCompleted({
        verseKey: verse.key,
        verseNumber: verse.number,
        totalUnits: words.length,
        completedUnits: words.length,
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
    verse.key,
    verse.number,
    words.length,
  ]);

  const processSpeechAlternatives = useCallback(
    (
      alternatives: string[],
      options: { slotIndex?: number; isFinal: boolean }
    ) => {
      const currentWords = wordsRef.current;
      const currentMatched = matchedCountRef.current;
      if (currentMatched >= currentWords.length) return;

      const slotIndex = options.slotIndex;
      const prevConsumed =
        slotIndex !== undefined
          ? consumedSlotWordsRef.current.get(slotIndex) ?? 0
          : 0;

      let bestResult: ReturnType<typeof matchContinuousRecitation> | null = null;
      let bestSpokenAllCount = 0;
      let bestDeltaText = "";

      for (const candidate of alternatives) {
        if (!candidate.trim()) continue;
        const spokenList = extractSpokenArabicWords(candidate);
        if (spokenList.length === 0) continue;

        const deltaList =
          slotIndex !== undefined ? spokenList.slice(prevConsumed) : spokenList;
        if (deltaList.length === 0) continue;

        const deltaText = deltaList.join(" ");
        const res = matchContinuousRecitation(
          currentWords,
          currentMatched,
          deltaText
        );

        const rank = (r: ReturnType<typeof matchContinuousRecitation>) => {
          if (r.outcome === "completed") return 1000 + r.matchedIndices.length;
          if (r.outcome === "advanced") return 500 + r.matchedIndices.length;
          if (r.outcome === "reanchored_partial") return 300;
          if (r.outcome === "partial_then_incorrect") {
            return 200 + r.matchedIndices.length;
          }
          return 0;
        };

        if (!bestResult || rank(res) > rank(bestResult)) {
          bestResult = res;
          bestSpokenAllCount = spokenList.length;
          bestDeltaText = deltaText;
        }
      }

      if (!bestResult || bestResult.outcome === "empty") return;

      if (bestDeltaText) {
        setLastHeardSnippet(bestDeltaText);
      }

      // 1. Bacaan berkesinambungan cocok sebagian atau seluruh sisa ayat
      if (
        bestResult.outcome === "advanced" ||
        bestResult.outcome === "completed"
      ) {
        clearInterimTimer();
        matchedCountRef.current = bestResult.nextMatchedCount;
        setMatchedCount(bestResult.nextMatchedCount);
        setHasError(false);
        setHeardMismatchText("");
        setSpokenLog((prev) => [...prev, bestDeltaText]);

        if (slotIndex !== undefined) {
          consumedSlotWordsRef.current.set(
            slotIndex,
            prevConsumed + bestResult.consumedSpokenWords
          );
        }

        if (bestResult.outcome === "completed") {
          setStatusFeedback("Alhamdulillah, seluruh ayat terbaca dengan benar.");
        } else {
          setStatusFeedback(
            `Terekam ${bestResult.nextMatchedCount} dari ${currentWords.length} bagian ayat. Lanjutkan bacaanmu...`
          );
        }
        return;
      }

      // 2. Pengguna mengulang frase yang sebelumnya sudah benar (belum mencapai cursor aktif)
      if (bestResult.outcome === "reanchored_partial") {
        clearInterimTimer();
        setHasError(false);
        if (slotIndex !== undefined && options.isFinal) {
          consumedSlotWordsRef.current.set(slotIndex, bestSpokenAllCount);
        }
        setStatusFeedback("Melanjutkan pengulangan bacaan...");
        return;
      }

      // 3. Sebagian cocok lalu menemui kata tidak sesuai -> majukan yang cocok saja, tahan pada kata salah
      if (bestResult.outcome === "partial_then_incorrect") {
        clearInterimTimer();
        matchedCountRef.current = bestResult.nextMatchedCount;
        setMatchedCount(bestResult.nextMatchedCount);
        setSpokenLog((prev) => [...prev, bestDeltaText]);

        const flagMismatch = () => {
          setHasError(true);
          setHeardMismatchText(bestResult?.receivedText ?? "");
          setMistakesCount((c) => c + 1);
          setStatusFeedback(
            "Ada ketidaksesuaian pada bagian berwarna merah. Ulangi bagian tersebut agar progres berlanjut."
          );
        };

        if (options.isFinal) {
          if (slotIndex !== undefined) {
            consumedSlotWordsRef.current.set(slotIndex, bestSpokenAllCount);
          }
          flagMismatch();
        } else {
          if (slotIndex !== undefined) {
            consumedSlotWordsRef.current.set(
              slotIndex,
              prevConsumed + Math.max(0, bestResult.consumedSpokenWords - 1)
            );
          }
          interimErrorTimerRef.current = setTimeout(() => {
            if (matchedCountRef.current === bestResult?.nextMatchedCount) {
              flagMismatch();
            }
          }, 700);
        }
        return;
      }

      // 4. Tidak sesuai pada bagian aktif (`incorrect`) -> jangan majukan progres
      if (bestResult.outcome === "incorrect") {
        const flagIncorrect = () => {
          setHasError(true);
          setHeardMismatchText(bestResult?.receivedText ?? "");
          setMistakesCount((c) => c + 1);
          setStatusFeedback(
            "Bacaan belum sesuai target berwarna merah. Ulangi bagian ini untuk melanjutkan."
          );
        };

        if (options.isFinal) {
          clearInterimTimer();
          if (slotIndex !== undefined) {
            consumedSlotWordsRef.current.set(slotIndex, bestSpokenAllCount);
          }
          flagIncorrect();
        } else {
          clearInterimTimer();
          interimErrorTimerRef.current = setTimeout(() => {
            if (matchedCountRef.current === currentMatched) {
              flagIncorrect();
            }
          }, 700);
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
      setStatusFeedback("Mikrofon dijeda. Tekan Mulai Membaca untuk melanjutkan.");
      return;
    }

    if (audioRef.current && isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    }

    consumedSlotWordsRef.current.clear();

    if (!recognizerRef.current) {
      recognizerRef.current = createArabicSpeechRecognizer({
        onStatusChange: (status, message) => {
          setSpeechStatus(status);
          if (message) setSpeechEngineInfo(message);
        },
        onTranscript: (ev: SpeechTranscriptEvent) => {
          const candidates =
            ev.alternatives.length > 0 ? ev.alternatives : [ev.transcript];
          processSpeechAlternatives(candidates, {
            slotIndex: ev.slotIndex,
            isFinal: ev.isFinal,
          });
        },
        onSilence: () => {
          setStatusFeedback(
            "Belum ada suara bacaan yang tertangkap. Bacalah ayat dengan suara jelas dekat mikrofon."
          );
        },
      });
    }

    await recognizerRef.current.start();
  };

  const handleRepeatVerse = () => {
    clearInterimTimer();
    recognizerRef.current?.stop();
    consumedSlotWordsRef.current.clear();
    completedEmittedRef.current = false;
    matchedCountRef.current = 0;
    setMatchedCount(0);
    setHasError(false);
    setHeardMismatchText("");
    setLastHeardSnippet("");
    setMistakesCount(0);
    setSpokenLog([]);
    setFallbackArabicInput("");
    setStatusFeedback(
      "Teks ayat disembunyikan kembali. Tekan Mulai Membaca untuk mengulang ayat ini."
    );
    onResetVerse?.(verse.number);
  };

  const handleFallbackTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fallbackArabicInput.trim() || isCompleted) return;
    processSpeechAlternatives([fallbackArabicInput], { isFinal: true });
    setFallbackArabicInput("");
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

  const statusBadge = {
    ready: {
      label: "Siap Membaca",
      cls: "bg-background text-muted border-border",
    },
    listening: {
      label: "Mendengarkan...",
      cls: "bg-primary/10 text-primary border-primary/25",
    },
    incorrect: {
      label: "Perlu Diulang",
      cls: "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-700",
    },
    completed: {
      label: "Ayat Selesai",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-700",
    },
    unsupported: {
      label: "Mikrofon / ASR Tidak Aktif",
      cls: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
    },
  }[phase];

  const revealedWords = words.slice(0, matchedCount);
  const errorWord = hasError ? words[matchedCount] : undefined;

  return (
    <section
      aria-label={`Murajaah Ayat ${verse.number}`}
      className="bg-surface border border-border rounded-2xl overflow-hidden"
    >
      {/* Header Ayat */}
      <div className="px-4 sm:px-6 py-4 border-b border-border/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-primary text-white">
            <span>Ayat {verse.number}</span>
            <span className="opacity-80 font-normal">
              ({toArabicDigits(verse.number)})
            </span>
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${statusBadge.cls}`}
          >
            {phase === "listening" && (
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
            )}
            {phase === "completed" && (
              <CheckCircle2 size={13} className="shrink-0" />
            )}
            {(phase === "incorrect" || phase === "unsupported") && (
              <AlertCircle size={13} className="shrink-0" />
            )}
            <span>{statusBadge.label}</span>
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
          >
            <RotateCcw size={13} />
            <span className="hidden sm:inline">Ulangi</span>
          </button>
        </div>
      </div>

      {/* Bar Progress Bacaan */}
      <div className="px-4 sm:px-6 py-3.5 bg-background/40 border-b border-border/60">
        <MurajaahProgress
          matchedWordsCount={matchedCount}
          totalWordsCount={words.length}
          hasActiveError={hasError}
          currentVerseOrder={verseOrder}
          totalVersesCount={totalVerses}
          completedVersesCount={completedVersesCount}
        />
      </div>

      {/* Konten Utama Mushaf Bertahap */}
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
                  Alhamdulillah, bacaan ayat selesai.
                </p>
                <p className="text-xs text-emerald-700/85 dark:text-emerald-300/85">
                  Seluruh {words.length} bagian ayat telah terbaca berurutan •{" "}
                  {mistakesCount === 0
                    ? "Tanpa koreksi ulang"
                    : `${mistakesCount} kali perbaikan bacaan`}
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
          <div className="space-y-7">
            {/* 1. Sebelum membaca: ayat 100% tersembunyi tanpa membocorkan teks target */}
            {matchedCount === 0 && !hasError ? (
              <div
                data-recitation-state="hidden"
                className="min-h-[140px] flex flex-col items-center justify-center text-center rounded-xl border border-dashed border-border bg-background/50 px-5 py-8 space-y-3"
              >
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center border ${
                    isListening
                      ? "bg-primary/10 border-primary text-primary animate-pulse"
                      : "bg-surface border-border text-muted"
                  }`}
                >
                  <Mic size={20} />
                </div>
                <div className="space-y-1 max-w-md">
                  <p className="text-sm font-semibold text-text">
                    {isListening
                      ? "Mendengarkan bacaanmu..."
                      : "Teks ayat tersembunyi untuk menjaga hafalan"}
                  </p>
                  <p className="text-xs text-muted leading-relaxed">
                    {isListening
                      ? "Bacalah ayat ini secara normal dari awal hingga akhir. Teks akan muncul bertahap mengikuti suara bacaanmu."
                      : "Tekan Mulai Membaca, lalu lafadzkan ayat secara normal tanpa jeda per kata."}
                  </p>
                </div>
              </div>
            ) : (
              /* 2. Saat membaca: hanya bagian yang sudah cocok (hijau) + titik salah (merah) yang tampil */
              <div className="min-h-[140px] rounded-xl border border-border/80 bg-background/35 px-5 sm:px-7 py-6 flex flex-col justify-center">
                <p
                  dir="rtl"
                  lang="ar"
                  className={`quran-arabic ${scaleClass} !text-right leading-[2.3] select-text`}
                  aria-live="polite"
                >
                  {revealedWords.map((w) => (
                    <span
                      key={w.index}
                      data-token-status="correct"
                      className="text-emerald-700 dark:text-emerald-400"
                    >
                      {w.display}{" "}
                    </span>
                  ))}

                  {errorWord && (
                    <span
                      data-token-status="incorrect"
                      className="text-rose-600 dark:text-rose-400 bg-rose-500/10 border-b-2 border-rose-500 rounded-md px-1.5 mx-0.5"
                    >
                      {errorWord.display}
                    </span>
                  )}

                  {isListening && !hasError && (
                    <span
                      aria-hidden="true"
                      className="inline-block align-middle w-2 h-6 bg-primary/70 rounded-full animate-pulse mr-2"
                    />
                  )}
                </p>

                {hasError && heardMismatchText && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 mt-3 pt-2.5 border-t border-border/60 text-right">
                    Terdengar: <span dir="rtl" lang="ar" className="font-semibold">{heardMismatchText}</span> — ulangi bagian berwarna merah.
                  </p>
                )}
              </div>
            )}

            {/* Pesan Status & Hasil Transkripsi Real-time */}
            <div className="text-center space-y-1.5">
              <p
                className={`text-xs sm:text-sm font-medium ${
                  hasError
                    ? "text-rose-600 dark:text-rose-400"
                    : isSpeechBlocked
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-muted"
                }`}
              >
                {speechEngineInfo && isSpeechBlocked
                  ? speechEngineInfo
                  : statusFeedback}
              </p>

              {lastHeardSnippet && isListening && (
                <p className="text-xs text-muted">
                  Terdeteksi suara:{" "}
                  <span dir="rtl" lang="ar" className="font-medium text-text">
                    {lastHeardSnippet}
                  </span>
                </p>
              )}
            </div>

            {/* Tombol Kontrol Mikrofon */}
            <div className="flex flex-wrap items-center justify-center gap-3">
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
                    totalUnits: words.length,
                    completedUnits: matchedCount,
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
            </div>

            {/* Fallback Jujur ketika Speech Recognition Tidak Tersedia / Diblokir */}
            {isSpeechBlocked && (
              <div className="max-w-xl mx-auto p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                    Pengenalan Suara Real-Time Tidak Aktif
                  </p>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    SIRAJ tidak melakukan simulasi suara palsu. Jika mikrofon ditolak atau browser/WebView ini belum mendukung pengenalan suara Arab (ar-SA), gunakan Chrome/Edge untuk membaca langsung, atau uji logika pencocokan teks Arab di bawah ini secara manual:
                  </p>
                </div>
                <form onSubmit={handleFallbackTextSubmit} className="flex gap-2">
                  <input
                    type="text"
                    dir="rtl"
                    lang="ar"
                    value={fallbackArabicInput}
                    onChange={(e) => setFallbackArabicInput(e.target.value)}
                    placeholder="Ketik rangkaian bacaan Arab (manual tanpa suara)..."
                    className="flex-1 px-3 py-2 rounded-lg bg-surface border border-border text-sm text-text focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-primary hover:bg-primary-light text-white cursor-pointer shrink-0"
                  >
                    Uji Teks
                  </button>
                </form>
              </div>
            )}

            <p className="text-[11px] text-center text-muted/85 max-w-lg mx-auto">
              Engine aktif: {activeEngineName}. Pengenalan suara browser mencocokkan rangkaian kata Arab dan belum dapat menilai makhraj serta tajwid secara penuh.
            </p>
          </div>
        )}

        {/* Terjemahan hanya ditampilkan setelah ayat selesai dibaca agar hafalan tidak bocor */}
        {showTranslation && isCompleted && (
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
