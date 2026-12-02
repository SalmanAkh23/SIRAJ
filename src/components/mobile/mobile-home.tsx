"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Logo from "@/components/logo";
import ThemeToggle from "@/components/theme-toggle";
import UserAvatar from "@/components/user-avatar";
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
  const { user, isAuthenticated } = useAuth();
  const { language, t } = useLanguage();
  const isEn = language === "en";

  const [lastRead, setLastRead] = useState<QuranLastRead | null>(null);
  const [cityId, setCityId] = useState<string>(DEFAULT_CITY.id);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncLocalState = () => {
      setLastRead(readLastRead());
      try {
        const savedCity = localStorage.getItem(STORAGE_CITY_KEY);
        if (savedCity) setCityId(savedCity);
      } catch {
        // Abaikan jika storage tidak tersedia
      }
    };

    syncLocalState();
    const timer = setInterval(() => setNow(new Date()), 60_000);
    window.addEventListener("storage", syncLocalState);
    window.addEventListener("focus", syncLocalState);
    return () => {
      clearInterval(timer);
      window.removeEventListener("storage", syncLocalState);
      window.removeEventListener("focus", syncLocalState);
    };
  }, []);

  const city = useMemo(() => findCityById(cityId), [cityId]);

  const prayerSummary = useMemo(() => {
    const timings = calculatePrayerTimes(now, city.lat, city.lng, city.gmtOffset);
    const { nextPrayer } = calculateNextPrayer(timings, now);
    const hijri = getHijriDate(now);
    return {
      timings,
      nextKey: nextPrayer.key,
      nextTime: nextPrayer.time,
      hijri,
    };
  }, [now, city]);

  const lastReadHref = lastRead
    ? lastRead.mode === "juz"
      ? `/quran/juz/${lastRead.juzNumber}#ayat-${lastRead.surahNumber}-${lastRead.verseNumber}`
      : `/quran/${lastRead.surahNumber}#ayat-${lastRead.verseNumber}`
    : "/quran";

  const firstName = user?.name?.trim().split(" ")[0] ?? "";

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
      label: "Bookmark",
      sub: isEn ? "Saved verses" : "Ayat tersimpan",
      icon: Bookmark,
    },
    {
      href: lastReadHref,
      label: t("quran.lastRead"),
      sub: lastRead
        ? `${lastRead.surahName}: ${lastRead.verseNumber}`
        : isEn
          ? "Reading history"
          : "Riwayat bacaan",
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
      {/* Header Android Sederhana (56px, dipakai di "/" saat di luar AuthLayout) */}
      {showHeader && (
        <header className="sticky top-0 z-30 bg-surface border-b border-border">
          <div className="flex items-center justify-between px-4 h-14">
            <Link
              href="/"
              className="flex items-center gap-2 text-primary font-bold text-base tracking-tight"
            >
              <Logo size={26} />
              <span>SIRAJ</span>
            </Link>

            <div className="flex items-center gap-1">
              <ThemeToggle compact />
              <Link
                href={isAuthenticated ? "/profile" : "/login"}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:text-text hover:bg-primary/[0.06] transition-colors"
                aria-label={
                  isAuthenticated
                    ? t("common.openProfile")
                    : isEn
                      ? "Sign in"
                      : "Masuk"
                }
                title={
                  isAuthenticated
                    ? t("common.openProfile")
                    : isEn
                      ? "Sign in"
                      : "Masuk"
                }
              >
                {isAuthenticated ? (
                  <UserAvatar size="sm" rounded="lg" />
                ) : (
                  <User size={19} strokeWidth={1.9} />
                )}
              </Link>
            </div>
          </div>
        </header>
      )}

      <div className="px-4 pt-3.5 pb-6 space-y-4 max-w-2xl mx-auto">
        {/* Baris Salam Ringkas & Tanggal Hijriah */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-text truncate">
            Assalamu&apos;alaikum{firstName ? `, ${firstName}` : ""}
          </p>
          <span className="text-[11px] text-muted shrink-0">
            {prayerSummary.hijri.formatted}
          </span>
        </div>

        {/* Bagian Utama: Lanjutkan Membaca / CTA Mulai Membaca Al-Qur'an */}
        {lastRead ? (
          <section
            aria-label={isEn ? "Continue Reading" : "Lanjutkan Membaca"}
            className="rounded-2xl border border-primary/20 bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  {isEn ? "Continue Reading" : "Lanjutkan Membaca"}
                </p>
                <h1 className="text-lg font-bold text-text truncate mt-1 leading-snug">
                  QS. {lastRead.surahName}
                </h1>
                <p className="text-xs text-muted mt-0.5">
                  {t("quran.versesCount")} {lastRead.verseNumber} &bull;{" "}
                  {t("quran.juzLabel")} {lastRead.juzNumber}
                </p>
              </div>

              <Link
                href={lastReadHref}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-light transition-colors"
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
            aria-label={
              isEn ? "Start Reading Al-Qur'an" : "Mulai Membaca Al-Qur'an"
            }
            className="rounded-2xl border border-primary/20 bg-surface p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                  Al-Qur&apos;an
                </p>
                <h1 className="text-base font-bold text-text mt-1 leading-snug">
                  {isEn ? "Start Reading Al-Qur'an" : "Mulai Membaca Al-Qur'an"}
                </h1>
                <p className="text-xs text-muted mt-0.5">
                  {isEn ? "114 Surahs • 30 Juz" : "114 Surah • 30 Juz"}
                </p>
              </div>

              <Link
                href="/quran"
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-light transition-colors"
              >
                <span>{isEn ? "Read Al-Qur'an" : "Baca Al-Qur'an"}</span>
                <ChevronRight size={15} />
              </Link>
            </div>
          </section>
        )}

        {/* Quick Access 2x2 terpadu */}
        <section aria-label={isEn ? "Quick Access" : "Akses Cepat"}>
          <div className="rounded-2xl border border-border bg-surface overflow-hidden grid grid-cols-2">
            {quickItems.map((item, idx) => {
              const Icon = item.icon;
              const isLeft = idx % 2 === 0;
              const isTop = idx < 2;
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  className={`flex min-h-[60px] items-center gap-2.5 px-3.5 py-3 hover:bg-primary/[0.04] active:bg-primary/[0.07] transition-colors min-w-0 ${
                    isLeft ? "border-r border-border/70" : ""
                  } ${isTop ? "border-b border-border/70" : ""}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/[0.08] text-primary">
                    <Icon size={17} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-text truncate">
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

        {/* Ringkasan Jadwal Salat Compact */}
        <section aria-label={t("navigation.prayerSchedule")}>
          <div className="flex items-center justify-between mb-1.5">
            <div className="flex items-center gap-1.5">
              <Clock size={14} className="text-primary" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
                {t("navigation.prayerSchedule")}
              </h2>
            </div>
            <Link
              href="/jadwal-salat"
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5 py-0.5"
            >
              <span>{city.name}</span>
              <ChevronRight size={13} />
            </Link>
          </div>

          <Link
            href="/jadwal-salat"
            className="block rounded-2xl border border-border bg-surface px-2 py-2 hover:border-primary/30 transition-colors"
          >
            <div className="grid grid-cols-5 gap-1 text-center">
              {PRAYER_SHORT_LABELS.map((item) => {
                const isNext = prayerSummary.nextKey === item.key;
                return (
                  <div
                    key={item.key}
                    className={`rounded-xl py-1.5 px-0.5 transition-colors ${
                      isNext ? "bg-primary/[0.1] text-primary" : ""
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

        {/* Book SIRAJ: List menu ringan */}
        <section aria-label={t("book.title")}>
          <div className="flex items-center justify-between mb-1.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
              {t("book.title")}
            </h2>
            <Link
              href="/book"
              className="text-xs font-medium text-primary hover:underline inline-flex items-center gap-0.5 py-0.5"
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
                      className="flex min-h-[52px] items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-primary/[0.04] active:bg-primary/[0.07] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/[0.08] text-primary">
                          <Icon size={16} strokeWidth={1.8} />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-[13px] font-semibold text-text truncate">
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
