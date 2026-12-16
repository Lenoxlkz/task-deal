"use client";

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
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { client } from "@/lib/supabase/browser";
import type { Notification } from "@/lib/database.types";

/** Alterna claro / oscuro (next-themes; predeterminado: sistema). */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
      onClick={() => setTheme(dark ? "light" : "dark")}
    >
      {dark ? (
        <Moon className="size-5" aria-hidden />
      ) : (
        <Sun className="size-5" aria-hidden />
      )}
    </Button>
  );
}

/** Saldo de CR: disponible + reservado en objetivos. */
export function WalletBadge({ available, allocated }: { available: number; allocated: number }) {
  return (
    <div className="flex items-center gap-1.5 rounded-full border bg-muted/50 px-3 py-1.5 text-sm font-semibold">
      <Coins className="size-4 text-amber-500" aria-hidden />
      <span>{available.toLocaleString("es")}</span>
      <span className="text-xs font-normal text-muted-foreground">CR</span>
      {allocated > 0 && (
        <Badge
          variant="secondary"
          className="ml-1 gap-1 rounded-full px-1.5 text-[10px]"
          title={`${allocated} CR reservados en objetivos`}
        >
          <PiggyBank className="size-3" aria-hidden />
          {allocated.toLocaleString("es")}
        </Badge>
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
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notificaciones">
          <Bell className="size-5" aria-hidden />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <p className="text-sm font-semibold">Notificaciones</p>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={markAllRead}>
              <CheckCheck className="size-3.5" aria-hidden />
              Marcar todo
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto">
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Nada por aquí. Completa un contrato para empezar.
            </p>
          ) : (
            items.map((n) => (
              <button
                key={n.id}
                onClick={() => !n.read && markRead(n.id)}
                className={cn(
                  "flex w-full items-start gap-3 border-b px-4 py-3 text-left transition-colors last:border-0 hover:bg-muted/50",
                  !n.read && "bg-primary/5",
                )}
              >
                <span className="text-lg leading-none" aria-hidden>
                  {TYPE_ICON[n.type] ?? "🔔"}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{n.title}</span>
                  {n.body && (
                    <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                      {n.body}
                    </span>
                  )}
                  <span className="mt-1 block text-[10px] text-muted-foreground">
                    {timeAgo(n.created_at)}
                  </span>
                </span>
                {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
              </button>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full" aria-label="Menú de usuario">
          <Avatar className="size-8">
            {avatarUrl ? (
              <AvatarImage src={avatarUrl} alt={`@${username}`} className="object-cover" />
            ) : null}
            <AvatarFallback className="text-xs font-bold">{initials}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuLabel>@{username}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/configuracion">
            <Settings className="size-4" aria-hidden />
            Configuración
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/configuracion#seguridad">
            <Lock className="size-4" aria-hidden />
            Cambiar contraseña
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={signOut}
          disabled={pending}
          className="text-destructive focus:text-destructive"
        >
          <LogOut className="size-4" aria-hidden />
          Cerrar sesión
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
