import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default function LoginPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Bienvenido de vuelta</CardTitle>
        <CardDescription>
          Entra para cobrar tus contratos y reclamar tus recompensas.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense>
          <LoginForm />
        </Suspense>
      </CardContent>
      <CardFooter className="flex flex-col gap-2 text-sm text-muted-foreground">
        <p>
          ¿Sin cuenta?{" "}
          <Link href="/registro" className="font-medium text-primary hover:underline">
            Créala gratis
          </Link>
        </p>
        <p>
          ¿Olvidaste la contraseña?{" "}
          <Link href="/recuperar" className="font-medium text-primary hover:underline">
            Recuperar acceso
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}
