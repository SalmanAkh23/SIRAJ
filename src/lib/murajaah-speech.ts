/**
 * Arsitektur Pluggable Pengenalan Suara Bahasa Arab (Real-time Speech Engine)
 * untuk Murajaah SIRAJ.
 *
 * Struktur ini memisahkan antarmuka `ArabicSpeechEngineProvider` dari UI Murajaah
 * sehingga engine ASR khusus Al-Qur'an (misalnya Whisper Al-Qur'an streaming / WebSocket)
 * dapat didaftarkan lewat `registerCustomSpeechProvider()` tanpa mengubah komponen UI.
 *
 * Engine bawaan yang benar-benar tersedia saat ini:
 * 1. `WebSpeechArabicProvider`: Web Speech API browser (`ar-SA`, continuous + interim).
 * 2. `WhisperServerBatchProvider`: Perekaman `MediaRecorder` -> `/api/murajaah/transcribe`
 *    (aktif jika server mengonfigurasi `GROQ_API_KEY` atau `OPENAI_API_KEY`).
 *    Jika server mengembalikan `fallback: true`, provider melaporkan `unsupported` secara jujur.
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

export type SpeechProviderKind =
  | "web-speech"
  | "whisper-api"
  | "custom"
  | "none";

export interface SpeechTranscriptEvent {
  /** Index slot hasil speech recognition agar interim update tidak memproses ulang kata yang sama */
  slotIndex: number;
  /** Teks transkripsi utama pada slot ini */
  transcript: string;
  /** Daftar alternatif transkripsi jika tersedia dari engine */
  alternatives: string[];
  /** Apakah hasil slot ini sudah final */
  isFinal: boolean;
  provider: SpeechProviderKind;
  engineLabel: string;
}

export interface SpeechCapabilities {
  webSpeechSupported: boolean;
  mediaRecorderSupported: boolean;
  isAndroidCapacitor: boolean;
  activeEngineName: string;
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
  getEngineLabel: () => string;
}

/**
 * Kontrak adapter untuk engine pengenalan bacaan Arab yang pluggable.
 */
export interface ArabicSpeechEngineProvider {
  id: SpeechProviderKind;
  name: string;
  supportsRealtimeStreaming: boolean;
  isAvailable: () => boolean;
  createSession: (
    callbacks: SpeechRecognizerControllerCallbacks
  ) => ArabicSpeechRecognizer;
}

// Deklarasi tipe minimal Web Speech API untuk TypeScript strict mode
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

let customProvider: ArabicSpeechEngineProvider | null = null;

/**
 * Mendaftarkan engine pengenalan bacaan Al-Qur'an kustom (mis. server WebSocket Whisper/Conformer).
 */
export function registerCustomSpeechProvider(
  provider: ArabicSpeechEngineProvider | null
): void {
  customProvider = provider;
}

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
      activeEngineName: "Belum diperiksa (SSR)",
    };
  }

  const webSpeechSupported = Boolean(getWebSpeechConstructor());
  const mediaRecorderSupported =
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";

  let activeEngineName = "Tidak tersedia di browser ini";
  if (customProvider?.isAvailable()) {
    activeEngineName = customProvider.name;
  } else if (webSpeechSupported) {
    activeEngineName = "Web Speech API (ar-SA)";
  } else if (mediaRecorderSupported) {
    activeEngineName = "Whisper API (/api/murajaah/transcribe)";
  }

  return {
    webSpeechSupported,
    mediaRecorderSupported,
    isAndroidCapacitor: isCapacitorAndroid(),
    activeEngineName,
  };
}

/**
 * Factory controller Speech Recognition yang memilih engine terbaik yang tersedia
 * pada Web Desktop, Mobile Browser, maupun Android Capacitor.
 */
export function createArabicSpeechRecognizer(
  callbacks: SpeechRecognizerControllerCallbacks
): ArabicSpeechRecognizer {
  if (customProvider && customProvider.isAvailable()) {
    return customProvider.createSession(callbacks);
  }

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

  const engineLabel = caps.webSpeechSupported
    ? "Web Speech API (ar-SA)"
    : caps.mediaRecorderSupported
    ? "Whisper API (/api/murajaah/transcribe)"
    : "Tidak tersedia";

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
    }, 6500);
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
      active = false;
      callbacks.onStatusChange(
        "unsupported",
        "Pengenalan suara Arab langsung (Web Speech API) tidak tersedia di browser ini."
      );
      return;
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia) {
      try {
        const probeStream = await navigator.mediaDevices.getUserMedia({
          audio: true,
        });
        probeStream.getTracks().forEach((track) => track.stop());
      } catch (err) {
        const domErr = err as { name?: string };
        active = false;
        if (
          domErr?.name === "NotAllowedError" ||
          domErr?.name === "PermissionDeniedError"
        ) {
          callbacks.onStatusChange(
            "permission_denied",
            caps.isAndroidCapacitor
              ? "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk SIRAJ di Pengaturan Android."
              : "Izin mikrofon ditolak oleh browser. Izinkan mikrofon untuk membaca ayat."
          );
          return;
        }
        if (
          domErr?.name === "NotFoundError" ||
          domErr?.name === "DevicesNotFoundError" ||
          domErr?.name === "NotReadableError"
        ) {
          callbacks.onStatusChange(
            "mic_unavailable",
            "Mikrofon tidak ditemukan atau sedang digunakan aplikasi lain."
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
        callbacks.onStatusChange(
          "listening",
          "Mendengarkan bacaan secara real-time (Web Speech API ar-SA)..."
        );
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
            engineLabel,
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
                ? "Izin mikrofon atau layanan pengenalan suara ditolak di Android."
                : "Izin mikrofon ditolak oleh browser."
            );
            break;
          case "audio-capture":
            active = false;
            clearTimers();
            callbacks.onStatusChange(
              "mic_unavailable",
              "Perangkat mikrofon tidak terdeteksi."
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
              "Koneksi layanan pengenalan suara terputus. Periksa internet lalu coba lagi."
            );
            break;
          case "aborted":
            break;
          default:
            active = false;
            clearTimers();
            callbacks.onStatusChange(
              "error",
              `Gangguan pengenalan suara (${event.error}).`
            );
            break;
        }
      };

      rec.onend = () => {
        if (!active || disposed) return;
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
          "Gagal mengaktifkan mikrofon pengenalan suara."
        );
      }
    };

    launchInstance();
  };

  const startWhisperFallback = async (): Promise<void> => {
    if (!caps.mediaRecorderSupported) {
      active = false;
      callbacks.onStatusChange(
        "unsupported",
        caps.isAndroidCapacitor
          ? "Web Speech API tidak tersedia pada WebView ini dan perekam audio tidak didukung. Buka melalui Chrome/Android Speech atau konfigurasi Whisper API."
          : "Browser ini belum mendukung Web Speech API (ar-SA). Gunakan Chrome atau Edge untuk pengenalan suara real-time."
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
          "Izin mikrofon ditolak. Aktifkan izin mikrofon untuk memulai."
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
        "Merekam suara ke layanan transkripsi Whisper server..."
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
          if (!res.ok) throw new Error("Transcribe API error");
          const data = (await res.json()) as {
            fallback?: boolean;
            text?: string;
          };

          if (data.fallback) {
            stop();
            callbacks.onStatusChange(
              "unsupported",
              "Browser ini tidak mendukung Web Speech API Arab dan API key Whisper server (GROQ_API_KEY / OPENAI_API_KEY) belum dikonfigurasi. Gunakan browser Chrome/Edge atau aktifkan kunci server."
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
              engineLabel,
            });
          }
        } catch {
          stop();
          callbacks.onStatusChange(
            "unsupported",
            "Layanan transkripsi suara tidak dapat dijangkau dari perangkat ini."
          );
        }
      };

      recorder.start(2500);
    } catch {
      stop();
      callbacks.onStatusChange(
        "unsupported",
        "Perekam audio tidak dapat dijalankan pada browser ini."
      );
    }
  };

  const start = async () => {
    if (disposed || active) return;
    active = true;
    callbacks.onStatusChange("starting", "Menyiapkan mikrofon...");

    if (caps.webSpeechSupported) {
      await startWebSpeech();
    } else {
      await startWhisperFallback();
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
    getEngineLabel: () => engineLabel,
  };
}
