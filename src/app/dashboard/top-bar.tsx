/**
 * Barra superior: Toolbar de liquidglass con saldo, notificaciones, tema y
 * menú de usuario. Server Component: UNA sola RPC (top_bar_state) trae todo.
 */
import { getTopBarState } from "@/lib/services/rewards";
import {
  NotificationsPopover,
  ThemeToggle,
  Toolbar,
  ToolbarGroup,
  UserMenu,
  WalletBadge,
} from "./top-bar-client";

export async function TopBar() {
  const state = await getTopBarState();

  return (
    <Toolbar
      aria-label="Barra superior"
      className="sticky top-0 z-30"
    >
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <p className="truncate text-sm text-foreground/60">
          Hola, <span className="font-medium text-foreground">{state.username}</span>
        </p>
        <ToolbarGroup aria-label="Acciones" className="gap-1.5">
          <WalletBadge available={state.available} allocated={state.allocated} />
          <NotificationsPopover initialUnread={state.unread} items={state.notifications} />
          <ThemeToggle />
          <UserMenu username={state.username} avatarUrl={state.avatarUrl} />
        </ToolbarGroup>
      </div>
    </Toolbar>
  );
}
