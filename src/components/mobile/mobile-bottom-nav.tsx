"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookMarked,
  BookOpen,
  Bookmark,
  Home,
  User,
} from "lucide-react";
import { useLanguage } from "@/lib/language-context";

interface MobileBottomNavProps {
  homeHref?: string;
}

const bookFeatureRoutes = ["/belajar", "/doa", "/hadits", "/quiz"];

export default function MobileBottomNav({
  homeHref = "/dashboard",
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const { t } = useLanguage();

  const items = [
    {
      href: homeHref,
      label: t("navigation.home"),
      icon: Home,
      isActive: pathname === "/" || pathname === "/dashboard",
    },
    {
      href: "/quran",
      label: t("navigation.quran"),
      icon: BookOpen,
      isActive: pathname === "/quran" || pathname.startsWith("/quran/"),
    },
    {
      href: "/book",
      label: t("navigation.book"),
      icon: BookMarked,
      isActive:
        pathname === "/book" ||
        pathname.startsWith("/book/") ||
        bookFeatureRoutes.some(
          (route) => pathname === route || pathname.startsWith(route + "/")
        ),
    },
    {
      href: "/bookmark",
      label: t("navigation.saved"),
      icon: Bookmark,
      isActive: pathname === "/bookmark" || pathname.startsWith("/bookmark/"),
    },
    {
      href: "/profile",
      label: t("navigation.profile"),
      icon: User,
      isActive: pathname === "/profile" || pathname.startsWith("/profile/"),
    },
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface/95 backdrop-blur-sm border-t border-border pb-[env(safe-area-inset-bottom)]"
      aria-label={t("common.mainMenu")}
    >
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href + item.label}
              href={item.href}
              aria-current={item.isActive ? "page" : undefined}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] transition-colors ${
                item.isActive
                  ? "text-primary font-semibold"
                  : "text-muted font-medium hover:text-text"
              }`}
            >
              <span
                className={`flex w-11 h-7 items-center justify-center rounded-full transition-colors ${
                  item.isActive ? "bg-primary/[0.1]" : ""
                }`}
              >
                <Icon size={19} strokeWidth={item.isActive ? 2.2 : 1.8} />
              </span>
              <span className="truncate max-w-full px-1">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
