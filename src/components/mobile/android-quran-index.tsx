"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import EmptyState from "@/components/empty-state";
import ReadingSettingsSheet from "@/components/quran/reading-settings-sheet";
import {
  fetchChapters,
  fetchJuzs,
  revelationLabel,
  readLastRead,
  readJuzProgressMap,
  readReciterId,
  saveReciterId,
  type ChapterMeta,
  type JuzMeta,
  type QuranLastRead,
  type JuzProgressEntry,
} from "@/lib/quran-api";
import {
  readArabicScale,
  readShowTranslation,
  readTranslationScale,
  saveArabicScale,
  saveShowTranslation,
  saveTranslationScale,
  type ScaleKey,
} from "@/lib/quran-prefs";
import { useLanguage } from "@/lib/language-context";
import {
  AlertCircle,
  BookOpen,
  ChevronRight,
  Layers,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

const filters = ["Semua", "Makkiyah", "Madaniyah"] as const;
type Filter = (typeof filters)[number];
type ReadingMode = "surah" | "juz";

interface SurahItem {
  number: number;
  nameLatin: string;
  meaning: string;
  nameArabic: string;
  totalAyat: number;
  type: "Makkiyah" | "Madaniyah";
}

function toSurahItem(chapter: ChapterMeta): SurahItem {
  return {
    number: chapter.id,
    nameLatin: chapter.name_simple,
    meaning: chapter.translated_name.name,
    nameArabic: chapter.name_arabic,
    totalAyat: chapter.verses_count,
    type: revelationLabel(chapter.revelation_place),
  };
}

function normalizeSearch(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

function QuranPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { t } = useLanguage();
  const initialModeParam = searchParams.get("mode");

  const [mode, setMode] = useState<ReadingMode>(
    initialModeParam === "juz" ? "juz" : "surah"
  );
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("Semua");
  const [chapters, setChapters] = useState<SurahItem[]>([]);
  const [juzList, setJuzList] = useState<JuzMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [lastRead, setLastRead] = useState<QuranLastRead | null>(null);
  const [juzProgressMap, setJuzProgressMap] = useState<
    Record<number, JuzProgressEntry>
  >({});

  // Preferensi bacaan untuk tombol pengaturan di header
  const [showTranslation, setShowTranslation] = useState<boolean>(() =>
    readShowTranslation()
  );
  const [arabicScale, setArabicScale] = useState<ScaleKey>(() =>
    readArabicScale()
  );
  const [translationScale, setTranslationScale] = useState<ScaleKey>(() =>
    readTranslationScale()
  );
  const [reciterId, setReciterId] = useState<number>(() => readReciterId());

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const paramMode = searchParams.get("mode");
    if (paramMode === "juz" || paramMode === "surah") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sinkronisasi tab dari query URL
      setMode(paramMode);
    }
  }, [searchParams]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat state tersimpan dari localStorage setelah mount
    setLastRead(readLastRead());
    setJuzProgressMap(readJuzProgressMap());
  }, []);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleModeChange = (nextMode: ReadingMode) => {
    setMode(nextMode);
    const url = nextMode === "juz" ? "/quran?mode=juz" : "/quran";
    router.replace(url, { scroll: false });
  };

  const retryLoad = () => {
    setLoading(true);
    setErrorMessage("");
    setReloadKey((key) => key + 1);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [chapterList, juzMetaList] = await Promise.all([
          fetchChapters(),
          fetchJuzs(),
        ]);
        if (cancelled) return;
        setChapters(chapterList.map(toSurahItem));
        setJuzList(juzMetaList);
        setErrorMessage("");
        setLoading(false);
      } catch (error) {
        if (cancelled) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Gagal memuat data Al-Qur'an. Coba lagi nanti."
        );
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const surahResults = useMemo(() => {
    const q = query.trim();
    const nq = normalizeSearch(q);
    return chapters.filter((surah) => {
      const matchFilter = filter === "Semua" || surah.type === filter;
      const matchQuery =
        !nq ||
        normalizeSearch(surah.nameLatin).includes(nq) ||
        normalizeSearch(surah.meaning).includes(nq) ||
        surah.nameArabic.includes(q) ||
        String(surah.number) === q;
      return matchFilter && matchQuery;
    });
  }, [chapters, query, filter]);

  const juzResults = useMemo(() => {
    const q = query.trim();
    const nq = normalizeSearch(q);
    if (!nq) return juzList;

    return juzList.filter((juz) => {
      const matchNumber =
        String(juz.juzNumber) === q ||
        normalizeSearch(`juz ${juz.juzNumber}`).includes(nq);
      const matchName =
        normalizeSearch(juz.nameLatin).includes(nq) ||
        juz.nameArabic.includes(q);
      const matchSurah = juz.segments.some(
        (seg) =>
          normalizeSearch(seg.surahNameLatin).includes(nq) ||
          seg.surahNameArabic.includes(q) ||
          String(seg.surahNumber) === q
      );
      return matchNumber || matchName || matchSurah;
    });
  }, [juzList, query]);

  const lastReadHref = lastRead
    ? lastRead.mode === "juz"
      ? `/quran/juz/${lastRead.juzNumber}#ayat-${lastRead.surahNumber}-${lastRead.verseNumber}`
      : `/quran/${lastRead.surahNumber}#ayat-${lastRead.verseNumber}`
    : "/quran";

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-8">
      {/* Header Al-Qur'an: Nama halaman + tombol Search + tombol Pengaturan Bacaan */}
      <header className="flex items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-text tracking-tight">
            {t("quran.title")}
          </h1>
          <p className="text-xs sm:text-sm text-muted mt-0.5 truncate">
            {t("quran.subtitle")}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (searchOpen && query) {
                setQuery("");
              }
              setSearchOpen((prev) => !prev);
            }}
            aria-expanded={searchOpen}
            aria-label={
              searchOpen ? t("quran.closeSearch") : t("quran.searchButton")
            }
            title={
              searchOpen ? t("quran.closeSearch") : t("quran.searchButton")
            }
            className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border transition-colors cursor-pointer ${
              searchOpen || query
                ? "border-primary/40 bg-primary/[0.08] text-primary"
                : "border-border bg-surface text-muted hover:text-text hover:border-primary/30"
            }`}
          >
            {searchOpen ? <X size={19} /> : <Search size={19} />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label={t("quran.readingSettings")}
            title={t("quran.readingSettings")}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-surface text-muted hover:text-text hover:border-primary/30 transition-colors cursor-pointer"
          >
            <SlidersHorizontal size={19} />
          </button>
        </div>
      </header>

      {/* Kolom Pencarian (muncul saat tombol search aktif atau ada query) */}
      {(searchOpen || query.length > 0) && (
        <div className="mb-5">
          <div className="relative">
            <Search
              size={17}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === "surah"
                  ? t("quran.searchPlaceholderSurah")
                  : t("quran.searchPlaceholderJuz")
              }
              className="input pl-10 pr-11 min-h-11"
              aria-label={t("quran.searchButton")}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:text-text transition-colors cursor-pointer"
                aria-label={t("quran.clearSearch")}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Terakhir Dibaca (strip tenang, tidak bergaya dashboard berat) */}
      {lastRead && (
        <section
          aria-label={t("quran.lastRead")}
          className="mb-5 rounded-2xl border border-primary/25 bg-primary/[0.06] px-4 py-3.5 sm:px-5 sm:py-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                {t("quran.lastRead")}
              </p>
              <p className="text-base sm:text-lg font-semibold text-text truncate mt-0.5">
                {lastRead.surahName} &bull; {t("quran.versesCount")}{" "}
                {lastRead.verseNumber}
              </p>
              <p className="text-xs text-muted mt-0.5">
                {t("quran.juzLabel")} {lastRead.juzNumber}
              </p>
            </div>

            <Link
              href={lastReadHref}
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-primary-light transition-colors"
            >
              <span>{t("quran.continueReading")}</span>
              <ChevronRight size={16} />
            </Link>
          </div>
        </section>
      )}

      {/* Tab Switch Surah / Juz + Filter Tempat Turun */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div
          role="tablist"
          aria-label="Mode daftar Al-Qur'an"
          className="grid grid-cols-2 w-full sm:w-64 rounded-xl border border-border bg-surface p-1"
        >
          <button
            role="tab"
            type="button"
            aria-selected={mode === "surah"}
            onClick={() => handleModeChange("surah")}
            className={`min-h-10 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              mode === "surah"
                ? "bg-primary text-white"
                : "text-muted hover:text-text"
            }`}
          >
            {t("quran.surahTab")}
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={mode === "juz"}
            onClick={() => handleModeChange("juz")}
            className={`min-h-10 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
              mode === "juz"
                ? "bg-primary text-white"
                : "text-muted hover:text-text"
            }`}
          >
            {t("quran.juzTab")}
          </button>
        </div>

        {mode === "surah" && (
          <div
            role="group"
            aria-label="Filter tempat turunnya surah"
            className="flex items-center gap-1.5 overflow-x-auto"
          >
            {filters.map((f) => {
              const active = filter === f;
              return (
                <button
                  key={f}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(f)}
                  className={`min-h-9 shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? "border-primary/40 bg-primary/[0.08] text-primary"
                      : "border-border bg-surface text-muted hover:text-text"
                  }`}
                >
                  {f === "Semua" ? t("quran.allFilter") : f}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Konten Daftar Surah / Juz */}
      {loading ? (
        <div
          className="rounded-2xl border border-border bg-surface divide-y divide-border/70"
          aria-hidden="true"
        >
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="px-4 py-3.5 flex items-center gap-3.5">
              <div className="skeleton w-10 h-10 rounded-xl shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="skeleton h-4 w-32" />
                <div className="skeleton h-3 w-44" />
              </div>
              <div className="skeleton h-6 w-16" />
            </div>
          ))}
        </div>
      ) : errorMessage ? (
        <EmptyState
          icon={AlertCircle}
          title={t("quran.loadErrorTitle")}
          description={errorMessage}
        >
          <button
            type="button"
            onClick={retryLoad}
            className="btn-primary text-sm !py-2.5"
          >
            {t("quran.retry")}
          </button>
        </EmptyState>
      ) : mode === "surah" ? (
        surahResults.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={t("quran.surahNotFound")}
            description={t("quran.surahNotFoundDesc")}
          >
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFilter("Semua");
              }}
              className="btn-secondary text-sm !py-2"
            >
              {t("quran.resetSearch")}
            </button>
          </EmptyState>
        ) : (
          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <ul className="divide-y divide-border/70 md:grid md:grid-cols-2 md:divide-y-0">
              {surahResults.map((surah, idx) => (
                <li
                  key={surah.number}
                  className={`md:border-b md:border-border/70 ${
                    idx % 2 === 0 ? "md:border-r md:border-border/70" : ""
                  }`}
                >
                  <Link
                    href={`/quran/${surah.number}`}
                    className="flex min-h-[68px] items-center justify-between gap-3 px-4 py-3.5 hover:bg-primary/[0.04] active:bg-primary/[0.07] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-xs font-bold text-primary">
                        {surah.number}
                      </span>

                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold text-text truncate">
                          {surah.nameLatin}
                        </h2>
                        <p className="text-xs text-muted truncate mt-0.5">
                          {surah.meaning} &bull; {surah.totalAyat}{" "}
                          {t("quran.versesCount")} &bull; {surah.type}
                        </p>
                      </div>
                    </div>

                    <p
                      className="arabic-text text-xl sm:text-2xl text-primary shrink-0 leading-normal"
                      lang="ar"
                      dir="rtl"
                      aria-label={`Nama Arab ${surah.nameLatin}`}
                    >
                      {surah.nameArabic}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      ) : juzResults.length === 0 ? (
        <EmptyState
          icon={Layers}
          title={t("quran.juzNotFound")}
          description={t("quran.juzNotFoundDesc")}
        >
          <button
            type="button"
            onClick={() => setQuery("")}
            className="btn-secondary text-sm !py-2"
          >
            {t("quran.resetSearch")}
          </button>
        </EmptyState>
      ) : (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          <ul className="divide-y divide-border/70 md:grid md:grid-cols-2 md:divide-y-0">
            {juzResults.map((juz, idx) => {
              const progress = juzProgressMap[juz.juzNumber];
              const targetHref = progress
                ? `/quran/juz/${juz.juzNumber}#ayat-${progress.lastSurahNumber}-${progress.lastVerseNumber}`
                : `/quran/juz/${juz.juzNumber}`;

              return (
                <li
                  key={juz.juzNumber}
                  className={`md:border-b md:border-border/70 ${
                    idx % 2 === 0 ? "md:border-r md:border-border/70" : ""
                  }`}
                >
                  <Link
                    href={targetHref}
                    className="flex min-h-[76px] items-center justify-between gap-3 px-4 py-3.5 hover:bg-primary/[0.04] active:bg-primary/[0.07] transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1">
                      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-xs font-bold text-primary">
                        {juz.juzNumber}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h2 className="text-[15px] font-semibold text-text truncate">
                            {t("quran.juzLabel")} {juz.juzNumber} &bull;{" "}
                            {juz.nameLatin}
                          </h2>
                        </div>
                        <p className="text-xs text-muted truncate mt-0.5">
                          {juz.startSurahName}: {juz.startVerse} &ndash;{" "}
                          {juz.endSurahName}: {juz.endVerse} &bull;{" "}
                          {juz.versesCount} {t("quran.versesCount")}
                        </p>
                        {progress && (
                          <div className="mt-1.5 flex items-center gap-2 max-w-[200px]">
                            <div className="progress-bar h-1 flex-1">
                              <div
                                className="progress-bar-fill"
                                style={{ width: `${progress.percentage}%` }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-primary">
                              {progress.percentage}%
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {juz.nameArabic && (
                      <p
                        className="arabic-text text-xl text-primary shrink-0 leading-normal"
                        lang="ar"
                        dir="rtl"
                      >
                        {juz.nameArabic}
                      </p>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Sheet Pengaturan Bacaan */}
      <ReadingSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        showTranslation={showTranslation}
        onToggleTranslation={() => {
          const next = !showTranslation;
          setShowTranslation(next);
          saveShowTranslation(next);
        }}
        arabicScale={arabicScale}
        onChangeArabicScale={(next) => {
          setArabicScale(next);
          saveArabicScale(next);
        }}
        translationScale={translationScale}
        onChangeTranslationScale={(next) => {
          setTranslationScale(next);
          saveTranslationScale(next);
        }}
        reciterId={reciterId}
        onChangeReciter={(next) => {
          setReciterId(next);
          saveReciterId(next);
        }}
      />
    </div>
  );
}

export default function AndroidQuranIndex() {
  return (
    <Suspense
      fallback={
        <div
          className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-10 py-5 sm:py-8"
          aria-hidden="true"
        >
          <div className="flex items-center justify-between mb-5">
            <div>
              <div className="skeleton h-7 w-32" />
              <div className="skeleton h-4 w-56 mt-2" />
            </div>
            <div className="flex gap-2">
              <div className="skeleton h-11 w-11 rounded-xl" />
              <div className="skeleton h-11 w-11 rounded-xl" />
            </div>
          </div>
          <div className="skeleton h-11 w-full sm:w-64 rounded-xl mb-4" />
          <div className="rounded-2xl border border-border bg-surface divide-y divide-border/70">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="px-4 py-3.5 flex items-center gap-3.5">
                <div className="skeleton w-10 h-10 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-4 w-32" />
                  <div className="skeleton h-3 w-44" />
                </div>
                <div className="skeleton h-6 w-16" />
              </div>
            ))}
          </div>
        </div>
      }
    >
      <QuranPageContent />
    </Suspense>
  );
}
