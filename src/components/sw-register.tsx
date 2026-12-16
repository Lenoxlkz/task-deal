"use client";

/**
 * Registra el service worker de TASK DEAL en producción (en desarrollo no,
 * para no cachear el hot reload). Silencioso: si el navegador no soporta SW,
 * no pasa nada.
 */
import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    const onLoad = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Silencioso: la app funciona igual sin SW.
      });
    };
    if (document.readyState === "complete") onLoad();
    else window.addEventListener("load", onLoad);
    return () => window.removeEventListener("load", onLoad);
  }, []);

  return null;
}
