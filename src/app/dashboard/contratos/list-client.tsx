"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Circle,
  Clock,
  FileSignature,
  Inbox,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toAppError } from "@/lib/errors";
import { DIFFICULTY_LABELS } from "@/lib/economy";
import type { ContractStatus } from "@/lib/database.types";
import type { ContractWithMilestones } from "@/lib/services/contracts";

const STATUS_META: Record<
  ContractStatus,
  { label: string; className: string }
> = {
  draft: { label: "Borrador", className: "bg-muted text-muted-foreground" },
  available: { label: "Aceptado", className: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
  in_progress: { label: "En progreso", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  in_review: { label: "En revisión", className: "bg-purple-500/15 text-purple-700 dark:text-purple-400" },
  completed: { label: "Completado", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
  expired: { label: "Vencido", className: "bg-red-500/15 text-red-700 dark:text-red-400" },
  cancelled: { label: "Cancelado", className: "bg-muted text-muted-foreground" },
};

type Filter = "activos" | "borradores" | "terminados" | "todos";

function inFilter(c: ContractWithMilestones, filter: Filter): boolean {
  switch (filter) {
    case "activos":
      return ["available", "in_progress", "in_review"].includes(c.status);
    case "borradores":
      return c.status === "draft";
    case "terminados":
      return ["completed", "expired", "cancelled"].includes(c.status);
    default:
      return true;
  }
}

export function ContractsList({
  contracts,
  archived,
}: {
  contracts: ContractWithMilestones[];
  archived: ContractWithMilestones[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("activos");
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = useMemo(
    () => contracts.filter((c) => inFilter(c, filter)),
    [contracts, filter],
  );

  async function toggleArchive(c: ContractWithMilestones) {
    setBusyId(c.id);
    try {
      const res = await fetch(`/api/contracts/${c.id}/archive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: !c.archived }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error?.message ?? "Error al archivar");
      }
      toast.success(c.archived ? "Contrato restaurado" : "Contrato archivado");
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusyId(null);
    }
  }

  const counts = {
    activos: contracts.filter((c) => inFilter(c, "activos")).length,
    borradores: contracts.filter((c) => inFilter(c, "borradores")).length,
    terminados: contracts.filter((c) => inFilter(c, "terminados")).length,
    todos: contracts.length,
  };

  return (
    <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
      <TabsList className="max-w-full overflow-x-auto">
        <TabsTrigger value="activos">Activos ({counts.activos})</TabsTrigger>
        <TabsTrigger value="borradores">Borradores ({counts.borradores})</TabsTrigger>
        <TabsTrigger value="terminados">Historial ({counts.terminados})</TabsTrigger>
        <TabsTrigger value="todos">Todos ({counts.todos})</TabsTrigger>
      </TabsList>

      <TabsContent value={filter} className="mt-4 grid gap-3">
        {visible.length === 0 && (
          <p className="rounded-xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            Nada en esta categoría.
          </p>
        )}
        {visible.map((c) => {
          const meta = STATUS_META[c.status];
          const msDone = c.milestones.filter((m) => m.status === "completed").length;
          return (
            <Card key={c.id} className="p-0">
              <div className="flex flex-wrap items-center gap-3 p-4">
                <Link
                  href={`/dashboard/contratos/${c.id}`}
                  className="min-w-0 flex-1"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate font-semibold">{c.title}</p>
                    <Badge variant="secondary" className={cn("shrink-0", meta.className)}>
                      {meta.label}
                    </Badge>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{DIFFICULTY_LABELS[c.difficulty]}</span>
                    <span className="font-medium text-foreground">
                      +{c.base_xp} XP · {c.base_cr} CR
                    </span>
                    {c.deadline_at && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" aria-hidden />
                        {new Date(c.deadline_at).toLocaleDateString("es", {
                          day: "numeric",
                          month: "short",
                          year: "2-digit",
                        })}
                      </span>
                    )}
                    {c.milestones.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        {msDone === c.milestones.length ? (
                          <CheckCircle2 className="size-3 text-emerald-600" aria-hidden />
                        ) : (
                          <Circle className="size-3" aria-hidden />
                        )}
                        {msDone}/{c.milestones.length} hitos
                      </span>
                    )}
                  </p>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => toggleArchive(c)}
                  disabled={busyId === c.id}
                  aria-label={c.archived ? "Restaurar" : "Archivar"}
                  title={c.archived ? "Restaurar" : "Archivar"}
                >
                  {busyId === c.id ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : c.archived ? (
                    <ArchiveRestore className="size-4" aria-hidden />
                  ) : (
                    <Archive className="size-4" aria-hidden />
                  )}
                </Button>
              </div>
            </Card>
          );
        })}
      </TabsContent>

      {archived.length > 0 && filter === "todos" && (
        <div className="mt-8 grid gap-3">
          <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
            <Inbox className="size-4" aria-hidden />
            Archivados ({archived.length})
          </p>
          {archived.map((c) => (
            <Card key={c.id} className="p-0 opacity-70">
              <div className="flex flex-wrap items-center gap-3 p-4">
                <Link
                  href={`/dashboard/contratos/${c.id}`}
                  className="min-w-0 flex-1"
                >
                  <p className="truncate font-medium">{c.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {STATUS_META[c.status].label} · {DIFFICULTY_LABELS[c.difficulty]}
                  </p>
                </Link>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => toggleArchive(c)}
                  disabled={busyId === c.id}
                  aria-label="Restaurar"
                >
                  {busyId === c.id ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden />
                  ) : (
                    <ArchiveRestore className="size-4" aria-hidden />
                  )}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </Tabs>
  );
}
