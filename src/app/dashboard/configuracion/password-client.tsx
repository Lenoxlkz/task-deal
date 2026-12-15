"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { client } from "@/lib/supabase/browser";
import { toAppError } from "@/lib/errors";

export function PasswordForm() {
  const router = useRouter();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (next.length < 8 || !/[a-zA-Z]/.test(next) || !/[0-9]/.test(next)) {
      toast.error("La nueva contraseña debe tener 8+ caracteres, una letra y un número.");
      return;
    }
    setPending(true);
    try {
      const supabase = client();
      const { error } = await supabase.auth.updateUser({
        password: next,
      });
      if (error) throw error;
      toast.success("Contraseña actualizada");
      setCurrent("");
      setNext("");
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Cambiar contraseña</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-2">
            <Label htmlFor="pw-current">Contraseña actual</Label>
            <Input
              id="pw-current"
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="pw-new">Contraseña nueva</Label>
            <Input
              id="pw-new"
              type="password"
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              required
            />
            <p className="text-xs text-muted-foreground">
              Mínimo 8 caracteres, con al menos una letra y un número.
            </p>
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || !current || !next}>
              {pending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <KeyRound className="size-4" aria-hidden />
              )}
              Actualizar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
