"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TabBar } from "@onlymoein/liquidglass";
import { NAV_ITEMS } from "./nav";

/**
 * Navegación móvil: TabBar de liquidglass flotando sobre el contenido. Los
 * 5 destinos principales siempre visibles; el resto queda en el Panel.
 */
export function MobileNav() {
  const pathname = usePathname();

  const main = NAV_ITEMS.filter((i) =>
    [
      "/dashboard",
      "/dashboard/contratos",
      "/dashboard/coleccion",
      "/dashboard/recompensas",
      "/dashboard/configuracion",
    ].includes(i.href),
  );

  const value =
    main.find((i) => (i.exact ? pathname === i.href : pathname.startsWith(i.href)))
      ?.href ?? null;

  return (
    <div className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-4 md:hidden">
      <TabBar
        aria-label="Navegación móvil"
        link={Link}
        value={value}
        items={main.map((i) => ({
          value: i.href,
          label: i.label,
          icon: <i.icon className="size-5" aria-hidden />,
          href: i.href,
        }))}
      />
    </div>
  );
}
