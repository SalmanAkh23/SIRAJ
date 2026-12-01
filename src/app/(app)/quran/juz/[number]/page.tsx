import JuzDetailPageClient from "./juz-detail-client";

export function generateStaticParams() {
  return Array.from({ length: 30 }, (_, index) => ({
    number: String(index + 1),
  }));
}

export default function JuzDetailPage() {
  return <JuzDetailPageClient />;
}
