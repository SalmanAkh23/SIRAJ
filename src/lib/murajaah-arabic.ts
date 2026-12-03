/**
 * Utilitas Tokenisasi Unicode Arab, Normalisasi Bacaan, dan Pencocok Berurutan
 * untuk fitur Murajaah Interaktif Per Huruf SIRAJ.
 *
 * Alur pemrosesan:
 * Raw Speech -> ArabicNormalizer -> Recognition Result -> Target Unit -> Comparison -> Correct / Incorrect
 */

import {
  normalizeArabicForComparison,
  stripTashkeel,
} from "./murajaah-engine";

export interface ArabicLetterUnit {
  /** Index berurutan unit huruf dalam satu ayat (0..N-1) */
  index: number;
  /** Index kata tempat huruf berada (untuk spasi antar kata di UI RTL) */
  wordIndex: number;
  /** Teks tampilan asli beserta harakat/tanwin/tasydid/sukun yang melekat */
  display: string;
  /** Huruf dasar Arab tanpa harakat */
  baseChar: string;
  /** Huruf dasar ternormalisasi untuk perbandingan suara */
  normalizedChar: string;
  /** Menandakan huruf memiliki madd/dagger alif (\u0670) seperti مَـٰ */
  hasDaggerAlif: boolean;
  /** Menandakan Alif Washal (\u0671) yang luluh saat disambung */
  isHamzatulWasl: boolean;
  /** Menandakan huruf Utsmani bertanda bulat kecil (\u06DF) yang tidak dilafadzkan */
  isOptionalSilent: boolean;
}

export interface ArabicWordGroup {
  wordIndex: number;
  units: ArabicLetterUnit[];
}

export type SequentialMatchOutcome =
  | "empty"
  | "advanced"
  | "completed"
  | "incorrect"
  | "partial_then_incorrect"
  | "already_completed";

export interface SequentialMatchResult {
  outcome: SequentialMatchOutcome;
  matchedIndices: number[];
  incorrectIndex: number | null;
  nextIndex: number;
  normalizedSpoken: string;
  expectedDisplay?: string;
  receivedChar?: string;
}

const COMBINING_MARKS_REGEX =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\uFE70-\uFE7F]/;

const NON_SPOKEN_QURAN_SIGNS_REGEX =
  /^[\u06D6-\u06ED\u06DD\u06DE\uFD3E\uFD3F\u0660-\u0669\u06F0-\u06F9\u060C\u061B\u061F\s]+$/;

const ARABIC_BASE_LETTER_REGEX = /[\u0621-\u064A\u066E-\u066F\u0671-\u06D3]/;

const TATWEEL = "\u0640";
const DAGGER_ALIF = "\u0670";
const ROUNDED_ZERO_SILENT = "\u06DF";

/**
 * Pemetaan pelafalan nama huruf tunggal oleh Speech Recognition bahasa Arab (ar-SA)
 * ketika pengguna membaca satu huruf secara terpisah.
 */
const SINGLE_LETTER_NAME_MAP: Record<string, string> = {
  الف: "ا",
  الالف: "ا",
  همزه: "ا",
  با: "ب",
  باء: "ب",
  تا: "ت",
  تاء: "ت",
  ثا: "ث",
  ثاء: "ث",
  جيم: "ج",
  حا: "ح",
  حاء: "ح",
  خا: "خ",
  خاء: "خ",
  دال: "د",
  ذال: "ذ",
  را: "ر",
  راء: "ر",
  زاي: "ز",
  زين: "ز",
  سين: "س",
  شين: "ش",
  صاد: "ص",
  ضاد: "ض",
  طا: "ط",
  طاء: "ط",
  ظا: "ظ",
  ظاء: "ظ",
  عين: "ع",
  غين: "غ",
  فا: "ف",
  فاء: "ف",
  قاف: "ق",
  كاف: "ك",
  لام: "ل",
  ميم: "م",
  نون: "ن",
  ها: "ه",
  هاء: "ه",
  واو: "و",
  يا: "ي",
  ياء: "ي",
};

/**
 * Segmentasi grapheme Unicode-aware yang menjaga huruf Arab dan combining marks menyatu.
 */
function segmentGraphemes(word: string): string[] {
  const normalized = word.normalize("NFC");

  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("ar", { granularity: "grapheme" });
    return Array.from(segmenter.segment(normalized), (s) => s.segment);
  }

  // Fallback manual untuk lingkungan tanpa Intl.Segmenter
  const clusters: string[] = [];
  for (const ch of normalized) {
    if (COMBINING_MARKS_REGEX.test(ch) && clusters.length > 0) {
      clusters[clusters.length - 1] += ch;
    } else {
      clusters.push(ch);
    }
  }
  return clusters;
}

/**
 * Menormalkan satu huruf dasar Arab untuk perbandingan bacaan.
 */
export function normalizeArabicChar(rawChar: string): string {
  const stripped = stripTashkeel(rawChar.normalize("NFC")).replace(
    new RegExp(TATWEEL, "g"),
    ""
  );
  return stripped
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ء/g, "")
    .trim();
}

/**
 * Memecah teks ayat Al-Qur'an menjadi daftar unit huruf Arab Unicode-safe.
 * Harakat, tanwin, tasydid, sukun, dan dagger alif tetap melekat pada huruf induknya.
 * Contoh: "بِسْمِ" -> ["بِ", "سْ", "مِ"].
 */
export function tokenizeArabicUnits(arabicText: string): ArabicLetterUnit[] {
  if (!arabicText || !arabicText.trim()) return [];

  const rawWords = arabicText.trim().split(/\s+/).filter(Boolean);
  const units: ArabicLetterUnit[] = [];
  let unitIndex = 0;

  rawWords.forEach((rawWord, wordIndex) => {
    const graphemes = segmentGraphemes(rawWord);

    // Gabungkan tatweel + dagger alif/harakat (misal "مَـٰ" dalam Utsmani) ke unit huruf sebelumnya
    const mergedClusters: string[] = [];
    for (const grapheme of graphemes) {
      if (NON_SPOKEN_QURAN_SIGNS_REGEX.test(grapheme)) {
        continue;
      }

      const strippedOfMarks = stripTashkeel(grapheme).replace(
        new RegExp(TATWEEL, "g"),
        ""
      );

      // Jika cluster hanya berisi tatweel atau combining mark yatim, tempelkan ke huruf sebelumnya
      if (!strippedOfMarks && mergedClusters.length > 0) {
        mergedClusters[mergedClusters.length - 1] += grapheme;
        continue;
      }

      if (ARABIC_BASE_LETTER_REGEX.test(strippedOfMarks)) {
        mergedClusters.push(grapheme);
      } else if (mergedClusters.length > 0 && COMBINING_MARKS_REGEX.test(grapheme)) {
        mergedClusters[mergedClusters.length - 1] += grapheme;
      }
    }

    for (const cluster of mergedClusters) {
      const baseChar = stripTashkeel(cluster).replace(
        new RegExp(TATWEEL, "g"),
        ""
      );
      const normalizedChar = normalizeArabicChar(baseChar);

      // Lewati bila tidak punya huruf dasar sama sekali
      if (!baseChar) continue;

      units.push({
        index: unitIndex++,
        wordIndex,
        display: cluster,
        baseChar,
        normalizedChar,
        hasDaggerAlif: cluster.includes(DAGGER_ALIF),
        isHamzatulWasl: baseChar === "\u0671",
        isOptionalSilent: cluster.includes(ROUNDED_ZERO_SILENT),
      });
    }
  });

  return units;
}

/**
 * Mengelompokkan token huruf berdasarkan kata aslinya agar tata letak RTL alami.
 */
export function groupUnitsByWord(units: ArabicLetterUnit[]): ArabicWordGroup[] {
  const groups: ArabicWordGroup[] = [];
  for (const unit of units) {
    const last = groups[groups.length - 1];
    if (!last || last.wordIndex !== unit.wordIndex) {
      groups.push({ wordIndex: unit.wordIndex, units: [unit] });
    } else {
      last.units.push(unit);
    }
  }
  return groups;
}

/**
 * ArabicNormalizer: menormalkan teks hasil speech recognition Arab
 * sebelum dicocokkan dengan target huruf.
 */
export function normalizeArabicSpeechText(rawSpeech: string): string {
  if (!rawSpeech) return "";
  const unicodeClean = rawSpeech
    .normalize("NFC")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي");
  return normalizeArabicForComparison(unicodeClean);
}

/**
 * Mengekstrak urutan huruf Arab ternormalisasi dari hasil speech recognition.
 * Mendukung pemetaan nama huruf tunggal (mis. "باء" -> "ب") saat kata tunggal cocok dengan target aktif.
 */
export function extractNormalizedSpokenLetters(
  rawSpeech: string,
  expectedNormalizedChar?: string
): string[] {
  const normalizedPhrase = normalizeArabicSpeechText(rawSpeech);
  if (!normalizedPhrase) return [];

  const words = normalizedPhrase.split(/\s+/).filter(Boolean);
  if (
    words.length === 1 &&
    expectedNormalizedChar &&
    SINGLE_LETTER_NAME_MAP[words[0]] === expectedNormalizedChar
  ) {
    return [expectedNormalizedChar];
  }

  const joined = words.join("");
  const letters: string[] = [];
  for (const ch of joined) {
    if (ARABIC_BASE_LETTER_REGEX.test(ch)) {
      const norm = normalizeArabicChar(ch);
      if (norm) letters.push(norm);
    }
  }
  return letters;
}

/**
 * PronunciationMatcher: mencocokkan hasil bacaan secara berurutan per huruf
 * dimulai HANYA dari `activeIndex`.
 *
 * - Tidak pernah melompati huruf aktif jika huruf aktif belum benar.
 * - Jika ada beberapa huruf sekaligus, divalidasi satu per satu secara berurutan
 *   dan langsung berhenti jika menemukan ketidaksesuaian.
 */
export function matchSequentialRecitationStep(
  units: ArabicLetterUnit[],
  activeIndex: number,
  rawSpeech: string
): SequentialMatchResult {
  if (activeIndex >= units.length) {
    return {
      outcome: "already_completed",
      matchedIndices: [],
      incorrectIndex: null,
      nextIndex: units.length,
      normalizedSpoken: "",
    };
  }

  // Lompati bila unit aktif hanya hamzah berdiri tanpa pembawa yang kosong setelah normalisasi
  let startCursor = activeIndex;
  const preMatched: number[] = [];
  while (
    startCursor < units.length &&
    units[startCursor].normalizedChar === ""
  ) {
    preMatched.push(startCursor);
    startCursor += 1;
  }

  if (startCursor >= units.length) {
    return {
      outcome: "completed",
      matchedIndices: preMatched,
      incorrectIndex: null,
      nextIndex: units.length,
      normalizedSpoken: "",
    };
  }

  const expectedChar = units[startCursor].normalizedChar;
  const spokenLetters = extractNormalizedSpokenLetters(rawSpeech, expectedChar);

  if (spokenLetters.length === 0) {
    return {
      outcome: "empty",
      matchedIndices: [],
      incorrectIndex: null,
      nextIndex: activeIndex,
      normalizedSpoken: "",
    };
  }

  const matchedIndices: number[] = [...preMatched];
  let cursor = startCursor;
  let spokenIdx = 0;
  let justBridgedDaggerAlif = false;

  while (spokenIdx < spokenLetters.length && cursor < units.length) {
    const unit = units[cursor];

    // Lewati unit hamzah berdiri kosong di tengah urutan
    if (unit.normalizedChar === "") {
      matchedIndices.push(cursor);
      cursor += 1;
      continue;
    }

    const spokenChar = spokenLetters[spokenIdx];

    if (spokenChar === unit.normalizedChar) {
      matchedIndices.push(cursor);
      cursor += 1;
      spokenIdx += 1;
      justBridgedDaggerAlif = false;
      continue;
    }

    // Jembatan ortografi Utsmani -> Imla'i untuk dagger alif (mis. مَـٰلِكِ -> مالك)
    const prevUnit = cursor > 0 ? units[cursor - 1] : undefined;
    if (
      prevUnit?.hasDaggerAlif &&
      spokenChar === "ا" &&
      !justBridgedDaggerAlif
    ) {
      spokenIdx += 1;
      justBridgedDaggerAlif = true;
      continue;
    }

    // Jembatan Alif Washal (\u0671) atau huruf bertanda bulat kecil (\u06DF) saat bacaan tersambung
    if (
      (unit.isHamzatulWasl || unit.isOptionalSilent) &&
      cursor + 1 < units.length &&
      spokenChar === units[cursor + 1].normalizedChar &&
      (cursor > 0 || unit.isOptionalSilent)
    ) {
      matchedIndices.push(cursor, cursor + 1);
      cursor += 2;
      spokenIdx += 1;
      justBridgedDaggerAlif = false;
      continue;
    }

    // Ketidaksesuaian ditemukan -> BERHENTI tepat di `cursor`, jangan lanjut!
    return {
      outcome:
        matchedIndices.length > preMatched.length
          ? "partial_then_incorrect"
          : "incorrect",
      matchedIndices,
      incorrectIndex: cursor,
      nextIndex: cursor,
      normalizedSpoken: spokenLetters.join(""),
      expectedDisplay: unit.display,
      receivedChar: spokenChar,
    };
  }

  // Jika sisa huruf terakhir adalah huruf Utsmani sunyi (\u06DF, misal ا۟ di akhir كفروا۟)
  while (cursor < units.length && units[cursor].isOptionalSilent) {
    matchedIndices.push(cursor);
    cursor += 1;
  }

  const completed = cursor >= units.length;
  return {
    outcome: completed ? "completed" : "advanced",
    matchedIndices,
    incorrectIndex: null,
    nextIndex: cursor,
    normalizedSpoken: spokenLetters.join(""),
  };
}
