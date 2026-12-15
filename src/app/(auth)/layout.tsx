import Link from "next/link";
import { FileSignature } from "lucide-react";

/**
 * Layout compartido de las páginas de autenticación.
 * Centro vertical, tarjeta y marca arriba.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-muted/30 px-4 py-10">
      <Link
        href="/"
        className="mb-8 flex items-center gap-2 text-lg font-bold tracking-tight"
      >
        <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
          <FileSignature className="size-4" aria-hidden />
        </span>
        TASK DEAL
      </Link>
      <div className="w-full max-w-md">{children}</div>
      <p className="mt-8 text-center text-xs text-muted-foreground">
        Haz que cada esfuerzo cuente.
      </p>
    </div>
  );
}
