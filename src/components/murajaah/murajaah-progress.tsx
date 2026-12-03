"use client";

interface MurajaahProgressProps {
  /** Index unit huruf yang telah selesai dibaca dengan benar pada ayat aktif */
  completedUnitsCount: number;
  /** Total unit huruf Arab pada ayat aktif */
  totalUnitsCount: number;
  /** Apakah huruf aktif saat ini berstatus salah / perlu diulang */
  hasActiveError: boolean;
  /** Nomor urut ayat dalam sesi */
  currentVerseOrder: number;
  /** Total ayat dalam sesi */
  totalVersesCount: number;
  /** Jumlah ayat yang sudah selesai pada sesi ini */
  completedVersesCount: number;
}

export default function MurajaahProgress({
  completedUnitsCount,
  totalUnitsCount,
  hasActiveError,
  currentVerseOrder,
  totalVersesCount,
  completedVersesCount,
}: MurajaahProgressProps) {
  const safeTotal = Math.max(1, totalUnitsCount);
  const clampedDone = Math.min(completedUnitsCount, totalUnitsCount);
  const letterPercent = Math.round((clampedDone / safeTotal) * 100);
  const currentPosition = Math.min(clampedDone + 1, totalUnitsCount);
  const remainingCount = Math.max(0, totalUnitsCount - clampedDone - (hasActiveError ? 1 : 0));

  return (
    <div className="space-y-2.5" aria-label="Progress Murajaah Per Huruf">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-text">
            Huruf {clampedDone >= totalUnitsCount ? totalUnitsCount : currentPosition} / {totalUnitsCount}
          </span>
          <span className="text-muted">•</span>
          <span className="font-semibold text-primary">{letterPercent}%</span>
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
              <span>Ulang: 1</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-border" />
            <span>Tersisa: {remainingCount}</span>
          </span>
        </div>
      </div>

      <div
        className="w-full h-2 bg-background border border-border/80 rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={clampedDone}
        aria-valuemin={0}
        aria-valuemax={totalUnitsCount}
        aria-label={`Progress huruf ${clampedDone} dari ${totalUnitsCount}`}
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            hasActiveError ? "bg-rose-500" : "bg-primary"
          }`}
          style={{ width: `${letterPercent}%` }}
        />
      </div>
    </div>
  );
}
