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

/** Format detik ke MM:SS (aman untuk nilai NaN / negatif / Infinity). */
export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const totalSeconds = Math.floor(seconds);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
