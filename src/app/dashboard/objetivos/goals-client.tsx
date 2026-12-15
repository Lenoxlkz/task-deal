"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  ArrowDownToLine,
  Loader2,
  PiggyBank,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toAppError } from "@/lib/errors";
import { createGoalSchema, type CreateGoalInput } from "@/lib/validations";
import type { GoalStatus, GoalPriority } from "@/lib/database.types";

interface GoalView {
  id: string
  title: string
  description: string | null
  image_url: string | null
  target_cr: number
  allocated_cr: number
  priority: GoalPriority
  status: GoalStatus
  target_date: string | null
}

export function GoalsView({ goals, availableCr }: { goals: GoalView[]; availableCr: number }) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [moveGoal, setMoveGoal] = useState<GoalView | null>(null);

  const active = goals.filter((g) => g.status === "active" || g.status === "paused");
  const done = goals.filter((g) => g.status === "completed");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Objetivos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Metas personales financiadas con tus CR. Lo reservado no cuenta
            como saldo disponible.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1 size-4" aria-hidden />
          Nuevo objetivo
        </Button>
      </div>

      {goals.length === 0 ? (
        <div className="grid gap-3 rounded-xl border border-dashed p-10 text-center">
          <Target className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">¿Qué quieres conseguir?</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Un gadget, un viaje, un curso… Ponle precio en CR y finansalo con
            contratos cumplidos. Cada reserva queda protegida en su objetivo.
          </p>
          <Button asChild className="mx-auto mt-2" onClick={() => setCreateOpen(true)}>
            <span>
              <Target className="mr-1 size-4" aria-hidden />
              Crear el primero
            </span>
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {active.map((g) => {
            const pct = Math.min(100, Math.round((g.allocated_cr / g.target_cr) * 100));
            return (
              <Card key={g.id} className="grid content-start">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base leading-snug">{g.title}</CardTitle>
                    <PriorityBadge priority={g.priority} />
                  </div>
                  {g.description && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {g.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent className="grid gap-3">
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold tabular-nums">
                      {g.allocated_cr.toLocaleString("es")} / {g.target_cr.toLocaleString("es")} CR
                    </span>
                    <span className="text-muted-foreground">{pct}%</span>
                  </div>
                  <Progress value={pct} aria-label={`Progreso de ${g.title}: ${pct}%`} />
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" onClick={() => setMoveGoal(g)}>
                      <PiggyBank className="mr-1 size-3.5" aria-hidden />
                      Reservar CR
                    </Button>
                    {g.allocated_cr > 0 && (
                      <ReleaseButton goal={g} />
                    )}
                  </div>
                  {g.target_date && (
                    <p className="text-xs text-muted-foreground">
                      Fecha objetivo:{" "}
                      {new Date(g.target_date).toLocaleDateString("es", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {done.length > 0 && (
        <div className="grid gap-3">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Conseguidos ({done.length})
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {done.map((g) => (
              <Card key={g.id} className="border-emerald-500/30 bg-emerald-500/5">
                <CardContent className="flex items-center justify-between gap-3 py-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{g.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {g.allocated_cr.toLocaleString("es")} CR reservados · meta cumplida
                    </p>
                  </div>
                  <Badge className="shrink-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    Conseguido
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <CreateGoalDialog open={createOpen} onOpenChange={setCreateOpen} />
      {moveGoal && (
        <MoveCrDialog
          goal={moveGoal}
          availableCr={availableCr}
          onClose={() => setMoveGoal(null)}
        />
      )}
    </div>
  );
}

function PriorityBadge({ priority }: { priority: GoalPriority }) {
  const map: Record<GoalPriority, { label: string; cls: string }> = {
    low: { label: "Baja", cls: "bg-muted text-muted-foreground" },
    medium: { label: "Media", cls: "bg-sky-500/15 text-sky-700 dark:text-sky-400" },
    high: { label: "Alta", cls: "bg-red-500/15 text-red-700 dark:text-red-400" },
  };
  const m = map[priority];
  return <Badge variant="secondary" className={cn("shrink-0", m.cls)}>{m.label}</Badge>;
}

function ReleaseButton({ goal }: { goal: GoalView }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(goal.allocated_cr.toString());
  const [pending, setPending] = useState(false);

  async function release() {
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0 || n > goal.allocated_cr) {
      toast.error("Cantidad no válida (máx. " + goal.allocated_cr + " CR)");
      return;
    }
    setPending(true);
    try {
      const res = await fetch(`/api/goals/${goal.id}/release`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_cr: n, idempotency_key: crypto.randomUUID() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "No se pudo retirar");
      toast.success(`${n} CR vuelven a tu saldo disponible`);
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <ArrowDownToLine className="mr-1 size-3.5" aria-hidden />
          Retirar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Retirar CR de «{goal.title}»</DialogTitle>
          <DialogDescription>
            Los créditos vuelven a tu saldo disponible. Máximo:{" "}
            {goal.allocated_cr.toLocaleString("es")} CR.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="release-amount">Cantidad (CR)</Label>
          <Input
            id="release-amount"
            type="number"
            min={1}
            max={goal.allocated_cr}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancelar
          </Button>
          <Button onClick={release} disabled={pending}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Retirar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateGoalDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [priority, setPriority] = useState<GoalPriority>("medium");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof createGoalSchema>, unknown, CreateGoalInput>({
    resolver: zodResolver(createGoalSchema),
    defaultValues: { title: "", description: "", image_url: "", target_cr: undefined, priority: "medium", target_date: "" },
  });

  async function onSubmit(values: CreateGoalInput) {
    setPending(true);
    try {
      const res = await fetch("/api/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, priority }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "No se pudo crear");
      toast.success("Objetivo creado");
      onOpenChange(false);
      reset();
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nuevo objetivo</DialogTitle>
          <DialogDescription>
            Define qué quieres y cuánto vale en CR.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="g-title">Título *</Label>
            <Input id="g-title" placeholder="Ej.: Nintendo Switch 2" {...register("title")} />
            {errors.title && <p className="text-sm text-destructive">{errors.title.message}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="g-desc">Descripción</Label>
            <Input id="g-desc" placeholder="¿Por qué lo quieres?" {...register("description")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="g-target">Precio en CR *</Label>
              <Input
                id="g-target"
                type="number"
                min={1}
                placeholder="1500"
                {...register("target_cr", { valueAsNumber: true })}
              />
              {errors.target_cr && (
                <p className="text-sm text-destructive">{errors.target_cr.message}</p>
              )}
            </div>
            <div className="grid gap-2">
              <Label>Prioridad</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as GoalPriority)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Baja</SelectItem>
                  <SelectItem value="medium">Media</SelectItem>
                  <SelectItem value="high">Alta</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="g-date">Fecha objetivo (opcional)</Label>
            <Input id="g-date" type="date" {...register("target_date")} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              <Trash2 className="hidden" aria-hidden />
              Crear objetivo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MoveCrDialog({
  goal,
  availableCr,
  onClose,
}: {
  goal: GoalView
  availableCr: number
  onClose: () => void
}) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const remaining = Math.max(goal.target_cr - goal.allocated_cr, 0);
  const suggested = Math.min(availableCr, remaining);

  async function allocate() {
    const n = Number(amount);
    if (!Number.isInteger(n) || n <= 0) {
      toast.error("Cantidad no válida");
      return;
    }
    setPending(true);
    try {
      const res = await fetch(`/api/goals/${goal.id}/allocate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_cr: n, idempotency_key: crypto.randomUUID() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "No se pudo reservar");
      toast.success(`${n} CR reservados en «${goal.title}»`, {
        description: data.goal_completed ? "🎉 ¡Objetivo completado!" : undefined,
      });
      if (data.achievements?.length) {
        toast.info(`🏆 Logro: ${data.achievements.join(", ")}`);
      }
      onClose();
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reservar CR en «{goal.title}»</DialogTitle>
          <DialogDescription>
            Disponible: {availableCr.toLocaleString("es")} CR · Faltan{" "}
            {remaining.toLocaleString("es")} CR para completarlo.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2 py-2">
          <Label htmlFor="alloc-amount">Cantidad (CR)</Label>
          <Input
            id="alloc-amount"
            type="number"
            min={1}
            max={availableCr}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          {suggested > 0 && (
            <button
              type="button"
              className="justify-self-start text-xs text-primary hover:underline"
              onClick={() => setAmount(String(suggested))}
            >
              Sugerido: {suggested.toLocaleString("es")} CR (lo que falta o lo que tienes)
            </button>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={allocate} disabled={pending || availableCr === 0}>
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Reservar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
