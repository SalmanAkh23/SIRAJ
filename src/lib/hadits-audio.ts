/**
 * Helper terpusat untuk resolusi file audio Hadits Arba'in An-Nawawi.
 *
 * Lokasi aset: `public/audio/hadits/`
 * Pola nama file: `hadits_01.mp3` .. `hadits_42.mp3`
 * Catatan: Hadits nomor 4 dan 10 belum memiliki file audio.
 */

export const ARBAIN_TOTAL_HADITS = 42;

/** Nomor hadits Arba'in yang file audionya belum tersedia. */
export const UNAVAILABLE_HADITH_AUDIO_NUMBERS: ReadonlySet<number> = new Set([
  4, 10,
]);

export function isArbainBookSlug(bookSlug?: string | null): boolean {
  if (!bookSlug) return true;
  const normalized = bookSlug.trim().toLowerCase();
  return normalized === "arbain-nawawi" || normalized === "arbain";
}

/**
 * Mengembalikan URL audio relatif berdasarkan nomor hadits (1–42),
 * atau `null` bila kitab bukan Arba'in atau audio hadits tersebut belum tersedia.
 */
export function getHadithAudioUrl(
  hadithNumber?: number | null,
  bookSlug: string = "arbain-nawawi"
): string | null {
  if (!isArbainBookSlug(bookSlug)) return null;
  if (
    typeof hadithNumber !== "number" ||
    !Number.isInteger(hadithNumber) ||
    hadithNumber < 1 ||
    hadithNumber > ARBAIN_TOTAL_HADITS
  ) {
    return null;
  }
  if (UNAVAILABLE_HADITH_AUDIO_NUMBERS.has(hadithNumber)) {
    return null;
  }
  const padded = String(hadithNumber).padStart(2, "0");
  return `/audio/hadits/hadits_${padded}.mp3`;
}

/**
 * Mengembalikan jumlah audio hadits Arba'in yang tersedia (40 dari 42).
 */
export function getAvailableHadithAudioCount(
  bookSlug: string = "arbain-nawawi"
): number {
  if (!isArbainBookSlug(bookSlug)) return 0;
  return ARBAIN_TOTAL_HADITS - UNAVAILABLE_HADITH_AUDIO_NUMBERS.size;
}

/**
 * Mengembalikan daftar nomor hadits yang belum memiliki file audio (4 dan 10).
 */
export function getUnavailableHadithAudioNumbers(
  bookSlug: string = "arbain-nawawi"
): number[] {
  if (!isArbainBookSlug(bookSlug)) return [];
  return Array.from(UNAVAILABLE_HADITH_AUDIO_NUMBERS).sort((a, b) => a - b);
}

export interface NextPlayableHadithAudio {
  hadithNumber: number;
  audioUrl: string;
  skippedNumbers: number[];
}

/**
 * Mencari audio hadits berikutnya setelah `afterHadithNumber` yang tersedia,
 * melewati dengan aman hadits tanpa audio (seperti nomor 4 dan 10),
 * atau mengembalikan `null` jika sudah mencapai hadits terakhir.
 */
export function getNextPlayableHadithAudio(
  afterHadithNumber: number,
  bookSlug: string = "arbain-nawawi"
): NextPlayableHadithAudio | null {
  if (!isArbainBookSlug(bookSlug)) return null;

  const startFrom = Math.max(1, Math.floor(afterHadithNumber) + 1);
  const skippedNumbers: number[] = [];

  for (let num = startFrom; num <= ARBAIN_TOTAL_HADITS; num += 1) {
    const url = getHadithAudioUrl(num, bookSlug);
    if (url) {
      return {
        hadithNumber: num,
        audioUrl: url,
        skippedNumbers,
      };
    }
    skippedNumbers.push(num);
  }

  return null;
}

/** Format detik ke MM:SS (aman untuk nilai NaN / negatif / Infinity). */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
