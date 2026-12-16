"use client";

/**
 * TASK DEAL — Puente de tema para liquidglass
 * ----------------------------------------------------------------------------
 * next-themes pone/quita la clase .dark en <html>; los componentes de
 * liquidglass leen su tema de data-theme="light"|"dark". Este puente
 * replica la clase como atributo para que ambos sistemas vivan sincronizados
 * (mismo toggle, una sola fuente de verdad).
 */
import { useEffect } from "react";
import { useTheme } from "next-themes";

export function ThemeBridge() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.setAttribute("data-theme", "light");
    }
  }, [resolvedTheme]);

  return null;
}
