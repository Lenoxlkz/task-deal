import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import { DashboardNav } from "./nav";
import { MobileNav } from "./mobile-nav";
import { TopBar } from "./top-bar";

export const metadata: Metadata = {
  title: { default: "Panel", template: "%s · TASK DEAL" },
};

/**
 * Layout del área privada. Autenticación duplicada (proxy + aquí): el proxy
 * protege la navegación; el layout garantiza que Server Components hijos
 * nunca se rendericen sin sesión (defensa en profundidad).
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const userId = await currentUser();
  if (!userId) redirect("/login");

  return (
    <div className="flex min-h-dvh w-full">
      {/* Sidebar de escritorio: panel de vidrio flotante (el fondo animado
          del layout raíz le da color que doblar). */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 p-3 md:block">
        <div className="td-glass h-full rounded-3xl">
          <DashboardNav />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-28 sm:px-6 md:pb-6">
          {children}
        </main>
      </div>

      {/* Navegación móvil: TabBar liquidglass flotante */}
      <MobileNav />
    </div>
  );
}
