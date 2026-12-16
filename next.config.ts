import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Cache Components está DESACTIVADA a propósito: todo el dashboard es
   * dinámico (cookies de sesión + datos por usuario) y con la opción activa
   * cada petición pagaba un intento de prerender del shell + recuperación
   * ("unstable value Date.now() while prerendering", ~140 errores/h en
   * producción). Sin ella, las páginas que leen cookies son dinámicas de
   * forma natural y no hay doble render.
   */
  experimental: {
    /**
     * RENDIMIENTO de navegación cliente: el Router Cache de App Router ya no
     * dura 30 s por defecto (5 s en v15+). Al devolver 30 s, el layout
     * (sidebar + TopBar) no se revalida en cada clic entre secciones; el
     * contenido de las páginas se refresca con router.refresh() tras cada
     * mutación, así que los datos nunca quedan viejos para el usuario.
     */
    staleTimes: {
      dynamic: 30,
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
