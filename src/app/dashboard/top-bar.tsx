/**
 * Barra superior: saldo CR, notificaciones, tema y menú de usuario.
 * Server Component: UNA sola RPC (top_bar_state) trae todo lo necesario.
 */
import { getTopBarState } from "@/lib/services/rewards";
import {
  NotificationsPopover,
  ThemeToggle,
  UserMenu,
  WalletBadge,
} from "./top-bar-client";

export async function TopBar() {
  const state = await getTopBarState();

  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <p className="truncate text-sm text-muted-foreground">
          Hola, <span className="font-medium text-foreground">{state.username}</span>
        </p>
        <div className="flex items-center gap-1.5 sm:gap-2">
          <WalletBadge
            available={state.available}
            allocated={state.allocated}
          />
          <NotificationsPopover initialUnread={state.unread} items={state.notifications} />
          <ThemeToggle />
          <UserMenu username={state.username} avatarUrl={state.avatarUrl} />
        </div>
      </div>
    </header>
  );
}
