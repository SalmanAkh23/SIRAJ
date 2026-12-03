/**
 * Abstraksi Pengenalan Suara Bahasa Arab (Speech Recognition) untuk Murajaah SIRAJ.
 *
 * Arsitektur modular agar engine dapat diganti di masa depan:
 * 1. Utamanya menggunakan Web Speech API browser (`ar-SA`, streaming interim + final).
 * 2. Jika Web Speech API tidak tersedia, mengecek kesiapan perekaman MediaRecorder
 *    + endpoint `/api/murajaah/transcribe` (jika server Whisper dikonfigurasi).
 * 3. Menggunakan `isCapacitorAndroid()` dari `@/lib/platform` (bukan user-agent sniffing)
 *    untuk menyesuaikan pesan dan penanganan izin pada Android Capacitor.
 */

import { isCapacitorAndroid } from "./platform";
import { apiUrl } from "./api-url";

export type SpeechEngineStatus =
  | "idle"
  | "starting"
  | "listening"
  | "processing"
  | "unsupported"
  | "permission_denied"
  | "mic_unavailable"
  | "error";

export type SpeechProviderKind = "web-speech" | "whisper-api" | "none";

export interface SpeechTranscriptEvent {
  /** Index slot hasil speech recognition (mencegah pemrosesan ulang interim yang sama) */
  slotIndex: number;
  /** Teks transkripsi utama untuk slot ini */
  transcript: string;
  /** Alternatif transkripsi lain jika disediakan engine */
  alternatives: string[];
  /** Apakah hasil slot ini sudah final */
  isFinal: boolean;
  provider: SpeechProviderKind;
}

export interface SpeechCapabilities {
  webSpeechSupported: boolean;
  mediaRecorderSupported: boolean;
  isAndroidCapacitor: boolean;
}

// Deklarasi tipe minimal Web Speech API agar aman di TypeScript strict mode
interface BrowserSpeechAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: BrowserSpeechAlternative;
}

interface BrowserSpeechResultList {
  readonly length: number;
  [index: number]: BrowserSpeechResult;
}

interface BrowserSpeechEvent extends Event {
  readonly resultIndex: number;
  readonly results: BrowserSpeechResultList;
}

interface BrowserSpeechErrorEvent extends Event {
  readonly error: string;
  readonly message?: string;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: BrowserSpeechRecognition, ev: BrowserSpeechEvent) => void) | null;
  onerror: ((this: BrowserSpeechRecognition, ev: BrowserSpeechErrorEvent) => void) | null;
  onend: ((this: BrowserSpeechRecognition, ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type BrowserSpeechConstructor = new () => BrowserSpeechRecognition;

function getWebSpeechConstructor(): BrowserSpeechConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechConstructor;
    webkitSpeechRecognition?: BrowserSpeechConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function detectSpeechCapabilities(): SpeechCapabilities {
  if (typeof window === "undefined") {
    return {
      webSpeechSupported: false,
      mediaRecorderSupported: false,
      isAndroidCapacitor: false,
    };
  }

  return {
    webSpeechSupported: Boolean(getWebSpeechConstructor()),
    mediaRecorderSupported:
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined",
    isAndroidCapacitor: isCapacitorAndroid(),
  };
}

export interface SpeechRecognizerControllerCallbacks {
  onStatusChange: (status: SpeechEngineStatus, message?: string) => void;
  onTranscript: (event: SpeechTranscriptEvent) => void;
  onSilence?: () => void;
}

export interface ArabicSpeechRecognizer {
  start: () => Promise<void>;
  stop: () => void;
  dispose: () => void;
  getProvider: () => SpeechProviderKind;
}

/**
 * Factory controller Speech Recognition yang aman untuk Web, Mobile Browser, dan Android Capacitor.
 */
export function createArabicSpeechRecognizer(
  callbacks: SpeechRecognizerControllerCallbacks
): ArabicSpeechRecognizer {
  const caps = detectSpeechCapabilities();
  const SpeechCtor = getWebSpeechConstructor();

  let recognition: BrowserSpeechRecognition | null = null;
  let mediaStream: MediaStream | null = null;
  let mediaRecorder: MediaRecorder | null = null;
  let active = false;
  let disposed = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let chunkSlotCounter = 0;

  const clearTimers = () => {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
  };

  const resetSilenceWatchdog = () => {
    if (silenceTimer) clearTimeout(silenceTimer);
    if (!active) return;
    silenceTimer = setTimeout(() => {
      if (active && !disposed) {
        callbacks.onSilence?.();
      }
    }, 6000);
  };

  const stopMediaResources = () => {
    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      try {
        mediaRecorder.stop();
      } catch {
        // ignore stop errors
      }
    }
    mediaRecorder = null;

    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => t.stop());
      mediaStream = null;
    }
  };

  const stop = () => {
    active = false;
    clearTimers();
    if (recognition) {
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.stop();
      } catch {
        // ignore stop errors
      }
      recognition = null;
    }
    stopMediaResources();
    if (!disposed) {
      callbacks.onStatusChange("idle");
    }
  };

  const dispose = () => {
    disposed = true;
    stop();
  };

  const startWebSpeech = async (): Promise<void> => {
    if (!SpeechCtor) {
      callbacks.onStatusChange(
        "unsupported",
        "Pengenalan suara Arab langsung (Web Speech API) tidak tersedia di browser ini."
      );
      return;
    }

    // Uji ketersediaan & izin mikrofon terlebih dahulu agar error permission jelas
    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const probeStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        probeStream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        const domErr = err as { name?: string };
        if (
          domErr?.name === "NotAllowedError" ||
          domErr?.name === "PermissionDeniedError"
        ) {
          active = false;
          callbacks.onStatusChange(
            "permission_denied",
            caps.isAndroidCapacitor
              ? "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk aplikasi SIRAJ di Pengaturan Android."
              : "Izin mikrofon ditolak. Izinkan akses mikrofon pada browser untuk memulai Murajaah suara."
          );
          return;
        }
        if (
          domErr?.name === "NotFoundError" ||
          domErr?.name === "DevicesNotFoundError" ||
          domErr?.name === "NotReadableError"
        ) {
          active = false;
          callbacks.onStatusChange(
            "mic_unavailable",
            "Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain."
          );
          return;
        }
      }
    }

    if (disposed || !active) return;

    const launchInstance = () => {
      if (!active || disposed || !SpeechCtor) return;

      const rec = new SpeechCtor();
      rec.lang = "ar-SA";
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onstart = () => {
        if (!active || disposed) return;
        callbacks.onStatusChange("listening", "Mendengarkan bacaan Arab (ar-SA)...");
        resetSilenceWatchdog();
      };

      rec.onresult = (event) => {
        if (!active || disposed) return;
        resetSilenceWatchdog();

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (!result || result.length === 0) continue;
          const primary = result[0]?.transcript ?? "";
          const alternatives: string[] = [];
          for (let a = 0; a < result.length; a += 1) {
            const alt = result[a]?.transcript?.trim();
            if (alt) alternatives.push(alt);
          }

          callbacks.onTranscript({
            slotIndex: i,
            transcript: primary,
            alternatives,
            isFinal: result.isFinal,
            provider: "web-speech",
          });
        }
      };

      rec.onerror = (event) => {
        if (!active || disposed) return;

        switch (event.error) {
          case "not-allowed":
          case "service-not-allowed":
            active = false;
            clearTimers();
            callbacks.onStatusChange(
              "permission_denied",
              caps.isAndroidCapacitor
                ? "Izin mikrofon atau layanan suara ditolak pada Android."
                : "Izin mikrofon ditolak oleh browser."
            );
            break;
          case "audio-capture":
            active = false;
            clearTimers();
            callbacks.onStatusChange(
              "mic_unavailable",
              "Perangkat mikrofon tidak terdeteksi atau tidak dapat diakses."
            );
            break;
          case "no-speech":
            callbacks.onSilence?.();
            break;
          case "network":
            active = false;
            clearTimers();
            callbacks.onStatusChange(
              "error",
              "Koneksi ke layanan pengenalan suara terputus. Periksa internet lalu coba lagi."
            );
            break;
          case "aborted":
            break;
          default:
            callbacks.onStatusChange(
              "error",
              `Gangguan pengenalan suara (${event.error}). Silakan coba ulang.`
            );
            active = false;
            clearTimers();
            break;
        }
      };

      rec.onend = () => {
        if (!active || disposed) return;
        // Web Speech API sering berhenti otomatis setelah jeda; mulai ulang selama user belum menekan berhenti
        restartTimer = setTimeout(() => {
          if (active && !disposed) {
            launchInstance();
          }
        }, 250);
      };

      recognition = rec;
      try {
        rec.start();
      } catch {
        active = false;
        callbacks.onStatusChange(
          "error",
          "Gagal memulai mikrofon pengenalan suara. Silakan coba kembali."
        );
      }
    };

    launchInstance();
  };

  /**
   * Fallback berbasis MediaRecorder + `/api/murajaah/transcribe` ketika Web Speech API tidak tersedia.
   * Jika server mengembalikan `fallback: true` (API key Whisper belum dikonfigurasi),
   * menghentikan perekaman dengan jujur dan melaporkan status `unsupported`.
   */
  const startRecorderFallback = async (): Promise<void> => {
    if (!caps.mediaRecorderSupported) {
      active = false;
      callbacks.onStatusChange(
        "unsupported",
        caps.isAndroidCapacitor
          ? "Web Speech API belum tersedia di WebView ini. Gunakan input teks Arab manual di bawah untuk berlatih per huruf."
          : "Browser ini belum mendukung Web Speech API bahasa Arab. Gunakan Chrome/Edge atau mode tes teks Arab di bawah."
      );
      return;
    }

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const domErr = err as { name?: string };
      active = false;
      if (domErr?.name === "NotAllowedError") {
        callbacks.onStatusChange(
          "permission_denied",
          "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk melanjutkan."
        );
      } else {
        callbacks.onStatusChange(
          "mic_unavailable",
          "Mikrofon tidak tersedia pada perangkat ini."
        );
      }
      return;
    }

    if (disposed || !active) {
      stopMediaResources();
      return;
    }

    try {
      const recorder = new MediaRecorder(mediaStream);
      mediaRecorder = recorder;
      callbacks.onStatusChange(
        "listening",
        "Merekam bacaan untuk dikirim ke transkripsi server..."
      );
      resetSilenceWatchdog();

      recorder.ondataavailable = async (ev) => {
        if (!ev.data || ev.data.size === 0 || !active || disposed) return;
        try {
          const form = new FormData();
          form.append("audio", ev.data, "recitation.webm");
          const res = await fetch(apiUrl("/api/murajaah/transcribe"), {
            method: "POST",
            body: form,
          });
          if (!res.ok) throw new Error("Transcribe request failed");
          const data = (await res.json()) as {
            fallback?: boolean;
            text?: string;
            message?: string;
          };

          if (data.fallback) {
            stop();
            callbacks.onStatusChange(
              "unsupported",
              "Browser ini belum mendukung Web Speech API Arab dan kunci transkripsi server belum aktif. Gunakan input latihan Arab manual atau buka lewat Chrome."
            );
            return;
          }

          if (data.text && data.text.trim()) {
            resetSilenceWatchdog();
            callbacks.onTranscript({
              slotIndex: chunkSlotCounter++,
              transcript: data.text.trim(),
              alternatives: [data.text.trim()],
              isFinal: true,
              provider: "whisper-api",
            });
          }
        } catch {
          stop();
          callbacks.onStatusChange(
            "unsupported",
            "Pengenalan suara langsung tidak tersedia di perangkat ini. Gunakan input latihan Arab manual atau buka lewat browser Chrome."
          );
        }
      };

      recorder.start(2800);
    } catch {
      stop();
      callbacks.onStatusChange(
        "unsupported",
        "Perekam audio tidak dapat dijalankan di browser ini."
      );
    }
  };

  const start = async () => {
    if (disposed) return;
    if (active) return;

    active = true;
    callbacks.onStatusChange("starting", "Menyiapkan mikrofon...");

    if (caps.webSpeechSupported) {
      await startWebSpeech();
    } else {
      await startRecorderFallback();
    }
  };

  return {
    start,
    stop,
    dispose,
    getProvider: () =>
      caps.webSpeechSupported
        ? "web-speech"
        : caps.mediaRecorderSupported
        ? "whisper-api"
        : "none",
  };
}
