import type { Metadata } from "next";
import { connection } from "next/server";
import { PasswordForm } from "./password-client";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default async function ContrasenaPage() {
  await connection();

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cambiar contraseña</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Actualiza la contraseña de tu cuenta. Las demás opciones de cuenta
          están en <strong>Usuario</strong>; las de la app, en{" "}
          <strong>Configuración</strong>.
        </p>
      </div>

      <PasswordForm />
    </div>
  );
}
