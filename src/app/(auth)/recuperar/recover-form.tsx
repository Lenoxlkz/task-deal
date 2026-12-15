"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, MailCheck, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { client } from "@/lib/supabase/browser";
import { toAppError } from "@/lib/errors";
import { recoverSchema, type RecoverInput } from "@/lib/validations";

export function RecoverForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RecoverInput>({
    resolver: zodResolver(recoverSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: RecoverInput) {
    setPending(true);
    try {
      const supabase = client();
      const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
        redirectTo: `${window.location.origin}/restablecer`,
      });
      if (error) throw error;
      setSent(true);
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  if (sent) {
    return (
      <div className="grid gap-3 text-center">
        <MailCheck className="mx-auto size-10 text-primary" aria-hidden />
        <p className="font-medium">Enlace enviado</p>
        <p className="text-sm text-muted-foreground">
          Si existe una cuenta con ese correo, recibirás el enlace en unos
          minutos. Ábrelo para elegir una contraseña nueva.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
      <div className="grid gap-2">
        <Label htmlFor="email">Correo electrónico</Label>
        <Input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          {...register("email")}
        />
        {errors.email && (
          <p className="text-sm text-destructive">{errors.email.message}</p>
        )}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Send className="size-4" aria-hidden />
        )}
        Enviar enlace
      </Button>
    </form>
  );
}
