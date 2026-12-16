import type { Metadata } from "next";
import { getAnalytics } from "@/lib/services/goals";
import { AnalyticsCharts } from "./charts";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Analíticas" };

export default async function AnalyticsPage() {
  await connection();
  const a = await getAnalytics();
  return <AnalyticsCharts a={a} />;
}
