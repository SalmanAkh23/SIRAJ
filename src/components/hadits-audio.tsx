"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  ListVideo,
  Pause,
  Play,
  Repeat,
  Square,
  VolumeX,
} from "lucide-react";
import {
  ARBAIN_TOTAL_HADITS,
  formatAudioTime,
  getHadithAudioUrl,
  getNextPlayableHadithAudio,
} from "@/lib/hadits-audio";

export type PlaybackSpeed = 0.75 | 1 | 1.25;
const SPEED_OPTIONS: PlaybackSpeed[] = [0.75, 1, 1.25];

export type HadithPlaybackStatus =
  | "idle"
  | "playing"
  | "paused"
  | "completed"
  | "autoplay_blocked"
  | "error";

interface HadithAudioContextValue {
  activeHadithNumber: number | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  repeat: boolean;
  autoPlay: boolean;
  speed: PlaybackSpeed;
  playbackStatus: HadithPlaybackStatus;
  errorHadithNumber: number | null;
  errorMessage: string | null;
  skippedNotice: string | null;
  togglePlay: (hadithNumber: number, audioUrl: string) => void;
  stopAll: () => void;
  toggleRepeat: () => void;
  toggleAutoPlay: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  seek: (hadithNumber: number, nextTime: number) => void;
}

const HadithAudioContext = createContext<HadithAudioContextValue | null>(null);

const MAX_CONSECUTIVE_AUTO_ERRORS = 3;

export function HadithAudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeNumberRef = useRef<number | null>(null);
  const repeatRef = useRef(false);
  const autoPlayRef = useRef(true);
  const speedRef = useRef<PlaybackSpeed>(1);
  const autoAdvancingRef = useRef(false);
  const consecutiveAutoErrorsRef = useRef(0);
  const attemptIdRef = useRef(0);
  const handledFailureAttemptRef = useRef(0);

  const [activeHadithNumber, setActiveHadithNumber] = useState<number | null>(
    null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1);
  const [playbackStatus, setPlaybackStatus] =
    useState<HadithPlaybackStatus>("idle");
  const [errorHadithNumber, setErrorHadithNumber] = useState<number | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [skippedNotice, setSkippedNotice] = useState<string | null>(null);

  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);

  useEffect(() => {
    autoPlayRef.current = autoPlay;
  }, [autoPlay]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  const handleLoadFailureRef = useRef<
    (failedNumber: number, attemptId: number, domErrorName?: string) => void
  >(() => {});

  const startTrack = useCallback(
    (hadithNumber: number, audioUrl: string, isAutoAdvance: boolean) => {
      const audio = audioRef.current;
      if (!audio || !audioUrl) return;

      const attemptId = ++attemptIdRef.current;
      autoAdvancingRef.current = isAutoAdvance;
      if (!isAutoAdvance) {
        consecutiveAutoErrorsRef.current = 0;
        setSkippedNotice(null);
      }

      // Hentikan audio sebelumnya agar hanya satu audio yang aktif
      audio.pause();
      audio.src = audioUrl;
      audio.currentTime = 0;
      audio.playbackRate = speedRef.current;

      activeNumberRef.current = hadithNumber;
      setActiveHadithNumber(hadithNumber);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(true);
      setPlaybackStatus("playing");

      if (!isAutoAdvance) {
        setErrorHadithNumber(null);
        setErrorMessage(null);
      }

      void audio.play().catch((err: unknown) => {
        const errorName =
          err && typeof err === "object" && "name" in err
            ? String((err as { name?: unknown }).name ?? "")
            : "";

        if (errorName === "AbortError") {
          return;
        }
        handleLoadFailureRef.current(hadithNumber, attemptId, errorName);
      });
    },
    []
  );

  useEffect(() => {
    handleLoadFailureRef.current = (
      failedNumber: number,
      attemptId: number,
      domErrorName?: string
    ) => {
      if (attemptId !== attemptIdRef.current) return;
      if (handledFailureAttemptRef.current === attemptId) return;
      handledFailureAttemptRef.current = attemptId;

      if (domErrorName === "NotAllowedError") {
        setIsPlaying(false);
        setPlaybackStatus("autoplay_blocked");
        setErrorHadithNumber(failedNumber);
        setErrorMessage(
          `Browser memblokir pemutaran otomatis untuk Hadits ${failedNumber}. Tekan Lanjutkan untuk memutar.`
        );
        return;
      }

      setErrorHadithNumber(failedNumber);

      if (
        autoAdvancingRef.current &&
        autoPlayRef.current &&
        consecutiveAutoErrorsRef.current < MAX_CONSECUTIVE_AUTO_ERRORS
      ) {
        consecutiveAutoErrorsRef.current += 1;
        const next = getNextPlayableHadithAudio(failedNumber, "arbain-nawawi");
        if (next) {
          setErrorMessage(
            `Audio Hadits ${failedNumber} gagal dimuat, melanjutkan ke Hadits ${next.hadithNumber}.`
          );
          if (next.skippedNumbers.length > 0) {
            setSkippedNotice(
              `Hadits ${next.skippedNumbers.join(", ")} belum memiliki audio, dilewati ke Hadits ${next.hadithNumber}.`
            );
          }
          startTrack(next.hadithNumber, next.audioUrl, true);
          return;
        }
      }

      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setPlaybackStatus("error");
      setErrorMessage(
        `Audio Hadits ${failedNumber} gagal dimuat. Periksa koneksi atau coba lagi.`
      );
    };
  }, [startTrack]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime || 0);
    };

    const handleLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      audio.playbackRate = speedRef.current;
    };

    const handlePlaying = () => {
      consecutiveAutoErrorsRef.current = 0;
    };

    const handleEnded = () => {
      const finishedNumber = activeNumberRef.current;

      if (repeatRef.current && finishedNumber !== null) {
        audio.currentTime = 0;
        audio.playbackRate = speedRef.current;
        void audio.play().catch((err: unknown) => {
          const errorName =
            err && typeof err === "object" && "name" in err
              ? String((err as { name?: unknown }).name ?? "")
              : "";
          setIsPlaying(false);
          setPlaybackStatus(
            errorName === "NotAllowedError" ? "autoplay_blocked" : "error"
          );
          setErrorHadithNumber(finishedNumber);
        });
        return;
      }

      if (autoPlayRef.current && finishedNumber !== null) {
        const next = getNextPlayableHadithAudio(
          finishedNumber,
          "arbain-nawawi"
        );

        if (!next) {
          setIsPlaying(false);
          setCurrentTime(0);
          setPlaybackStatus("completed");
          setSkippedNotice(null);
          return;
        }

        if (next.skippedNumbers.length > 0) {
          setSkippedNotice(
            `Audio Hadits ${next.skippedNumbers.join(", ")} belum tersedia, dilewati otomatis ke Hadits ${next.hadithNumber}.`
          );
        } else {
          setSkippedNotice(null);
        }

        setErrorHadithNumber(null);
        setErrorMessage(null);
        startTrack(next.hadithNumber, next.audioUrl, true);
        return;
      }

      setIsPlaying(false);
      setCurrentTime(0);
      setPlaybackStatus("idle");
    };

    const handleError = () => {
      const failedNumber = activeNumberRef.current;
      if (failedNumber === null) return;
      handleLoadFailureRef.current(failedNumber, attemptIdRef.current);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("durationchange", handleLoadedMetadata);
    audio.addEventListener("playing", handlePlaying);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("durationchange", handleLoadedMetadata);
      audio.removeEventListener("playing", handlePlaying);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, [startTrack]);

  const togglePlay = useCallback(
    (hadithNumber: number, audioUrl: string) => {
      const audio = audioRef.current;
      if (!audio || !audioUrl) return;

      if (activeNumberRef.current === hadithNumber) {
        if (!audio.paused) {
          audio.pause();
          setIsPlaying(false);
          setPlaybackStatus("paused");
        } else {
          setErrorHadithNumber(null);
          setErrorMessage(null);
          autoAdvancingRef.current = false;
          const attemptId = ++attemptIdRef.current;
          if (!audio.src) {
            audio.src = audioUrl;
          }
          audio.playbackRate = speedRef.current;
          setIsPlaying(true);
          setPlaybackStatus("playing");
          void audio.play().catch((err: unknown) => {
            const errorName =
              err && typeof err === "object" && "name" in err
                ? String((err as { name?: unknown }).name ?? "")
                : "";
            if (errorName === "AbortError") return;
            handleLoadFailureRef.current(hadithNumber, attemptId, errorName);
          });
        }
        return;
      }

      startTrack(hadithNumber, audioUrl, false);
    },
    [startTrack]
  );

  const stopAll = useCallback(() => {
    const audio = audioRef.current;
    attemptIdRef.current += 1;
    autoAdvancingRef.current = false;
    consecutiveAutoErrorsRef.current = 0;

    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }

    activeNumberRef.current = null;
    setActiveHadithNumber(null);
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setPlaybackStatus("idle");
    setErrorHadithNumber(null);
    setErrorMessage(null);
    setSkippedNotice(null);
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeat((prev) => !prev);
  }, []);

  const toggleAutoPlay = useCallback(() => {
    setAutoPlay((prev) => !prev);
  }, []);

  const setSpeed = useCallback((nextSpeed: PlaybackSpeed) => {
    setSpeedState(nextSpeed);
  }, []);

  const seek = useCallback((hadithNumber: number, nextTime: number) => {
    const audio = audioRef.current;
    if (!audio || activeNumberRef.current !== hadithNumber) return;
    if (!Number.isFinite(nextTime)) return;
    const clamped = Math.max(0, Math.min(audio.duration || 0, nextTime));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const value = useMemo(
    () => ({
      activeHadithNumber,
      isPlaying,
      currentTime,
      duration,
      repeat,
      autoPlay,
      speed,
      playbackStatus,
      errorHadithNumber,
      errorMessage,
      skippedNotice,
      togglePlay,
      stopAll,
      toggleRepeat,
      toggleAutoPlay,
      setSpeed,
      seek,
    }),
    [
      activeHadithNumber,
      isPlaying,
      currentTime,
      duration,
      repeat,
      autoPlay,
      speed,
      playbackStatus,
      errorHadithNumber,
      errorMessage,
      skippedNotice,
      togglePlay,
      stopAll,
      toggleRepeat,
      toggleAutoPlay,
      setSpeed,
      seek,
    ]
  );

  return (
    <HadithAudioContext.Provider value={value}>
      {children}
    </HadithAudioContext.Provider>
  );
}

export function useHadithAudio() {
  const context = useContext(HadithAudioContext);
  if (!context) {
    throw new Error(
      "HadithAudio harus digunakan di dalam HadithAudioProvider."
    );
  }
  return context;
}

/**
 * Bar status pemutaran audio berurutan yang tampil saat ada hadits aktif,
 * dijeda, diblokir browser, gagal dimuat, atau selesai diputar.
 */
export function HadithAudioBar() {
  const {
    activeHadithNumber,
    isPlaying,
    currentTime,
    duration,
    autoPlay,
    playbackStatus,
    errorMessage,
    skippedNotice,
    togglePlay,
    stopAll,
    toggleAutoPlay,
  } = useHadithAudio();

  if (activeHadithNumber === null && playbackStatus !== "completed") {
    return null;
  }

  const activeUrl =
    activeHadithNumber !== null
      ? getHadithAudioUrl(activeHadithNumber, "arbain-nawawi")
      : null;

  const progressPercent =
    duration > 0 ? Math.min(100, Math.round((currentTime / duration) * 100)) : 0;

  return (
    <div
      className="mb-5 rounded-2xl border border-primary/25 bg-surface p-3.5 sm:p-4 space-y-2.5"
      role="region"
      aria-label="Kontrol pemutar audio Hadits"
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          {playbackStatus === "completed" ? (
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>Rangkaian audio Hadits Arba&apos;in selesai diputar.</span>
            </span>
          ) : playbackStatus === "autoplay_blocked" ||
            playbackStatus === "error" ? (
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-error">
              <AlertCircle size={16} className="shrink-0" />
              <span>
                {activeHadithNumber !== null
                  ? `Hadits ${activeHadithNumber} dari ${ARBAIN_TOTAL_HADITS}`
                  : "Gangguan pemutaran audio"}
              </span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-text">
              {isPlaying && (
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" />
              )}
              <span>
                {isPlaying ? "Memutar" : "Dijeda"} Hadits {activeHadithNumber}{" "}
                dari {ARBAIN_TOTAL_HADITS}
              </span>
            </span>
          )}

          <button
            type="button"
            onClick={toggleAutoPlay}
            aria-pressed={autoPlay}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
              autoPlay
                ? "bg-primary/10 text-primary border-primary/25"
                : "bg-background text-muted border-border hover:text-text"
            }`}
          >
            <ListVideo size={12} />
            <span>{autoPlay ? "Auto Play Aktif" : "Auto Play Nonaktif"}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {activeHadithNumber !== null && activeUrl && (
            <button
              type="button"
              onClick={() => togglePlay(activeHadithNumber, activeUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary hover:bg-primary-light text-white transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
              <span>{isPlaying ? "Pause" : "Lanjutkan"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={stopAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-background hover:bg-border/50 text-text border border-border transition-colors cursor-pointer"
            aria-label="Hentikan seluruh pemutaran audio hadits"
          >
            <Square size={12} className="fill-current" />
            <span>Hentikan</span>
          </button>
        </div>
      </div>

      {activeHadithNumber !== null && playbackStatus !== "completed" && (
        <div className="flex items-center gap-2.5">
          <div className="flex-1 h-1.5 rounded-full bg-border overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-150"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="text-[11px] font-medium text-muted tabular-nums shrink-0">
            {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
          </span>
        </div>
      )}

      {skippedNotice && (
        <p className="text-xs text-muted" role="status">
          {skippedNotice}
        </p>
      )}

      {errorMessage && (
        <p className="text-xs text-error" role="status">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

interface HadithAudioProps {
  hadithNumber: number;
  audioUrl: string | null;
}

export default function HadithAudio({
  hadithNumber,
  audioUrl,
}: HadithAudioProps) {
  const {
    activeHadithNumber,
    isPlaying,
    currentTime,
    duration,
    repeat,
    autoPlay,
    speed,
    playbackStatus,
    errorHadithNumber,
    errorMessage,
    togglePlay,
    stopAll,
    toggleRepeat,
    toggleAutoPlay,
    setSpeed,
    seek,
  } = useHadithAudio();

  const stopBubble = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  if (!audioUrl) {
    return (
      <div
        className="mt-3 flex items-center"
        onClick={stopBubble}
        onKeyDown={stopBubble}
      >
        <span
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-muted opacity-75 select-none"
          aria-disabled="true"
        >
          <VolumeX size={14} className="shrink-0" />
          <span>Audio belum tersedia</span>
        </span>
      </div>
    );
  }

  const isThisActive = activeHadithNumber === hadithNumber;
  const isThisPlaying = isThisActive && isPlaying;
  const hasError = errorHadithNumber === hadithNumber;
  const progressPercent =
    isThisActive && duration > 0
      ? Math.min(100, Math.round((currentTime / duration) * 100))
      : 0;

  return (
    <div
      className="mt-3"
      onClick={stopBubble}
      onKeyDown={stopBubble}
    >
      {!isThisActive ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => togglePlay(hadithNumber, audioUrl)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-primary hover:border-primary/40 hover:bg-primary/[0.05] transition-colors cursor-pointer"
            aria-label={`Putar audio Hadits ${hadithNumber}`}
          >
            <Play size={14} className="shrink-0" />
            <span>Putar Audio</span>
          </button>

          {hasError && (
            <span className="text-xs text-error" role="status">
              {errorMessage || "Audio gagal dimuat. Coba lagi."}
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-primary/25 bg-primary/[0.03] p-2.5 sm:p-3 space-y-2">
          {/* Status hadits aktif */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-primary">
              {playbackStatus === "completed"
                ? `Hadits ${hadithNumber} selesai diputar`
                : `${isThisPlaying ? "Memutar" : "Dijeda"} Hadits ${hadithNumber} dari ${ARBAIN_TOTAL_HADITS}`}
            </span>
            {autoPlay && (
              <span className="inline-flex items-center gap-1 text-primary font-medium">
                <ListVideo size={12} />
                <span>Auto Play Aktif</span>
              </span>
            )}
          </div>

          {/* Baris utama: Play/Pause, Stop, Progress Bar, Waktu */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => togglePlay(hadithNumber, audioUrl)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-white hover:bg-primary-light transition-colors cursor-pointer"
              aria-label={
                isThisPlaying
                  ? `Jeda audio Hadits ${hadithNumber}`
                  : `Lanjutkan audio Hadits ${hadithNumber}`
              }
            >
              {isThisPlaying ? <Pause size={14} /> : <Play size={14} />}
              <span>{isThisPlaying ? "Pause" : "Lanjutkan"}</span>
            </button>

            <button
              type="button"
              onClick={stopAll}
              className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface px-2.5 text-xs font-medium text-muted hover:text-text transition-colors cursor-pointer"
              title="Hentikan pemutaran"
              aria-label={`Hentikan audio Hadits ${hadithNumber}`}
            >
              <Square size={12} className="fill-current" />
            </button>

            <div className="flex-1 min-w-0 flex items-center gap-2">
              <input
                type="range"
                min={0}
                max={duration > 0 ? duration : 100}
                step={0.1}
                value={duration > 0 ? currentTime : 0}
                disabled={duration <= 0}
                onChange={(e) => seek(hadithNumber, Number(e.target.value))}
                aria-label={`Progress audio Hadits ${hadithNumber}`}
                className="w-full h-1.5 accent-[var(--color-primary)] cursor-pointer"
                style={{
                  background: `linear-gradient(to right, var(--color-primary) ${progressPercent}%, var(--color-border) ${progressPercent}%)`,
                }}
              />
            </div>

            <span className="text-[11px] font-medium text-muted tabular-nums shrink-0">
              {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
            </span>
          </div>

          {/* Baris kontrol: Auto Play, Ulangi & Kecepatan */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={toggleAutoPlay}
                aria-pressed={autoPlay}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  autoPlay
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-surface text-muted hover:text-text"
                }`}
                aria-label={
                  autoPlay
                    ? "Nonaktifkan lanjut otomatis ke hadits berikutnya"
                    : "Aktifkan lanjut otomatis ke hadits berikutnya"
                }
              >
                <ListVideo size={13} />
                <span>Auto Play</span>
              </button>

              <button
                type="button"
                onClick={toggleRepeat}
                aria-pressed={repeat}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  repeat
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-surface text-muted hover:text-text"
                }`}
                aria-label={
                  repeat
                    ? "Nonaktifkan ulangi hadits"
                    : "Ulangi hadits otomatis untuk hafalan"
                }
              >
                <Repeat size={13} />
                <span>Ulangi</span>
              </button>
            </div>

            <div
              className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5"
              role="group"
              aria-label="Kecepatan putar audio"
            >
              {SPEED_OPTIONS.map((opt) => {
                const active = speed === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSpeed(opt)}
                    aria-pressed={active}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? "bg-primary text-white"
                        : "text-muted hover:text-text"
                    }`}
                  >
                    {opt}×
                  </button>
                );
              })}
            </div>
          </div>

          {hasError && (
            <p className="text-xs text-error" role="status">
              {errorMessage || "Audio gagal dimuat. Periksa koneksi atau coba lagi."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
