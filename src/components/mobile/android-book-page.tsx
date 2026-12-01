"use client";

import Link from "next/link";
import {
  BookMarked,
  ChevronRight,
  GraduationCap,
  HandHelping,
  Trophy,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useLanguage } from "@/lib/language-context";

interface BookRow {
  href: string;
  titleKey: string;
  descriptionKey: string;
  icon: LucideIcon;
  accent: string;
}

export default function AndroidBookPage() {
  const { t } = useLanguage();

  const items: BookRow[] = [
    {
      href: "/belajar",
      titleKey: "book.learning",
      descriptionKey: "book.learningDescription",
      icon: GraduationCap,
      accent: "bg-primary/[0.08] text-primary",
    },
    {
      href: "/doa",
      titleKey: "book.dua",
      descriptionKey: "book.duaDescription",
      icon: HandHelping,
      accent: "bg-secondary/20 text-secondary-dark",
    },
    {
      href: "/hadits",
      titleKey: "book.hadith",
      descriptionKey: "book.hadithDescription",
      icon: BookMarked,
      accent: "bg-primary/[0.08] text-primary",
    },
    {
      href: "/quiz",
      titleKey: "book.quiz",
      descriptionKey: "book.quizDescription",
      icon: Trophy,
      accent: "bg-secondary/20 text-secondary-dark",
    },
  ];

  return (
    <div className="min-h-full bg-background px-4 py-5 max-w-2xl mx-auto">
      <header className="mb-4">
        <h1 className="text-xl font-bold tracking-tight text-text">
          {t("book.title")}
        </h1>
        <p className="mt-0.5 text-xs text-muted">{t("book.description")}</p>
      </header>

      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <ul className="divide-y divide-border/70">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="flex min-h-[60px] items-center gap-3 px-4 py-3 hover:bg-primary/[0.04] active:bg-primary/[0.07] transition-colors"
                >
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.accent}`}
                  >
                    <Icon size={20} strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-text truncate">
                      {t(item.titleKey)}
                    </span>
                    <span className="block text-xs text-muted truncate mt-0.5">
                      {t(item.descriptionKey)}
                    </span>
                  </span>
                  <ChevronRight size={17} className="text-muted shrink-0" />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
