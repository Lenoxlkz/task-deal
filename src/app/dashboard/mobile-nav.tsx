"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileSignature, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { NavLinks } from "./nav";

/**
 * Navegación móvil: botón hamburguesa fijo abajo + drawer lateral.
 */
export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <>
      {/* Barra inferior fija (acceso rápido a 4 secciones) */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur md:hidden"
      >
        <div className="grid grid-cols-4">
          {(
            [
              { href: "/dashboard", label: "Panel", icon: LayoutDashboardIcon, exact: true },
              { href: "/dashboard/contratos", label: "Contratos", icon: FileSignature },
              { href: "/dashboard/objetivos", label: "Metas", icon: TargetIcon },
              { href: "/dashboard/recompensas", label: "Premios", icon: GiftIcon },
            ] as { href: string; label: string; icon: LucideIcon; exact?: boolean }[]
          ).map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cnCls(
                  "flex flex-col items-center gap-1 py-2 text-[11px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon className="size-5" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Drawer completo */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            variant="outline"
            size="icon"
            className="fixed bottom-20 right-4 z-40 size-12 rounded-full shadow-lg md:hidden"
            aria-label="Abrir menú"
          >
            <Menu className="size-5" aria-hidden />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 p-4">
          <SheetHeader className="p-0 pb-6 text-left">
            <SheetTitle className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
                <FileSignature className="size-4" aria-hidden />
              </span>
              TASK DEAL
            </SheetTitle>
          </SheetHeader>
          <NavLinks onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

// Iconos importados por separado para no inflar la barra inferior
import {
  Gift as GiftIcon,
  LayoutDashboard as LayoutDashboardIcon,
  Target as TargetIcon,
  type LucideIcon,
} from "lucide-react";
import { cn as cnCls } from "@/lib/utils";
