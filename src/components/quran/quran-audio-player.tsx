"use client";

import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useLanguage } from "@/lib/language-context";

interface QuranAudioPlayerProps {
  surahName: string;
  verseNumber: number;
  reciterName: string;
  isPaused: boolean;
  progressPercent: number;
  verseIndex: number;
  totalVerses: number;
  canPrev: boolean;
  canNext: boolean;
  onTogglePlayPause: () => void;
  onPrev: () => void;
  onNext: () => void;
  onStop: () => void;
}

export default function QuranAudioPlayer({
  surahName,
  verseNumber,
  reciterName,
  isPaused,
  progressPercent,
  verseIndex,
  totalVerses,
  canPrev,
  canNext,
  onTogglePlayPause,
  onPrev,
  onNext,
  onStop,
}: QuranAudioPlayerProps) {
  const { t } = useLanguage();

  const clampedAudioProgress = Math.max(0, Math.min(100, progressPercent));
  const verseStepProgress =
    totalVerses > 0 ? Math.round(((verseIndex + 1) / totalVerses) * 100) : 0;
  const displayProgress =
    clampedAudioProgress > 0 ? clampedAudioProgress : verseStepProgress;

  return (
    <aside
      aria-label="Pemutar audio Al-Qur'an"
      className="fixed bottom-0 inset-x-0 lg:left-60 z-40 border-t border-border bg-surface/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
    >
      {/* Progress bar halus di tepi atas mini-player */}
      <div
        className="h-1 w-full bg-border/80 overflow-hidden"
        role="progressbar"
        aria-valuenow={displayProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progres audio ${surahName} ayat ${verseNumber}`}
      >
        <div
          className="h-full bg-primary transition-[width] duration-200 ease-linear"
          style={{ width: `${displayProgress}%` }}
        />
      </div>

      <div className="max-w-4xl mx-auto px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2.5">
        {/* Info Surah & Ayat */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                isPaused ? "bg-muted" : "bg-primary animate-pulse"
              }`}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-text truncate">
              {surahName} &bull; {t("quran.versesCount")} {verseNumber}
            </p>
          </div>
          <p className="text-xs text-muted truncate pl-4 mt-0.5">
            {isPaused ? t("quran.paused") : t("quran.playing")} &bull; {reciterName}
          </p>
        </div>

        {/* Kontrol Pemutaran (Touch-friendly >= 44px) */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            disabled={!canPrev}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:text-text hover:bg-primary/[0.06] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            aria-label={t("quran.prevVerse")}
            title={t("quran.prevVerse")}
          >
            <SkipBack size={18} />
          </button>

          <button
            type="button"
            onClick={onTogglePlayPause}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white hover:bg-primary-light transition-colors cursor-pointer"
            aria-label={isPaused ? t("quran.playAudio") : t("quran.pauseAudio")}
            title={isPaused ? t("quran.playAudio") : t("quran.pauseAudio")}
          >
            {isPaused ? <Play size={18} className="translate-x-0.5" /> : <Pause size={18} />}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={!canNext}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:text-text hover:bg-primary/[0.06] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
            aria-label={t("quran.nextVerse")}
            title={t("quran.nextVerse")}
          >
            <SkipForward size={18} />
          </button>

          <button
            type="button"
            onClick={onStop}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-muted hover:text-error hover:bg-error/[0.07] transition-colors cursor-pointer"
            aria-label={t("quran.stopAudio")}
            title={t("quran.stopAudio")}
          >
            <X size={18} />
          </button>
        </div>
      </div>
    </aside>
  );
}
