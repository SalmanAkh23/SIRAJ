"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Logo from "@/components/logo";
import ThemeToggle from "@/components/theme-toggle";
import { useAuth } from "@/lib/auth-context";
import { useLanguage } from "@/lib/language-context";
import { readLastRead, type QuranLastRead } from "@/lib/quran-api";
import {
  calculateNextPrayer,
  calculatePrayerTimes,
  getHijriDate,
  type PrayerKey,
} from "@/lib/salat";
import { DEFAULT_CITY, findCityById } from "@/lib/salat-cities";
import {
  BookMarked,
  BookOpen,
  Bookmark,
  ChevronRight,
  Clock,
  GraduationCap,
  HandHelping,
  History,
  Layers,
  Trophy,
  User,
} from "lucide-react";

const STORAGE_CITY_KEY = "siraj_prayer_city";

const PRAYER_SHORT_LABELS: { key: PrayerKey; label: string }[] = [
  { key: "subuh", label: "Subuh" },
  { key: "zuhur", label: "Dzuhur" },
  { key: "asar", label: "Ashar" },
  { key: "magrib", label: "Maghrib" },
  { key: "isya", label: "Isya" },
];

interface MobileHomeProps {
  showHeader?: boolean;
}

export default function MobileHome({ showHeader = false }: MobileHomeProps) {
  const { isAuthenticated } = useAuth();
  const { language, t } = useLanguage();
  const isEn = language === "en";

  const [lastRead, setLastRead] = useState<QuranLastRead | null>(null);
  const [cityId, setCityId] = useState<string>(DEFAULT_CITY.id);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- muat riwayat bacaan & kota salat tersimpan saat mount
    setLastRead(readLastRead());
    try {
      const savedCity = localStorage.getItem(STORAGE_CITY_KEY);
      if (savedCity) setCityId(savedCity);
    } catch {
      // Abaikan jika storage tidak tersedia
    }
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const city = useMemo(() => findCityById(cityId), [cityId]);

  const prayerSummary = useMemo(() => {
    const timings = calculatePrayerTimes(now, city.lat, city.lng, city.gmtOffset);
    const { nextPrayer } = calculateNextPrayer(timings, now);
    const hijri = getHijriDate(now);
    return { timings, nextKey: nextPrayer.key, hijri };
  }, [now, city]);

  const lastReadHref = lastRead
    ? lastRead.mode === "juz"
      ? `/quran/juz/${lastRead.juzNumber}#ayat-${lastRead.surahNumber}-${lastRead.verseNumber}`
      : `/quran/${lastRead.surahNumber}#ayat-${lastRead.verseNumber}`
    : "/quran";

  const quickItems = [
    {
      href: "/quran",
      label: t("navigation.quran"),
      sub: isEn ? "114 Surahs" : "114 Surah",
      icon: BookOpen,
    },
    {
      href: "/quran?mode=juz",
      label: "Juz",
      sub: "30 Juz",
      icon: Layers,
    },
    {
      href: "/bookmark",
      label: isEn ? "Bookmark" : "Bookmark",
      sub: isEn ? "Saved verses" : "Ayat tersimpan",
      icon: Bookmark,
    },
    {
      href: lastReadHref,
      label: t("quran.lastRead"),
      sub: lastRead
        ? `${lastRead.surahName}: ${lastRead.verseNumber}`
        : isEn
          ? "Start now"
          : "Belum ada",
      icon: History,
    },
  ];

  const bookItems = [
    {
      href: "/belajar",
      label: t("book.learning"),
      desc: isEn ? "Aqidah, Fiqh, Akhlak & Sirah" : "Aqidah, Fiqih, Akhlak & Sirah",
      icon: GraduationCap,
    },
    {
      href: "/doa",
      label: t("book.dua"),
      desc: isEn ? "Daily duas & remembrance" : "Doa harian & dzikir pilihan",
      icon: HandHelping,
    },
    {
      href: "/hadits",
      label: t("book.hadith"),
      desc: isEn ? "Selected authentic hadiths" : "Kumpulan hadits pilihan",
      icon: BookMarked,
    },
    {
      href: "/quiz",
      label: t("book.quiz"),
      desc: isEn ? "Test your understanding" : "Latihan & evaluasi pemahaman",
      icon: Trophy,
    },
  ];

  return (
    <div className="bg-background min-h-full">
      {/* Header Compact Mobile (hanya saat dirender di luar AuthLayout, mis. "/") */}
      {showHeader && (
        <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-border">
          <div className="flex items-center justify-between px-4 h-[52px]">
            <Link
              href="/"
              className="flex items-center gap-2 text-primary font-bold text-base tracking-tight"
            >
              <Logo size={25} />
              <span>SIRAJ</span>
            </Link>

            <div className="flex items-center gap-1">
              <ThemeToggle compact />
              <Link
                href={isAuthenticated ? "/profile" : "/login"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:text-text hover:bg-primary/[0.06] transition-colors"
                aria-label={isAuthenticated ? t("common.openProfile") : "Masuk"}
                title={isAuthenticated ? t("common.openProfile") : "Masuk"}
              >
                <User size={19} strokeWidth={1.9} />
              </Link>
            </div>
          </div>
        </header>
      )}

      <div className="px-4 pt-4 pb-6 space-y-5 max-w-2xl mx-auto">
        {/* Salam & Tanggal Hijriah ringkas */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted truncate">
            {prayerSummary.hijri.formatted}
          </p>
          <span className="text-[11px] text-muted shrink-0">
            {city.name}
          </span>
        </div>

        {/* Bagian Utama: Terakhir Dibaca / CTA Mulai Baca Al-Qur'an */}
        {lastRead ? (
          <section
            aria-label={t("quran.lastRead")}
            className="rounded-2xl border border-primary/20 bg-surface p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                  <BookOpen size={13} />
                  {t("quran.lastRead")}
                </span>
                <h1 className="text-lg font-bold text-text truncate mt-1">
                  QS. {lastRead.surahName}
                </h1>
                <p className="text-xs text-muted mt-0.5">
                  {t("quran.versesCount")} {lastRead.verseNumber} &bull;{" "}
                  {t("quran.juzLabel")} {lastRead.juzNumber} ({lastRead.percentageInJuz}%)
                </p>
              </div>

              <Link
                href={lastReadHref}
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-light transition-colors"
              >
                <span>{isEn ? "Continue" : "Lanjutkan"}</span>
                <ChevronRight size={15} />
              </Link>
            </div>

            <div className="mt-3 flex items-center gap-2.5">
              <div
                className="progress-bar h-1.5 flex-1"
                role="progressbar"
                aria-valuenow={lastRead.percentageInJuz}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progres Juz ${lastRead.juzNumber}`}
              >
                <div
                  className="progress-bar-fill"
                  style={{ width: `${lastRead.percentageInJuz}%` }}
                />
              </div>
              <span className="text-[11px] font-semibold text-primary tabular-nums">
                {lastRead.percentageInJuz}%
              </span>
            </div>
          </section>
        ) : (
          <section
            aria-label="Mulai Membaca Al-Qur'an"
            className="rounded-2xl border border-primary/20 bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Al-Qur&apos;an
                </p>
                <h1 className="text-base font-bold text-text mt-0.5">
                  {isEn ? "Start reading Al-Qur'an" : "Mulai Membaca Al-Qur'an"}
                </h1>
                <p className="text-xs text-muted mt-1 leading-relaxed">
                  {isEn
                    ? "114 Surahs & 30 Juz with translation and audio."
                    : "114 Surah & 30 Juz dengan terjemahan dan murottal."}
                </p>
              </div>

              <Link
                href="/quran"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-light transition-colors"
              >
                <span>{isEn ? "Read" : "Baca"}</span>
                <ChevronRight size={15} />
              </Link>
            </div>
          </section>
        )}

        {/* Quick Access Sederhana (2x2 compact rows) */}
        <section aria-label={isEn ? "Quick Access" : "Akses Cepat"}>
          <div className="grid grid-cols-2 gap-2.5">
            {quickItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className="flex min-h-[56px] items-center gap-2.5 rounded-xl border border-border bg-surface px-3 py-2.5 hover:border-primary/35 active:bg-primary/[0.04] transition-colors min-w-0"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary">
                    <Icon size={17} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-text truncate">
                      {item.label}
                    </span>
                    <span className="block text-[11px] text-muted truncate">
                      {item.sub}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Ringkasan Jadwal Salat */}
        <section aria-label={t("navigation.prayerSchedule")}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-1.5">
              <Clock size={14} className="text-primary" />
              <h2 className="text-sm font-semibold text-text">
                {t("navigation.prayerSchedule")}
              </h2>
            </div>
            <Link
              href="/jadwal-salat"
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5 py-1"
            >
              <span>{city.name}</span>
              <ChevronRight size={13} />
            </Link>
          </div>

          <Link
            href="/jadwal-salat"
            className="block rounded-2xl border border-border bg-surface px-2 py-2.5 hover:border-primary/30 transition-colors"
          >
            <div className="grid grid-cols-5 gap-0.5 text-center">
              {PRAYER_SHORT_LABELS.map((item) => {
                const isNext = prayerSummary.nextKey === item.key;
                return (
                  <div
                    key={item.key}
                    className={`rounded-xl py-1.5 px-0.5 transition-colors ${
                      isNext ? "bg-primary/[0.09] text-primary" : ""
                    }`}
                  >
                    <span
                      className={`block text-[10px] sm:text-[11px] truncate ${
                        isNext ? "font-semibold text-primary" : "text-muted"
                      }`}
                    >
                      {item.label}
                    </span>
                    <span
                      className={`block text-xs font-bold tabular-nums mt-0.5 ${
                        isNext ? "text-primary" : "text-text"
                      }`}
                    >
                      {prayerSummary.timings[item.key]}
                    </span>
                  </div>
                );
              })}
            </div>
          </Link>
        </section>

        {/* Book SIRAJ: list/shortcut sederhana */}
        <section aria-label={t("book.title")}>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-sm font-semibold text-text">{t("book.title")}</h2>
            <Link
              href="/book"
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5 py-1"
            >
              <span>{isEn ? "All" : "Semua"}</span>
              <ChevronRight size={13} />
            </Link>
          </div>

          <div className="rounded-2xl border border-border bg-surface overflow-hidden">
            <ul className="divide-y divide-border/70">
              {bookItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="flex min-h-[54px] items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-primary/[0.04] active:bg-primary/[0.07] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary">
                          <Icon size={17} strokeWidth={1.8} />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-medium text-text truncate">
                            {item.label}
                          </span>
                          <span className="block text-[11px] text-muted truncate">
                            {item.desc}
                          </span>
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-muted shrink-0" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}
