import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Cache Components está DESACTIVADO a propósito: todo el dashboard es
   * dinámico (cookies de sesión + datos por usuario) y con la opción activa
   * cada petición pagaba un intento de prerender del shell + recuperación
   * ("unstable value Date.now() while prerendering", ~140 errores/h en
   * producción). Sin ella, las páginas que leen cookies son dinámicas de
   * forma natural y no hay doble render.
   */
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
