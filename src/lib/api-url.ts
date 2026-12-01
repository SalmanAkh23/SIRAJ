const apiBaseUrl = process.env.NEXT_PUBLIC_SIRAJ_API_BASE_URL?.replace(/\/+$/, "") ?? "";

export function apiUrl(path: string): string {
  if (!path.startsWith("/")) {
    throw new Error("URL API SIRAJ harus menggunakan path yang diawali '/'.");
  }

  return `${apiBaseUrl}${path}`;
}
