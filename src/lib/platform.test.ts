import { afterEach, describe, expect, it, vi } from "vitest";
import { Capacitor } from "@capacitor/core";
import { isCapacitorAndroid } from "./platform";

describe("platform detection", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns false during SSR when window is undefined", () => {
    vi.stubGlobal("window", undefined);
    expect(isCapacitorAndroid()).toBe(false);
  });

  it("returns false in desktop and mobile web browsers", () => {
    vi.stubGlobal("window", {});
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(false);
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("web");

    expect(isCapacitorAndroid()).toBe(false);
  });

  it("returns true only when running inside Capacitor Android", () => {
    vi.stubGlobal("window", {});
    vi.spyOn(Capacitor, "isNativePlatform").mockReturnValue(true);
    vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");

    expect(isCapacitorAndroid()).toBe(true);
  });
});
