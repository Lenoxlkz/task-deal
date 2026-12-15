"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import type { Transaction } from "@/lib/database.types";

const TX_LABELS: Record<string, { label: string; kind: "in" | "out" | "reserve" }> = {
  contract_reward: { label: "Recompensa", kind: "in" },
  early_bonus: { label: "Bonificación", kind: "in" },
  reward_redemption: { label: "Canje", kind: "out" },
  goal_allocation: { label: "Reserva objetivo", kind: "reserve" },
  goal_release: { label: "Liberado", kind: "in" },
  admin_adjustment: { label: "Ajuste", kind: "in" },
};

type Filter = "all" | "in" | "out";

export function TxTable({ transactions }: { transactions: Transaction[] }) {
  const [filter, setFilter] = useState<Filter>("all");

  const visible = useMemo(() => {
    if (filter === "all") return transactions;
    return transactions.filter((t) => {
      const kind = TX_LABELS[t.type]?.kind ?? "in";
      return filter === "in" ? t.amount_cr > 0 : t.amount_cr < 0;
    });
  }, [transactions, filter]);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">Movimientos</h2>
        <div className="flex gap-1">
          <Button size="sm" variant={filter === "all" ? "secondary" : "ghost"} onClick={() => setFilter("all")}>
            Todos
          </Button>
          <Button size="sm" variant={filter === "in" ? "secondary" : "ghost"} onClick={() => setFilter("in")}>
            Entradas
          </Button>
          <Button size="sm" variant={filter === "out" ? "secondary" : "ghost"} onClick={() => setFilter("out")}>
            Salidas
          </Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/50">
                <TableHead className="w-12" aria-label="Dirección" />
                <TableHead>Concepto</TableHead>
                <TableHead className="text-right">CR</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Saldo tras</TableHead>
                <TableHead className="text-right">Fecha</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    Sin movimientos en esta categoría.
                  </TableCell>
                </TableRow>
              ) : (
                visible.map((t) => {
                  const meta = TX_LABELS[t.type] ?? { label: t.type, kind: "in" as const };
                  const positive = t.amount_cr > 0;
                  return (
                    <TableRow key={t.id}>
                      <TableCell>
                        <span
                          className={cn(
                            "grid size-7 place-items-center rounded-full",
                            positive
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-red-500/15 text-red-600 dark:text-red-400",
                          )}
                        >
                          {positive ? (
                            <ArrowDownLeft className="size-3.5" aria-hidden />
                          ) : (
                            <ArrowUpRight className="size-3.5" aria-hidden />
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {t.description ?? meta.label}
                        </p>
                        <Badge variant="outline" className="mt-0.5 text-[10px]">
                          {meta.label}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          positive
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-destructive",
                        )}
                      >
                        {positive ? "+" : ""}
                        {t.amount_cr.toLocaleString("es")}
                      </TableCell>
                      <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                        {t.available_after.toLocaleString("es")}
                      </TableCell>
                      <TableCell className="text-right text-xs text-muted-foreground">
                        {new Date(t.created_at).toLocaleDateString("es", {
                          day: "numeric",
                          month: "short",
                          year: "2-digit",
                        })}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
