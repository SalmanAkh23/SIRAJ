"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import Logo from "@/components/logo";
import ThemeToggle from "@/components/theme-toggle";
import { useAuth } from "@/lib/auth-context";

const desktopNavLinks = [
  { href: "/", label: "Beranda" },
  { href: "/quran", label: "Al-Qur'an" },
  { href: "/belajar", label: "Belajar" },
  { href: "/book", label: "Book" },
  { href: "/doa", label: "Doa & Dzikir" },
  { href: "/hadits", label: "Hadits" },
  { href: "/jadwal-salat", label: "Jadwal Salat" },
];

const mobileExtraLinks = [
  { href: "/quiz", label: "Quiz Evaluasi" },
  { href: "/bookmark", label: "Disimpan" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();

  const isLinkActive = (href: string) =>
    href === "/"
      ? pathname === "/"
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-50 bg-surface/85 backdrop-blur-md border-b border-border">
      <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 text-primary font-bold text-xl tracking-tight shrink-0">
            <Logo size={32} />
            SIRAJ
          </Link>

          {/* Desktop Nav */}
          <div className="hidden lg:flex items-center gap-1">
            {desktopNavLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                  isLinkActive(link.href)
                    ? "text-primary bg-primary/5"
                    : "text-muted hover:text-text hover:bg-primary/[0.03]"
                }`}
              >
                {link.label}
              </Link>
            ))}
          </div>

          {/* CTA */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <ThemeToggle compact />
            {!isLoading && isAuthenticated ? (
              <>
                <Link
                  href="/profile"
                  className="text-sm font-medium text-muted hover:text-text transition-colors"
                >
                  Profil
                </Link>
                <Link href="/dashboard" className="btn-primary text-sm !py-2 !px-5">
                  Dashboard
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-medium text-muted hover:text-text transition-colors"
                >
                  Masuk
                </Link>
                <Link href="/belajar" className="btn-primary text-sm !py-2 !px-5">
                  Mulai Belajar
                </Link>
              </>
            )}
          </div>

          {/* Mobile & Tablet Hamburger */}
          <div className="flex items-center gap-1 lg:hidden">
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              className="p-2 text-muted hover:text-text rounded-lg transition-colors"
              aria-label="Toggle menu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileOpen && (
          <div className="lg:hidden pb-4 animate-fade-in">
            <div className="flex flex-col gap-1 pt-2">
              {[...desktopNavLinks, ...mobileExtraLinks].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={`px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isLinkActive(link.href)
                      ? "text-primary bg-primary/5"
                      : "text-muted hover:text-text"
                  }`}
                >
                  {link.label}
                </Link>
              ))}
              <div className="border-t border-border mt-2 pt-3 flex flex-col gap-2 px-4">
                {!isLoading && isAuthenticated ? (
                  <>
                    <Link
                      href="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="text-sm font-medium text-muted hover:text-text py-1"
                    >
                      Profil &amp; Pengaturan
                    </Link>
                    <Link
                      href="/dashboard"
                      onClick={() => setMobileOpen(false)}
                      className="btn-primary text-sm !py-2 text-center"
                    >
                      Buka Dashboard
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login"
                      onClick={() => setMobileOpen(false)}
                      className="text-sm font-medium text-muted hover:text-text py-1"
                    >
                      Masuk
                    </Link>
                    <Link
                      href="/belajar"
                      onClick={() => setMobileOpen(false)}
                      className="btn-primary text-sm !py-2 text-center"
                    >
                      Mulai Belajar
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
