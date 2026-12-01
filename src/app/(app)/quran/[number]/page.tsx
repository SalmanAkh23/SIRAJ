import SurahDetailPageClient from "./surah-detail-client";

export function generateStaticParams() {
  return Array.from({ length: 114 }, (_, index) => ({
    number: String(index + 1),
  }));
}

export default function SurahDetailPage() {
  return <SurahDetailPageClient />;
}
