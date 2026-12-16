"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Coins,
  FileSignature,
  Gem,
  Gift,
  LayoutDashboard,
  Settings,
  Target,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/dashboard", label: "Panel", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/contratos", label: "Contratos", icon: FileSignature },
  { href: "/dashboard/objetivos", label: "Objetivos", icon: Target },
  { href: "/dashboard/billetera", label: "Billetera", icon: Coins },
  { href: "/dashboard/recompensas", label: "Recompensas", icon: Gift },
  { href: "/dashboard/progresion", label: "Progresión", icon: Trophy },
  { href: "/dashboard/coleccion", label: "Colección", icon: Gem },
  { href: "/dashboard/analiticas", label: "Analíticas", icon: BarChart3 },
  { href: "/dashboard/configuracion", label: "Configuración", icon: Settings },
];

export function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav className="grid gap-1" aria-label="Navegación principal">
      {NAV_ITEMS.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              // Sin glass anidado: links opacos; el activo lleva acento.
              "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-foreground/10 text-foreground shadow-[inset_0_1px_0_0_color-mix(in_oklab,white_35%,transparent)]"
                : "text-foreground/60 hover:bg-foreground/5 hover:text-foreground",
            )}
          >
            <item.icon className="size-4 shrink-0" aria-hidden />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Sidebar de escritorio: un único panel de vidrio flotante. La lista va
 * opaca dentro (regla de liquidglass: nunca glass sobre glass).
 */
export function DashboardNav() {
  return (
    <div className="flex h-full flex-col p-4">
      <Link
        href="/dashboard"
        className="mb-8 flex items-center gap-2 px-2 font-bold tracking-tight"
      >
        <span className="grid size-8 place-items-center rounded-lg bg-foreground text-background">
          <FileSignature className="size-4" aria-hidden />
        </span>
        TASK DEAL
      </Link>
      <NavLinks />
      <div className="mt-auto px-2 text-xs text-foreground/50">
        <p>Haz que cada esfuerzo cuente.</p>
      </div>
    </div>
  );
}

export { NAV_ITEMS };
