import type { Metadata } from "next";
import { getWallet, listGoals } from "@/lib/services/goals";
import { GoalsView } from "./goals-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Objetivos" };

export default async function GoalsPage() {
  await connection();
  const [goals, wallet] = await Promise.all([listGoals(), getWallet()]);

  return (
    <GoalsView
      goals={goals.map((g) => ({
        id: g.id,
        title: g.title,
        description: g.description,
        image_url: g.image_url,
        target_cr: g.target_cr,
        allocated_cr: g.allocated_cr,
        priority: g.priority,
        status: g.status,
        target_date: g.target_date,
      }))}
      availableCr={wallet.available_cr}
    />
  );
}
