/**
 * Barra superior: saldo CR, notificaciones y menú de usuario.
 * Server Component: lee los datos y los pasa a los widgets cliente.
 */
import { getProfile, getWallet } from "@/lib/services/goals";
import { listNotifications, unreadCount } from "@/lib/services/rewards";
import {
  NotificationsPopover,
  UserMenu,
  WalletBadge,
} from "./top-bar-client";

export async function TopBar() {
  const [profile, wallet, notifications, unread] = await Promise.all([
    getProfile(),
    getWallet(),
    listNotifications(15),
    unreadCount(),
  ]);

  return (
    <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <p className="truncate text-sm text-muted-foreground">
          Hola, <span className="font-medium text-foreground">{profile.username}</span>
        </p>
        <div className="flex items-center gap-2">
          <WalletBadge
            available={wallet.available_cr}
            allocated={wallet.allocated_cr}
          />
          <NotificationsPopover initialUnread={unread} items={notifications} />
          <UserMenu username={profile.username} avatarUrl={profile.avatar_url} />
        </div>
      </div>
    </header>
  );
}
