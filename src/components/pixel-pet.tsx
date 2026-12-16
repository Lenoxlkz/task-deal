"use client";

/**
 * TASK DEAL — Mascota pixel-art 8-bit animada
 * ----------------------------------------------------------------------------
 * Sustituye al emoji de la mascota por un sprite dibujado píxel a píxel en
 * canvas, animado por frames (flotación suave + parpadeo), a juego con los
 * botones 8-bit de la colección. Cada especie tiene su matriz y paleta; la
 * etapa (cría/joven/adulto) escala el lienzo y afina detalles.
 *
 * Las matrices usan caracteres por color: '.' transparente, y dígitos/letras
 * que indexan la paleta de la especie. Frame A/B alternan 2 píxeles (ojos
 * cerrados) para el parpadeo, y todo el sprite sube/baja 1 píxel en el bob.
 */

import { useEffect, useRef } from "react";

export type PetStage = "baby" | "juvenile" | "adult";

type Palette = string[];

interface Sprite {
  // Matriz de píxeles (strings de igual longitud). '?' = píxel del parpadeo.
  grid: string[];
  palette: Palette;
}

const SPRITES: Record<string, Sprite> = {
  dragon: {
    grid: [
      "..333333..",
      ".32233223.",
      "3212212123",
      "3111111113",
      "3111111113",
      "3222222223",
      ".32222223.",
      "..333333..",
    ],
    palette: ["#b91c1c", "#f97316", "#fbbf24", "#065f46"],
  },
  zorro: {
    grid: [
      "..1....1..",
      ".131..131.",
      "1222112221",
      "1222222221",
      "1222222221",
      ".12222221.",
      "..222222..",
      "...2222...",
    ],
    palette: ["", "#f97316", "#fff7ed", "#1c1917"],
  },
  gato: {
    grid: [
      "..1....1..",
      ".111..111.",
      "112?22?211",
      "1222222221",
      "1223223221",
      "1222222221",
      "..122221..",
      "..2....2..",
    ],
    palette: ["", "#f59e0b", "#78350f", "#fbbf24"],
  },
  buho: {
    grid: [
      "..111111..",
      ".12222211.",
      "1233333321",
      "1232322321",
      "1222222221",
      ".12233221.",
      "..122221..",
      "...2222...",
    ],
    palette: ["", "#78350f", "#d97706", "#fde68a"],
  },
  conejo: {
    grid: [
      "..1..1....",
      "..1..1....",
      ".1111?1?..",
      "1122222111",
      "122222222.",
      ".12222221.",
      "..222222..",
      "...2222...",
    ],
    palette: ["", "#e7e5e4", "#d6d3d1", "#1c1917"],
  },
  pinguino: {
    grid: [
      "..111111..",
      ".11222211.",
      "112?22?211",
      "122111221.",
      "1222222221",
      ".12233221.",
      "..122221..",
      "..1.11.1..",
    ],
    palette: ["", "#0f172a", "#f8fafc", "#f59e0b"],
  },
  axolotl: {
    grid: [
      "..1..1....",
      ".111111...",
      "112?2?2111",
      "1222222221",
      "1222222221",
      ".12222221.",
      "..2.22.2..",
      "...2222...",
    ],
    palette: ["", "#f9a8d4", "#fbcfe8", "#1c1917"],
  },
  unicornio: {
    grid: [
      "..3..111..",
      ".33311221.",
      "..1122?2?1",
      "1122222221",
      "1222222221",
      ".12222221.",
      "..222222..",
      "...2222...",
    ],
    palette: ["", "#fdf2f8", "#e879f9", "#38bdf8"],
  },
};

// Especies -> clave de sprite (por si la BD añade claves nuevas).
const SPRITE_FOR: Record<string, string> = {
  dragon: "dragon",
  zorro: "zorro",
  gato: "gato",
  buho: "buho",
  conejo: "conejo",
  pinguino: "pinguino",
  axolotl: "axolotl",
  unicornio: "unicornio",
};

export function PixelPet({
  species,
  stage,
  size = 64,
  className,
  title,
}: {
  species: string;
  stage: PetStage;
  size?: number;
  className?: string;
  title?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const key = SPRITE_FOR[species] ?? "gato";
    const sprite = SPRITES[key];
    const g = ctx; // ctx no-null, capturado para el closure de draw()
    const h = sprite.grid.length;
    const w = sprite.grid[0].length;
    // La cría se dibuja más pequeña dentro del mismo lienzo.
    const scale = stage === "baby" ? 0.72 : stage === "juvenile" ? 0.86 : 1;
    const px = Math.floor((size / w) * scale);
    const drawW = px * w;
    const drawH = px * h;

    // Canvas nítido: devicePixelRatio para pantallas retina sin blur.
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = false;

    let raf = 0;
    const started = performance.now();
    const FRAME = 420; // ms por frame de animación

    function draw(now: number) {
      const t = now - started;
      const frame = Math.floor(t / FRAME);
      const bob = Math.sin((t / FRAME) * Math.PI) > 0 ? -1 : 1; // sube/baja 1 px
      const blink = frame % 8 === 7; // parpadea 1 de cada 8 frames

      g.clearRect(0, 0, size, size);
      const ox = Math.floor((size - drawW) / 2);
      const oy = Math.floor((size - drawH) / 2) + bob * Math.max(1, Math.floor(px / 3));

      for (let y = 0; y < h; y++) {
        const row = sprite.grid[y];
        for (let x = 0; x < w; x++) {
          const ch = row[x];
          if (ch === ".") continue;
          const color =
            ch === "?"
              ? blink
                ? sprite.palette[2] // ojos cerrados: color base
                : sprite.palette[3] ?? "#1c1917"
              : sprite.palette[Number(ch)];
          if (!color) continue;
          g.fillStyle = color;
          g.fillRect(ox + x * px, oy + y * px, px, px);
        }
      }
      raf = requestAnimationFrame(draw);
    }

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [species, stage, size]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={title ?? `Mascota ${species}`}
      className={className}
      style={{ width: size, height: size, imageRendering: "pixelated" }}
    />
  );
}
