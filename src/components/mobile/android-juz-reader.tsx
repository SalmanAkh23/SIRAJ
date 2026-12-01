"use client";

import Link from "next/link";
import { useParams, notFound, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBookmarks } from "@/lib/bookmark-context";
import {
  fetchBasmalah,
  fetchChapters,
  fetchJuzs,
  fetchJuzVerses,
  fetchTranslationEdition,
  isValidJuzNumber,
  revelationLabel,
  QURAN_RECITERS,
  readReciterId,
  saveReciterId,
  readJuzProgressMap,
  markVerseAsLastRead,
  type ChapterMeta,
  type JuzMeta,
  type QuranVerse,
  type TranslationEdition,
  type JuzProgressEntry,
} from "@/lib/quran-api";
import {
  EVENT_QURAN_PREFS_UPDATED,
  readArabicScale,
  readShowTranslation,
  readTranslationScale,
  saveArabicScale,
  saveShowTranslation,
  saveTranslationScale,
  SCALE_CLASS,
  type ScaleKey,
} from "@/lib/quran-prefs";
import { useLanguage } from "@/lib/language-context";
import EmptyState from "@/components/empty-state";
import ReadingSettingsSheet from "@/components/quran/reading-settings-sheet";
import QuranAudioPlayer from "@/components/quran/quran-audio-player";
import VerseItem from "@/components/quran/verse-item";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Pause,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
} from "lucide-react";

type LoadStatus = "loading" | "ready" | "error";

function JuzSkeleton() {
  return (
    <div aria-hidden="true" className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-12">
      <div className="text-center py-6 border-b border-border/70 mb-4">
        <div className="skeleton h-8 w-36 mx-auto" />
        <div className="skeleton h-5 w-48 mx-auto mt-3" />
        <div className="skeleton h-3.5 w-56 mx-auto mt-2" />
      </div>
      <div className="divide-y divide-border/70">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="py-6 space-y-4">
            <div className="flex justify-between">
              <div className="skeleton h-6 w-28 rounded-full" />
              <div className="skeleton h-8 w-28 rounded-lg" />
            </div>
            <div className="skeleton h-7 w-full" />
            <div className="skeleton h-7 w-5/6 ml-auto" />
            <div className="skeleton h-4 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AndroidJuzReader() {
  const params = useParams<{ number: string }>();
  const router = useRouter();
  const juzNumber = Number(params.number);
  const isValid = isValidJuzNumber(juzNumber);
  const { isBookmarked, toggle } = useBookmarks();
  const { t } = useLanguage();

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [chaptersMap, setChaptersMap] = useState<Map<number, ChapterMeta>>(
    () => new Map()
  );
  const [juzMeta, setJuzMeta] = useState<JuzMeta | null>(null);
  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [edition, setEdition] = useState<TranslationEdition | null>(null);
  const [basmalah, setBasmalah] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [reciterId, setReciterId] = useState<number>(() => readReciterId());
  const [isSwitchingQari, setIsSwitchingQari] = useState(false);

  const [showTranslation, setShowTranslation] = useState<boolean>(() =>
    readShowTranslation()
  );
  const [scale, setScale] = useState<ScaleKey>(() => readArabicScale());
  const [translationScale, setTranslationScale] = useState<ScaleKey>(() =>
    readTranslationScale()
  );
  const [isReadingMode, setIsReadingMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const [juzProgress, setJuzProgress] = useState<JuzProgressEntry | null>(null);
  const [jumpSurah, setJumpSurah] = useState<string>("");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const versesRef = useRef<QuranVerse[]>([]);
  const initialHashScrolledRef = useRef<boolean>(false);

  useEffect(() => {
    versesRef.current = verses;
  }, [verses]);

  useEffect(() => {
    const syncPrefs = () => {
      setShowTranslation(readShowTranslation());
      setScale(readArabicScale());
      setTranslationScale(readTranslationScale());
    };
    window.addEventListener(EVENT_QURAN_PREFS_UPDATED, syncPrefs);
    return () => window.removeEventListener(EVENT_QURAN_PREFS_UPDATED, syncPrefs);
  }, []);

  useEffect(() => {
    if (!isValid) return;
    const map = readJuzProgressMap();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- inisialisasi progres tersimpan dari localStorage
    setJuzProgress(map[juzNumber] ?? null);
  }, [juzNumber, isValid]);

  // Satu elemen audio tunggal untuk seluruh Juz
  useEffect(() => {
    const audio = new Audio();
    audio.preload = "none";
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
        setAudioProgress(Math.round((audio.currentTime / audio.duration) * 100));
      }
    };

    const handleEnded = () => {
      const currentKey = audio.dataset.verseKey ?? "";
      const list = versesRef.current;
      const index = list.findIndex((verse) => verse.key === currentKey);
      const next = list.slice(index + 1).find((verse) => verse.audioUrl);
      if (next?.audioUrl) {
        audio.src = next.audioUrl;
        audio.dataset.verseKey = next.key;
        setPlayingKey(next.key);
        setIsPaused(false);
        setAudioProgress(0);
        void audio.play().catch(() => {
          setPlayingKey(null);
          setIsPaused(false);
          setAudioProgress(0);
          setNotice("Gagal memuat audio ayat berikutnya.");
        });
      } else {
        setPlayingKey(null);
        setIsPaused(false);
        setAudioProgress(0);
      }
    };

    const handleError = () => {
      setPlayingKey(null);
      setIsPaused(false);
      setAudioProgress(0);
      setNotice("File audio dari Qari ini tidak dapat dimuat. Coba Qari lain.");
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);
    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!isValid) return;
    let cancelled = false;

    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset state saat berganti nomor Juz
    setStatus("loading");
    setPlayingKey(null);
    setIsPaused(false);
    setAudioProgress(0);
    initialHashScrolledRef.current = false;
    audioRef.current?.pause();

    (async () => {
      try {
        const currentQari = readReciterId();
        const [chapterList, juzList, verseList, editionInfo, basmalahText] =
          await Promise.all([
            fetchChapters(),
            fetchJuzs(),
            fetchJuzVerses(juzNumber, currentQari),
            fetchTranslationEdition(),
            fetchBasmalah().catch(() => null),
          ]);

        if (cancelled) return;

        const cMap = new Map<number, ChapterMeta>();
        for (const ch of chapterList) {
          cMap.set(ch.id, ch);
        }

        const currentJuzMeta = juzList.find((j) => j.juzNumber === juzNumber);
        if (!currentJuzMeta) throw new Error("Juz tidak ditemukan.");

        setChaptersMap(cMap);
        setJuzMeta(currentJuzMeta);
        setVerses(verseList);
        setEdition(editionInfo);
        setBasmalah(basmalahText);
        setJumpSurah(String(currentJuzMeta.startSurahNumber));
        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat Juz ini."
        );
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [juzNumber, isValid, reloadKey]);

  useEffect(() => {
    if (status !== "ready" || verses.length === 0 || initialHashScrolledRef.current) {
      return;
    }
    if (typeof window === "undefined") return;
    const hash = window.location.hash;
    if (!hash) return;
    const targetId = hash.replace(/^#/, "");
    const el = document.getElementById(targetId);
    if (el) {
      initialHashScrolledRef.current = true;
      setTimeout(() => {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 150);
    }
  }, [status, verses]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!isValid) notFound();

  const currentReciter =
    QURAN_RECITERS.find((r) => r.id === reciterId) ?? QURAN_RECITERS[0];

  const activePlayingIndex = useMemo(
    () => (playingKey ? verses.findIndex((v) => v.key === playingKey) : -1),
    [verses, playingKey]
  );
  const activePlayingVerse =
    activePlayingIndex >= 0 ? verses[activePlayingIndex] : null;

  const activeSurahName = activePlayingVerse
    ? chaptersMap.get(activePlayingVerse.chapterId)?.name_simple ??
      `${t("quran.surahLabel")} ${activePlayingVerse.chapterId}`
    : `${t("quran.juzLabel")} ${juzNumber}`;

  const prevJuzNumber = juzNumber > 1 ? juzNumber - 1 : null;
  const nextJuzNumber = juzNumber < 30 ? juzNumber + 1 : null;

  const stopAudio = () => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setPlayingKey(null);
    setIsPaused(false);
    setAudioProgress(0);
  };

  const playVerseAudio = (verse: QuranVerse) => {
    if (!verse.audioUrl) {
      setNotice("Audio untuk ayat ini tidak tersedia.");
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;

    if (playingKey === verse.key) {
      if (isPaused) {
        setIsPaused(false);
        audio.play().catch(() => {
          setPlayingKey(null);
          setIsPaused(false);
        });
      } else {
        audio.pause();
        setIsPaused(true);
      }
      return;
    }

    audio.pause();
    audio.src = verse.audioUrl;
    audio.dataset.verseKey = verse.key;
    setPlayingKey(verse.key);
    setIsPaused(false);
    setAudioProgress(0);
    audio.play().catch(() => {
      setPlayingKey(null);
      setIsPaused(false);
      setNotice("Audio tidak dapat diputar. Coba lagi atau ganti Qari.");
    });
  };

  const playAdjacentVerse = (direction: -1 | 1) => {
    if (activePlayingIndex < 0) return;
    const slice =
      direction === 1
        ? verses.slice(activePlayingIndex + 1)
        : verses.slice(0, activePlayingIndex).reverse();
    const target = slice.find((v) => v.audioUrl);
    if (target) {
      playVerseAudio(target);
      const el = document.getElementById(`ayat-${target.chapterId}-${target.number}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const toggleJuzAudio = () => {
    if (activePlayingVerse) {
      playVerseAudio(activePlayingVerse);
      return;
    }
    const first = verses.find((verse) => verse.audioUrl);
    if (first) {
      playVerseAudio(first);
    } else {
      setNotice("Audio untuk Juz ini tidak tersedia.");
    }
  };

  const handleReciterChange = async (nextReciterId: number) => {
    if (nextReciterId === reciterId) return;
    const wasPlayingKey = playingKey && !isPaused ? playingKey : null;
    stopAudio();
    setReciterId(nextReciterId);
    saveReciterId(nextReciterId);
    setIsSwitchingQari(true);

    try {
      const updatedVerses = await fetchJuzVerses(juzNumber, nextReciterId);
      setVerses(updatedVerses);
      const qariName =
        QURAN_RECITERS.find((r) => r.id === nextReciterId)?.name ?? "Qari baru";
      setNotice(`Qari diubah ke ${qariName}.`);

      if (wasPlayingKey) {
        const resumeVerse = updatedVerses.find((v) => v.key === wasPlayingKey);
        if (resumeVerse?.audioUrl && audioRef.current) {
          audioRef.current.src = resumeVerse.audioUrl;
          audioRef.current.dataset.verseKey = resumeVerse.key;
          setPlayingKey(resumeVerse.key);
          setIsPaused(false);
          void audioRef.current.play().catch(() => {
            setPlayingKey(null);
          });
        }
      }
    } catch {
      setNotice("Gagal memuat audio Qari yang dipilih. Coba lagi.");
    } finally {
      setIsSwitchingQari(false);
    }
  };

  const handleMarkLastRead = (verse: QuranVerse) => {
    const surahMeta = chaptersMap.get(verse.chapterId);
    const surahName = surahMeta?.name_simple ?? `Surah ${verse.chapterId}`;
    const { juzProgress: updatedProgress } = markVerseAsLastRead({
      mode: "juz",
      juzNumber,
      surahNumber: verse.chapterId,
      surahName,
      verseNumber: verse.number,
    });
    setJuzProgress(updatedProgress);
    setNotice(
      `Ditandai terakhir dibaca: QS. ${surahName} Ayat ${verse.number} (${updatedProgress.percentage}% Juz ${juzNumber}).`
    );
  };

  const handleJumpToSurah = (surahNumStr: string) => {
    setJumpSurah(surahNumStr);
    const el = document.getElementById(`surah-section-${surahNumStr}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const scrollToLastReadInJuz = () => {
    if (!juzProgress) return;
    const el = document.getElementById(
      `ayat-${juzProgress.lastSurahNumber}-${juzProgress.lastVerseNumber}`
    );
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const toggleTranslation = () => {
    const next = !showTranslation;
    setShowTranslation(next);
    saveShowTranslation(next);
  };

  const changeScale = (next: ScaleKey) => {
    setScale(next);
    saveArabicScale(next);
  };

  const changeTranslationScale = (next: ScaleKey) => {
    setTranslationScale(next);
    saveTranslationScale(next);
  };

  const toggleReadingMode = () => {
    if (!isReadingMode && !showTranslation) {
      toggleTranslation();
    }
    setIsReadingMode((active) => !active);
  };

  const handleShare = async (verse: QuranVerse) => {
    const surahName =
      chaptersMap.get(verse.chapterId)?.name_simple ?? `Surah ${verse.chapterId}`;
    const title = `QS. ${surahName}: ${verse.number} (Juz ${juzNumber})`;
    const text = `${title}\n\n${verse.arabic}\n\n"${verse.translation}"\n\n— SIRAJ`;
    try {
      if (navigator.share) {
        await navigator.share({ title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNotice("Ayat disalin ke clipboard.");
    } catch {
      setNotice("Ayat tidak dapat dibagikan saat ini.");
    }
  };

  const canPrevAudio =
    activePlayingIndex > 0 &&
    verses.slice(0, activePlayingIndex).some((v) => Boolean(v.audioUrl));
  const canNextAudio =
    activePlayingIndex >= 0 &&
    verses.slice(activePlayingIndex + 1).some((v) => Boolean(v.audioUrl));

  return (
    <div
      className={`quran-reader android-quran-reader min-h-full bg-background ${
        activePlayingVerse ? "pb-28" : "pb-10"
      }`}
      data-reading-mode={isReadingMode ? "true" : "false"}
    >
      {/* Header Pembaca Sticky */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto flex h-14 items-center justify-between gap-2 px-2 sm:px-4">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link
              href="/quran?mode=juz"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-text hover:bg-primary/[0.06] transition-colors"
              aria-label={t("quran.backToJuzList")}
              title={t("quran.backToJuzList")}
            >
              <ArrowLeft size={20} />
            </Link>

            <div className="min-w-0">
              <h1 className="text-base font-semibold text-text truncate leading-tight">
                {t("quran.juzLabel")} {juzNumber}
                {juzMeta ? ` • ${juzMeta.nameLatin}` : ""}
              </h1>
              <p className="text-xs text-muted truncate leading-tight mt-0.5">
                {juzMeta
                  ? `${juzMeta.startSurahName} ${juzMeta.startVerse} – ${juzMeta.endSurahName} ${juzMeta.endVerse}`
                  : `${verses.length} ${t("quran.versesCount")}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleJuzAudio}
              disabled={status !== "ready" || isSwitchingQari}
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer disabled:opacity-40 ${
                activePlayingVerse && !isPaused
                  ? "bg-primary/[0.1] text-primary"
                  : "text-text hover:bg-primary/[0.06]"
              }`}
              aria-label={
                activePlayingVerse && !isPaused
                  ? t("quran.pauseAudio")
                  : t("quran.playAudio")
              }
              title={
                activePlayingVerse && !isPaused
                  ? t("quran.pauseAudio")
                  : t("quran.playAudio")
              }
            >
              {activePlayingVerse && !isPaused ? (
                <Pause size={19} />
              ) : (
                <Volume2 size={19} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-text hover:bg-primary/[0.06] transition-colors cursor-pointer"
              aria-label={t("quran.readingSettings")}
              title={t("quran.readingSettings")}
            >
              <SlidersHorizontal size={19} />
            </button>
          </div>
        </div>
      </header>

      {/* Notifikasi singkat */}
      {notice && (
        <div className="max-w-3xl mx-auto px-4 pt-3">
          <div
            role="status"
            className="px-4 py-2.5 bg-primary/[0.08] border border-primary/20 rounded-xl text-xs sm:text-sm text-primary"
          >
            {notice}
          </div>
        </div>
      )}

      {status === "loading" && <JuzSkeleton />}

      {status === "error" && (
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
          <EmptyState
            icon={AlertCircle}
            title={t("quran.loadErrorTitle")}
            description={errorMessage}
          >
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="btn-primary text-sm !py-2.5"
            >
              <RotateCcw size={15} />
              {t("quran.retry")}
            </button>
          </EmptyState>
        </div>
      )}

      {status === "ready" && juzMeta && (
        <div className="max-w-3xl mx-auto px-3 sm:px-6">
          {/* Pembuka Juz & Lompat Cepat */}
          <section
            data-reading-hide
            className="py-6 sm:py-7 border-b border-border/70 text-center"
          >
            {juzMeta.nameArabic && (
              <p
                className="arabic-text text-3xl text-primary text-center leading-relaxed"
                lang="ar"
                dir="rtl"
              >
                {juzMeta.nameArabic}
              </p>
            )}
            <h2 className="text-xl sm:text-2xl font-bold text-text mt-1.5 tracking-tight">
              {t("quran.juzLabel")} {juzMeta.juzNumber} &mdash; {juzMeta.nameLatin}
            </h2>
            <p className="text-xs sm:text-sm text-muted mt-1">
              QS. {juzMeta.startSurahName}: {juzMeta.startVerse} &ndash; QS.{" "}
              {juzMeta.endSurahName}: {juzMeta.endVerse} &bull; {verses.length}{" "}
              {t("quran.versesCount")}
            </p>

            {/* Kontrol Navigasi Cepat Juz & Surah */}
            <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
              <select
                aria-label="Pilih Juz"
                value={juzNumber}
                onChange={(e) => router.push(`/quran/juz/${e.target.value}`)}
                className="min-h-10 rounded-xl border border-border bg-surface px-3 text-xs sm:text-sm font-medium text-text focus:outline-none focus:border-primary"
              >
                {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {t("quran.juzLabel")} {n}
                  </option>
                ))}
              </select>

              {juzMeta.segments.length > 1 && (
                <select
                  aria-label={t("quran.jumpToSurah")}
                  value={jumpSurah}
                  onChange={(e) => handleJumpToSurah(e.target.value)}
                  className="min-h-10 rounded-xl border border-border bg-surface px-3 text-xs sm:text-sm font-medium text-text focus:outline-none focus:border-primary max-w-[210px]"
                >
                  {juzMeta.segments.map((seg) => (
                    <option key={seg.surahNumber} value={seg.surahNumber}>
                      {seg.surahNameLatin} ({seg.startVerse}–{seg.endVerse})
                    </option>
                  ))}
                </select>
              )}

              {juzProgress && (
                <button
                  type="button"
                  onClick={scrollToLastReadInJuz}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/[0.08] px-3 text-xs font-semibold text-primary cursor-pointer"
                >
                  <CheckCircle2 size={14} />
                  <span>{t("quran.jumpToLastRead")}</span>
                </button>
              )}
            </div>
          </section>

          {/* Daftar Ayat dalam Juz */}
          <section className="quran-reading-content" aria-label={`Ayat Juz ${juzNumber}`}>
            {verses.map((verse, index) => {
              const isFirstOfSurahInJuz =
                index === 0 || verse.chapterId !== verses[index - 1].chapterId;
              const surahMeta = chaptersMap.get(verse.chapterId);
              const surahName =
                surahMeta?.name_simple ?? `Surah ${verse.chapterId}`;
              const segmentInfo = juzMeta.segments.find(
                (s) => s.surahNumber === verse.chapterId
              );

              const showSurahBasmalah =
                isFirstOfSurahInJuz &&
                verse.number === 1 &&
                Boolean(surahMeta?.bismillah_pre) &&
                Boolean(basmalah);

              const bookmarkId = `ayat-${verse.chapterId}-${verse.number}`;
              const saved = isBookmarked(bookmarkId);
              const isPlaying = playingKey === verse.key;
              const isLastReadVerse = juzProgress?.lastVerseKey === verse.key;

              return (
                <div key={verse.key}>
                  {/* Pemisah Surah di dalam Juz */}
                  {isFirstOfSurahInJuz && (
                    <div
                      id={`surah-section-${verse.chapterId}`}
                      className={`scroll-mt-20 rounded-2xl border border-border bg-surface px-4 py-4 sm:px-5 ${
                        index > 0 ? "mt-6 mb-2" : "mt-4 mb-2"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg bg-primary/[0.1] px-2 text-xs font-bold text-primary">
                              {verse.chapterId}
                            </span>
                            <h3 className="font-semibold text-base text-text truncate">
                              {surahName}
                            </h3>
                          </div>
                          <p className="text-xs text-muted mt-1">
                            {t("quran.versesCount")} {segmentInfo?.startVerse ?? verse.number}
                            &ndash;
                            {segmentInfo?.endVerse ?? surahMeta?.verses_count ?? ""}
                            {surahMeta
                              ? ` • ${revelationLabel(surahMeta.revelation_place)}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {surahMeta?.name_arabic && (
                            <p
                              className="arabic-text text-xl sm:text-2xl text-primary"
                              lang="ar"
                              dir="rtl"
                            >
                              {surahMeta.name_arabic}
                            </p>
                          )}
                          <Link
                            href={`/quran/${verse.chapterId}`}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium text-primary hover:border-primary/40 transition-colors"
                            title={t("quran.fullSurah")}
                          >
                            <span className="hidden sm:inline">{t("quran.fullSurah")}</span>
                            <ExternalLink size={13} />
                          </Link>
                        </div>
                      </div>

                      {showSurahBasmalah && basmalah && (
                        <div className="pt-4 mt-3.5 border-t border-border/70 text-center">
                          <p
                            className={`quran-arabic ${SCALE_CLASS[scale]} text-center text-text`}
                            lang="ar"
                            dir="rtl"
                          >
                            {basmalah}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  <VerseItem
                    id={`ayat-${verse.chapterId}-${verse.number}`}
                    verse={verse}
                    verseLabel={`${surahName}: ${verse.number}`}
                    showTranslation={showTranslation || isReadingMode}
                    arabicScale={scale}
                    translationScale={translationScale}
                    isBookmarked={saved}
                    isPlaying={isPlaying}
                    isPaused={isPaused}
                    isLastRead={isLastReadVerse}
                    isSwitchingQari={isSwitchingQari}
                    hasDivider={index < verses.length - 1}
                    onPlayPause={() => playVerseAudio(verse)}
                    onToggleBookmark={() =>
                      toggle({
                        id: bookmarkId,
                        type: "ayat",
                        title: `QS. ${surahName}: ${verse.number} (Juz ${juzNumber})`,
                        description: verse.translation,
                        href: `/quran/juz/${juzNumber}#ayat-${verse.chapterId}-${verse.number}`,
                      })
                    }
                    onMarkLastRead={() => handleMarkLastRead(verse)}
                    onShare={() => handleShare(verse)}
                  />
                </div>
              );
            })}
          </section>

          {edition && (
            <p
              data-reading-hide
              className="text-xs text-muted text-center mt-6 px-4 leading-relaxed"
            >
              {edition.name} &bull; Qari: {currentReciter.name}
            </p>
          )}

          {/* Navigasi Antar Juz */}
          <nav
            data-reading-hide
            className="grid grid-cols-2 gap-3 mt-6 px-1"
            aria-label="Navigasi antar-juz"
          >
            {prevJuzNumber ? (
              <Link
                href={`/quran/juz/${prevJuzNumber}`}
                className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left hover:border-primary/40 transition-colors"
              >
                <ChevronLeft size={18} className="text-muted shrink-0" />
                <span>
                  <span className="block text-[11px] text-muted">
                    {t("quran.prevJuz")}
                  </span>
                  <span className="block text-sm font-semibold text-text">
                    {t("quran.juzLabel")} {prevJuzNumber}
                  </span>
                </span>
              </Link>
            ) : (
              <span aria-hidden="true" />
            )}

            {nextJuzNumber ? (
              <Link
                href={`/quran/juz/${nextJuzNumber}`}
                className="flex min-h-12 items-center justify-end gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-right hover:border-primary/40 transition-colors"
              >
                <span>
                  <span className="block text-[11px] text-muted">
                    {t("quran.nextJuz")}
                  </span>
                  <span className="block text-sm font-semibold text-text">
                    {t("quran.juzLabel")} {nextJuzNumber}
                  </span>
                </span>
                <ChevronRight size={18} className="text-muted shrink-0" />
              </Link>
            ) : (
              <span aria-hidden="true" />
            )}
          </nav>
        </div>
      )}

      {/* Mini Player Audio Bawah */}
      {activePlayingVerse && (
        <QuranAudioPlayer
          surahName={activeSurahName}
          verseNumber={activePlayingVerse.number}
          reciterName={currentReciter.name}
          isPaused={isPaused}
          progressPercent={audioProgress}
          verseIndex={activePlayingIndex}
          totalVerses={verses.length}
          canPrev={canPrevAudio}
          canNext={canNextAudio}
          onTogglePlayPause={() => playVerseAudio(activePlayingVerse)}
          onPrev={() => playAdjacentVerse(-1)}
          onNext={() => playAdjacentVerse(1)}
          onStop={stopAudio}
        />
      )}

      {/* Sheet Pengaturan Bacaan */}
      <ReadingSettingsSheet
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        showTranslation={showTranslation}
        onToggleTranslation={toggleTranslation}
        arabicScale={scale}
        onChangeArabicScale={changeScale}
        translationScale={translationScale}
        onChangeTranslationScale={changeTranslationScale}
        reciterId={reciterId}
        onChangeReciter={handleReciterChange}
        isSwitchingQari={isSwitchingQari}
        isReadingMode={isReadingMode}
        onToggleReadingMode={toggleReadingMode}
      />
    </div>
  );
}
