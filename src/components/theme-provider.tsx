"use client";

/**
 * TASK DEAL — Proveedor de tema (next-themes).
 * Claro / oscuro / sistema, persistido en localStorage. El valor por defecto
 * es "system": de noche el usuario suele tener el SO en oscuro y la web lo
 * sigue sin tocar nada.
 */
import { ThemeProvider as NextThemesProvider } from "next-themes";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      {children}
    </NextThemesProvider>
  );
}
