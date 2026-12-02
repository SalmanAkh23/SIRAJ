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
import { Pause, Play, Repeat, VolumeX } from "lucide-react";
import { formatAudioTime } from "@/lib/hadits-audio";

export type PlaybackSpeed = 0.75 | 1 | 1.25;
const SPEED_OPTIONS: PlaybackSpeed[] = [0.75, 1, 1.25];

interface HadithAudioContextValue {
  activeHadithNumber: number | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  repeat: boolean;
  speed: PlaybackSpeed;
  errorHadithNumber: number | null;
  togglePlay: (hadithNumber: number, audioUrl: string) => void;
  toggleRepeat: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  seek: (hadithNumber: number, nextTime: number) => void;
}

const HadithAudioContext = createContext<HadithAudioContextValue | null>(null);

export function HadithAudioProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeNumberRef = useRef<number | null>(null);
  const repeatRef = useRef(false);
  const speedRef = useRef<PlaybackSpeed>(1);

  const [activeHadithNumber, setActiveHadithNumber] = useState<number | null>(
    null
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [repeat, setRepeat] = useState(false);
  const [speed, setSpeedState] = useState<PlaybackSpeed>(1);
  const [errorHadithNumber, setErrorHadithNumber] = useState<number | null>(
    null
  );

  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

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

    const handleEnded = () => {
      if (repeatRef.current && activeNumberRef.current !== null) {
        audio.currentTime = 0;
        audio.playbackRate = speedRef.current;
        void audio.play().catch(() => {
          setIsPlaying(false);
          setErrorHadithNumber(activeNumberRef.current);
        });
        return;
      }
      setIsPlaying(false);
      setCurrentTime(0);
    };

    const handleError = () => {
      const failedNumber = activeNumberRef.current;
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      if (failedNumber !== null) {
        setErrorHadithNumber(failedNumber);
      }
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("durationchange", handleLoadedMetadata);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("error", handleError);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("durationchange", handleLoadedMetadata);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("error", handleError);
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, []);

  const togglePlay = useCallback((hadithNumber: number, audioUrl: string) => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return;

    setErrorHadithNumber(null);

    if (activeNumberRef.current === hadithNumber) {
      if (!audio.paused) {
        audio.pause();
        setIsPlaying(false);
      } else {
        audio.playbackRate = speedRef.current;
        setIsPlaying(true);
        void audio.play().catch(() => {
          setIsPlaying(false);
          setErrorHadithNumber(hadithNumber);
        });
      }
      return;
    }

    // Hentikan hadits sebelumnya sebelum memutar hadits yang baru dipilih
    audio.pause();
    audio.src = audioUrl;
    audio.currentTime = 0;
    audio.playbackRate = speedRef.current;
    activeNumberRef.current = hadithNumber;
    setActiveHadithNumber(hadithNumber);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(true);

    void audio.play().catch(() => {
      setIsPlaying(false);
      setErrorHadithNumber(hadithNumber);
    });
  }, []);

  const toggleRepeat = useCallback(() => {
    setRepeat((prev) => !prev);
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
      speed,
      errorHadithNumber,
      togglePlay,
      toggleRepeat,
      setSpeed,
      seek,
    }),
    [
      activeHadithNumber,
      isPlaying,
      currentTime,
      duration,
      repeat,
      speed,
      errorHadithNumber,
      togglePlay,
      toggleRepeat,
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

function useHadithAudio() {
  const context = useContext(HadithAudioContext);
  if (!context) {
    throw new Error(
      "HadithAudio harus digunakan di dalam HadithAudioProvider."
    );
  }
  return context;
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
    speed,
    errorHadithNumber,
    togglePlay,
    toggleRepeat,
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
              Audio gagal dimuat. Coba lagi.
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-primary/25 bg-primary/[0.03] p-2.5 sm:p-3 space-y-2">
          {/* Baris utama: Play/Pause, Progress Bar, Waktu */}
          <div className="flex items-center gap-2.5">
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

          {/* Baris kontrol hafalan: Ulangi & Kecepatan */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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
              Audio gagal dimuat. Periksa koneksi atau coba lagi.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
