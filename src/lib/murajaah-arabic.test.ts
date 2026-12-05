import { describe, it, expect } from "vitest";
import {
  tokenizeAyahWords,
  normalizeArabicSpeechText,
  matchContinuousRecitation,
} from "./murajaah-arabic";

describe("tokenizeAyahWords (Uthmani & harakat/waqf safe)", () => {
  it("preserves harakat, tasydid, sukun, and dagger alif on each word", () => {
    const words = tokenizeAyahWords("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ");
    expect(words.map((w) => w.display)).toEqual([
      "بِسْمِ",
      "ٱللَّهِ",
      "ٱلرَّحْمَـٰنِ",
      "ٱلرَّحِيمِ",
    ]);
    expect(words[0].hasSukun).toBe(true);
    expect(words[1].hasTasydid).toBe(true);
    expect(words[2].hasMadOrDaggerAlif).toBe(true);
  });

  it("merges standalone Quranic waqf signs visually onto the previous word", () => {
    const words = tokenizeAyahWords("ذَٰلِكَ ٱلْكِتَـٰبُ لَا رَيْبَ ۛ فِيهِ ۛ");
    expect(words.map((w) => w.display)).toEqual([
      "ذَٰلِكَ",
      "ٱلْكِتَـٰبُ",
      "لَا",
      "رَيْبَ ۛ",
      "فِيهِ ۛ",
    ]);
    expect(words[3].hasWaqf).toBe(true);
    expect(words[4].hasWaqf).toBe(true);
  });
});

describe("normalizeArabicSpeechText", () => {
  it("normalizes Alif variants, Ta Marbuthah, Alif Maqsurah, and removes tashkeel", () => {
    expect(normalizeArabicSpeechText("إِنَّ أَعْطَيْنَاكَ الْكَوْثَرَ ة ى")).toBe(
      "ان اعطيناك الكوثر ه ي"
    );
  });
});

describe("matchContinuousRecitation (Tarteel-style continuous stream)", () => {
  it("reveals contiguous words continuously in one natural utterance without pauses", () => {
    const words = tokenizeAyahWords("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ");
    const res = matchContinuousRecitation(
      words,
      0,
      "بسم الله الرحمن الرحيم"
    );
    expect(res.outcome).toBe("completed");
    expect(res.matchedIndices).toEqual([0, 1, 2, 3]);
    expect(res.nextMatchedCount).toBe(4);
    expect(res.incorrectIndex).toBeNull();
  });

  it("reveals partial phrase progress smoothly as the user speaks", () => {
    const words = tokenizeAyahWords("ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ");

    const part1 = matchContinuousRecitation(words, 0, "الحمد لله");
    expect(part1.outcome).toBe("advanced");
    expect(part1.matchedIndices).toEqual([0, 1]);
    expect(part1.nextMatchedCount).toBe(2);

    const part2 = matchContinuousRecitation(
      words,
      part1.nextMatchedCount,
      "رب العالمين"
    );
    expect(part2.outcome).toBe("completed");
    expect(part2.matchedIndices).toEqual([2, 3]);
    expect(part2.nextMatchedCount).toBe(4);
  });

  it("stops on the mismatched segment and never skips ahead to later words", () => {
    const words = tokenizeAyahWords("ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ");

    // Pengguna membaca "الحمد لله العالمين" (melewatkan "رب")
    const skipped = matchContinuousRecitation(words, 0, "الحمد لله العالمين");
    expect(skipped.outcome).toBe("partial_then_incorrect");
    expect(skipped.matchedIndices).toEqual([0, 1]);
    expect(skipped.incorrectIndex).toBe(2);
    expect(skipped.nextMatchedCount).toBe(2);
    expect(skipped.expectedDisplay).toBe("رَبِّ");
  });

  it("allows user to repeat from an earlier verified phrase or repeat the missed word to continue", () => {
    const words = tokenizeAyahWords("بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ");

    // Sudah benar sampai indeks 2 ("بِسْمِ ٱللَّهِ"), lalu salah pada indeks 2
    const err = matchContinuousRecitation(words, 2, "العالمين");
    expect(err.outcome).toBe("incorrect");
    expect(err.incorrectIndex).toBe(2);
    expect(err.nextMatchedCount).toBe(2);

    // Pengguna mengulang frase dari awal ("بسم الله الرحمن الرحيم")
    const recovered = matchContinuousRecitation(
      words,
      2,
      "بسم الله الرحمن الرحيم"
    );
    expect(recovered.outcome).toBe("completed");
    expect(recovered.matchedIndices).toEqual([2, 3]);
    expect(recovered.nextMatchedCount).toBe(4);
  });

  it("handles Uthmani vs Imla'i word splits and dagger alifs accurately", () => {
    const yaaa = tokenizeAyahWords("يَـٰٓأَيُّهَا ٱلنَّاسُ");
    const splitRes = matchContinuousRecitation(yaaa, 0, "يا أيها الناس");
    expect(splitRes.outcome).toBe("completed");
    expect(splitRes.nextMatchedCount).toBe(2);

    const maliki = tokenizeAyahWords("مَـٰلِكِ يَوْمِ ٱلدِّينِ");
    const malikiRes = matchContinuousRecitation(maliki, 0, "مالك يوم الدين");
    expect(malikiRes.outcome).toBe("completed");

    // Tidak salah mencocokkan "قل" dengan "قال"
    const qul = tokenizeAyahWords("قُلْ هُوَ ٱللَّهُ أَحَدٌ");
    const wrongQala = matchContinuousRecitation(qul, 0, "قال هو الله احد");
    expect(wrongQala.outcome).toBe("incorrect");
    expect(wrongQala.incorrectIndex).toBe(0);
  });
});
