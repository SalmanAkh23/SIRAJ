"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type Language = "id" | "en";

const translations = {
  id: {
    common: {
      search: "Cari",
      save: "Simpan",
      cancel: "Batal",
      back: "Kembali",
      close: "Tutup",
      loading: "Memuat...",
      menu: "Menu",
      openProfile: "Buka profil saya",
      settings: "Pengaturan",
      account: "Akun",
      mainMenu: "Menu utama",
      logout: "Keluar",
      myProfile: "Profil Saya",
      accountSettings: "Pengaturan Akun",
    },
    navigation: {
      home: "Beranda",
      dashboard: "Dashboard",
      prayerSchedule: "Jadwal Salat",
      quran: "Al-Qur'an",
      murajaah: "Murajaah Hafalan",
      book: "Book",
      saved: "Disimpan",
      profile: "Profil",
      settings: "Pengaturan",
      learning: "Belajar",
      dua: "Doa & Dzikir",
      hadith: "Hadits",
      quiz: "Quiz",
    },
    book: {
      title: "Book",
      description: "Kumpulan ilmu dan materi SIRAJ",
      learning: "Belajar",
      learningDescription: "Pelajari berbagai materi keislaman",
      dua: "Doa & Dzikir",
      duaDescription: "Kumpulan doa dan dzikir",
      hadith: "Hadits",
      hadithDescription: "Pelajari dan baca hadits pilihan",
      quiz: "Quiz",
      quizDescription: "Uji pemahaman dari materi yang telah dipelajari",
    },
    settings: {
      language: "Bahasa",
      theme: "Tema",
      selectLanguage: "Pilih bahasa",
      languageDescription: "Gunakan SIRAJ dalam bahasa pilihan Anda.",
    },
    pwa: {
      offline: "Anda sedang offline. Beberapa fitur memerlukan koneksi internet.",
      install: "Install SIRAJ",
      installDescription: "Tambahkan SIRAJ ke layar utama untuk membukanya seperti aplikasi.",
      installError: "Prompt install tidak dapat dibuka. Silakan ikuti langkah manual berikut.",
      android: "Buka menu ⋮ lalu pilih Install app atau Add to Home screen.",
      apple: "Ketuk tombol Bagikan lalu pilih Add to Home Screen.",
      desktop: "Pilih ikon install di bilah alamat atau gunakan menu browser.",
      closeGuide: "Tutup panduan install",
    },
    quran: {
      title: "Al-Qur'an",
      subtitle: "Mushaf Utsmani, terjemahan, dan murottal.",
      surahTab: "Surah",
      juzTab: "Juz",
      searchPlaceholderSurah: "Cari nama surah, arti, atau nomor...",
      searchPlaceholderJuz: "Cari juz (1-30), nama, atau surah...",
      searchButton: "Cari surah atau juz",
      closeSearch: "Tutup pencarian",
      clearSearch: "Hapus pencarian",
      readingSettings: "Pengaturan Bacaan",
      lastRead: "Terakhir Dibaca",
      continueReading: "Lanjut Membaca",
      openSurah: "Buka Surah",
      allFilter: "Semua",
      versesCount: "Ayat",
      surahLabel: "Surah",
      juzLabel: "Juz",
      surahCount: "Surah",
      surahsFound: "surah",
      juzFound: "juz",
      loadErrorTitle: "Data Al-Qur'an gagal dimuat",
      retry: "Coba lagi",
      surahNotFound: "Surah tidak ditemukan",
      surahNotFoundDesc: "Tidak ada surah yang cocok dengan kata kunci atau filter tersebut.",
      juzNotFound: "Juz tidak ditemukan",
      juzNotFoundDesc: "Tidak ada juz yang cocok dengan kata kunci tersebut.",
      resetSearch: "Reset pencarian",
      backToList: "Daftar Al-Qur'an",
      backToJuzList: "Daftar Juz",
      prevSurah: "Surah Sebelumnya",
      nextSurah: "Surah Berikutnya",
      prevJuz: "Juz Sebelumnya",
      nextJuz: "Juz Berikutnya",
      playAudio: "Putar Murottal",
      pauseAudio: "Jeda Murottal",
      stopAudio: "Hentikan Murottal",
      loadingQari: "Memuat Qari...",
      translation: "Terjemahan",
      showTranslation: "Tampilkan terjemahan",
      arabicSize: "Ukuran Teks Arab",
      translationSize: "Ukuran Terjemahan",
      sizeSmall: "Kecil",
      sizeMedium: "Sedang",
      sizeLarge: "Besar",
      reciter: "Qari Murottal",
      focusMode: "Mode Fokus",
      focusModeDesc: "Sembunyikan elemen sekunder saat membaca",
      themeMode: "Tema Bacaan",
      lightMode: "Terang",
      darkMode: "Gelap",
      markLastRead: "Tandai Terakhir Dibaca",
      markedLastRead: "Terakhir Dibaca",
      bookmarkVerse: "Simpan Ayat",
      removeBookmarkVerse: "Hapus Bookmark",
      shareVerse: "Bagikan Ayat",
      moreActions: "Aksi ayat lainnya",
      playing: "Memutar",
      paused: "Dijeda",
      prevVerse: "Ayat sebelumnya",
      nextVerse: "Ayat berikutnya",
      jumpToSurah: "Lompat ke Surah",
      jumpToLastRead: "Ke ayat terakhir dibaca",
      fullSurah: "Surah Penuh",
      revelationMakkah: "Turun di Makkah",
      revelationMadinah: "Turun di Madinah",
    },
  },
  en: {
    common: {
      search: "Search",
      save: "Save",
      cancel: "Cancel",
      back: "Back",
      close: "Close",
      loading: "Loading...",
      menu: "Menu",
      openProfile: "Open my profile",
      settings: "Settings",
      account: "Account",
      mainMenu: "Main menu",
      logout: "Logout",
      myProfile: "My Profile",
      accountSettings: "Account Settings",
    },
    navigation: {
      home: "Home",
      dashboard: "Dashboard",
      prayerSchedule: "Prayer Schedule",
      quran: "Al-Qur'an",
      murajaah: "Hifz Review",
      book: "Book",
      saved: "Saved",
      profile: "Profile",
      settings: "Settings",
      learning: "Learning",
      dua: "Dua & Dhikr",
      hadith: "Hadith",
      quiz: "Quiz",
    },
    book: {
      title: "Book",
      description: "Islamic knowledge and learning",
      learning: "Learning",
      learningDescription: "Explore Islamic learning materials",
      dua: "Dua & Dhikr",
      duaDescription: "A collection of daily duas and dhikr",
      hadith: "Hadith",
      hadithDescription: "Read and explore selected hadiths",
      quiz: "Quiz",
      quizDescription: "Test your understanding",
    },
    settings: {
      language: "Language",
      theme: "Theme",
      selectLanguage: "Select language",
      languageDescription: "Use SIRAJ in your preferred language.",
    },
    pwa: {
      offline: "You are offline. Some features require an internet connection.",
      install: "Install SIRAJ",
      installDescription: "Add SIRAJ to your home screen to open it like an app.",
      installError: "The install prompt could not be opened. Follow these manual steps.",
      android: "Open the ⋮ menu, then select Install app or Add to Home screen.",
      apple: "Tap the Share button, then select Add to Home Screen.",
      desktop: "Select the install icon in the address bar or use the browser menu.",
      closeGuide: "Close install guide",
    },
    quran: {
      title: "Al-Qur'an",
      subtitle: "Uthmani script, translation, and audio recitation.",
      surahTab: "Surah",
      juzTab: "Juz",
      searchPlaceholderSurah: "Search surah name, meaning, or number...",
      searchPlaceholderJuz: "Search juz (1-30), name, or surah...",
      searchButton: "Search surah or juz",
      closeSearch: "Close search",
      clearSearch: "Clear search",
      readingSettings: "Reading Settings",
      lastRead: "Last Read",
      continueReading: "Continue Reading",
      openSurah: "Open Surah",
      allFilter: "All",
      versesCount: "Verses",
      surahLabel: "Surah",
      juzLabel: "Juz",
      surahCount: "Surahs",
      surahsFound: "surahs",
      juzFound: "juz",
      loadErrorTitle: "Failed to load Al-Qur'an data",
      retry: "Try again",
      surahNotFound: "Surah not found",
      surahNotFoundDesc: "No surah matches your search query or filter.",
      juzNotFound: "Juz not found",
      juzNotFoundDesc: "No juz matches your search query.",
      resetSearch: "Reset search",
      backToList: "Al-Qur'an List",
      backToJuzList: "Juz List",
      prevSurah: "Previous Surah",
      nextSurah: "Next Surah",
      prevJuz: "Previous Juz",
      nextJuz: "Next Juz",
      playAudio: "Play Recitation",
      pauseAudio: "Pause Recitation",
      stopAudio: "Stop Recitation",
      loadingQari: "Loading Reciter...",
      translation: "Translation",
      showTranslation: "Show translation",
      arabicSize: "Arabic Text Size",
      translationSize: "Translation Size",
      sizeSmall: "Small",
      sizeMedium: "Medium",
      sizeLarge: "Large",
      reciter: "Reciter (Qari)",
      focusMode: "Focus Mode",
      focusModeDesc: "Hide secondary controls while reading",
      themeMode: "Reading Theme",
      lightMode: "Light",
      darkMode: "Dark",
      markLastRead: "Mark as Last Read",
      markedLastRead: "Last Read",
      bookmarkVerse: "Bookmark Verse",
      removeBookmarkVerse: "Remove Bookmark",
      shareVerse: "Share Verse",
      moreActions: "More verse actions",
      playing: "Playing",
      paused: "Paused",
      prevVerse: "Previous verse",
      nextVerse: "Next verse",
      jumpToSurah: "Jump to Surah",
      jumpToLastRead: "Jump to last read verse",
      fullSurah: "Full Surah",
      revelationMakkah: "Revealed in Makkah",
      revelationMadinah: "Revealed in Madinah",
    },
  },
} as const;

type TranslationKey = string;

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey) => string;
}

const LANGUAGE_STORAGE_KEY = "siraj-language";
const LanguageContext = createContext<LanguageContextValue | null>(null);

function getTranslation(language: Language, key: string): string {
  const source: unknown = translations[language];
  let value: unknown = source;
  for (const segment of key.split(".")) {
    if (!value || typeof value !== "object" || !(segment in value)) return key;
    value = (value as Record<string, unknown>)[segment];
  }
  return typeof value === "string" ? value : key;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window === "undefined") return "id";
    return window.localStorage.getItem(LANGUAGE_STORAGE_KEY) === "en" ? "en" : "id";
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((nextLanguage: Language) => {
    setLanguageState(nextLanguage);
    document.documentElement.lang = nextLanguage;
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch (error) {
      console.error("Preferensi bahasa tidak dapat disimpan.", error);
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey) => getTranslation(language, key),
    [language]
  );

  const value = useMemo(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage harus digunakan di dalam LanguageProvider.");
  }
  return context;
}
