import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Coins,
  FileSignature,
  Gem,
  Gift,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { economy, DIFFICULTY_LABELS } from "@/lib/economy";
import { getProfile, getWallet, listGoals } from "@/lib/services/goals";
import { listActivity } from "@/lib/services/goals";
import { listContracts, sweepExpired } from "@/lib/services/contracts";
import { listRewards } from "@/lib/services/rewards";
import { chestStatus } from "@/lib/services/collection";
import { petState } from "@/lib/services/pets";
import type { ContractStatus } from "@/lib/database.types";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Panel" };

/** Página principal: snapshot de todo el sistema económico del usuario. */
export default async function DashboardPage() {
  await connection();
  // Barrido de vencidos + avisos antes de leer (mejor UX, coste bajo).
  await sweepExpired();

  const [profile, wallet, contracts, goals, rewards, activity, chests, pet] = await Promise.all([
    getProfile(),
    getWallet(),
    listContracts(),
    listGoals(),
    listRewards(),
    listActivity(8),
    chestStatus(),
    petState(),
  ]);

  const prog = economy.progression(profile.xp_total);
  const activeStatuses: ContractStatus[] = ["available", "in_progress", "in_review"];
  const active = contracts.filter((c) => activeStatuses.includes(c.status));
  const drafts = contracts.filter((c) => c.status === "draft");
  const activeGoals = goals.filter((g) => g.status === "active" || g.status === "paused");
  const redeemable = rewards.filter((r) => r.unlocked).length;

  // Próximos vencimientos (48h)
  const now = Date.now();
  const soon = active
    .filter((c) => c.deadline_at && new Date(c.deadline_at).getTime() - now < 48 * 3600_000)
    .slice(0, 3);

  return (
    <div className="grid gap-6">
      {/* Progresión + mascota */}
      <Card className="overflow-hidden">
        <CardContent className="grid gap-4 sm:grid-cols-[1fr_auto_auto] sm:items-center">
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="gap-1">
                <Trophy className="size-3" aria-hidden />
                {prog.rank}
              </Badge>
              <Badge variant="secondary" className="gap-1">
                <Zap className="size-3" aria-hidden />
                Nivel {prog.level}
              </Badge>
              {prog.nextRank && (
                <span className="text-xs text-muted-foreground">
                  Siguiente rango: {prog.nextRank.name} (nivel {prog.nextRank.minLevel})
                </span>
              )}
            </div>
            <div className="flex items-baseline gap-2">
              <p className="text-2xl font-bold tabular-nums">
                {prog.xpInLevel.toLocaleString("es")}
                <span className="text-sm font-normal text-muted-foreground">
                  {" "}/ {prog.xpForNext.toLocaleString("es")} XP
                </span>
              </p>
            </div>
            <Progress value={prog.progressPct} aria-label={`Progreso al nivel ${prog.level + 1}: ${prog.progressPct}%`} />
          </div>

          {/* Mascota: chip discreto con su etapa y la racha que la alimenta */}
          {pet.pet && (
            <Link
              href="/dashboard/coleccion"
              title={`${pet.pet.name} · alimentada por tu racha de ${pet.streak ?? 0} ${pet.streak === 1 ? "semana" : "semanas"}`}
              className="group grid place-items-center gap-1 rounded-xl border bg-muted/30 px-4 py-3 transition-colors hover:bg-muted/60"
            >
              <span aria-hidden className="text-3xl leading-none">
                {pet.icons?.[pet.stage ?? "baby"] ?? "🐾"}
              </span>
              <span className="max-w-20 truncate text-xs font-medium">
                {pet.pet.name}
              </span>
              <span className="text-[10px] text-muted-foreground">
                racha {pet.streak ?? 0} sem
              </span>
            </Link>
          )}

          <div className="flex gap-3 sm:flex-col">
            <div className="rounded-lg border bg-muted/50 px-4 py-3 text-center">
              <p className="text-xs text-muted-foreground">Disponible</p>
              <p className="text-xl font-bold text-amber-600 dark:text-amber-400">
                {wallet.available_cr.toLocaleString("es")}
              </p>
              <p className="text-[10px] text-muted-foreground">CR</p>
            </div>
            <div className="rounded-lg border bg-muted/50 px-4 py-3 text-center">
              <p className="text-xs text-muted-foreground">Reservado</p>
              <p className="text-xl font-bold text-sky-600 dark:text-sky-400">
                {wallet.allocated_cr.toLocaleString("es")}
              </p>
              <p className="text-[10px] text-muted-foreground">CR</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Avisos */}
      {soon.length > 0 && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="flex flex-wrap items-center gap-3">
            <CalendarClock className="size-5 text-amber-600 dark:text-amber-400" aria-hidden />
            <p className="flex-1 text-sm">
              <span className="font-semibold">
                {soon.length === 1
                  ? `«${soon[0].title}»`
                  : `${soon.length} contratos`}{" "}
                vencen en menos de 48 h.
              </span>
            </p>
            <Button size="sm" variant="outline" asChild>
              <Link href="/dashboard/contratos">Ver contratos</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Accesos rápidos */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <QuickLink
          href="/dashboard/contratos"
          icon={FileSignature}
          title={`${active.length} activos`}
          subtitle={`${drafts.length} borradores`}
        />
        <QuickLink
          href="/dashboard/objetivos"
          icon={Target}
          title={`${activeGoals.length} objetivos`}
          subtitle="financiados con CR"
        />
        <QuickLink
          href="/dashboard/recompensas"
          icon={Gift}
          title={`${rewards.filter((r) => r.status === "available").length} recompensas`}
          subtitle={`${redeemable} a tu alcance`}
        />
        <QuickLink
          href="/dashboard/coleccion"
          icon={Gem}
          title={
            chests.pending > 0
              ? `${chests.pending} ${chests.pending === 1 ? "cofre" : "cofres"}`
              : "Colección"
          }
          subtitle={
            chests.pending > 0
              ? "¡ábrelos!"
              : `${chests.earned} ${chests.earned === 1 ? "árbol plantado" : "árboles plantados"}`
          }
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Contratos activos */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">Contratos en marcha</CardTitle>
            <Button size="sm" variant="ghost" asChild>
              <Link href="/dashboard/contratos">
                Ver todos
                <ArrowRight className="ml-1 size-3.5" aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="grid gap-2">
            {active.length === 0 && (
              <EmptyState
                text="Sin contratos activos."
                href="/dashboard/contratos"
                cta="Nuevo contrato"
              />
            )}
            {active.slice(0, 5).map((c) => {
              const done = c.milestones.filter((m) => m.status === "completed").length;
              const total = c.milestones.length;
              return (
                <Link
                  key={c.id}
                  href={`/dashboard/contratos/${c.id}`}
                  className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {DIFFICULTY_LABELS[c.difficulty]} · {c.base_cr} CR ·{" "}
                      {c.deadline_at
                        ? new Date(c.deadline_at).toLocaleDateString("es", {
                            day: "numeric",
                            month: "short",
                          })
                        : "sin límite"}
                    </p>
                  </div>
                  {total > 0 && (
                    <Badge variant="outline" className="shrink-0 gap-1">
                      <CheckCircle2 className="size-3" aria-hidden />
                      {done}/{total}
                    </Badge>
                  )}
                </Link>
              );
            })}
          </CardContent>
        </Card>

        {/* Objetivos */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-base">Objetivos</CardTitle>
            <Button size="sm" variant="ghost" asChild>
              <Link href="/dashboard/objetivos">
                Ver todos
                <ArrowRight className="ml-1 size-3.5" aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="grid gap-3">
            {activeGoals.length === 0 && (
              <EmptyState
                text="Sin objetivos aún."
                href="/dashboard/objetivos"
                cta="Crear objetivo"
              />
            )}
            {activeGoals.slice(0, 4).map((g) => {
              const pct = Math.min(100, Math.round((g.allocated_cr / g.target_cr) * 100));
              return (
                <Link
                  key={g.id}
                  href="/dashboard/objetivos"
                  className="grid gap-1.5 rounded-lg border p-3 transition-colors hover:bg-muted/50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium">{g.title}</p>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {g.allocated_cr.toLocaleString("es")} / {g.target_cr.toLocaleString("es")} CR
                    </span>
                  </div>
                  <Progress value={pct} aria-label={`Objetivo ${g.title}: ${pct}%`} />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Actividad reciente */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Actividad reciente</CardTitle>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Sin movimientos aún.
            </p>
          ) : (
            <ul className="grid gap-1">
              {activity.map((a, i) => (
                <li
                  key={`${a.occurred_at}-${i}`}
                  className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0" aria-hidden>
                      {ACTIVITY_ICONS[a.kind] ?? <Sparkles className="size-4" />}
                    </span>
                    <span className="truncate">{a.title}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    {a.amount_cr != null && a.amount_cr !== 0 && (
                      <span className={a.amount_cr > 0 ? "font-medium text-emerald-600 dark:text-emerald-400" : "font-medium text-destructive"}>
                        {a.amount_cr > 0 ? "+" : ""}
                        {a.amount_cr} CR
                      </span>
                    )}
                    <time dateTime={a.occurred_at}>
                      {new Date(a.occurred_at).toLocaleDateString("es", {
                        day: "numeric",
                        month: "short",
                      })}
                    </time>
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

const ACTIVITY_ICONS: Record<string, React.ReactNode> = {
  contract_completed: <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />,
  milestone_completed: <CheckCircle2 className="size-4 text-sky-600 dark:text-sky-400" />,
  reward_redeemed: <Gift className="size-4 text-purple-600 dark:text-purple-400" />,
  goal_completed: <Target className="size-4 text-amber-600 dark:text-amber-400" />,
  achievement_unlocked: <Trophy className="size-4 text-yellow-600 dark:text-yellow-400" />,
};

function QuickLink({
  href,
  icon: Icon,
  title,
  subtitle,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/50"
    >
      <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden />
      </div>
      <div className="min-w-0">
        <p className="truncate font-semibold">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{subtitle}</p>
      </div>
      <ArrowRight
        className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

function EmptyState({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <div className="grid gap-3 rounded-lg border border-dashed p-6 text-center">
      <p className="text-sm text-muted-foreground">{text}</p>
      <Button size="sm" asChild className="mx-auto">
        <Link href={href}>
          <Coins className="mr-1 size-3.5" aria-hidden />
          {cta}
        </Link>
      </Button>
    </div>
  );
}
