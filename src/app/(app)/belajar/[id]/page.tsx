import { materiList } from "@/data/materi";
import MateriDetailPageClient from "./materi-detail-client";

export function generateStaticParams() {
  return materiList.map(({ id }) => ({ id }));
}

export default function MateriDetailPage() {
  return <MateriDetailPageClient />;
}
