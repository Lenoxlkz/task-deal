import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Nueva contraseña" };

export default function ResetPage() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">Elige una contraseña nueva</CardTitle>
        <CardDescription>
          La sesión se abrió desde tu enlace de recuperación; solo falta la
          contraseña.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Suspense>
          <ResetForm />
        </Suspense>
      </CardContent>
    </Card>
  );
}
