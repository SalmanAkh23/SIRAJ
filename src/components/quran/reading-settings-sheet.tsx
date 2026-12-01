"use client";

import { useEffect } from "react";
import {
  BookOpen,
  Languages,
  Moon,
  Sun,
  Volume2,
  X,
} from "lucide-react";
import { QURAN_RECITERS } from "@/lib/quran-api";
import { SCALE_CLASS, TRANSLATION_SCALE, type ScaleKey } from "@/lib/quran-prefs";
import { useTheme } from "@/lib/theme-context";
import { useLanguage } from "@/lib/language-context";

interface ReadingSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  showTranslation: boolean;
  onToggleTranslation: () => void;
  arabicScale: ScaleKey;
  onChangeArabicScale: (scale: ScaleKey) => void;
  translationScale: ScaleKey;
  onChangeTranslationScale: (scale: ScaleKey) => void;
  reciterId: number;
  onChangeReciter: (reciterId: number) => void;
  isSwitchingQari?: boolean;
  isReadingMode?: boolean;
  onToggleReadingMode?: () => void;
}

export default function ReadingSettingsSheet({
  open,
  onClose,
  showTranslation,
  onToggleTranslation,
  arabicScale,
  onChangeArabicScale,
  translationScale,
  onChangeTranslationScale,
  reciterId,
  onChangeReciter,
  isSwitchingQari = false,
  isReadingMode,
  onToggleReadingMode,
}: ReadingSettingsSheetProps) {
  const { theme, toggleTheme } = useTheme();
  const { t } = useLanguage();

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const scaleOptions: { value: ScaleKey; label: string }[] = [
    { value: 1, label: t("quran.sizeSmall") },
    { value: 2, label: t("quran.sizeMedium") },
    { value: 3, label: t("quran.sizeLarge") },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="quran-reading-settings-title"
        className="w-full sm:max-w-md max-h-[88dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-border bg-surface text-text shadow-xl pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6"
      >
        {/* Drag handle mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border/80">
          <h2 id="quran-reading-settings-title" className="text-base font-semibold text-text">
            {t("quran.readingSettings")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:text-text hover:bg-primary/[0.06] transition-colors cursor-pointer"
            aria-label={t("common.close")}
          >
            <X size={20} />
          </button>
        </div>

        <div className="px-5 pt-4 space-y-5">
          {/* Live Preview */}
          <div className="rounded-xl border border-border bg-background/80 p-4">
            <p
              className={`quran-arabic ${SCALE_CLASS[arabicScale]} text-center`}
              lang="ar"
              dir="rtl"
            >
              بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
            </p>
            {(showTranslation || isReadingMode) && (
              <p
                className="mt-2.5 text-center text-muted leading-relaxed"
                style={{ fontSize: TRANSLATION_SCALE[translationScale] }}
              >
                Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.
              </p>
            )}
          </div>

          {/* Ukuran Teks Arab */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-text">
                {t("quran.arabicSize")}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("quran.arabicSize")}>
              {scaleOptions.map((opt) => {
                const active = arabicScale === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeArabicScale(opt.value)}
                    aria-pressed={active}
                    className={`min-h-11 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-primary bg-primary text-white"
                        : "border-border bg-background text-text hover:border-primary/40"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Terjemahan Toggle */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary shrink-0">
                <Languages size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-text">{t("quran.translation")}</p>
                <p className="text-xs text-muted truncate">{t("quran.showTranslation")}</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showTranslation || Boolean(isReadingMode)}
              disabled={Boolean(isReadingMode)}
              onClick={onToggleTranslation}
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                showTranslation || isReadingMode ? "bg-primary" : "bg-border"
              }`}
              aria-label={t("quran.showTranslation")}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  showTranslation || isReadingMode ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Ukuran Terjemahan */}
          {(showTranslation || isReadingMode) && (
            <div>
              <span className="block text-sm font-medium text-text mb-2">
                {t("quran.translationSize")}
              </span>
              <div className="grid grid-cols-3 gap-2" role="group" aria-label={t("quran.translationSize")}>
                {scaleOptions.map((opt) => {
                  const active = translationScale === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onChangeTranslationScale(opt.value)}
                      aria-pressed={active}
                      className={`min-h-11 rounded-xl border text-sm font-medium transition-colors cursor-pointer ${
                        active
                          ? "border-primary bg-primary text-white"
                          : "border-border bg-background text-text hover:border-primary/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pilihan Qari */}
          <div>
            <label
              htmlFor="settings-reciter-select"
              className="flex items-center gap-2 text-sm font-medium text-text mb-2"
            >
              <Volume2 size={16} className="text-primary" />
              {t("quran.reciter")}
            </label>
            <select
              id="settings-reciter-select"
              value={reciterId}
              disabled={isSwitchingQari}
              onChange={(e) => onChangeReciter(Number(e.target.value))}
              className="w-full min-h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-text focus:outline-none focus:border-primary disabled:opacity-60"
            >
              {QURAN_RECITERS.map((qari) => (
                <option key={qari.id} value={qari.id}>
                  {qari.name} ({qari.style})
                </option>
              ))}
            </select>
          </div>

          {/* Mode Fokus (bila berada di reader) */}
          {onToggleReadingMode && (
            <div className="flex items-center justify-between gap-3 py-1">
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary shrink-0">
                  <BookOpen size={18} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text">{t("quran.focusMode")}</p>
                  <p className="text-xs text-muted truncate">{t("quran.focusModeDesc")}</p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(isReadingMode)}
                onClick={onToggleReadingMode}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  isReadingMode ? "bg-primary" : "bg-border"
                }`}
                aria-label={t("quran.focusMode")}
              >
                <span
                  className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                    isReadingMode ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          )}

          {/* Tema Terang / Gelap */}
          <div className="flex items-center justify-between gap-3 pt-2 border-t border-border/80">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/[0.08] text-primary shrink-0">
                {theme === "dark" ? <Moon size={18} /> : <Sun size={18} />}
              </span>
              <div>
                <p className="text-sm font-medium text-text">{t("quran.themeMode")}</p>
                <p className="text-xs text-muted">
                  {theme === "dark" ? t("quran.darkMode") : t("quran.lightMode")}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="min-h-10 px-4 rounded-xl border border-border bg-background text-sm font-medium text-text hover:border-primary/40 transition-colors cursor-pointer"
            >
              {theme === "dark" ? t("quran.lightMode") : t("quran.darkMode")}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
