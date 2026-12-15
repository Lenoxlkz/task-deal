"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { client } from "@/lib/supabase/browser";
import { toAppError } from "@/lib/errors";
import { resetSchema, type ResetInput } from "@/lib/validations";

export function ResetForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);

  // El enlace de recuperación abre sesión con el token de la URL.
  // onAuthStateChange dispara SIGNED_IN cuando Supabase lo procesa.
  useEffect(() => {
    const supabase = client();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "PASSWORD_RECOVERY") {
        setReady(true);
      }
    });
    // Por si la sesión ya llegó antes de suscribirnos:
    supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetInput>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "" },
  });

  async function onSubmit(values: ResetInput) {
    setPending(true);
    try {
      const supabase = client();
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      });
      if (error) throw error;
      toast.success("Contraseña actualizada. ¡No la olvides!");
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="password">Nueva contraseña</Label>
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          {...register("password")}
        />
        {errors.password && (
          <p className="text-sm text-destructive">{errors.password.message}</p>
        )}
        <p className="text-xs text-muted-foreground">
          Mínimo 8 caracteres, con al menos una letra y un número.
        </p>
      </div>
      <Button type="submit" disabled={pending || !ready}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <ShieldCheck className="size-4" aria-hidden />
        )}
        Guardar contraseña
      </Button>
      {!ready && (
        <p className="text-center text-xs text-muted-foreground">
          Esperando el enlace de recuperación…
        </p>
      )}
    </form>
  );
}
