"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import Logo from "@/components/logo";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";

function resolveSafeNext(nextParam: string | null): string {
  if (!nextParam || !nextParam.startsWith("/") || nextParam.startsWith("//")) {
    return "/dashboard";
  }
  if (nextParam.startsWith("/login") || nextParam.startsWith("/register")) {
    return "/dashboard";
  }
  return nextParam;
}

function LoginFormContent() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, isAuthenticated, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const redirectTarget = resolveSafeNext(rawNext);
  const registerHref = rawNext ? `/register?next=${encodeURIComponent(redirectTarget)}` : "/register";

  // Jika sudah login, langsung ke halaman tujuan atau dashboard
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(redirectTarget);
    }
  }, [isAuthenticated, isLoading, redirectTarget, router]);

  const toAccountEmail = (value: string) => {
    const clean = value.trim();
    if (!clean) return "";
    return clean.includes("@")
      ? clean
      : `${clean.toLowerCase().replace(/^@/, "").replace(/\s+/g, ".")}@siraj.app`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setResetMessage("");

    if (!identifier.trim() || !password) {
      setError("Mohon isi email atau username dan password.");
      return;
    }

    try {
      setLoading(true);
      await login(toAccountEmail(identifier), password);
      router.push(redirectTarget);
    } catch {
      setError("Terjadi kesalahan. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError("");
    setResetMessage("");
    try {
      setLoading(true);
      await login("tamu@siraj.app", "google-simulasi");
      router.push(redirectTarget);
    } catch {
      setError("Gagal masuk dengan Google. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = () => {
    setError("");
    const target = resetEmail.trim() || identifier.trim();
    if (!target) {
      setError("Masukkan email atau username untuk reset password.");
      return;
    }
    setResetMessage(
      `Simulasi reset password: instruksi pemulihan untuk ${target} siap digunakan. Kamu tetap dapat langsung masuk dengan password baru di perangkat ini.`
    );
    setShowForgotPassword(false);
  };

  return (
    <div className="min-h-screen bg-background flex">
      {/* Left - Brand Panel */}
      <div className="hidden lg:flex lg:w-1/2 bg-primary items-center justify-center p-12 relative overflow-hidden">
        <div className="absolute inset-0 opacity-5">
          <div className="absolute top-20 left-20 w-96 h-96 border border-white rounded-full" />
          <div className="absolute bottom-20 right-20 w-64 h-64 border border-white rounded-full" />
        </div>
        <div className="text-center relative z-10">
          <Link href="/" className="inline-flex items-center gap-3.5 text-white font-bold text-3xl tracking-tight mb-6">
            <Logo size={52} variant="light" />
            SIRAJ
          </Link>
          <p className="text-white/60 text-lg">Belajar. Mengamalkan. Berbagi.</p>
        </div>
      </div>

      {/* Right - Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-6">
            <Link href="/" className="lg:hidden inline-flex items-center gap-2.5 text-primary font-bold text-xl tracking-tight">
              <Logo size={32} />
              SIRAJ
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-text transition-colors"
            >
              <ArrowLeft size={15} />
              Kembali ke Beranda
            </Link>
          </div>

          <h1 className="text-2xl font-bold text-text mb-2">Selamat datang kembali</h1>
          <p className="text-muted mb-8">Lanjutkan perjalanan belajarmu bersama SIRAJ.</p>

          {error && (
            <div className="mb-4 p-3 bg-error/5 border border-error/20 rounded-lg text-sm text-error">
              {error}
            </div>
          )}

          {resetMessage && (
            <div className="mb-4 p-3 bg-primary/5 border border-primary/20 rounded-lg text-sm text-primary">
              {resetMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="identifier" className="block text-sm font-medium text-text mb-1.5">
                Email atau Username
              </label>
              <input
                id="identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="input"
                placeholder="nama@email.com atau username"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-text mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pr-11"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-text transition-colors"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setResetEmail(identifier);
                  setShowForgotPassword((prev) => !prev);
                }}
                className="text-sm text-primary hover:text-primary-light transition-colors"
              >
                Lupa password?
              </button>
            </div>

            {showForgotPassword && (
              <div className="p-3.5 rounded-lg bg-surface border border-border space-y-2.5">
                <p className="text-xs text-muted">
                  Simulasi pemulihan akun lokal SIRAJ. Masukkan email atau username kamu:
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="input text-sm py-2"
                  />
                  <button
                    type="button"
                    onClick={handleResetPassword}
                    className="btn-secondary px-3.5 py-2 text-xs shrink-0"
                  >
                    Pulihkan
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3"
            >
              {loading ? "Memproses..." : "Masuk"}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted">atau</span>
            <div className="flex-1 h-px bg-border" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="btn-secondary w-full py-3 text-sm"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" className="shrink-0">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
            </svg>
            Masuk dengan Google
          </button>

          <p className="mt-6 text-center text-sm text-muted">
            Belum punya akun?{" "}
            <Link href={registerHref} className="text-primary font-medium hover:text-primary-light transition-colors">
              Daftar
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <LoginFormContent />
    </Suspense>
  );
}
