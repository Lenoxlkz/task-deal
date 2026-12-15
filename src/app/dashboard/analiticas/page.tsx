import type { Metadata } from "next";
import { getAnalytics } from "@/lib/services/goals";
import { AnalyticsCharts } from "./charts";

export const metadata: Metadata = { title: "Analíticas" };

export default async function AnalyticsPage() {
  const a = await getAnalytics();
  return <AnalyticsCharts a={a} />;
}
