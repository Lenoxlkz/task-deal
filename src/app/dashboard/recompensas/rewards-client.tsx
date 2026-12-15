"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Gift, Loader2, Lock, Plus, Sparkles } from "lucide-react";
import type { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { toAppError } from "@/lib/errors";
import {
  createRewardSchema,
  type CreateRewardInput,
} from "@/lib/validations";
import type { RewardType } from "@/lib/database.types";

interface RewardView {
  id: string
  title: string
  description: string | null
  type: RewardType
  cost_cr: number
  status: string
  unlocked: boolean
}

const TYPE_LABELS: Record<RewardType, string> = {
  entertainment: "Entretenimiento",
  shopping: "Compras",
  experience: "Experiencias",
  free_time: "Tiempo libre",
  symbolic: "Simbólico",
  custom: "Personal",
};

export function RewardsView({ rewards }: { rewards: RewardView[] }) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [redeemTarget, setRedeemTarget] = useState<RewardView | null>(null);

  const available = rewards.filter((r) => r.status === "available");
  const redeemed = rewards.filter((r) => r.status === "redeemed");
  const canAffordCount = available.filter((r) => r.unlocked).length;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Recompensas</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tu catálogo personal. Tú pones los precios; la app cobra por ti.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="mr-1 size-4" aria-hidden />
          Nueva recompensa
        </Button>
      </div>

      {canAffordCount > 0 && (
        <Card className="border-purple-500/40 bg-purple-500/5">
          <CardContent className="flex flex-wrap items-center gap-3 py-4">
            <Sparkles className="size-5 text-purple-600 dark:text-purple-400" aria-hidden />
            <p className="flex-1 text-sm">
              <span className="font-semibold">{canAffordCount} recompensa(s)</span>{" "}
              ya están a tu alcance. Disfrútala: para eso las ganaste.
            </p>
          </CardContent>
        </Card>
      )}

      {rewards.length === 0 ? (
        <div className="grid gap-3 rounded-xl border border-dashed p-10 text-center">
          <Gift className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">Tu catálogo está vacío</p>
          <p className="mx-auto max-w-md text-sm text-muted-foreground">
            Añade lo que de verdad te apetezca: una cena, un día libre, ese
            juego que esperas… Ponle precio en CR y trabaja para ello.
          </p>
          <Button className="mx-auto mt-2" onClick={() => setCreateOpen(true)}>
            <Gift className="mr-1 size-4" aria-hidden />
            Añadir la primera
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {available.map((r) => (
            <Card
              key={r.id}
              className={cn(
                "grid content-start",
                r.unlocked && "border-purple-500/40",
              )}
            >
              <CardContent className="grid gap-3 py-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold leading-snug">{r.title}</p>
                  <Badge variant="outline" className="shrink-0 text-[10px]">
                    {TYPE_LABELS[r.type]}
                  </Badge>
                </div>
                {r.description && (
                  <p className="line-clamp-2 text-sm text-muted-foreground">
                    {r.description}
                  </p>
                )}
                <p className="text-2xl font-bold tabular-nums">
                  {r.cost_cr.toLocaleString("es")}
                  <span className="text-sm font-normal text-muted-foreground"> CR</span>
                </p>
                <Button
                  variant={r.unlocked ? "default" : "outline"}
                  disabled={!r.unlocked}
                  onClick={() => setRedeemTarget(r)}
                  className={cn(r.unlocked && "bg-purple-600 hover:bg-purple-700")}
                >
                  {r.unlocked ? (
                    <>
                      <Gift className="mr-1 size-4" aria-hidden />
                      Canjear
                    </>
                  ) : (
                    <>
                      <Lock className="mr-1 size-4" aria-hidden />
                      Bloqueado
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {redeemed.length > 0 && (
        <div className="grid gap-3">
          <h2 className="text-sm font-semibold text-muted-foreground">
            Historial de canjes ({redeemed.length})
          </h2>
          <div className="grid gap-2">
            {redeemed.map((r) => (
              <Card key={r.id} className="opacity-75">
                <CardContent className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium line-through">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.cost_cr.toLocaleString("es")} CR canjeados
                    </p>
                  </div>
                  <Badge variant="secondary" className="shrink-0">
                    Canjeada
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}

      <CreateRewardDialog open={createOpen} onOpenChange={setCreateOpen} />
      {redeemTarget && (
        <RedeemDialog reward={redeemTarget} onClose={() => setRedeemTarget(null)} />
      )}
    </div>
  );
}

function CreateRewardDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [type, setType] = useState<RewardType>("custom");

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<z.input<typeof createRewardSchema>, unknown, CreateRewardInput>({
    resolver: zodResolver(createRewardSchema),
    defaultValues: { title: "", description: "", image_url: "", type: "custom", cost_cr: undefined },
  });

  async function onSubmit(values: CreateRewardInput) {
    setPending(true);
    try {
      const res = await fetch("/api/rewards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...values, type }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "No se pudo crear");
      toast.success("Recompensa añadida al catálogo");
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nueva recompensa</DialogTitle>
          <DialogDescription>
            Algo que te motive de verdad. Sé generoso: es tu economía.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="r-title">Título *</Label>
            <Input id="r-title" placeholder="Ej.: Cena en ese restaurante japonés" {...register("title")} />
            {errors.title && <p className="text-sm text-destructive">{errors.title.message}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="r-desc">Descripción</Label>
            <Input id="r-desc" placeholder="Detalles (opcional)" {...register("description")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="r-cost">Coste en CR *</Label>
              <Input
                id="r-cost"
                type="number"
                min={1}
                placeholder="200"
                {...register("cost_cr", { valueAsNumber: true })}
              />
              {errors.cost_cr && (
                <p className="text-sm text-destructive">{errors.cost_cr.message}</p>
              )}
            </div>
            <div className="grid gap-2">
              <Label>Tipo</Label>
              <Select value={type} onValueChange={(v) => setType(v as RewardType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(TYPE_LABELS) as RewardType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {TYPE_LABELS[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Añadir
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RedeemDialog({
  reward,
  onClose,
}: {
  reward: RewardView
  onClose: () => void
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function redeem() {
    setPending(true);
    try {
      const res = await fetch(`/api/rewards/${reward.id}/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "No se pudo canjear");
      toast.success(`Disfruta: ${reward.title} 🎉`, {
        description: `−${reward.cost_cr} CR descontados de tu saldo.`,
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
          <DialogTitle>Canjear «{reward.title}»</DialogTitle>
          <DialogDescription>
            Se descontarán {reward.cost_cr.toLocaleString("es")} CR de tu saldo
            disponible. Esta acción no se puede deshacer.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Mejor no
          </Button>
          <Button onClick={redeem} disabled={pending} className="bg-purple-600 hover:bg-purple-700">
            {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
            <Gift className="size-4" aria-hidden />
            Canjear ahora
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
