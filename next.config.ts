import type { NextConfig } from "next";

const capacitorExport = process.env.SIRAJ_CAPACITOR_EXPORT === "1";
const capacitorApiHeaders = [
  { key: "Access-Control-Allow-Origin", value: "https://localhost" },
  { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
  { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
  { key: "Vary", value: "Origin" },
];

const nextConfig: NextConfig = {
  ...(capacitorExport
    ? {
        output: "export" as const,
        images: { unoptimized: true },
      }
    : {}),
  ...(!capacitorExport
    ? {
        async headers() {
          return [
            {
              source: "/api/:path*",
              headers: capacitorApiHeaders,
            },
          ];
        },
      }
    : {}),
};

export default nextConfig;
