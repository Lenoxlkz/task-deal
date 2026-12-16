import type { Metadata } from "next";
import { Coins, PiggyBank, TrendingUp, TrendingDown } from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getWallet, listTransactions, listXpEvents } from "@/lib/services/goals";
import { TxTable } from "./tx-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Billetera" };

const TX_LABELS: Record<string, { label: string; positive: boolean }> = {
  contract_reward: { label: "Recompensa de contrato", positive: true },
  early_bonus: { label: "Bonificación anticipada", positive: true },
  reward_redemption: { label: "Canje de recompensa", positive: false },
  goal_allocation: { label: "Reserva en objetivo", positive: false },
  goal_release: { label: "Liberado de objetivo", positive: true },
  admin_adjustment: { label: "Ajuste", positive: true },
};

export default async function WalletPage() {
  await connection();
  const [wallet, transactions, xpEvents] = await Promise.all([
    getWallet(),
    listTransactions(80),
    listXpEvents(20),
  ]);

  const earned = transactions
    .filter((t) => t.amount_cr > 0 && t.type !== "goal_release")
    .reduce((a, t) => a + t.amount_cr, 0);
  const spent = transactions
    .filter((t) => t.amount_cr < 0 && t.type !== "goal_allocation")
    .reduce((a, t) => a - t.amount_cr, 0);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Billetera</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Libro mayor completo: cada movimiento de CR queda registrado con su
          saldo resultante.
        </p>
      </div>

      {/* Saldos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="grid gap-1 py-5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Coins className="size-3.5" aria-hidden /> Disponible
            </span>
            <span className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {wallet.available_cr.toLocaleString("es")} CR
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-1 py-5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <PiggyBank className="size-3.5" aria-hidden /> Reservado en objetivos
            </span>
            <span className="text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
              {wallet.allocated_cr.toLocaleString("es")} CR
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-1 py-5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <TrendingUp className="size-3.5" aria-hidden /> Total ganado
            </span>
            <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              +{earned.toLocaleString("es")}
            </span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-1 py-5">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <TrendingDown className="size-3.5" aria-hidden /> Total gastado
            </span>
            <span className="text-2xl font-bold text-destructive tabular-nums">
              −{spent.toLocaleString("es")}
            </span>
          </CardContent>
        </Card>
      </div>

      <TxTable transactions={transactions} />

      {/* XP reciente */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">XP reciente</CardTitle>
        </CardHeader>
        <CardContent>
          {xpEvents.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              Aún no has ganado XP.
            </p>
          ) : (
            <ul className="grid gap-1.5">
              {xpEvents.map((x) => (
                <li
                  key={x.id}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm"
                >
                  <span className="min-w-0 truncate text-muted-foreground">
                    {x.description ?? "XP otorgada"}
                  </span>
                  <span className="shrink-0 font-semibold text-primary tabular-nums">
                    +{x.amount_xp} XP
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
