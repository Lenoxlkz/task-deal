import Link from "next/link";
import {
  ArrowRight,
  Coins,
  FileSignature,
  Gift,
  LineChart,
  Lock,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * Landing pública de TASK DEAL.
 * Server Component estático: sin datos de usuario, cacheable en el edge.
 */

const FEATURES = [
  {
    icon: FileSignature,
    title: "Contratos contigo mismo",
    description:
      "Convierte tus tareas en acuerdos formales: dificultad, fecha límite e hitos verificables. Nada de listas infinitas que ignoras.",
  },
  {
    icon: Coins,
    title: "Economía de créditos (CR)",
    description:
      "Cada contrato cumplido paga CR. Completado antes de plazo, bonificación de hasta +50 %. Reserva CR en tus metas y canjea recompensas reales.",
  },
  {
    icon: Zap,
    title: "XP y rangos",
    description:
      "La experiencia es permanente: sube de nivel, desbloquea rangos desde Novato hasta Élite y colecciona logros por tu constancia.",
  },
  {
    icon: Target,
    title: "Objetivos personales",
    description:
      "¿Un viaje? ¿Un gadget? Define el coste en CR y fináncialo con tu trabajo. Los créditos reservados quedan fuera del saldo disponible.",
  },
  {
    icon: Gift,
    title: "Recompensas a tu medida",
    description:
      "Tú defines el catálogo y los precios. La app te avisa cuando tu saldo ya alcanza aquello que llevas tiempo queriendo.",
  },
  {
    icon: LineChart,
    title: "Analíticas honestas",
    description:
      "Tasa de finalización sobre contratos aceptados, XP semanal, CR ganados y gastados. Sin métricas de vanidad.",
  },
] as const;

const DIFFICULTIES = [
  { name: "Fácil", xp: "20 XP", cr: "10 CR", className: "border-emerald-500/40 text-emerald-700 dark:text-emerald-400" },
  { name: "Normal", xp: "50 XP", cr: "25 CR", className: "border-sky-500/40 text-sky-700 dark:text-sky-400" },
  { name: "Difícil", xp: "100 XP", cr: "50 CR", className: "border-amber-500/40 text-amber-700 dark:text-amber-400" },
  { name: "Avanzado", xp: "180 XP", cr: "90 CR", className: "border-orange-500/40 text-orange-700 dark:text-orange-400" },
  { name: "Épico", xp: "300 XP", cr: "150 CR", className: "border-purple-500/40 text-purple-700 dark:text-purple-400" },
] as const;

const RANKS = ["Novato", "Operador", "Estratega", "Ejecutivo", "Maestro", "Élite"] as const;

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-bold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
              <FileSignature className="size-4" aria-hidden />
            </span>
            TASK DEAL
          </Link>
          <nav className="flex items-center gap-2">
            <Button variant="ghost" asChild>
              <Link href="/login">Entrar</Link>
            </Button>
            <Button asChild>
              <Link href="/registro">
                Crear cuenta
                <ArrowRight className="ml-1 size-4" aria-hidden />
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pb-16 pt-14 text-center sm:px-6 sm:pt-24">
          <Badge variant="outline" className="mb-6 gap-1.5 rounded-full px-3 py-1">
            <Lock className="size-3" aria-hidden />
            Tus datos, aislados por política RLS
          </Badge>
          <h1 className="mx-auto max-w-3xl text-balance text-4xl font-extrabold tracking-tight sm:text-6xl">
            Haz que cada esfuerzo{" "}
            <span className="bg-gradient-to-r from-primary to-purple-600 bg-clip-text text-transparent">
              cuente
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
            TASK DEAL convierte tu trabajo diario en un juego con economía real:
            contratos con recompensas fijadas por dificultad, créditos que solo
            ganas cumpliendo y metas personales que tú financias con tu esfuerzo.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Button size="lg" asChild className="min-w-44">
              <Link href="/registro">Empezar gratis</Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="min-w-44">
              <Link href="/login">Ya tengo cuenta</Link>
            </Button>
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            Auto-despliegue con tu propia cuenta de Supabase · Sin coste
          </p>
        </section>

        {/* Recompensas por dificultad */}
        <section className="border-y bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              Cada dificultad tiene un precio justo
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
              Las recompensas las fija el servidor desde la configuración
              económica. Ni tú ni nadie puede inflarlas desde el cliente.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {DIFFICULTIES.map((d) => (
                <div
                  key={d.name}
                  className={`rounded-xl border bg-background p-4 text-center ${d.className}`}
                >
                  <p className="text-sm font-semibold">{d.name}</p>
                  <p className="mt-2 text-xl font-bold">{d.cr}</p>
                  <p className="text-xs opacity-80">{d.xp}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Funcionalidades */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
            Un sistema, seis piezas que encajan
          </h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <Card key={f.title} className="border-border/60">
                <CardHeader>
                  <div className="mb-2 grid size-10 place-items-center rounded-lg bg-primary/10 text-primary">
                    <f.icon className="size-5" aria-hidden />
                  </div>
                  <CardTitle className="text-lg">{f.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <CardDescription className="text-sm leading-relaxed">
                    {f.description}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Rangos */}
        <section className="border-t bg-muted/40">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
            <h2 className="text-center text-2xl font-bold tracking-tight sm:text-3xl">
              De Novato a Élite
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-center text-muted-foreground">
              La XP es permanente y nunca se gasta. El rango cuenta tu historia.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-2 sm:gap-3">
              {RANKS.map((r, i) => (
                <div key={r} className="flex items-center gap-2 sm:gap-3">
                  <span className="rounded-full border bg-background px-4 py-1.5 text-sm font-semibold">
                    {r}
                  </span>
                  {i < RANKS.length - 1 && (
                    <span className="text-muted-foreground" aria-hidden>
                      →
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="mx-auto max-w-6xl px-4 py-20 text-center sm:px-6">
          <Trophy className="mx-auto size-10 text-primary" aria-hidden />
          <h2 className="mt-4 text-3xl font-bold tracking-tight">
            El mejor momento para empezar fue ayer
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
            El segundo mejor es hoy. Crea tu cuenta, firma tu primer contrato y
            cobra tu primera recompensa esta misma semana.
          </p>
          <Button size="lg" className="mt-8" asChild>
            <Link href="/registro">
              Firmar mi primer contrato
              <ArrowRight className="ml-2 size-4" aria-hidden />
            </Link>
          </Button>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:px-6">
          <p>TASK DEAL — Haz que cada esfuerzo cuente.</p>
          <p>Construido con Next.js, Supabase y transacciones atómicas.</p>
        </div>
      </footer>
    </div>
  );
}
