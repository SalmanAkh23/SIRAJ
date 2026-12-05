"use client";

import { useCallback, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Languages,
} from "lucide-react";
import type { QuranVerse } from "@/lib/quran-api";
import { evaluateVerseRecitation } from "@/lib/murajaah-engine";
import type {
  MurajaahMode,
  MurajaahRangeSelection,
  VerseEvaluationResult,
  VerseMurajaahStatus,
  VerseSessionItemState,
} from "@/lib/murajaah-types";
import MurajaahReader, {
  type MurajaahVerseOutcome,
} from "@/components/murajaah/murajaah-reader";

interface MurajaahSessionProps {
  verses: QuranVerse[];
  range: MurajaahRangeSelection;
  mode: MurajaahMode;
  showTranslationDefault: boolean;
  onFinishSession: (results: VerseEvaluationResult[]) => void;
  onExitSession: () => void;
}

type ScaleKey = 1 | 2 | 3;

const SCALE_CLASS: Record<ScaleKey, string> = {
  1: "quran-arabic--sm",
  2: "quran-arabic--md",
  3: "quran-arabic--lg",
};

const BASMALAH_TEXT = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";

export default function MurajaahSession({
  verses,
  range,
  mode: _mode,
  showTranslationDefault,
  onFinishSession,
  onExitSession,
}: MurajaahSessionProps) {
  const [activeVerseIndex, setActiveVerseIndex] = useState<number>(0);
  const activeVerse = verses[activeVerseIndex] ?? verses[0];

  const [verseStates, setVerseStates] = useState<
    Record<number, VerseSessionItemState>
  >(() => {
    const initial: Record<number, VerseSessionItemState> = {};
    verses.forEach((v, idx) => {
      initial[v.number] = {
        verseKey: v.key,
        verseNumber: v.number,
        chapterId: v.chapterId,
        status: idx === 0 ? "sedang_dibaca" : "belum_dibaca",
        voiceTranscriptDraft: "",
        reviewNote: "",
      };
    });
    return initial;
  });

  const [verseOutcomes, setVerseOutcomes] = useState<
    Record<number, MurajaahVerseOutcome>
  >({});

  const [showTranslation, setShowTranslation] = useState<boolean>(
    showTranslationDefault
  );
  const [scale, setScale] = useState<ScaleKey>(2);

  const completedVersesCount = useMemo(() => {
    return verses.filter((v) => verseStates[v.number]?.status === "selesai")
      .length;
  }, [verses, verseStates]);

  const needsReviewCount = useMemo(() => {
    return verses.filter(
      (v) => verseStates[v.number]?.status === "perlu_diperiksa"
    ).length;
  }, [verses, verseStates]);

  const sessionPercent = useMemo(() => {
    if (verses.length === 0) return 0;
    return Math.round((completedVersesCount / verses.length) * 100);
  }, [completedVersesCount, verses.length]);

  const focusVerseAtIndex = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= verses.length) return;
      const target = verses[nextIndex];
      if (!target) return;

      setActiveVerseIndex(nextIndex);
      setVerseStates((prev) => {
        const current = prev[target.number];
        if (!current || current.status === "belum_dibaca") {
          return {
            ...prev,
            [target.number]: {
              ...(current ?? {
                verseKey: target.key,
                verseNumber: target.number,
                chapterId: target.chapterId,
              }),
              status: "sedang_dibaca",
              updatedAt: new Date().toISOString(),
            },
          };
        }
        return prev;
      });
    },
    [verses]
  );

  const handleVerseCompleted = useCallback((outcome: MurajaahVerseOutcome) => {
    setVerseOutcomes((prev) => ({ ...prev, [outcome.verseNumber]: outcome }));
    setVerseStates((prev) => ({
      ...prev,
      [outcome.verseNumber]: {
        ...(prev[outcome.verseNumber] ?? {
          verseKey: outcome.verseKey,
          verseNumber: outcome.verseNumber,
          chapterId: 1,
        }),
        status: "selesai",
        voiceTranscriptDraft: outcome.transcript,
        reviewNote:
          outcome.mistakesCount === 0
            ? "Seluruh bagian ayat terbaca berurutan tanpa kesalahan."
            : `Selesai dengan ${outcome.mistakesCount} koreksi ulang.`,
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const handleMarkNeedsReview = useCallback(
    (outcome: MurajaahVerseOutcome) => {
      setVerseOutcomes((prev) => ({ ...prev, [outcome.verseNumber]: outcome }));
      setVerseStates((prev) => ({
        ...prev,
        [outcome.verseNumber]: {
          ...(prev[outcome.verseNumber] ?? {
            verseKey: outcome.verseKey,
            verseNumber: outcome.verseNumber,
            chapterId: 1,
          }),
          status: "perlu_diperiksa",
          voiceTranscriptDraft: outcome.transcript,
          reviewNote: `Berhenti pada bagian ${outcome.completedUnits}/${outcome.totalUnits}.`,
          updatedAt: new Date().toISOString(),
        },
      }));

      if (activeVerseIndex < verses.length - 1) {
        focusVerseAtIndex(activeVerseIndex + 1);
      }
    },
    [activeVerseIndex, focusVerseAtIndex, verses.length]
  );

  const handleResetVerseStatus = useCallback((verseNumber: number) => {
    setVerseOutcomes((prev) => {
      const next = { ...prev };
      delete next[verseNumber];
      return next;
    });
    setVerseStates((prev) => ({
      ...prev,
      [verseNumber]: {
        ...(prev[verseNumber] ?? {
          verseKey: `${range.surahNumber}:${verseNumber}`,
          verseNumber,
          chapterId: range.surahNumber,
        }),
        status: "sedang_dibaca",
        voiceTranscriptDraft: "",
        reviewNote: "",
        updatedAt: new Date().toISOString(),
      },
    }));
  }, [range.surahNumber]);

  const handleFinishSession = useCallback(() => {
    const nowIso = new Date().toISOString();
    const results: VerseEvaluationResult[] = verses.map((v) => {
      const itemState = verseStates[v.number];
      const outcome = verseOutcomes[v.number];
      const rawStatus: VerseMurajaahStatus = itemState?.status ?? "belum_dibaca";
      const finalStatus: VerseMurajaahStatus =
        rawStatus === "selesai" || rawStatus === "perlu_diperiksa"
          ? rawStatus
          : "belum_dibaca";

      const spoken = outcome?.transcript || itemState?.voiceTranscriptDraft || "";

      if (outcome && finalStatus === "selesai") {
        const penalty = Math.min(25, outcome.mistakesCount * 5);
        const accuracy = Math.max(75, 100 - penalty);
        const evalBase = evaluateVerseRecitation({
          verseKey: v.key,
          verseNumber: v.number,
          chapterId: v.chapterId,
          targetArabic: v.arabic,
          targetTranslation: v.translation,
          spokenArabic: spoken || v.arabic,
        });

        return {
          ...evalBase,
          score: accuracy,
          accuracyPercentage: accuracy,
          needsRepeat: false,
          murajaahStatus: "selesai",
          evaluatedAt: nowIso,
        };
      }

      if (finalStatus === "perlu_diperiksa") {
        const partialEval = evaluateVerseRecitation({
          verseKey: v.key,
          verseNumber: v.number,
          chapterId: v.chapterId,
          targetArabic: v.arabic,
          targetTranslation: v.translation,
          spokenArabic: spoken,
        });
        return {
          ...partialEval,
          score: Math.min(partialEval.score, 60),
          needsRepeat: true,
          repeatSuggestion:
            itemState?.reviewNote || "Ulangi bacaan ayat ini hingga lancar.",
          murajaahStatus: "perlu_diperiksa",
          evaluatedAt: nowIso,
        };
      }

      const unreadEval = evaluateVerseRecitation({
        verseKey: v.key,
        verseNumber: v.number,
        chapterId: v.chapterId,
        targetArabic: v.arabic,
        targetTranslation: v.translation,
        spokenArabic: "",
      });
      return {
        ...unreadEval,
        score: 0,
        accuracyPercentage: 0,
        needsRepeat: false,
        feedbackNotes: ["Ayat belum dibaca pada sesi ini."],
        murajaahStatus: "belum_dibaca",
        evaluatedAt: nowIso,
      };
    });

    onFinishSession(results);
  }, [onFinishSession, verseOutcomes, verseStates, verses]);

  const showBasmalah =
    range.type === "surah" &&
    range.surahNumber !== 1 &&
    range.surahNumber !== 9 &&
    range.startVerse === 1;

  return (
    <div className="max-w-4xl mx-auto pb-20 lg:pb-10 space-y-5 animate-fade-in">
      {/* Sticky Header: Navigasi Surat & Kontrol Tampilan */}
      <header className="sticky top-14 lg:top-3 z-20 bg-surface/95 backdrop-blur-md border border-border rounded-2xl px-4 py-3.5 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExitSession}
              className="p-2 -ml-1 rounded-xl text-muted hover:text-text hover:bg-primary/[0.05] transition-colors cursor-pointer shrink-0"
              title="Kembali ke pemilihan surat"
              aria-label="Kembali ke pemilihan surat"
            >
              <ArrowLeft size={19} />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-text truncate">
                  {range.surahName}
                </h1>
                {range.surahArabic && (
                  <span
                    className="arabic-text text-base sm:text-lg text-primary font-normal leading-none"
                    lang="ar"
                  >
                    {range.surahArabic}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted mt-0.5">
                Ayat {range.startVerse}–{range.endVerse} •{" "}
                <span className="font-medium text-primary">
                  {completedVersesCount}/{verses.length} ayat selesai ({sessionPercent}%)
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
            {/* Ukuran Huruf Arab */}
            <div className="inline-flex items-center bg-background border border-border rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(1, s - 1) as ScaleKey)}
                disabled={scale === 1}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-muted hover:text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                title="Perkecil ukuran teks Arab"
                aria-label="Perkecil ukuran teks Arab"
              >
                A−
              </button>
              <span className="w-px h-4 bg-border" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(3, s + 1) as ScaleKey)}
                disabled={scale === 3}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold text-muted hover:text-text disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                title="Perbesar ukuran teks Arab"
                aria-label="Perbesar ukuran teks Arab"
              >
                A+
              </button>
            </div>

            {/* Toggle Terjemahan */}
            <button
              type="button"
              onClick={() => setShowTranslation((prev) => !prev)}
              aria-pressed={showTranslation}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                showTranslation
                  ? "bg-primary/[0.08] text-primary border-primary/25"
                  : "bg-background text-muted border-border hover:text-text"
              }`}
              title="Tampilkan atau sembunyikan terjemahan"
            >
              <Languages size={14} />
              <span className="hidden sm:inline">Terjemahan</span>
            </button>

            <button
              type="button"
              onClick={handleFinishSession}
              className="px-3.5 py-1.5 bg-primary hover:bg-primary-light text-white rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Selesai Sesi
            </button>
          </div>
        </div>
      </header>

      {/* Basmalah Pembuka (opsional, bukan ayat yang diuji) */}
      {showBasmalah && (
        <div className="bg-surface border border-border rounded-2xl py-4 px-4 text-center">
          <p
            className="arabic-text text-2xl sm:text-3xl text-text !text-center"
            lang="ar"
            dir="rtl"
          >
            {BASMALAH_TEXT}
          </p>
        </div>
      )}

      {/* Murajaah Reader Interaktif Real-Time (Ayat disembunyikan di awal, muncul bertahap mengikuti suara) */}
      {activeVerse && (
        <MurajaahReader
          key={activeVerse.key}
          verse={activeVerse}
          verseOrder={activeVerseIndex + 1}
          totalVerses={verses.length}
          completedVersesCount={completedVersesCount}
          scaleClass={SCALE_CLASS[scale]}
          showTranslation={showTranslation}
          hasNextVerse={activeVerseIndex < verses.length - 1}
          initialCompleted={verseStates[activeVerse.number]?.status === "selesai"}
          onVerseCompleted={handleVerseCompleted}
          onMarkNeedsReview={handleMarkNeedsReview}
          onResetVerse={handleResetVerseStatus}
          onNextVerse={() => focusVerseAtIndex(activeVerseIndex + 1)}
          onFinishSession={handleFinishSession}
        />
      )}

      {/* Navigasi Antar Ayat Tanpa Membocorkan Teks Ayat Belum Dibaca */}
      <section
        aria-label="Navigasi urutan ayat"
        className="bg-surface border border-border rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-semibold text-text">
            Daftar Ayat ({verses.length})
            {needsReviewCount > 0 && (
              <span className="ml-2 text-amber-700 font-normal">
                • {needsReviewCount} perlu diulang
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => focusVerseAtIndex(activeVerseIndex - 1)}
              disabled={activeVerseIndex <= 0}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-background border border-border text-text hover:bg-primary/[0.05] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft size={14} />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={() => focusVerseAtIndex(activeVerseIndex + 1)}
              disabled={activeVerseIndex >= verses.length - 1}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-background border border-border text-text hover:bg-primary/[0.05] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>Berikutnya</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {verses.map((v, idx) => {
            const st = verseStates[v.number]?.status ?? "belum_dibaca";
            const isCurrent = idx === activeVerseIndex;

            return (
              <button
                key={v.key}
                type="button"
                onClick={() => focusVerseAtIndex(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  isCurrent
                    ? "bg-primary text-white border-primary"
                    : st === "selesai"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800"
                    : st === "perlu_diperiksa"
                    ? "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800"
                    : "bg-background text-muted border-border hover:text-text"
                }`}
              >
                {st === "selesai" && !isCurrent && (
                  <CheckCircle2 size={12} className="shrink-0" />
                )}
                {st === "perlu_diperiksa" && !isCurrent && (
                  <AlertCircle size={12} className="shrink-0" />
                )}
                <span>Ayat {v.number}</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
