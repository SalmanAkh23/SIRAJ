import { describe, it, expect } from "vitest";
import {
  tokenizeArabicUnits,
  groupUnitsByWord,
  normalizeArabicSpeechText,
  extractNormalizedSpokenLetters,
  matchSequentialRecitationStep,
} from "./murajaah-arabic";

describe("ArabicTokenizer (Unicode-safe)", () => {
  it("keeps harakat attached to each base letter without splitting combining marks", () => {
    const units = tokenizeArabicUnits("بِسْمِ");
    expect(units.map((u) => u.display)).toEqual(["بِ", "سْ", "مِ"]);
    expect(units.map((u) => u.normalizedChar)).toEqual(["ب", "س", "م"]);
  });

  it("handles Uthmani dagger alif and tatweel cleanly without orphan tokens", () => {
    const units = tokenizeArabicUnits("مَـٰلِكِ");
    expect(units.map((u) => u.display)).toEqual(["مَـٰ", "لِ", "كِ"]);
    expect(units[0].hasDaggerAlif).toBe(true);
    expect(units.map((u) => u.normalizedChar)).toEqual(["م", "ل", "ك"]);
  });

  it("groups tokenized units into RTL word groups and ignores Quranic pause signs", () => {
    const units = tokenizeArabicUnits("بِسْمِ ٱللَّهِ ۖ");
    const groups = groupUnitsByWord(units);
    expect(groups).toHaveLength(2);
    expect(groups[0].units.map((u) => u.display)).toEqual(["بِ", "سْ", "مِ"]);
    expect(groups[1].units.map((u) => u.display)).toEqual(["ٱ", "ل", "لَّ", "هِ"]);
  });
});

describe("ArabicNormalizer", () => {
  it("normalizes Alif variants, Ta Marbuthah, Alif Maqsurah, and tashkeel", () => {
    expect(normalizeArabicSpeechText("إِنَّ أَعْطَيْنَاكَ الْكَوْثَرَ ة ى")).toBe(
      "ان اعطيناك الكوثر ه ي"
    );
  });

  it("maps standalone single-letter names only when matching target char", () => {
    expect(extractNormalizedSpokenLetters("باء", "ب")).toEqual(["ب"]);
    expect(extractNormalizedSpokenLetters("سين", "س")).toEqual(["س"]);
    // Tidak memetakan bila targetnya berbeda
    expect(extractNormalizedSpokenLetters("سين", "ب")).toEqual(["س", "ي", "ن"]);
  });
});

describe("PronunciationMatcher (sequential per-letter progression)", () => {
  it("advances one letter at a time when user recites letter by letter", () => {
    const units = tokenizeArabicUnits("بِسْمِ");

    const step1 = matchSequentialRecitationStep(units, 0, "ب");
    expect(step1.outcome).toBe("advanced");
    expect(step1.matchedIndices).toEqual([0]);
    expect(step1.nextIndex).toBe(1);
    expect(step1.incorrectIndex).toBeNull();

    const step2 = matchSequentialRecitationStep(units, step1.nextIndex, "س");
    expect(step2.outcome).toBe("advanced");
    expect(step2.matchedIndices).toEqual([1]);
    expect(step2.nextIndex).toBe(2);

    const step3 = matchSequentialRecitationStep(units, step2.nextIndex, "م");
    expect(step3.outcome).toBe("completed");
    expect(step3.matchedIndices).toEqual([2]);
    expect(step3.nextIndex).toBe(3);
  });

  it("stops on the incorrect letter and refuses to advance when user skips ahead", () => {
    const units = tokenizeArabicUnits("بِسْمِ");

    // Pengguna membaca "سم" padahal target aktif indeks 0 adalah "بِ"
    const skipped = matchSequentialRecitationStep(units, 0, "سم");
    expect(skipped.outcome).toBe("incorrect");
    expect(skipped.matchedIndices).toEqual([]);
    expect(skipped.incorrectIndex).toBe(0);
    expect(skipped.nextIndex).toBe(0);

    // Jika huruf ke-1 benar dan huruf ke-2 salah ("بد"), berhenti di indeks 1 ("سْ")
    const partialError = matchSequentialRecitationStep(units, 0, "بد");
    expect(partialError.outcome).toBe("partial_then_incorrect");
    expect(partialError.matchedIndices).toEqual([0]);
    expect(partialError.incorrectIndex).toBe(1);
    expect(partialError.nextIndex).toBe(1);
  });

  it("handles Uthmani vs standard ASR orthography across Al-Fatihah Basmalah & Maliki", () => {
    const basmalah = tokenizeArabicUnits("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ");
    const res = matchSequentialRecitationStep(
      basmalah,
      0,
      "بسم الله الرحمن الرحيم"
    );
    expect(res.outcome).toBe("completed");
    expect(res.nextIndex).toBe(basmalah.length);

    const maliki = tokenizeArabicUnits("مَـٰلِكِ يَوْمِ ٱلدِّينِ");
    const malikiRes = matchSequentialRecitationStep(
      maliki,
      0,
      "مالك يوم الدين"
    );
    expect(malikiRes.outcome).toBe("completed");
    expect(malikiRes.nextIndex).toBe(maliki.length);
  });

  it("handles empty speech gracefully without changing index or flagging error", () => {
    const units = tokenizeArabicUnits("بِسْمِ");
    const empty = matchSequentialRecitationStep(units, 1, "   ");
    expect(empty.outcome).toBe("empty");
    expect(empty.nextIndex).toBe(1);
    expect(empty.incorrectIndex).toBeNull();
  });

  it("handles Uthmani Siraat dagger alif and retries accurately after stopping on an error", () => {
    const siraat = tokenizeArabicUnits("ٱلصِّرَٰطَ");
    // Salah pada huruf ص (index 2): tetap berhenti di index 2
    const wrong = matchSequentialRecitationStep(siraat, 0, "السراط");
    expect(wrong.outcome).toBe("partial_then_incorrect");
    expect(wrong.matchedIndices).toEqual([0, 1]);
    expect(wrong.incorrectIndex).toBe(2);
    expect(wrong.nextIndex).toBe(2);

    // Ulangi dari index 2 dengan pelafalan benar ("صراط")
    const retry = matchSequentialRecitationStep(siraat, wrong.nextIndex, "صراط");
    expect(retry.outcome).toBe("completed");
    expect(retry.nextIndex).toBe(siraat.length);
  });
});
