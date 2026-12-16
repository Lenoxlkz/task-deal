"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, ArrowRight } from "lucide-react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { toAppError } from "@/lib/errors";
import { economy, DIFFICULTY_LABELS } from "@/lib/economy";
import { createContractSchema, type CreateContractInput } from "@/lib/validations";
import type { Difficulty } from "@/lib/database.types";

const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard", "advanced", "epic"];

export function NewContractForm({
  categories,
  goals,
}: {
  categories: { id: string; name: string }[];
  goals: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");

  // Creación de categoría inline: estado local + POST /api/categories.
  const [catList, setCatList] = useState(categories);
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newCategoryColor, setNewCategoryColor] = useState("#24A875");
  const [catPending, setCatPending] = useState(false);

  async function createCategory() {
    const name = newCategory.trim();
    if (!name || catPending) return;
    setCatPending(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color: newCategoryColor }),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "No se pudo crear la categoría");
      }
      setCatList((prev) => [...prev, body.category]);
      setValue("category_id", body.category.id, { shouldValidate: true });
      setCreatingCategory(false);
      setNewCategory("");
      toast.success(`Categoría «${name}» creada`);
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setCatPending(false);
    }
  }

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<z.input<typeof createContractSchema>, unknown, CreateContractInput>({
    resolver: zodResolver(createContractSchema),
    defaultValues: {
      title: "",
      description: "",
      difficulty: "normal",
      deadline_at: "",
      goal_id: "",
      milestones: [],
    },
  });

  const milestones = useFieldArray({ control, name: "milestones" });

  const reward = economy.rewardFor(difficulty);
  const budgetUsed = milestones.fields.reduce(
    (acc, m) => acc + (m.reward_xp ?? 0) + (m.reward_cr ?? 0),
    0,
  );
  const overBudget = budgetUsed > reward.xp + reward.cr;

  async function onSubmit(values: CreateContractInput) {
    setPending(true);
    try {
      const res = await fetch("/api/contracts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = await res.json();
      if (!res.ok) {
        throw new Error(body?.error?.message ?? "No se pudo crear el contrato");
      }
      toast.success("Contrato creado en borrador", {
        description: "Revísalo y acéptalo cuando estés listo para comprometerte.",
      });
      router.push(`/dashboard/contratos/${body.contract.id}`);
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-5" noValidate>
      {/* Título */}
      <div className="grid gap-2">
        <Label htmlFor="title">¿Qué te comprometes a hacer? *</Label>
        <Input
          id="title"
          placeholder="Ej.: Terminar el capítulo 3 de la tesis"
          {...register("title")}
        />
        {errors.title && (
          <p className="text-sm text-destructive">{errors.title.message}</p>
        )}
      </div>

      {/* Descripción */}
      <div className="grid gap-2">
        <Label htmlFor="description">Detalles (opcional)</Label>
        <Textarea
          id="description"
          rows={3}
          placeholder="Condiciones, criterios de éxito, notas…"
          {...register("description")}
        />
        {errors.description && (
          <p className="text-sm text-destructive">{errors.description.message}</p>
        )}
      </div>

      {/* Dificultad + recompensa en vivo */}
      <div className="grid gap-2">
        <Label>Dificultad *</Label>
        <input type="hidden" {...register("difficulty")} />
        <div className="grid grid-cols-5 gap-2">
          {DIFFICULTIES.map((d) => {
            const r = economy.rewardFor(d);
            const selected = difficulty === d;
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDifficulty(d);
                  setValue("difficulty", d, { shouldValidate: true });
                }}
                className={`rounded-lg border p-2 text-center transition-colors ${
                  selected
                    ? "border-primary bg-primary/10 text-primary"
                    : "hover:bg-muted/50"
                }`}
                aria-pressed={selected}
              >
                <span className="block text-xs font-semibold">{DIFFICULTY_LABELS[d]}</span>
                <span className="mt-1 block text-[11px] text-muted-foreground">
                  {r.cr} CR
                </span>
                <span className="block text-[11px] text-muted-foreground">{r.xp} XP</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Recompensa oficial: <strong>{reward.cr} CR</strong> + <strong>{reward.xp} XP</strong>.
          Completar antes de plazo añade hasta +50 % de CR (bonificación anticipada).
        </p>
      </div>

      {/* Fecha límite */}
      <div className="grid gap-2">
        <Label htmlFor="deadline_at">Fecha límite</Label>
        <Input
          id="deadline_at"
          type="datetime-local"
          {...register("deadline_at")}
        />
        {errors.deadline_at && (
          <p className="text-sm text-destructive">{errors.deadline_at.message}</p>
        )}
        <p className="text-xs text-muted-foreground">
          Sin fecha límite no hay bonificación anticipada (necesita ventana de
          tiempo para medirte).
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Categoría (con creación inline) */}
        <div className="grid gap-2">
          <Label>Categoría</Label>
          {creatingCategory ? (
            <div className="grid gap-2 rounded-lg border p-2">
              <Input
                autoFocus
                placeholder="Nombre (ej.: Estudio)"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                maxLength={40}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setCreatingCategory(false);
                }}
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Color de la categoría"
                  value={newCategoryColor}
                  onChange={(e) => setNewCategoryColor(e.target.value)}
                  className="size-8 cursor-pointer rounded border bg-transparent"
                />
                <Button
                  type="button"
                  size="sm"
                  disabled={!newCategory.trim() || catPending}
                  onClick={createCategory}
                >
                  {catPending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
                  Crear
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setCreatingCategory(false)}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Select onValueChange={(v) => setValue("category_id", v === "none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={catList.length ? "Sin categoría" : "Aún no hay categorías"}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin categoría</SelectItem>
                  {catList.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="justify-start gap-1 text-muted-foreground"
                onClick={() => {
                  setCreatingCategory(true);
                  setNewCategory("");
                }}
              >
                <Plus className="size-3.5" aria-hidden />
                Crear categoría nueva
              </Button>
            </>
          )}
        </div>

        {/* Objetivo vinculado */}
        <div className="grid gap-2">
          <Label>Financiar objetivo</Label>
          {goals.length === 0 ? (
            <div className="rounded-lg border border-dashed p-3 text-sm">
              <p className="text-muted-foreground">
                Aún no tienes objetivos. Crea uno y reserva CR hacia él desde
                su tarjeta.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => router.push("/dashboard/objetivos")}
              >
                Ir a Objetivos
                <ArrowRight className="size-3.5" aria-hidden />
              </Button>
            </div>
          ) : (
            <>
              <Select onValueChange={(v) => setValue("goal_id", v === "none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Ninguno" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Ninguno</SelectItem>
                  {goals.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Vincula el contrato a un objetivo: al completarlo lo verás en
                su progreso. Los CR se reservan desde la tarjeta del objetivo.
              </p>
            </>
          )}
        </div>
      </div>

      {/* Minutos estimados */}
      <div className="grid gap-2">
        <Label htmlFor="estimated_minutes">Minutos estimados (opcional)</Label>
        <Input
          id="estimated_minutes"
          type="number"
          min={1}
          max={10000}
          placeholder="90"
          {...register("estimated_minutes", {
            setValueAs: (v) => (v === "" ? undefined : Number(v)),
          })}
        />
        {errors.estimated_minutes && (
          <p className="text-sm text-destructive">{errors.estimated_minutes.message}</p>
        )}
      </div>

      <Separator />

      {/* Hitos */}
      <div className="grid gap-3">
        <div className="flex items-center justify-between">
          <div>
            <Label>Hitos (opcional)</Label>
            <p className="text-xs text-muted-foreground">
              Divide el contrato y cobra cada parte al completarla. La suma no
              puede superar la recompensa total.
            </p>
          </div>
          <Badge variant={overBudget ? "destructive" : "secondary"} className="shrink-0">
            {budgetUsed} / {reward.xp + reward.cr}
          </Badge>
        </div>

        {milestones.fields.length === 0 && (
          <Button
            type="button"
            variant="outline"
            className="justify-start gap-2 border-dashed"
            onClick={() =>
              milestones.append({ title: "", description: "", reward_xp: 0, reward_cr: 0 })
            }
          >
            <Plus className="size-4" aria-hidden />
            Añadir hito
          </Button>
        )}

        {milestones.fields.map((field, index) => (
          <div key={field.id} className="grid gap-2 rounded-lg border p-3">
            <div className="flex items-center gap-2">
              <Input
                placeholder={`Hito ${index + 1}: p. ej. «Borrador del capítulo»`}
                {...register(`milestones.${index}.title` as const)}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => milestones.remove(index)}
                aria-label="Quitar hito"
              >
                <Trash2 className="size-4 text-destructive" aria-hidden />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-1">
                <Input
                  type="number"
                  min={0}
                  placeholder="XP (0 ok)"
                  {...register(`milestones.${index}.reward_xp` as const, {
                    setValueAs: (v) => (v === "" ? 0 : Number(v)),
                  })}
                />
                {errors.milestones?.[index]?.reward_xp && (
                  <p className="text-xs text-destructive">
                    {errors.milestones[index]?.reward_xp?.message}
                  </p>
                )}
              </div>
              <div className="grid gap-1">
                <Input
                  type="number"
                  min={0}
                  placeholder="CR (0 ok)"
                  {...register(`milestones.${index}.reward_cr` as const, {
                    setValueAs: (v) => (v === "" ? 0 : Number(v)),
                  })}
                />
                {errors.milestones?.[index]?.reward_cr && (
                  <p className="text-xs text-destructive">
                    {errors.milestones[index]?.reward_cr?.message}
                  </p>
                )}
              </div>
            </div>
            {index === milestones.fields.length - 1 &&
              milestones.fields.length < 10 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="justify-start gap-1 text-muted-foreground"
                  onClick={() =>
                    milestones.append({
                      title: "",
                      description: "",
                      reward_xp: 0,
                      reward_cr: 0,
                    })
                  }
                >
                  <Plus className="size-3.5" aria-hidden />
                  Otro hito
                </Button>
              )}
          </div>
        ))}
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancelar
        </Button>
        <Button type="submit" disabled={pending || overBudget}>
          {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
          Crear borrador
        </Button>
      </div>
    </form>
  );
}
