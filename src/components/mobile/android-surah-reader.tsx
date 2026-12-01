"use client";

import Link from "next/link";
import { useParams, notFound } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useBookmarks } from "@/lib/bookmark-context";
import {
  fetchBasmalah,
  fetchChapters,
  fetchSurahVerses,
  fetchTranslationEdition,
  findJuzNumberByVerse,
  isValidSurahNumber,
  revelationLabel,
  QURAN_RECITERS,
  readReciterId,
  saveReciterId,
  readLastRead,
  markVerseAsLastRead,
  type ChapterMeta,
  type QuranVerse,
  type TranslationEdition,
  type QuranLastRead,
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
  ChevronLeft,
  ChevronRight,
  Pause,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
} from "lucide-react";

type LoadStatus = "loading" | "ready" | "error";

function SurahSkeleton() {
  return (
    <div aria-hidden="true" className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-12">
      <div className="text-center py-6 border-b border-border/70 mb-4">
        <div className="skeleton h-9 w-40 mx-auto" />
        <div className="skeleton h-5 w-32 mx-auto mt-3" />
        <div className="skeleton h-3.5 w-48 mx-auto mt-2" />
      </div>
      <div className="divide-y divide-border/70">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="py-6 space-y-4">
            <div className="flex justify-between">
              <div className="skeleton h-6 w-10 rounded-full" />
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

export default function AndroidSurahReader() {
  const params = useParams<{ number: string }>();
  const surahNumber = Number(params.number);
  const isValid = isValidSurahNumber(surahNumber);
  const { isBookmarked, toggle } = useBookmarks();
  const { t } = useLanguage();

  const [status, setStatus] = useState<LoadStatus>("loading");
  const [chapters, setChapters] = useState<ChapterMeta[]>([]);
  const [chapter, setChapter] = useState<ChapterMeta | null>(null);
  const [verses, setVerses] = useState<QuranVerse[]>([]);
  const [edition, setEdition] = useState<TranslationEdition | null>(null);
  const [basmalah, setBasmalah] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [reciterId, setReciterId] = useState<number>(() => readReciterId());
  const [isSwitchingQari, setIsSwitchingQari] = useState(false);
  const [lastRead, setLastRead] = useState<QuranLastRead | null>(null);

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
  const [isPaused, setIsPaused] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sinkronisasi penanda terakhir dibaca saat mount
    setLastRead(readLastRead());
  }, [surahNumber]);

  // Satu elemen audio tunggal untuk seluruh surah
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

  // Muat metadata + seluruh ayat surah dari Quran.com API
  useEffect(() => {
    if (!isValid) return;
    let cancelled = false;

    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset state memuat saat berpindah surah / percobaan ulang
    setStatus("loading");
    setPlayingKey(null);
    setIsPaused(false);
    setAudioProgress(0);
    initialHashScrolledRef.current = false;
    audioRef.current?.pause();

    (async () => {
      try {
        const currentQari = readReciterId();
        const [chapterList, verseList, editionInfo] = await Promise.all([
          fetchChapters(),
          fetchSurahVerses(surahNumber, currentQari),
          fetchTranslationEdition(),
        ]);
        const meta = chapterList.find((item) => item.id === surahNumber);
        if (!meta) throw new Error("Surah tidak ditemukan.");

        const basmalahText = meta.bismillah_pre
          ? await fetchBasmalah().catch(() => null)
          : null;

        if (cancelled) return;
        setChapters(chapterList);
        setChapter(meta);
        setVerses(verseList);
        setEdition(editionInfo);
        setBasmalah(basmalahText);
        setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat memuat surah ini."
        );
        setStatus("error");
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [surahNumber, isValid, reloadKey]);

  // Gulir otomatis ke ayat pada hash URL (mis. #ayat-6)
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
    const timer = setTimeout(() => setNotice(null), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  if (!isValid) notFound();

  const currentIndex = chapters.findIndex((item) => item.id === surahNumber);
  const prevChapter = currentIndex > 0 ? chapters[currentIndex - 1] : null;
  const nextChapter =
    currentIndex >= 0 && currentIndex < chapters.length - 1
      ? chapters[currentIndex + 1]
      : null;

  const chapterName = chapter?.name_simple ?? `Surah ${surahNumber}`;
  const currentReciter =
    QURAN_RECITERS.find((r) => r.id === reciterId) ?? QURAN_RECITERS[0];

  const activePlayingIndex = useMemo(
    () => (playingKey ? verses.findIndex((v) => v.key === playingKey) : -1),
    [verses, playingKey]
  );
  const activePlayingVerse =
    activePlayingIndex >= 0 ? verses[activePlayingIndex] : null;

  const currentJuzNumber = useMemo(() => {
    if (activePlayingVerse) {
      return findJuzNumberByVerse(surahNumber, activePlayingVerse.number);
    }
    if (lastRead && lastRead.surahNumber === surahNumber) {
      return findJuzNumberByVerse(surahNumber, lastRead.verseNumber);
    }
    return findJuzNumberByVerse(surahNumber, 1);
  }, [activePlayingVerse, lastRead, surahNumber]);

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
        void audio.play().catch(() => {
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
      setNotice("Audio tidak dapat diputar. Coba lagi nanti.");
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
      const el = document.getElementById(`ayat-${target.number}`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  const toggleSurahAudio = () => {
    if (activePlayingVerse) {
      playVerseAudio(activePlayingVerse);
      return;
    }
    const first = verses.find((verse) => verse.audioUrl);
    if (first) {
      playVerseAudio(first);
    } else {
      setNotice("Audio untuk surah ini tidak tersedia.");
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
      const updatedVerses = await fetchSurahVerses(surahNumber, nextReciterId);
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
          void audioRef.current.play().catch(() => setPlayingKey(null));
        }
      }
    } catch {
      setNotice("Gagal memuat audio Qari yang dipilih.");
    } finally {
      setIsSwitchingQari(false);
    }
  };

  const handleMarkLastRead = (verse: QuranVerse) => {
    const { lastRead: updated } = markVerseAsLastRead({
      mode: "surah",
      surahNumber,
      surahName: chapterName,
      verseNumber: verse.number,
    });
    setLastRead(updated);
    setNotice(
      `Ditandai terakhir dibaca: QS. ${chapterName} Ayat ${verse.number} (Juz ${updated.juzNumber}).`
    );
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
    const title = `QS. ${chapterName}: ${verse.number}`;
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
      {/* Header Pembaca Sticky: Fokus Surah, Nomor, Info Juz, Audio, Pengaturan */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto flex h-14 items-center justify-between gap-2 px-2 sm:px-4">
          <div className="flex items-center gap-1.5 min-w-0">
            <Link
              href="/quran"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-text hover:bg-primary/[0.06] transition-colors"
              aria-label={t("quran.backToList")}
              title={t("quran.backToList")}
            >
              <ArrowLeft size={20} />
            </Link>

            <div className="min-w-0">
              <h1 className="text-base font-semibold text-text truncate leading-tight">
                {chapter ? chapter.name_simple : `${t("quran.surahLabel")} ${surahNumber}`}
              </h1>
              <p className="text-xs text-muted truncate leading-tight mt-0.5">
                {t("quran.surahLabel")} {surahNumber} &bull; {t("quran.juzLabel")}{" "}
                {currentJuzNumber}
                {chapter ? ` • ${chapter.verses_count} ${t("quran.versesCount")}` : ""}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleSurahAudio}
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

      {/* Notifikasi mengambang singkat */}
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

      {status === "loading" && <SurahSkeleton />}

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

      {status === "ready" && chapter && (
        <div className="max-w-3xl mx-auto px-3 sm:px-6">
          {/* Pembuka Surah Ringkas & Tenang */}
          <section
            data-reading-hide
            className="text-center py-6 sm:py-8 border-b border-border/70"
          >
            <p
              className="arabic-text text-3xl sm:text-4xl text-primary text-center leading-relaxed"
              lang="ar"
              dir="rtl"
            >
              {chapter.name_arabic}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-text mt-2 tracking-tight">
              {chapter.name_simple}
            </h2>
            <p className="text-sm text-muted mt-1">
              {chapter.translated_name.name} &bull; {chapter.verses_count}{" "}
              {t("quran.versesCount")} &bull;{" "}
              {revelationLabel(chapter.revelation_place)}
            </p>
          </section>

          {/* Basmalah */}
          {basmalah && (
            <div className="py-5 sm:py-6 text-center border-b border-border/65">
              <p
                className={`quran-arabic ${SCALE_CLASS[scale]} text-center text-text`}
                lang="ar"
                dir="rtl"
              >
                {basmalah}
              </p>
            </div>
          )}

          {/* Daftar Ayat */}
          <section className="quran-reading-content" aria-label={`Ayat ${chapter.name_simple}`}>
            {verses.map((verse, index) => {
              const bookmarkId = `ayat-${surahNumber}-${verse.number}`;
              const saved = isBookmarked(bookmarkId);
              const isPlaying = playingKey === verse.key;
              const isLastReadVerse = lastRead?.verseKey === verse.key;

              return (
                <VerseItem
                  key={verse.key}
                  id={`ayat-${verse.number}`}
                  verse={verse}
                  verseLabel={String(verse.number)}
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
                      title: `${chapterName}: ${verse.number}`,
                      description: verse.translation,
                      href: `/quran/${surahNumber}#ayat-${verse.number}`,
                    })
                  }
                  onMarkLastRead={() => handleMarkLastRead(verse)}
                  onShare={() => handleShare(verse)}
                />
              );
            })}
          </section>

          {/* Sumber data ringkas */}
          {edition && (
            <p
              data-reading-hide
              className="text-xs text-muted text-center mt-6 px-4 leading-relaxed"
            >
              {edition.name} &bull; Qari: {currentReciter.name}
            </p>
          )}

          {/* Navigasi Antar Surah */}
          <nav
            data-reading-hide
            className="grid grid-cols-2 gap-3 mt-6 px-1"
            aria-label="Navigasi surah"
          >
            {prevChapter ? (
              <Link
                href={`/quran/${prevChapter.id}`}
                className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-left hover:border-primary/40 transition-colors min-w-0"
              >
                <ChevronLeft size={18} className="text-muted shrink-0" />
                <span className="min-w-0">
                  <span className="block text-[11px] text-muted">
                    {t("quran.prevSurah")}
                  </span>
                  <span className="block text-sm font-semibold text-text truncate">
                    {prevChapter.name_simple}
                  </span>
                </span>
              </Link>
            ) : (
              <span aria-hidden="true" />
            )}

            {nextChapter ? (
              <Link
                href={`/quran/${nextChapter.id}`}
                className="flex min-h-12 items-center justify-end gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-right hover:border-primary/40 transition-colors min-w-0"
              >
                <span className="min-w-0">
                  <span className="block text-[11px] text-muted">
                    {t("quran.nextSurah")}
                  </span>
                  <span className="block text-sm font-semibold text-text truncate">
                    {nextChapter.name_simple}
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
          surahName={chapterName}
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
