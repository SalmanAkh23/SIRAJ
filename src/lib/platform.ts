"use client";

import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";

/**
 * Deteksi aman apakah aplikasi sedang berjalan di dalam shell Capacitor Android.
 * Menggunakan API resmi @capacitor/core (bukan user-agent).
 */
export function isCapacitorAndroid(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return (
      Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"
    );
  } catch {
    return false;
  }
}

/**
 * Hook SSR-safe untuk membedakan Web Browser (desktop/mobile) vs Capacitor Android.
 * Nilai awal selalu false saat SSR/hidrasi agar tidak terjadi hydration mismatch pada web.
 */
export function useIsCapacitorAndroid(): {
  isAndroidApp: boolean;
  isReady: boolean;
} {
  const [state, setState] = useState<{
    isAndroidApp: boolean;
    isReady: boolean;
  }>({
    isAndroidApp: false,
    isReady: false,
  });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sinkronisasi platform native Capacitor setelah mount
    setState({
      isAndroidApp: isCapacitorAndroid(),
      isReady: true,
    });
  }, []);

  return state;
}
