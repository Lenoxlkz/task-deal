import type { Metadata } from "next";
import { listRewards } from "@/lib/services/rewards";
import { RewardsView } from "./rewards-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Recompensas" };

export default async function RewardsPage() {
  await connection();
  const rewards = await listRewards();

  return (
    <RewardsView
      rewards={rewards.map((r) => ({
        id: r.id,
        title: r.title,
        description: r.description,
        type: r.type,
        cost_cr: r.cost_cr,
        status: r.status,
        unlocked: r.unlocked,
      }))}
    />
  );
}
