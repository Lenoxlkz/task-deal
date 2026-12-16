"use client";

/**
 * Barra superior (versión liquid glass): Toolbar de la librería con grupos
 * de botones glass. Las notificaciones y el menú de usuario usan Menu de
 * liquidglass; el menú de notificaciones mantiene su contenido rico (lista
 * scrollable) dentro de un popover glass propio.
 */
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Bell,
  CheckCheck,
  Coins,
  Lock,
  LogOut,
  Moon,
  PiggyBank,
  Settings,
  Sun,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import {
  Button as GlassButton,
  Menu as GlassMenu,
  Toolbar,
  ToolbarGroup,
} from "@onlymoein/liquidglass";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { client } from "@/lib/supabase/browser";
import type { Notification } from "@/lib/database.types";

/** Alterna claro / oscuro (next-themes; predeterminado: sistema). */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <GlassButton
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      onClick={() => setTheme(dark ? "light" : "dark")}
      icon={dark ? <Moon className="size-5" aria-hidden /> : <Sun className="size-5" aria-hidden />}
    />
  );
}

/** Saldo de CR: disponible + reservado en objetivos (chip opaco legible). */
export function WalletBadge({ available, allocated }: { available: number; allocated: number }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full bg-foreground/5 px-3 py-1.5 text-sm font-semibold shadow-[inset_0_1px_0_0_color-mix(in_oklab,white_25%,transparent)]">
      <Coins className="size-4 text-amber-500" aria-hidden />
      <span className="tabular-nums">{available.toLocaleString("es")}</span>
      <span className="text-xs font-normal text-foreground/60">CR</span>
      {allocated > 0 && (
        <span
          className="ml-1 flex items-center gap-1 rounded-full bg-foreground/10 px-1.5 text-[10px]"
          title={`${allocated} CR reservados en objetivos`}
        >
          <PiggyBank className="size-3" aria-hidden />
          {allocated.toLocaleString("es")}
        </span>
      )}
    </div>
  );
}

const TYPE_ICON: Record<string, string> = {
  level_up: "⬆️",
  goal_completed: "🎯",
  reward_redeemed: "🎁",
  achievement_unlocked: "🏆",
  reward_unlocked: "🔓",
  milestone_completed: "✅",
  contract_completed: "📄",
  contract_expiring: "⏰",
  contract_expired: "💀",
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return `hace ${d} d`;
}

export function NotificationsPopover({
  initialUnread,
  items,
}: {
  initialUnread: number;
  items: Notification[];
}) {
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();

  async function markAllRead() {
    setUnread(0);
    try {
      await fetch("/api/notifications/read-all", { method: "POST" });
    } catch {
      // Silencioso: el contador se recalcula en la próxima carga.
    }
  }

  async function markRead(id: string) {
    startTransition(() => {
      setUnread((u) => Math.max(0, u - 1));
    });
    try {
      await fetch(`/api/notifications/${id}/read`, { method: "POST" });
    } catch {
      // Silencioso.
    }
  }

  return (
    <GlassMenu
      aria-label="Notificaciones"
      icon={
        <span className="relative inline-flex">
          <Bell className="size-5" aria-hidden />
          {unread > 0 && (
            <span className="absolute -right-1.5 -top-1.5 grid min-w-4 place-items-center rounded-full bg-[var(--lg-destructive)] px-1 text-[10px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </span>
      }
      align="end"
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o && unread > 0) markAllRead();
      }}
      items={
        items.length === 0
          ? [{ heading: "Notificaciones" }, { label: "Nada por aquí todavía", disabled: true }]
          : [
              { heading: "Notificaciones" },
              ...items.slice(0, 10).map((n) => ({
                label: (
                  <span className="flex items-start gap-2 py-0.5">
                    <span aria-hidden>{TYPE_ICON[n.type] ?? "🔔"}</span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{n.title}</span>
                      <span className="block text-xs text-foreground/60">{timeAgo(n.created_at)}</span>
                    </span>
                  </span>
                ),
                keepOpen: true,
                onSelect: () => {
                  if (!n.read) markRead(n.id);
                },
              })),
              "separator" as const,
              {
                label: "Marcar todo como leído",
                icon: <CheckCheck className="size-4" aria-hidden />,
                keepOpen: true,
                onSelect: markAllRead,
              },
            ]
      }
    />
  );
}

export function UserMenu({
  username,
  avatarUrl,
}: {
  username: string;
  avatarUrl?: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      const supabase = client();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } catch {
      toast.error("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    } finally {
      setPending(false);
    }
  }

  const initials = username.slice(0, 2).toUpperCase();

  return (
    <GlassMenu
      aria-label="Menú de usuario"
      align="end"
      icon={
        <Avatar className="size-7">
          {avatarUrl ? (
            <AvatarImage src={avatarUrl} alt={`@${username}`} className="object-cover" />
          ) : null}
          <AvatarFallback className="bg-foreground/10 text-[10px] font-bold">{initials}</AvatarFallback>
        </Avatar>
      }
      items={[
        { heading: `@${username}` },
        {
          label: "Usuario",
          icon: <UserRound className="size-4" aria-hidden />,
          href: "/dashboard/usuario",
        },
        {
          label: "Configuración",
          icon: <Settings className="size-4" aria-hidden />,
          href: "/dashboard/configuracion",
        },
        {
          label: "Cambiar contraseña",
          icon: <Lock className="size-4" aria-hidden />,
          href: "/dashboard/contrasena",
        },
        "separator" as const,
        {
          label: pending ? "Saliendo…" : "Cerrar sesión",
          icon: <LogOut className="size-4" aria-hidden />,
          destructive: true,
          disabled: pending,
          onSelect: signOut,
        },
      ]}
    />
  );
}

export { Toolbar, ToolbarGroup };
