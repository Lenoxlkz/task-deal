"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutGrid, ChevronRight } from "lucide-react";
import { TabBar } from "@onlymoein/liquidglass";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { NAV_ITEMS } from "./nav";

/**
 * Navegación móvil: TabBar de liquidglass con 4 destinos fijos + "Accesos",
 * que abre un drawer glass con el resto de secciones (Objetivos, Billetera,
 * Recompensas, Progresión, Analíticas). Configuración NO está aquí: vive en
 * el menú de usuario de la barra superior.
 */

// Los 4 destinos fijos de la barra.
const TAB_ITEMS = ["/dashboard", "/dashboard/contratos", "/dashboard/coleccion", "/dashboard/recompensas"];

// Los accesos del drawer (todo lo que no es tab fijo ni Configuración).
const ACCESS_ITEMS = [
  "/dashboard/objetivos",
  "/dashboard/billetera",
  "/dashboard/recompensas",
  "/dashboard/progresion",
  "/dashboard/analiticas",
];

export function MobileNav() {
  const pathname = usePathname();
  const [accessOpen, setAccessOpen] = useState(false);

  const tabs = NAV_ITEMS.filter((i) => TAB_ITEMS.includes(i.href));
  const accesses = NAV_ITEMS.filter((i) => ACCESS_ITEMS.includes(i.href));

  const activeTab =
    tabs.find((i) => (i.exact ? pathname === i.href : pathname.startsWith(i.href)))?.href ?? null;
  // "Accesos" se ilumina si la ruta actual es una de sus accesos.
  const accessActive = ACCESS_ITEMS.some((h) => pathname.startsWith(h));

  return (
    <>
      <div className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-4 md:hidden">
        <TabBar
          aria-label="Navegación móvil"
          link={Link}
          value={activeTab}
          items={[
            ...tabs.map((i) => ({
              value: i.href,
              label: i.label,
              icon: <i.icon className="size-5" aria-hidden />,
              href: i.href,
            })),
            {
              value: "accesos",
              label: "Accesos",
              icon: <LayoutGrid className="size-5" aria-hidden />,
            },
          ]}
          onValueChange={(v) => {
            if (v === "accesos") setAccessOpen(true);
          }}
        />
      </div>

      {/* Drawer de accesos directos */}
      <Sheet open={accessOpen} onOpenChange={setAccessOpen}>
        <SheetContent side="bottom" className="z-50 rounded-t-3xl p-4 pb-8">
          <SheetHeader className="p-0 pb-4 text-left">
            <SheetTitle className="text-base">Accesos</SheetTitle>
          </SheetHeader>
          <nav className="grid gap-1" aria-label="Accesos directos">
            {accesses.map((item) => {
              const active = pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setAccessOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition-colors ${
                    active
                      ? "bg-foreground/10 text-foreground"
                      : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground"
                  }`}
                >
                  <item.icon className="size-5 shrink-0" aria-hidden />
                  {item.label}
                  <ChevronRight className="ml-auto size-4 text-foreground/40" aria-hidden />
                </Link>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>

      {/* Monta el trigger real (oculto): el TabBar no acepta un SheetTrigger
          como item, así que el tab "Accesos" abre el Sheet por estado. */}
      <Button
        variant="ghost"
        size="icon"
        className="sr-only"
        aria-hidden
        tabIndex={-1}
        onClick={() => setAccessOpen(true)}
      />
    </>
  );
}
