"use client";

interface MurajaahProgressProps {
  /** Jumlah kata/bagian ayat yang sudah dikenali dengan benar */
  matchedWordsCount: number;
  /** Total kata/bagian dalam ayat aktif */
  totalWordsCount: number;
  /** Apakah bacaan saat ini tertahan karena ketidaksesuaian */
  hasActiveError: boolean;
  /** Urutan ayat dalam sesi */
  currentVerseOrder: number;
  /** Total ayat dalam sesi */
  totalVersesCount: number;
  /** Jumlah ayat yang telah selesai */
  completedVersesCount: number;
}

export default function MurajaahProgress({
  matchedWordsCount,
  totalWordsCount,
  hasActiveError,
  currentVerseOrder,
  totalVersesCount,
  completedVersesCount,
}: MurajaahProgressProps) {
  const safeTotal = Math.max(1, totalWordsCount);
  const clampedDone = Math.min(matchedWordsCount, totalWordsCount);
  const percent = Math.round((clampedDone / safeTotal) * 100);
  const remaining = Math.max(0, totalWordsCount - clampedDone);

  return (
    <div className="space-y-2" aria-label="Progress Bacaan Ayat">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-text">
            Progress Ayat: {clampedDone} / {totalWordsCount} bagian
          </span>
          <span className="text-muted">•</span>
          <span className="font-semibold text-primary">{percent}%</span>
          <span className="text-muted hidden sm:inline">
            (Ayat {currentVerseOrder} dari {totalVersesCount} • {completedVersesCount} selesai)
          </span>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <span>Benar: {clampedDone}</span>
          </span>
          {hasActiveError && (
            <span className="inline-flex items-center gap-1 text-rose-600 font-medium">
              <span className="w-2 h-2 rounded-full bg-rose-600" />
              <span>Salah: 1</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-border" />
            <span>Tersisa: {remaining}</span>
          </span>
        </div>
      </div>

      <div
        className="w-full h-2 bg-background border border-border/80 rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={clampedDone}
        aria-valuemin={0}
        aria-valuemax={totalWordsCount}
        aria-label={`Progress bacaan ${clampedDone} dari ${totalWordsCount} bagian ayat`}
      >
        <div
          className={`h-full rounded-full transition-all duration-200 ${
            hasActiveError ? "bg-rose-500" : "bg-primary"
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
