"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useBookmarks } from "@/lib/bookmark-context";
import type { BookmarkType } from "@/lib/bookmark-context";
import type { BookmarkItem } from "@/data/user";
import EmptyState from "@/components/empty-state";
import { useLanguage } from "@/lib/language-context";
import {
  ArrowRight,
  Bookmark,
  BookMarked,
  BookOpen,
  ChevronRight,
  GraduationCap,
  HandHelping,
  Trash2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type TabId = "semua" | BookmarkType;

const typeMeta: Record<
  BookmarkType,
  { labelId: string; labelEn: string; icon: LucideIcon }
> = {
  ayat: { labelId: "Ayat", labelEn: "Verse", icon: BookOpen },
  materi: { labelId: "Materi", labelEn: "Lesson", icon: GraduationCap },
  hadits: { labelId: "Hadits", labelEn: "Hadith", icon: BookMarked },
  doa: { labelId: "Doa", labelEn: "Dua", icon: HandHelping },
};

function formatDate(date: string, locale: string) {
  try {
    return new Date(date).toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return date;
  }
}

export default function AndroidBookmarkPage() {
  const { bookmarks, remove } = useBookmarks();
  const { language } = useLanguage();
  const isEn = language === "en";
  const [tab, setTab] = useState<TabId>("semua");

  const tabs: { id: TabId; label: string }[] = [
    { id: "semua", label: isEn ? "All" : "Semua" },
    { id: "ayat", label: isEn ? "Verses" : "Ayat" },
    { id: "materi", label: isEn ? "Lessons" : "Materi" },
    { id: "hadits", label: isEn ? "Hadith" : "Hadits" },
    { id: "doa", label: isEn ? "Dua" : "Doa" },
  ];

  const emptyCopy: Record<TabId, { title: string; description: string }> = {
    semua: {
      title: isEn ? "Nothing saved yet" : "Belum ada yang disimpan",
      description: isEn
        ? "Save your favorite verses, lessons, hadiths, or duas to find them easily here."
        : "Simpan ayat, materi, hadits, atau doa favoritmu agar mudah ditemukan kembali di sini.",
    },
    ayat: {
      title: isEn ? "No saved verses yet" : "Belum ada ayat tersimpan",
      description: isEn
        ? "Tap the bookmark icon on any Al-Qur'an verse to save it here."
        : "Tekan ikon bookmark pada ayat Al-Qur'an untuk menyimpannya di sini.",
    },
    materi: {
      title: isEn ? "No saved lessons yet" : "Belum ada materi tersimpan",
      description: isEn
        ? "Save lessons you want to revisit later."
        : "Simpan materi yang ingin kamu baca lagi nanti.",
    },
    hadits: {
      title: isEn ? "No saved hadiths yet" : "Belum ada hadits tersimpan",
      description: isEn
        ? "Save hadiths you want to memorize or reflect on."
        : "Simpan hadits yang ingin kamu hafalkan atau renungkan.",
    },
    doa: {
      title: isEn ? "No saved duas yet" : "Belum ada doa tersimpan",
      description: isEn
        ? "Save daily duas for quick access anytime."
        : "Simpan doa harian agar mudah diamalkan setiap hari.",
    },
  };

  const counts = useMemo(() => {
    const result: Record<string, number> = { semua: bookmarks.length };
    for (const b of bookmarks) {
      result[b.type] = (result[b.type] ?? 0) + 1;
    }
    return result;
  }, [bookmarks]);

  const filtered = useMemo(
    () => (tab === "semua" ? bookmarks : bookmarks.filter((b) => b.type === tab)),
    [bookmarks, tab]
  );

  return (
    <div className="min-h-full bg-background px-4 py-5 max-w-2xl mx-auto">
      <header className="mb-4">
        <h1 className="text-xl font-bold text-text tracking-tight">
          {isEn ? "Saved" : "Disimpan"}
        </h1>
        <p className="text-muted mt-0.5 text-xs">
          {isEn
            ? "Verses, lessons, hadiths, and duas you saved."
            : "Ayat, materi, hadits, dan doa yang kamu simpan."}
        </p>
      </header>

      <div
        className="flex gap-1 overflow-x-auto pb-1 mb-4 border-b border-border"
        role="tablist"
        aria-label={isEn ? "Bookmark categories" : "Kategori bookmark"}
      >
        {tabs.map((item) => {
          const isActive = tab === item.id;
          return (
            <button
              key={item.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setTab(item.id)}
              className={`min-h-11 px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 -mb-px transition-colors cursor-pointer ${
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-muted hover:text-text"
              }`}
            >
              {item.label}
              <span className="ml-1 text-[11px] text-muted">
                ({counts[item.id] ?? 0})
              </span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title={emptyCopy[tab].title}
          description={emptyCopy[tab].description}
        >
          <Link href="/quran" className="btn-primary text-sm !py-2.5">
            {isEn ? "Explore Al-Qur'an" : "Jelajahi Al-Qur'an"}
            <ArrowRight size={16} />
          </Link>
        </EmptyState>
      ) : (
        <div className="rounded-2xl border border-border bg-surface overflow-hidden">
          <ul className="divide-y divide-border/70">
            {filtered.map((item: BookmarkItem) => {
              const meta = typeMeta[item.type];
              const Icon = meta.icon;
              return (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2.5 px-4 py-3.5 hover:bg-primary/[0.025] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="inline-flex items-center gap-1 rounded-full bg-primary/[0.08] px-2 py-0.5 text-[11px] font-medium text-primary">
                        <Icon size={11} />
                        {isEn ? meta.labelEn : meta.labelId}
                      </span>
                      <span className="text-[11px] text-muted">
                        {formatDate(item.savedAt, isEn ? "en-US" : "id-ID")}
                      </span>
                    </div>

                    {item.href ? (
                      <Link href={item.href} className="group block">
                        <h2 className="font-semibold text-sm text-text group-hover:text-primary transition-colors flex items-center gap-1">
                          <span className="truncate">{item.title}</span>
                          <ChevronRight
                            size={14}
                            className="text-muted group-hover:text-primary shrink-0"
                          />
                        </h2>
                        <p className="text-xs text-muted mt-1 leading-relaxed line-clamp-2">
                          {item.description}
                        </p>
                      </Link>
                    ) : (
                      <>
                        <h2 className="font-semibold text-sm text-text">
                          {item.title}
                        </h2>
                        <p className="text-xs text-muted mt-1 leading-relaxed line-clamp-2">
                          {item.description}
                        </p>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => remove(item.id)}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted hover:text-error hover:bg-error/[0.07] transition-colors cursor-pointer"
                    aria-label={
                      isEn
                        ? `Remove ${item.title} from saved`
                        : `Hapus ${item.title} dari disimpan`
                    }
                    title={isEn ? "Remove" : "Hapus"}
                  >
                    <Trash2 size={17} strokeWidth={1.8} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
