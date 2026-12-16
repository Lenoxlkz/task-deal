"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Gem, Lock, PackageOpen, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import type {
  ChestStatus,
  CollectionItem,
  Difficulty,
  UserItem,
} from "@/lib/database.types";

// -- Rarezas -----------------------------------------------------------------

const RARITY_ORDER = ["comun", "raro", "epico", "legendario"] as const;

const RARITY_META: Record<
  string,
  { label: string; ring: string; text: string; bg: string }
> = {
  comun: {
    label: "Común",
    ring: "border-border",
    text: "text-foreground",
    bg: "bg-muted/40",
  },
  raro: {
    label: "Raro",
    ring: "border-sky-500/40",
    text: "text-sky-600 dark:text-sky-400",
    bg: "bg-sky-500/5",
  },
  epico: {
    label: "Épico",
    ring: "border-purple-500/40",
    text: "text-purple-600 dark:text-purple-400",
    bg: "bg-purple-500/5",
  },
  legendario: {
    label: "Legendario",
    ring: "border-amber-500/50",
    text: "text-amber-600 dark:text-amber-400",
    bg: "bg-amber-500/5",
  },
};

// -- Jardín ------------------------------------------------------------------

const TREE_BY_DIFFICULTY: Record<Difficulty, string> = {
  easy: "🌱",
  normal: "🌿",
  hard: "🎋",
  advanced: "🌲",
  epic: "🌳",
};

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
}: {
  status: ChestStatus;
  catalog: CollectionItem[];
  owned: UserItem[];
  trees: TreeInfo[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(status.pending);
  const [items, setItems] = useState<Record<string, UserItem>>(() =>
    Object.fromEntries(owned.map((i) => [i.item_key, i])),
  );
  const [opening, setOpening] = useState(false);
  const [revealed, setRevealed] = useState<CollectionItem | null>(null);

  const ownedCount = Object.keys(items).length;
  const pct = catalog.length > 0 ? Math.round((ownedCount / catalog.length) * 100) : 0;
  const streak = useMemo(
    () => weekStreak(trees.map((t) => t.completedAt)),
    [trees],
  );
  const earlyTrees = trees.filter((t) => t.early).length;

  async function openChest() {
    if (opening || pending <= 0) return;
    setOpening(true);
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
        setRevealed(meta);
        if (meta.rarity === "legendario" || meta.rarity === "epico") {
          toast.success(`¡${RARITY_META[meta.rarity].label}: ${meta.name}!`);
        }
      }
      router.refresh();
    } catch {
      toast.error("No se pudo abrir el cofre. Intenta de nuevo.");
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
                "text-5xl leading-none transition-transform",
                opening && "animate-bounce",
                pending > 0 && "drop-shadow-[0_0_12px_rgba(245,158,11,0.45)]",
              )}
            >
              {pending > 0 ? "🎁" : "📦"}
            </span>
            <div>
              <p className="font-semibold">
                {pending > 0
                  ? `${pending} ${pending === 1 ? "cofre por abrir" : "cofres por abrir"}`
                  : "Sin cofres pendientes"}
              </p>
              <p className="text-sm text-muted-foreground">
                {pending > 0
                  ? "Ganas uno por cada contrato completado."
                  : "Completa un contrato para ganar el siguiente."}
              </p>
            </div>
          </div>
          <Button
            size="lg"
            disabled={opening || pending <= 0}
            onClick={openChest}
            className="gap-2"
          >
            <PackageOpen className="size-4" aria-hidden />
            {opening ? "Abriendo…" : "Abrir cofre"}
          </Button>
        </CardContent>

        {/* Revelado */}
        {revealed && (
          <div
            className={cn(
              "flex animate-in zoom-in-95 items-center gap-4 border-t px-6 py-5 duration-500",
              RARITY_META[revealed.rarity]?.bg,
            )}
          >
            <span
              aria-hidden
              className={cn(
                "text-4xl leading-none",
                revealed.rarity === "legendario" &&
                  "drop-shadow-[0_0_14px_rgba(245,158,11,0.7)]",
              )}
            >
              {revealed.icon}
            </span>
            <div>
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
