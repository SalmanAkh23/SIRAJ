/**
 * Utilitas Tokenisasi Ayat Utsmani, Normalisasi Bacaan Arab, dan Pencocok
 * Bacaan Berkesinambungan (gaya Tarteel) untuk fitur Murajaah SIRAJ.
 *
 * Prinsip utama:
 * - Mempertahankan teks mushaf Utsmani asli (harakat, tasydid, sukun, mad, tanda waqaf)
 *   pada token yang ditampilkan kepada pengguna.
 * - Tanda waqaf/jeda berdiri sendiri digabung secara visual ke kata sebelumnya
 *   sehingga tidak pernah menjadi target terpisah yang memblokir bacaan.
 * - Mencocokkan aliran bacaan normal secara berurutan dari posisi ayat yang aktif,
 *   tanpa meminta pengguna mengeja per huruf atau membaca kata secara terpisah.
 */

import {
  computeWordSimilarity,
  normalizeArabicForComparison,
  stripTashkeel,
} from "./murajaah-engine";

export interface AyahWordToken {
  /** Index kata/segmen dalam ayat (0..N-1) */
  index: number;
  /** Teks Utsmani asli beserta harakat, tasydid, sukun, madd, dan tanda waqaf */
  display: string;
  /** Teks dasar Arab ternormalisasi untuk pencocokan suara */
  normalized: string;
  /** Apakah mengandung dagger alif (\u0670) atau mad (\u0653) */
  hasMadOrDaggerAlif: boolean;
  /** Apakah mengandung tasydid (\u0651) */
  hasTasydid: boolean;
  /** Apakah mengandung sukun (\u0652) */
  hasSukun: boolean;
  /** Apakah mengandung tanda waqaf Utsmani */
  hasWaqf: boolean;
}

export type ContinuousMatchOutcome =
  | "empty"
  | "reanchored_partial"
  | "advanced"
  | "completed"
  | "incorrect"
  | "partial_then_incorrect"
  | "already_completed";

export interface ContinuousMatchResult {
  outcome: ContinuousMatchOutcome;
  /** Index kata target yang baru terverifikasi pada langkah ini */
  matchedIndices: number[];
  /** Jumlah kata lanjutan berikutnya yang harus dicapai setelah langkah ini */
  nextMatchedCount: number;
  /** Index kata tempat terjadinya kesalahan (jika ada) */
  incorrectIndex: number | null;
  /** Jumlah kata hasil speech recognition yang telah dikonsumsi dari input */
  consumedSpokenWords: number;
  /** Kata target Utsmani pada posisi kesalahan */
  expectedDisplay?: string;
  /** Teks bacaan yang terdengar pada titik kesalahan */
  receivedText?: string;
  /** Teks Arab ternormalisasi dari input */
  normalizedSpoken: string;
}

const WAQF_ONLY_REGEX =
  /^[\u06D6-\u06ED\u06DD\u06DE\uFD3E\uFD3F\u0660-\u0669\u06F0-\u06F9\u060C\u061B\u061F]+$/;

const WAQF_TEST_REGEX = /[\u06D6-\u06ED]/;
const DAGGER_OR_MAD_REGEX = /[\u0670\u0653]/;
const TASYDID_CHAR = "\u0651";
const SUKUN_CHAR = "\u0652";

/**
 * ArabicNormalizer: menormalkan teks Arab (hasil speech recognition / target)
 * dengan menyamakan variasi Unicode, harakat, tanwin, tasydid, Alif/Hamzah,
 * Ta Marbuthah, dan Alif Maqsurah, tanpa menghapus struktur kata.
 */
export function normalizeArabicSpeechText(rawText: string): string {
  if (!rawText) return "";
  const unicodeClean = rawText
    .normalize("NFC")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\u0640/g, ""); // tatweel
  return normalizeArabicForComparison(unicodeClean);
}

/**
 * Memecah teks ayat Utsmani menjadi segmen kata alami dengan tetap menjaga
 * harakat, tasydid, sukun, mad, dan tanda waqaf utuh pada tampilan.
 */
export function tokenizeAyahWords(arabicText: string): AyahWordToken[] {
  if (!arabicText || !arabicText.trim()) return [];

  const rawParts = arabicText.trim().split(/\s+/).filter(Boolean);
  const tokens: AyahWordToken[] = [];

  for (const part of rawParts) {
    const normalized = normalizeArabicSpeechText(part);

    // Jika token hanya berupa tanda waqaf/jeda/nomor ayat, gabungkan ke kata sebelumnya
    if (WAQF_ONLY_REGEX.test(part) || !normalized) {
      if (tokens.length > 0) {
        tokens[tokens.length - 1] = {
          ...tokens[tokens.length - 1],
          display: `${tokens[tokens.length - 1].display} ${part}`,
          hasWaqf:
            tokens[tokens.length - 1].hasWaqf || WAQF_TEST_REGEX.test(part),
        };
      }
      continue;
    }

    tokens.push({
      index: tokens.length,
      display: part.normalize("NFC"),
      normalized,
      hasMadOrDaggerAlif:
        DAGGER_OR_MAD_REGEX.test(part) || stripTashkeel(part) !== part && part.includes("\u0670"),
      hasTasydid: part.includes(TASYDID_CHAR),
      hasSukun: part.includes(SUKUN_CHAR),
      hasWaqf: WAQF_TEST_REGEX.test(part),
    });
  }

  return tokens;
}

/**
 * Mengekstrak daftar kata Arab ternormalisasi dari hasil speech recognition.
 */
export function extractSpokenArabicWords(rawSpeech: string): string[] {
  const normalized = normalizeArabicSpeechText(rawSpeech);
  if (!normalized) return [];
  return normalized.split(/\s+/).filter(Boolean);
}

/**
 * Memeriksa apakah satu kata hasil speech recognition cocok dengan target kata Utsmani.
 */
function isSingleTokenMatch(
  target: AyahWordToken,
  spokenWord: string
): boolean {
  const t = target.normalized;
  const s = spokenWord;
  if (!t || !s) return false;
  if (t === s) return true;

  const maxLen = Math.max(t.length, s.length);

  // Kata sangat pendek (1-2 huruf seperti في / لا / من / قل / هو) harus sangat ketat
  if (maxLen <= 2) {
    return t === s;
  }

  // Toleransi ejaan Utsmani vs Imla'i untuk kata bermad/dagger alif atau kata panjang (>= 4 huruf)
  if (target.hasMadOrDaggerAlif || maxLen >= 4) {
    const tNoAlif = t.replace(/ا/g, "");
    const sNoAlif = s.replace(/ا/g, "");
    if (tNoAlif.length >= 2 && tNoAlif === sNoAlif) {
      return true;
    }
  }

  // Kata 3 huruf tanpa dagger alif/mad (misal قُلْ vs قَالَ) harus cocok persis setelah normalisasi
  if (maxLen === 3) {
    return t === s;
  }

  return computeWordSimilarity(t, s) >= 0.8;
}

/**
 * Pencocok berkesinambungan untuk alur bacaan ayat ala Tarteel:
 * - Memajukan posisi hanya untuk bagian yang cocok berurutan dari `matchedCount`.
 * - Mendukung pengguna yang mengulang dari awal potongan sebelumnya setelah jeda/koreksi.
 * - Mendukung perbedaan spasi Utsmani vs modern (misal "يَـٰٓأَيُّهَا" <-> "يا أيها").
 * - Langsung berhenti dan menandai kesalahan ketika bagian aktif tidak sesuai.
 */
export function matchContinuousRecitation(
  words: AyahWordToken[],
  matchedCount: number,
  rawSpeech: string
): ContinuousMatchResult {
  const spokenWords = extractSpokenArabicWords(rawSpeech);
  const normalizedSpoken = spokenWords.join(" ");

  if (matchedCount >= words.length) {
    return {
      outcome: "already_completed",
      matchedIndices: [],
      nextMatchedCount: words.length,
      incorrectIndex: null,
      consumedSpokenWords: spokenWords.length,
      normalizedSpoken,
    };
  }

  if (spokenWords.length === 0) {
    return {
      outcome: "empty",
      matchedIndices: [],
      nextMatchedCount: matchedCount,
      incorrectIndex: null,
      consumedSpokenWords: 0,
      normalizedSpoken: "",
    };
  }

  let spokenIdx = 0;

  // Jika pengguna sudah membaca sebagian ayat (`matchedCount > 0`) lalu mengulang frase
  // dari bagian yang sudah hijau sebelum melanjutkan ke kata `matchedCount`:
  if (
    matchedCount > 0 &&
    !isSingleTokenMatch(words[matchedCount], spokenWords[0])
  ) {
    let bestAnchorEnd = -1;
    let bestAnchorConsumed = 0;

    for (let start = 0; start < matchedCount; start += 1) {
      if (!isSingleTokenMatch(words[start], spokenWords[0])) continue;
      let tIdx = start;
      let sIdx = 0;
      while (
        tIdx < matchedCount &&
        sIdx < spokenWords.length &&
        isSingleTokenMatch(words[tIdx], spokenWords[sIdx])
      ) {
        tIdx += 1;
        sIdx += 1;
      }

      if (tIdx > bestAnchorEnd) {
        bestAnchorEnd = tIdx;
        bestAnchorConsumed = sIdx;
      }
      if (tIdx === matchedCount) break;
    }

    // Jika pengulangan frase mencapai titik cursor aktif (`matchedCount`), lanjutkan evaluasi sisanya
    if (bestAnchorEnd === matchedCount && bestAnchorConsumed > 0) {
      spokenIdx = bestAnchorConsumed;
      if (spokenIdx >= spokenWords.length) {
        return {
          outcome: "reanchored_partial",
          matchedIndices: [],
          nextMatchedCount: matchedCount,
          incorrectIndex: null,
          consumedSpokenWords: spokenIdx,
          normalizedSpoken,
        };
      }
    } else if (
      bestAnchorEnd > 0 &&
      bestAnchorConsumed === spokenWords.length
    ) {
      // Pengguna masih di tengah mengulang kata-kata yang sudah benar sebelumnya
      return {
        outcome: "reanchored_partial",
        matchedIndices: [],
        nextMatchedCount: matchedCount,
        incorrectIndex: null,
        consumedSpokenWords: spokenIdx + bestAnchorConsumed,
        normalizedSpoken,
      };
    }
  }

  let cursor = matchedCount;
  const matchedIndices: number[] = [];

  while (spokenIdx < spokenWords.length && cursor < words.length) {
    const target = words[cursor];
    const spoken = spokenWords[spokenIdx];

    // 1. Pencocokan normal 1 kata Utsmani <-> 1 kata suara
    if (isSingleTokenMatch(target, spoken)) {
      matchedIndices.push(cursor);
      cursor += 1;
      spokenIdx += 1;
      continue;
    }

    // 2. Pencocokan 1 kata Utsmani <-> 2 kata suara (misal "يَـٰٓأَيُّهَا" <-> "يا أيها")
    if (spokenIdx + 1 < spokenWords.length) {
      const mergedSpoken = `${spoken}${spokenWords[spokenIdx + 1]}`;
      const pseudoMergedMatch =
        target.normalized === mergedSpoken ||
        computeWordSimilarity(target.normalized, mergedSpoken) >= 0.85 ||
        (target.hasMadOrDaggerAlif &&
          target.normalized.replace(/ا/g, "") === mergedSpoken.replace(/ا/g, ""));
      if (pseudoMergedMatch) {
        matchedIndices.push(cursor);
        cursor += 1;
        spokenIdx += 2;
        continue;
      }
    }

    // 3. Pencocokan 2 kata Utsmani <-> 1 kata suara (misal "أَن لَّا" <-> "ألا")
    if (cursor + 1 < words.length) {
      const mergedTarget = `${target.normalized}${words[cursor + 1].normalized}`;
      if (
        mergedTarget === spoken ||
        computeWordSimilarity(mergedTarget, spoken) >= 0.88
      ) {
        matchedIndices.push(cursor, cursor + 1);
        cursor += 2;
        spokenIdx += 1;
        continue;
      }
    }

    // Ketidaksesuaian ditemukan -> berhenti di `cursor` dan laporkan salah
    return {
      outcome:
        matchedIndices.length > 0 ? "partial_then_incorrect" : "incorrect",
      matchedIndices,
      nextMatchedCount: cursor,
      incorrectIndex: cursor,
      consumedSpokenWords: spokenIdx + 1,
      expectedDisplay: target.display,
      receivedText: spoken,
      normalizedSpoken,
    };
  }

  const completed = cursor >= words.length;
  return {
    outcome: completed ? "completed" : "advanced",
    matchedIndices,
    nextMatchedCount: cursor,
    incorrectIndex: null,
    consumedSpokenWords: spokenIdx,
    normalizedSpoken,
  };
}
