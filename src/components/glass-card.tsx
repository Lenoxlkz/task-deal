"use client";

/**
 * TASK DEAL — Tarjeta de vidrio (liquidglass) con la ergonomía de Card
 * ----------------------------------------------------------------------------
 * Envuelve el componente Glass de @onlymoein/liquidglass para ofrecer la
 * misma API que nuestra Card de shadcn (Card/CardHeader/CardTitle/
 * CardContent/CardFooter) con el look liquid glass. Glass necesita fondo
 * colorido detrás: el layout del dashboard ya pone .td-bg-glass en el body.
 *
 * Regla de la librería: no anidar glass dentro de glass. Dentro de una
 * GlassCard usa elementos opacos o .td-glass solo en piezas pequeñas y
 * separadas.
 */
import { Glass } from "@onlymoein/liquidglass";
import { cn } from "@/lib/utils";

export function GlassCard({
  className,
  children,
  ...props
}: React.ComponentProps<typeof Glass>) {
  return (
    <Glass
      className={cn("text-foreground", className)}
      style={{ borderRadius: 24, padding: 24 }}
      {...props}
    >
      {children}
    </Glass>
  );
}

export function GlassCardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mb-4 flex flex-col gap-1.5", className)} {...props} />;
}

export function GlassCardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return (
    <h3
      className={cn("text-base font-semibold leading-none tracking-tight", className)}
      {...props}
    />
  );
}

export function GlassCardDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-sm text-foreground/60", className)} {...props} />;
}

export function GlassCardContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("", className)} {...props} />;
}

export function GlassCardFooter({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("mt-4 flex items-center", className)} {...props} />;
}
