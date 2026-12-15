"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  CircleCheck,
  Hourglass,
  Loader2,
  Play,
  Send,
  Trash2,
  XCircle,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { toAppError } from "@/lib/errors";
import { DIFFICULTY_LABELS, economy } from "@/lib/economy";
import type { ContractWithMilestones } from "@/lib/services/contracts";

/** Muestra el detalle + orquesta todas las acciones vía API routes. */
export function ContractDetail({ contract }: { contract: ContractWithMilestones }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [bonusOpen, setBonusOpen] = useState(false);
  const [result, setResult] = useState<null | {
    xp: number
    cr: number
    bonus: number
    level: number
    rank: string
    achievements: string[]
  }>(null);

  const msDone = contract.milestones.filter((m) => m.status === "completed").length;
  const msTotal = contract.milestones.length;
  const paidXp = contract.milestones
    .filter((m) => m.status === "completed")
    .reduce((a, m) => a + m.reward_xp, 0);
  const paidCr = contract.milestones
    .filter((m) => m.status === "completed")
    .reduce((a, m) => a + m.reward_cr, 0);
  const remainingCr = Math.max(contract.base_cr - paidCr, 0);
  const remainingXp = Math.max(contract.base_xp - paidXp, 0);

  // Bonificación estimada con la ventana congelada al aceptar (anti-abuso).
  const bonusPreview = useMemo(() => {
    if (!contract.accepted_at || !contract.accepted_deadline_at) return null;
    const total =
      new Date(contract.accepted_deadline_at).getTime() -
      new Date(contract.accepted_at).getTime();
    if (total <= 0) return null;
    const left =
      new Date(contract.accepted_deadline_at).getTime() - Date.now();
    const ratio = Math.max(left / total, 0);
    const mult = economy.diffMultiplier(ratio);
    return {
      ratio,
      multiplier: mult,
      cr: mult > 1 ? Math.floor(remainingCr * (mult - 1)) : 0,
    };
  }, [contract.accepted_at, contract.accepted_deadline_at, remainingCr]);

  async function act(
    action: string,
    body?: Record<string, unknown>,
    successMsg?: string,
  ) {
    setBusy(action);
    try {
      const res = await fetch(`/api/contracts/${contract.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "La operación falló");
      }
      if (action === "complete" && data) {
        setResult({
          xp: data.xp_awarded ?? 0,
          cr: data.cr_awarded ?? 0,
          bonus: data.bonus_cr ?? 0,
          level: data.level,
          rank: data.rank,
          achievements: data.achievements ?? [],
        });
        setBonusOpen(true);
      } else {
        toast.success(successMsg ?? "Hecho");
      }
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(null);
    }
  }

  async function completeMilestone(id: string) {
    setBusy(`ms-${id}`);
    try {
      const res = await fetch(`/api/milestones/${id}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message ?? "No se pudo completar el hito");
      }
      toast.success(`Hito pagado: +${data.cr_awarded} CR · +${data.xp_awarded} XP`);
      if (data.achievements?.length) {
        toast.info(`Logro desbloqueado: ${data.achievements.join(", ")}`)
      }
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setBusy(null);
    }
  }

  const canAccept = contract.status === "draft";
  const canStart = contract.status === "available";
  const canReview = contract.status === "in_progress";
  const canComplete = ["available", "in_progress", "in_review"].includes(contract.status);
  const canCancel = ["draft", "available", "in_progress", "in_review"].includes(contract.status);
  const canReschedule = ["available", "in_progress", "in_review", "expired"].includes(contract.status);

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild aria-label="Volver">
          <Link href="/dashboard/contratos">
            <ArrowLeft className="size-4" aria-hidden />
          </Link>
        </Button>
        <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
          {contract.title}
        </h1>
      </div>

      {/* Resumen */}
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline">{DIFFICULTY_LABELS[contract.difficulty]}</Badge>
            <StatusBadge status={contract.status} />
            {contract.archived && <Badge variant="secondary">Archivado</Badge>}
          </div>

          {contract.description && (
            <p className="text-sm leading-relaxed text-muted-foreground">
              {contract.description}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="XP restante" value={`+${remainingXp}`} />
            <Stat label="CR restante" value={`${remainingCr}`} />
            {bonusPreview && bonusPreview.cr > 0 && (
              <Stat
                label="Bonificación ahora"
                value={`+${bonusPreview.cr}`}
                accent="text-emerald-600 dark:text-emerald-400"
                hint={`${(bonusPreview.multiplier * 100 - 100).toFixed(0)} % si terminas ya`}
              />
            )}
            <Stat
              label="Fecha límite"
              value={
                contract.deadline_at
                  ? new Date(contract.deadline_at).toLocaleDateString("es", {
                      day: "numeric",
                      month: "short",
                    })
                  : "—"
              }
            />
          </div>

          {msTotal > 0 && (
            <div className="grid gap-1.5">
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>
                  Hitos: {msDone}/{msTotal}
                </span>
                <span>
                  Pagado en hitos: {paidCr} CR · {paidXp} XP
                </span>
              </div>
              <Progress value={(msDone / msTotal) * 100} aria-label={`Hitos completados: ${msDone} de ${msTotal}`} />
            </div>
          )}
        </CardContent>
      </Card>

      {/* Acciones según estado */}
      <div className="flex flex-wrap gap-2">
        {canAccept && (
          <Button onClick={() => act("accept", undefined, "Contrato aceptado. ¡A por ello!")} disabled={busy !== null}>
            {busy === "accept" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <BadgeCheck className="size-4" aria-hidden />
            )}
            Aceptar contrato
          </Button>
        )}
        {canStart && (
          <Button onClick={() => act("start", undefined, "Contrato en marcha")} disabled={busy !== null}>
            {busy === "start" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Play className="size-4" aria-hidden />
            )}
            Comenzar
          </Button>
        )}
        {canReview && (
          <Button
            variant="outline"
            onClick={() => act("review", undefined, "En revisión: confirma el final cuando lo tengas")}
            disabled={busy !== null}
          >
            <Send className="size-4" aria-hidden />
            Enviar a revisión
          </Button>
        )}
        {canComplete && (
          <Button
            onClick={() => act("complete", { idempotency_key: crypto.randomUUID() })}
            disabled={busy !== null || msDone < msTotal}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            {busy === "complete" ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <CircleCheck className="size-4" aria-hidden />
            )}
            Finalizar y cobrar
          </Button>
        )}
        {canReschedule && <RescheduleDialog onConfirm={(d, r) => act("reschedule", { deadline_at: d, reason: r }, "Contrato reprogramado")} disabled={busy !== null} />}
        {canCancel && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" className="text-destructive" disabled={busy !== null}>
                <XCircle className="size-4" aria-hidden />
                Cancelar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Cancelar este contrato?</AlertDialogTitle>
                <AlertDialogDescription>
                  No habrá recompensa y quedará registrado como cancelado. Los
                  hitos ya cobrados no se devuelven.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Mantener</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => act("cancel", { reason: "cancelación desde el detalle" }, "Contrato cancelado")}
                >
                  Sí, cancelar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>

      {/* Hitos */}
      {msTotal > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Hitos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2">
            {contract.milestones.map((m) => {
              const done = m.status === "completed";
              const canPay = !done && canComplete;
              return (
                <div
                  key={m.id}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border p-3",
                    done && "border-emerald-500/30 bg-emerald-500/5",
                  )}
                >
                  <div className="min-w-0">
                    <p className={cn("truncate text-sm font-medium", done && "line-through opacity-70")}>
                      {m.title}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {m.reward_cr > 0 && `${m.reward_cr} CR`}
                      {m.reward_cr > 0 && m.reward_xp > 0 && " · "}
                      {m.reward_xp > 0 && `${m.reward_xp} XP`}
                      {m.reward_cr === 0 && m.reward_xp === 0 && "Sin recompensa parcial"}
                    </p>
                  </div>
                  {done ? (
                    <Badge variant="secondary" className="shrink-0 gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      <BadgeCheck className="size-3" aria-hidden />
                      Pagado
                    </Badge>
                  ) : canPay ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => completeMilestone(m.id)}
                      disabled={busy !== null}
                    >
                      {busy === `ms-${m.id}` && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                      Completar
                    </Button>
                  ) : (
                    <Hourglass className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Modal de recompensa */}
      <AlertDialog open={bonusOpen} onOpenChange={setBonusOpen}>
        <AlertDialogContent className="text-center">
          <AlertDialogHeader>
            <AlertDialogTitle className="justify-center text-center text-xl">
              ¡Contrato cumplido!
            </AlertDialogTitle>
            <AlertDialogDescription className="text-center text-base">
              {result && (
                <span className="grid gap-2">
                  <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">
                    +{result.cr} CR
                  </span>
                  <span className="text-lg font-semibold text-primary">+{result.xp} XP</span>
                  {result.bonus > 0 && (
                    <span className="inline-flex items-center justify-center gap-1 text-sm text-emerald-600 dark:text-emerald-400">
                      <Zap className="size-3.5" aria-hidden />
                      Incluye +{result.bonus} CR de bonificación anticipada
                    </span>
                  )}
                  <Separator className="my-2" />
                  <span className="text-sm">
                    Nivel {result.level} · {result.rank}
                  </span>
                  {result.achievements.length > 0 && (
                    <span className="text-sm text-muted-foreground">
                      🏆 {result.achievements.join(" · ")}
                    </span>
                  )}
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="justify-center sm:justify-center">
            <AlertDialogAction asChild>
              <Link href="/dashboard">Genial</Link>
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
  hint,
}: {
  label: string
  value: string
  accent?: string
  hint?: string
}) {
  return (
    <div className="rounded-lg border bg-muted/40 px-3 py-2.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className={cn("text-lg font-bold tabular-nums", accent)}>{value}</p>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    draft: { label: "Borrador", cls: "bg-muted text-muted-foreground" },
    available: { label: "Aceptado", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
    in_progress: { label: "En progreso", cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
    in_review: { label: "En revisión", cls: "bg-purple-500/15 text-purple-700 dark:text-purple-400" },
    completed: { label: "Completado", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
    expired: { label: "Vencido", cls: "bg-red-500/15 text-red-700 dark:text-red-400" },
    cancelled: { label: "Cancelado", cls: "bg-muted text-muted-foreground" },
  };
  const meta = map[status] ?? { label: status, cls: "" };
  return <Badge variant="secondary" className={meta.cls}>{meta.label}</Badge>;
}

function RescheduleDialog({
  onConfirm,
  disabled,
}: {
  onConfirm: (deadline: string, reason: string) => void
  disabled: boolean
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [reason, setReason] = useState("");

  function confirm() {
    // datetime-local → ISO con zona horaria local
    const iso = date ? new Date(date).toISOString() : "";
    onConfirm(iso, reason);
    setOpen(false);
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" disabled={disabled}>
          <CalendarClock className="size-4" aria-hidden />
          Reprogramar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Reprogramar contrato</AlertDialogTitle>
          <AlertDialogDescription>
            Elige una fecha límite nueva. Ojo: la ventana de bonificación
            anticipada no se amplía (se congela al aceptar), salvo que el
            contrato estuviera vencido, que recibe ventana nueva.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="grid gap-3 py-2">
          <div className="grid gap-2">
            <Label htmlFor="reschedule-date">Nueva fecha límite</Label>
            <Input
              id="reschedule-date"
              type="datetime-local"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="reschedule-reason">Motivo (opcional)</Label>
            <Input
              id="reschedule-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej.: viaje de trabajo inesperado"
            />
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction disabled={!date} onClick={confirm}>
            <Trash2 className="hidden" aria-hidden />
            Confirmar
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
