import type { Metadata } from "next";
import { Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { economy } from "@/lib/economy";
import { getProfile } from "@/lib/services/goals";
import { listAchievements } from "@/lib/services/rewards";
import { cn } from "@/lib/utils";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Progresión" };

export default async function ProgressionPage() {
  await connection();
  const [profile, achievements] = await Promise.all([
    getProfile(),
    listAchievements(),
  ]);

  const prog = economy.progression(profile.xp_total);
  const unlocked = achievements.filter((a) => a.unlocked_at).length;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Progresión</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          La XP nunca se gasta.
        </p>
      </div>

      {/* Nivel actual */}
      <Card>
        <CardContent className="grid gap-5 sm:grid-cols-[1fr_auto] sm:items-center">
          <div className="grid gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-1.5 px-3 py-1 text-sm">
                <Trophy className="size-3.5" aria-hidden />
                {prog.rank}
              </Badge>
              <span className="text-sm text-muted-foreground">
                Nivel {prog.level}
              </span>
            </div>
            <div>
              <p className="text-3xl font-bold tabular-nums">
                {prog.xpTotal.toLocaleString("es")} <span className="text-base font-normal text-muted-foreground">XP totales</span>
              </p>
            </div>
            <div className="grid gap-1.5">
              <div className="flex justify-between text-sm text-muted-foreground">
                <span>
                  {prog.xpInLevel.toLocaleString("es")} / {prog.xpForNext.toLocaleString("es")} XP
                </span>
                <span>Faltan {prog.xpRemaining.toLocaleString("es")} para el nivel {prog.level + 1}</span>
              </div>
              <Progress value={prog.progressPct} aria-label={`Progreso: ${prog.progressPct}%`} />
            </div>
            {prog.nextRank && (
              <p className="text-xs text-muted-foreground">
                Siguiente rango <strong>{prog.nextRank.name}</strong> en el nivel{" "}
                {prog.nextRank.minLevel}.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">
            <div className="rounded-xl border bg-muted/40 px-5 py-4 text-center sm:min-w-36">
              <p className="text-3xl font-bold">{profile.level}</p>
              <p className="text-xs text-muted-foreground">Nivel actual</p>
            </div>
            <div className="rounded-xl border bg-muted/40 px-5 py-4 text-center sm:min-w-36">
              <p className="text-3xl font-bold">{unlocked}</p>
              <p className="text-xs text-muted-foreground">Logros / {achievements.length}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Rangos */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Rangos</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {economy.progression(0) && RANKS.map((r) => {
              const reached = profile.level >= r.minLevel
              return (
                <div
                  key={r.name}
                  className={cn(
                    "rounded-xl border p-3 text-center",
                    reached
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "text-muted-foreground",
                  )}
                >
                  <p className="text-sm font-semibold">{r.name}</p>
                  <p className="mt-1 text-xs">Nivel {r.minLevel}+</p>
                  <p className="mt-1 text-[10px]">
                    {reached ? "Alcanzado" : `Faltan ${r.minLevel - profile.level} nivel(es)`}
                  </p>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Logros */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Logros</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {achievements.map((a) => {
            const got = Boolean(a.unlocked_at)
            return (
              <div
                key={a.id}
                className={cn(
                  "flex items-start gap-3 rounded-lg border p-3",
                  got && "border-amber-500/40 bg-amber-500/5",
                )}
              >
                <span className="text-2xl leading-none" aria-hidden>
                  {ACHIEVEMENT_ICONS[a.icon] ?? "🏆"}
                </span>
                <div className="min-w-0">
                  <p className={cn("text-sm font-semibold", !got && "text-muted-foreground")}>
                    {a.name}
                  </p>
                  <p className="text-xs text-muted-foreground">{a.description}</p>
                  {got && (
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      Conseguido el{" "}
                      {new Date(a.unlocked_at!).toLocaleDateString("es", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  )}
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  );
}

const RANKS = [
  { name: "Novato", minLevel: 1 },
  { name: "Operador", minLevel: 6 },
  { name: "Estratega", minLevel: 11 },
  { name: "Ejecutivo", minLevel: 21 },
  { name: "Maestro", minLevel: 36 },
  { name: "Élite", minLevel: 51 },
];

const ACHIEVEMENT_ICONS: Record<string, string> = {
  handshake: "🤝",
  coins: "🪙",
  target: "🎯",
  briefcase: "💼",
  zap: "⚡",
  gift: "🎁",
  eye: "👁️",
  "calendar-check": "📅",
  trophy: "🏆",
};
