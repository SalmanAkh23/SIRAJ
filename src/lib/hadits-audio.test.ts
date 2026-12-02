import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  ARBAIN_TOTAL_HADITS,
  formatAudioTime,
  getHadithAudioUrl,
  UNAVAILABLE_HADITH_AUDIO_NUMBERS,
} from "./hadits-audio";

describe("hadits audio helper", () => {
  it("resolves padded audio paths for available Arba'in hadiths", () => {
    expect(getHadithAudioUrl(1)).toBe("/audio/hadits/hadits_01.mp3");
    expect(getHadithAudioUrl(9)).toBe("/audio/hadits/hadits_09.mp3");
    expect(getHadithAudioUrl(11)).toBe("/audio/hadits/hadits_11.mp3");
    expect(getHadithAudioUrl(42)).toBe("/audio/hadits/hadits_42.mp3");
  });

  it("returns null for hadith 4 and 10 which do not have audio files yet", () => {
    expect(getHadithAudioUrl(4)).toBeNull();
    expect(getHadithAudioUrl(10)).toBeNull();
  });

  it("returns null for invalid numbers or non-Arba'in books", () => {
    expect(getHadithAudioUrl(0)).toBeNull();
    expect(getHadithAudioUrl(43)).toBeNull();
    expect(getHadithAudioUrl(-5)).toBeNull();
    expect(getHadithAudioUrl(1, "bukhari")).toBeNull();
    expect(getHadithAudioUrl(1, "muslim")).toBeNull();
  });

  it("matches actual mp3 files present in public/audio/hadits", () => {
    const publicDir = join(process.cwd(), "public");
    for (let num = 1; num <= ARBAIN_TOTAL_HADITS; num += 1) {
      const url = getHadithAudioUrl(num);
      if (UNAVAILABLE_HADITH_AUDIO_NUMBERS.has(num)) {
        expect(url).toBeNull();
      } else {
        expect(url).not.toBeNull();
        const filePath = join(publicDir, url!.replace(/^\//, ""));
        expect(existsSync(filePath)).toBe(true);
      }
    }
  });

  it("formats audio durations safely", () => {
    expect(formatAudioTime(0)).toBe("00:00");
    expect(formatAudioTime(12)).toBe("00:12");
    expect(formatAudioTime(65.9)).toBe("01:05");
    expect(formatAudioTime(Number.NaN)).toBe("00:00");
    expect(formatAudioTime(-3)).toBe("00:00");
  });
});
