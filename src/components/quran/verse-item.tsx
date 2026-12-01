"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  CheckCircle2,
  MoreVertical,
  Pause,
  Play,
  Share2,
} from "lucide-react";
import { toArabicDigits, type QuranVerse } from "@/lib/quran-api";
import { SCALE_CLASS, TRANSLATION_SCALE, type ScaleKey } from "@/lib/quran-prefs";
import { useLanguage } from "@/lib/language-context";

interface VerseItemProps {
  id: string;
  verse: QuranVerse;
  verseLabel: string;
  showTranslation: boolean;
  arabicScale: ScaleKey;
  translationScale: ScaleKey;
  isBookmarked: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  isLastRead: boolean;
  isSwitchingQari: boolean;
  hasDivider?: boolean;
  onPlayPause: () => void;
  onToggleBookmark: () => void;
  onMarkLastRead: () => void;
  onShare: () => void;
}

export default function VerseItem({
  id,
  verse,
  verseLabel,
  showTranslation,
  arabicScale,
  translationScale,
  isBookmarked,
  isPlaying,
  isPaused,
  isLastRead,
  isSwitchingQari,
  hasDivider = true,
  onPlayPause,
  onToggleBookmark,
  onMarkLastRead,
  onShare,
}: VerseItemProps) {
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [menuOpen]);

  return (
    <article
      id={id}
      aria-current={isPlaying || isLastRead ? "location" : undefined}
      className={`scroll-mt-24 py-6 sm:py-7 px-3 sm:px-5 transition-colors duration-200 ${
        isPlaying
          ? "bg-primary/[0.06] rounded-xl"
          : isLastRead
            ? "bg-secondary/[0.08] rounded-xl"
            : ""
      } ${hasDivider ? "border-b border-border/65" : ""}`}
    >
      {/* Baris atas ayat: Nomor/Referensi + 3 aksi ringkas */}
      <div className="flex items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`inline-flex items-center justify-center min-w-8 h-7 px-2.5 rounded-full text-xs font-semibold ${
              isPlaying
                ? "bg-primary text-white"
                : "bg-primary/[0.08] text-primary"
            }`}
          >
            {verseLabel}
          </span>

          {isLastRead && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-secondary/20 text-secondary-dark">
              <CheckCircle2 size={12} />
              {t("quran.markedLastRead")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onPlayPause}
            disabled={!verse.audioUrl || isSwitchingQari}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
              isPlaying
                ? "text-primary bg-primary/[0.1]"
                : "text-muted hover:text-primary hover:bg-primary/[0.06]"
            }`}
            aria-label={
              isPlaying && !isPaused ? t("quran.pauseAudio") : t("quran.playAudio")
            }
            title={
              isPlaying && !isPaused ? t("quran.pauseAudio") : t("quran.playAudio")
            }
          >
            {isPlaying && !isPaused ? (
              <Pause size={17} strokeWidth={1.9} />
            ) : (
              <Play size={17} strokeWidth={1.9} />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleBookmark}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors cursor-pointer ${
              isBookmarked
                ? "text-primary bg-primary/[0.1]"
                : "text-muted hover:text-primary hover:bg-primary/[0.06]"
            }`}
            aria-label={
              isBookmarked
                ? t("quran.removeBookmarkVerse")
                : t("quran.bookmarkVerse")
            }
            title={
              isBookmarked
                ? t("quran.removeBookmarkVerse")
                : t("quran.bookmarkVerse")
            }
          >
            <Bookmark
              size={17}
              fill={isBookmarked ? "currentColor" : "none"}
              strokeWidth={1.9}
            />
          </button>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label={t("quran.moreActions")}
              title={t("quran.moreActions")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:text-primary hover:bg-primary/[0.06] transition-colors cursor-pointer"
            >
              <MoreVertical size={17} strokeWidth={1.9} />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-11 z-20 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onMarkLastRead();
                  }}
                  className="flex w-full min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-text hover:bg-primary/[0.07] hover:text-primary transition-colors cursor-pointer"
                >
                  <CheckCircle2 size={16} className="text-primary shrink-0" />
                  <span>{t("quran.markLastRead")}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onShare();
                  }}
                  className="flex w-full min-h-11 items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-text hover:bg-primary/[0.07] hover:text-primary transition-colors cursor-pointer"
                >
                  <Share2 size={16} className="text-muted shrink-0" />
                  <span>{t("quran.shareVerse")}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Teks Arab Uthmani sebagai fokus utama */}
      <p
        className={`quran-arabic ${SCALE_CLASS[arabicScale]} text-text`}
        lang="ar"
        dir="rtl"
      >
        {verse.arabic}
        <span className="ayah-marker">
          <span aria-hidden="true">{toArabicDigits(verse.number)}</span>
          <span className="sr-only">
            {t("quran.versesCount")} {verse.number}
          </span>
        </span>
      </p>

      {/* Terjemahan Indonesia */}
      {showTranslation && (
        <p
          className="mt-4 leading-[1.75] text-text/80"
          style={{ fontSize: TRANSLATION_SCALE[translationScale] }}
        >
          {verse.translation}
        </p>
      )}
    </article>
  );
}
