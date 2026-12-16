"use client";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { DIFFICULTY_LABELS } from "@/lib/economy";
import type { Difficulty } from "@/lib/database.types";
import type { Analytics } from "@/lib/database.types";

const MONTHS_ES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  return `${MONTHS_ES[m - 1]} ${String(y).slice(2)}`;
}

export function AnalyticsCharts({ a }: { a: Analytics }) {
  const monthly = (a.months ?? []).map((m) => ({
    mes: monthLabel(m.month),
    ganado: m.cr_earned,
    gastado: m.cr_spent,
    completados: m.completed,
  }));

  const weekly = (a.weeks ?? []).map((w) => ({
    semana: w.week_start
      ? new Date(w.week_start).toLocaleDateString("es", { day: "numeric", month: "short" })
      : "",
    xp: w.xp,
  }));

  const byDifficulty = (a.difficulty ?? []).map((d) => ({
    dificultad: DIFFICULTY_LABELS[d.difficulty as Difficulty] ?? d.difficulty,
    completados: d.completed,
    cr: d.cr_earned,
  }));

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analíticas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {a.streak_weeks > 0 ? `Racha: ${a.streak_weeks} ${a.streak_weeks === 1 ? "semana" : "semanas"} seguidas.` : "Tus números, sin adornos."}
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Tasa de finalización" value={`${a.completion_rate}%`} hint={`${a.completed}/${a.accepted}`} />
        <Kpi label="Completados" value={String(a.completed)} hint={`${a.expired} vencidos · ${a.cancelled} cancelados`} />
        <Kpi label="CR ganados" value={a.cr_earned.toLocaleString("es")} hint={`${a.cr_spent.toLocaleString("es")} gastados`} />
        <Kpi label="XP total" value={a.xp_total.toLocaleString("es")} hint={`Nivel ${a.level} · ${a.rank}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Serie mensual */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">CR por mes (últimos 12)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                  <XAxis
                    dataKey="mes"
                    tick={{ fontSize: 11 }}
                    interval="preserveStartEnd"
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(value, name) => [
                      `${value} CR`,
                      name === "ganado" ? "Ganados" : "Gastados",
                    ]}
                  />
                  <Bar dataKey="ganado" fill="#10b981" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="gastado" fill="#ef4444" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* XP semanal */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">XP por semana (últimas 12)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weekly} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                  <XAxis dataKey="semana" tick={{ fontSize: 11 }} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => [`${v} XP`, "XP"]} />
                  <Line
                    type="monotone"
                    dataKey="xp"
                    className="stroke-primary"
                    strokeWidth={2.5}
                    dot={{ r: 3, className: "fill-primary" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Por dificultad */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Completados por dificultad</CardTitle>
        </CardHeader>
        <CardContent>
          {byDifficulty.every((d) => d.completados === 0) ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              Completa contratos para ver la distribución.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byDifficulty} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-muted" vertical={false} />
                  <XAxis dataKey="dificultad" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    formatter={(value, name) => [
                      name === "completados" ? value : `${value} CR`,
                      name === "completados" ? "Completados" : "CR ganados",
                    ]}
                  />
                  <Bar dataKey="completados" radius={[3, 3, 0, 0]}>
                    {byDifficulty.map((d, i) => (
                      <Cell key={i} fill={DIFFICULTY_COLORS[i % DIFFICULTY_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

const DIFFICULTY_COLORS = ["#10b981", "#0ea5e9", "#f59e0b", "#f97316", "#a855f7"];

function Kpi({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <Card>
      <CardContent className="grid gap-0.5 py-4">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-2xl font-bold tabular-nums">{value}</p>
        <p className="text-[11px] text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
