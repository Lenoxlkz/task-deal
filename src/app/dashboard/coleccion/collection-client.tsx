"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Gem, Lock, PackageOpen, Pencil, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Button as BitButton } from "@/components/ui/8bit/button";
import { PixelPet } from "@/components/pixel-pet";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type {
  ChestStatus,
  CollectionItem,
  Difficulty,
  PetSpecies,
  PetState,
  UserItem,
} from "@/lib/database.types";

// -- Rarezas -----------------------------------------------------------------

const RARITY_ORDER = ["comun", "raro", "epico", "legendario"] as const;

const RARITY_META: Record<
  string,
  { label: string; ring: string; text: string; bg: string; glow: string }
> = {
  comun: {
    label: "Común",
    ring: "border-border",
    text: "text-foreground",
    bg: "bg-muted/40",
    glow: "rgba(100, 116, 139, 0.35)",
  },
  raro: {
    label: "Raro",
    ring: "border-sky-500/40",
    text: "text-sky-600 dark:text-sky-400",
    bg: "bg-sky-500/5",
    glow: "rgba(14, 165, 233, 0.5)",
  },
  epico: {
    label: "Épico",
    ring: "border-purple-500/40",
    text: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-500/5",
    glow: "rgba(168, 85, 247, 0.55)",
  },
  legendario: {
    label: "Legendario",
    ring: "border-amber-500/50",
    text: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-500/5",
    glow: "rgba(245, 158, 11, 0.7)",
  },
};

// -- Jardín ------------------------------------------------------------------

export type TreeInfo = {
  id: string;
  emoji: string;
  early: boolean;
  completedAt: string;
};

function weekStreak(dates: string[]): number {
  const weeks = new Set(
    dates.map((iso) => {
      const d = new Date(iso);
      const day = (d.getUTCDay() + 6) % 7; // lunes = 0, como date_trunc('week')
      d.setUTCDate(d.getUTCDate() - day);
      return d.toISOString().slice(0, 10);
    }),
  );
  const cur = new Date();
  const day = (cur.getUTCDay() + 6) % 7;
  cur.setUTCDate(cur.getUTCDate() - day);
  const key = (d: Date) => d.toISOString().slice(0, 10);

  // Saltar semanas vacías iniciales (mismo criterio que get_analytics).
  let guard = 0;
  while (guard < 52 && !weeks.has(key(cur))) {
    cur.setUTCDate(cur.getUTCDate() - 7);
    guard++;
  }
  let streak = 0;
  while (weeks.has(key(cur))) {
    streak++;
    cur.setUTCDate(cur.getUTCDate() - 7);
  }
  return streak;
}

// -- Componente principal ------------------------------------------------------

export function CollectionView({
  status,
  catalog,
  owned,
  trees,
  pet,
  species,
}: {
  status: ChestStatus;
  catalog: CollectionItem[];
  owned: UserItem[];
  trees: TreeInfo[];
  pet: PetState;
  species: PetSpecies[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(status.pending);
  const [items, setItems] = useState<Record<string, UserItem>>(() =>
    Object.fromEntries(owned.map((i) => [i.item_key, i])),
  );
  const [opening, setOpening] = useState(false);
  const [phase, setPhase] = useState<"idle" | "shake" | "reveal">("idle");
  const [revealed, setRevealed] = useState<CollectionItem | null>(null);
  const [errorShake, setErrorShake] = useState(false);

  const ownedCount = Object.keys(items).length;
  const pct = catalog.length > 0 ? Math.round((ownedCount / catalog.length) * 100) : 0;
  const streak = useMemo(
    () => weekStreak(trees.map((t) => t.completedAt)),
    [trees],
  );
  const earlyTrees = trees.filter((t) => t.early).length;

  // Coordinación de la animación: shake (600 ms) → revelado.
  const openTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (openTimer.current) clearTimeout(openTimer.current);
  }, []);

  async function openChest() {
    if (opening || pending <= 0) return;
    setOpening(true);
    setPhase("shake");
    setRevealed(null);
    try {
      const res = await fetch("/api/collection/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? "No se pudo abrir el cofre.");
        setPhase("idle");
        return;
      }
      const item = data.item as { item_key: string };
      setPending(data.pending);
      const meta = catalog.find((c) => c.item_key === item.item_key);
      if (meta) {
        setItems((prev) => ({
          ...prev,
          [meta.item_key]: {
            id: meta.item_key,
            user_id: "",
            item_key: meta.item_key,
            rarity: meta.rarity,
            source: "chest",
            acquired_at: new Date().toISOString(),
          },
        }));
        // El cofre termina de sacudirse antes de revelar la pieza.
        openTimer.current = setTimeout(() => {
          setRevealed(meta);
          setPhase("reveal");
          if (meta.rarity === "legendario" || meta.rarity === "epico") {
            toast.success(`¡${RARITY_META[meta.rarity].label}: ${meta.name}!`);
          }
        }, 550);
      } else {
        setPhase("idle");
      }
      router.refresh();
    } catch {
      toast.error("No se pudo abrir el cofre. Intenta de nuevo.");
      setPhase("idle");
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Colección</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {ownedCount}/{catalog.length} piezas · {pct}%
          </p>
        </div>
        <div className="w-40">
          <Progress value={pct} aria-label={`Colección: ${pct}%`} />
        </div>
      </div>

      {/* Mascota */}
      <PetCard pet={pet} species={species} streakFromTrees={streak} />

      {/* Cofres */}
      <Card
        className={cn(
          "overflow-hidden",
          pending > 0 && "border-amber-500/40 bg-amber-500/5",
        )}
      >
        <CardContent className="flex flex-wrap items-center justify-between gap-6 py-6">
          <div className="flex items-center gap-4">
            <span
              aria-hidden
              className={cn(
                "text-5xl leading-none select-none",
                // Fase 1: el cofre se sacude con ganas…
                phase === "shake" && "td-chest-shake",
                // …fase 2: destello del color de la rareza revelada.
                phase === "reveal" && "td-chest-pop",
                phase === "idle" && pending > 0 && "drop-shadow-[0_0_12px_rgba(245,158,11,0.45)]",
              )}
              style={
                phase === "reveal" && revealed
                  ? { filter: `drop-shadow(0 0 16px ${RARITY_META[revealed.rarity]?.glow})` }
                  : undefined
              }
            >
              {phase === "reveal" && revealed ? revealed.icon : pending > 0 ? "🎁" : "📦"}
            </span>
            <div>
              <p className="font-semibold">
                {pending > 0
                  ? `${pending} ${pending === 1 ? "cofre por abrir" : "cofres por abrir"}`
                  : "Sin cofres pendientes"}
              </p>
              <p className="text-sm text-muted-foreground">
                {pending > 0
                  ? phase === "shake"
                    ? "Abriendo…"
                    : "Ganas uno por cada contrato completado."
                  : "Completa un contrato para ganar el siguiente."}
              </p>
            </div>
          </div>
          <BitButton
            type="button"
            size="lg"
            disabled={opening || pending <= 0}
            onClick={openChest}
            className={cn(errorShake && "td-shake-once")}
          >
            {opening ? "Abriendo…" : "Abrir cofre"}
          </BitButton>
        </CardContent>

        {/* Revelado */}
        {revealed && phase === "reveal" && (
          <div
            className={cn(
              "td-reveal-row flex items-center gap-4 border-t px-6 py-5",
              RARITY_META[revealed.rarity]?.bg,
            )}
          >
            <span
              aria-hidden
              className="td-pop-in text-4xl leading-none"
              style={{
                filter: `drop-shadow(0 0 14px ${RARITY_META[revealed.rarity]?.glow})`,
              }}
            >
              {revealed.icon}
            </span>
            <div className="td-pop-in">
              <p className={cn("font-bold", RARITY_META[revealed.rarity]?.text)}>
                {revealed.name}
              </p>
              <p className="text-xs text-muted-foreground">
                {RARITY_META[revealed.rarity]?.label} · añadido a tu colección
              </p>
            </div>
          </div>
        )}
      </Card>

      {/* Jardín */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sprout className="size-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
            Jardín
          </CardTitle>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span>
              <strong className="text-foreground">{trees.length}</strong> árboles
            </span>
            <span>
              <strong className="text-foreground">{earlyTrees}</strong> dorados
            </span>
            <span>
              <strong className="text-foreground">{streak}</strong>{" "}
              {streak === 1 ? "semana" : "semanas"} de racha
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {trees.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Cada contrato completado planta un árbol.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                {trees.slice(0, 80).map((t) => (
                  <span
                    key={t.id}
                    title={t.early ? "Completado antes de tiempo" : undefined}
                    aria-hidden
                    className={cn(
                      "grid size-10 place-items-center rounded-lg border bg-card text-xl leading-none transition-transform hover:scale-110",
                      t.early
                        ? "border-amber-500/50 drop-shadow-[0_0_8px_rgba(245,158,11,0.55)]"
                        : "border-transparent",
                    )}
                  >
                    {t.emoji}
                  </span>
                ))}
                {trees.length > 80 && (
                  <span className="grid size-10 place-items-center rounded-lg border border-dashed text-xs text-muted-foreground">
                    +{trees.length - 80}
                  </span>
                )}
              </div>
              <p className="mt-3 text-[11px] text-muted-foreground">
                🌱 fácil · 🌿 normal · 🎋 difícil · 🌲 avanzado · 🌳 épico · dorado =
                terminado antes de tiempo
              </p>
            </>
          )}
        </CardContent>
      </Card>

      {/* Colección por rareza */}
      {RARITY_ORDER.map((rarity) => {
        const group = catalog.filter((c) => c.rarity === rarity);
        if (group.length === 0) return null;
        const got = group.filter((c) => items[c.item_key]).length;
        return (
          <Card key={rarity}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle
                className={cn("text-sm font-semibold", RARITY_META[rarity]?.text)}
              >
                {RARITY_META[rarity]?.label}
              </CardTitle>
              <span className="text-xs text-muted-foreground tabular-nums">
                {got}/{group.length}
              </span>
            </CardHeader>
            <CardContent className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
              {group.map((c) => {
                const has = Boolean(items[c.item_key]);
                return (
                  <div
                    key={c.item_key}
                    title={has ? c.name : "Pendiente"}
                    className={cn(
                      "grid aspect-square place-items-center gap-1 rounded-xl border p-2 text-center transition-colors",
                      has
                        ? cn(RARITY_META[rarity]?.ring, RARITY_META[rarity]?.bg)
                        : "border-dashed",
                    )}
                  >
                    {has ? (
                      <>
                        <span aria-hidden className="text-2xl leading-none">
                          {c.icon}
                        </span>
                        <span className="w-full truncate text-[10px] text-muted-foreground">
                          {c.name}
                        </span>
                      </>
                    ) : (
                      <Lock className="size-4 text-muted-foreground/50" aria-hidden />
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        );
      })}

      {/* Nota discreta */}
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Gem className="size-3.5" aria-hidden />
        Los cofres no gastan CR ni XP: son el premio por cumplir contratos.
      </p>
    </div>
  );
}

// -- Mascota -------------------------------------------------------------------

const STAGE_LABEL: Record<string, string> = {
  baby: "Cría",
  juvenile: "Joven",
  adult: "Adulta",
};

function PetCard({
  pet,
  species,
  streakFromTrees,
}: {
  pet: PetState;
  species: PetSpecies[];
  streakFromTrees: number;
}) {
  const router = useRouter();
  const [state, setState] = useState(pet);
  const [busy, setBusy] = useState(false);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [adoptOpen, setAdoptOpen] = useState(false);

  const hasPet = Boolean(state.pet);
  // Sprite pixel-art animado (8-bit) de la especie/etapa actual.
  const petSprite = state.pet?.species_key ?? state.pet?.species;
  const streak = state.streak ?? streakFromTrees;

  // Crecimiento a la etapa siguiente (progresión de la racha).
  const nextAt = state.stage === "baby" ? 2 : state.stage === "juvenile" ? 4 : null;
  const growth = state.growth ?? 0;

  async function adopt(sp: PetSpecies) {
    if (busy) return;
    setBusy(true);
    try {
      const petName = name.trim() || sp.name;
      const res = await fetch("/api/pets/adopt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ species_key: sp.species_key, name: petName }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? "No se pudo adoptar.");
        return;
      }
      toast.success(`¡${petName} se une a ti!`);
      setAdoptOpen(false);
      router.refresh();
    } catch {
      toast.error("No se pudo adoptar. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function feed() {
    if (busy || !state.can_feed) return;
    setBusy(true);
    try {
      const res = await fetch("/api/pets/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idempotency_key: crypto.randomUUID() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? "No se pudo alimentar.");
        return;
      }
      toast.success(`Ñam ñam · −${data.cost} CR`);
      router.refresh();
    } catch {
      toast.error("No se pudo alimentar. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function rename() {
    if (busy || !state.pet) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast.error("Mínimo 2 caracteres");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/pets/rename", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data?.error?.message ?? "No se pudo renombrar.");
        return;
      }
      setState((s) => (s.pet ? { ...s, pet: { ...s.pet, name: trimmed } } : s));
      setNaming(false);
      toast.success("Nombre actualizado");
    } catch {
      toast.error("No se pudo renombrar. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  // -- Sin mascota: adopción ----------------------------------------------------
  if (!hasPet) {
    return (
      <Card className="border-dashed">
        <CardContent className="grid gap-4 py-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span aria-hidden className="text-5xl leading-none">
                🥚
              </span>
              <div>
                <p className="font-semibold">Todavía no tienes mascota</p>
                <p className="text-sm text-muted-foreground">
                  Adopta una: crece cuando mantienes la racha semanal.
                </p>
              </div>
            </div>
            {/* Botón 8-bit: la mascota es el rincón retro de la colección. */}
            <BitButton type="button" onClick={() => setAdoptOpen(true)}>
              Adoptar
            </BitButton>
          </div>
        </CardContent>

        <Dialog open={adoptOpen} onOpenChange={setAdoptOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Elige a tu compañero</DialogTitle>
            </DialogHeader>
            <div className="grid gap-2">
              <Input
                placeholder="Su nombre (opcional)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
              />
              <div className="grid max-h-72 grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
                {species.map((sp) => (
                  <button
                    key={sp.species_key}
                    onClick={() => adopt(sp)}
                    disabled={busy}
                    className="grid gap-1 rounded-xl border p-3 text-center transition-colors hover:bg-muted/50 disabled:opacity-50"
                  >
                    <span className="mx-auto">
                      <PixelPet
                        species={sp.species_key}
                        stage="adult"
                        size={44}
                        title={sp.name}
                      />
                    </span>
                    <span className="text-xs font-medium">{sp.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </Card>
    );
  }

  // -- Con mascota ---------------------------------------------------------------
  return (
    <Card>
      <CardContent className="grid gap-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <PixelPet
              species={petSprite ?? "gato"}
              stage={state.stage ?? "baby"}
              size={72}
              title={`${state.pet?.species} · ${STAGE_LABEL[state.stage ?? "baby"]}`}
            />
            <div>
              <p className="flex items-center gap-2 font-semibold">
                {state.pet?.name}
                <button
                  onClick={() => {
                    setName(state.pet?.name ?? "");
                    setNaming(true);
                  }}
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  aria-label="Renombrar mascota"
                >
                  <Pencil className="size-3.5" aria-hidden />
                </button>
              </p>
              <p className="text-sm text-muted-foreground">
                {state.pet?.species} · {STAGE_LABEL[state.stage ?? "baby"]}
                {state.pet?.fed_count ? ` · ${state.pet.fed_count} comidas` : ""}
              </p>
            </div>
          </div>
          <BitButton
            type="button"
            variant="outline"
            onClick={feed}
            disabled={busy || !state.can_feed}
          >
            🍎 Alimentar{state.feed_cost ? ` · ${state.feed_cost} CR` : ""}
          </BitButton>
        </div>

        {/* Crecimiento por racha */}
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Crece con tu racha: <strong className="text-foreground">{streak}</strong>{" "}
              {streak === 1 ? "semana" : "semanas"}
            </span>
            <span>
              {nextAt
                ? `Etapa ${STAGE_LABEL[state.stage ?? "baby"]} → ${STAGE_LABEL[state.stage === "baby" ? "juvenile" : "adult"]} en ${Math.max(nextAt - streak, 0)}`
                : "¡Etapa máxima!"}
            </span>
          </div>
          <Progress
            value={nextAt ? growth : 100}
            aria-label={`Crecimiento de la mascota: ${nextAt ? growth : 100}%`}
          />
        </div>
      </CardContent>

      {/* Renombrar */}
      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Renombrar a {state.pet?.name}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={24}
              placeholder="Nuevo nombre"
              autoFocus
            />
            <BitButton type="button" onClick={rename} disabled={busy}>
              Guardar
            </BitButton>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
