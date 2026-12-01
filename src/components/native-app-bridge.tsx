"use client";

import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { Browser } from "@capacitor/browser";
import { StatusBar, Style } from "@capacitor/status-bar";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useTheme } from "@/lib/theme-context";

export default function NativeAppBridge() {
  const { theme } = useTheme();
  const pathname = usePathname();
  const routeStack = useRef<string[]>([]);

  useEffect(() => {
    if (pathname === "/login" || pathname === "/register") {
      routeStack.current = [];
      return;
    }

    const stack = routeStack.current;
    if (stack.at(-1) !== pathname) stack.push(pathname);
  }, [pathname]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    const color = theme === "dark" ? "#19211D" : "#F8F7F2";
    void StatusBar.setStyle({
      style: theme === "dark" ? Style.Dark : Style.Light,
    }).catch((error: unknown) => {
      console.error("Gagal menyelaraskan warna ikon status bar SIRAJ.", error);
    });
    void StatusBar.setBackgroundColor({ color }).catch((error: unknown) => {
      console.error("Gagal menyelaraskan warna status bar SIRAJ.", error);
    });
  }, [theme]);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let backButtonListener: PluginListenerHandle | null = null;
    const handlePopState = () => {
      if (routeStack.current.at(-1) !== window.location.pathname) {
        routeStack.current.pop();
      }
    };

    void App.addListener("backButton", () => {
      if (window.location.hash || routeStack.current.length > 1) {
        window.history.back();
      } else {
        void App.exitApp().catch((error: unknown) => {
          console.error("Gagal menutup aplikasi SIRAJ.", error);
        });
      }
    }).then((listener) => {
      backButtonListener = listener;
      if (disposed) return listener.remove();
    }).catch((error: unknown) => {
      console.error("Gagal mengaktifkan tombol Back Android.", error);
    });
    window.addEventListener("popstate", handlePopState);

    const handleExternalLink = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest("a[href]");
      if (!(anchor instanceof HTMLAnchorElement)) return;

      const destination = new URL(anchor.href, window.location.href);
      if (
        (destination.protocol !== "https:" && destination.protocol !== "http:") ||
        destination.origin === window.location.origin
      ) {
        return;
      }

      event.preventDefault();
      const currentColor =
        document.documentElement.dataset.theme === "dark" ? "#19211D" : "#F8F7F2";
      void Browser.open({
        url: destination.href,
        toolbarColor: currentColor,
      }).catch((error: unknown) => {
        console.error("Gagal membuka tautan eksternal.", error);
      });
    };

    document.addEventListener("click", handleExternalLink, true);

    return () => {
      disposed = true;
      document.removeEventListener("click", handleExternalLink, true);
      window.removeEventListener("popstate", handlePopState);
      if (backButtonListener) {
        void backButtonListener.remove().catch((error: unknown) => {
          console.error("Gagal melepas listener tombol Back Android.", error);
        });
      }
    };
  }, []);

  return null;
}
