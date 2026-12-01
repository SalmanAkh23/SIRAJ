import { afterEach, describe, expect, it, vi } from "vitest";

describe("apiUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses the current origin when no mobile API base URL is configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_SIRAJ_API_BASE_URL", "");
    const { apiUrl } = await import("./api-url");

    expect(apiUrl("/api/jadwal-salat")).toBe("/api/jadwal-salat");
  });

  it("uses the configured server origin for a packaged Android client", async () => {
    vi.stubEnv("NEXT_PUBLIC_SIRAJ_API_BASE_URL", "https://siraj.example/");
    const { apiUrl } = await import("./api-url");

    expect(apiUrl("/api/quiz")).toBe("https://siraj.example/api/quiz");
  });

  it("rejects non-path arguments", async () => {
    const { apiUrl } = await import("./api-url");

    expect(() => apiUrl("api/quiz")).toThrow("path yang diawali '/'");
  });
});
