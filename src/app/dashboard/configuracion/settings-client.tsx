"use client";

/**
 * Configuración de la app (página /dashboard/configuracion): solo
 * notificaciones. El perfil vive en /dashboard/usuario y la contraseña en
 * /dashboard/contrasena.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@onlymoein/liquidglass";
import { toAppError } from "@/lib/errors";
import { updateProfileSchema } from "@/lib/validations";

interface NotifValues {
  notify_deadlines: boolean;
  notify_goals: boolean;
  notify_rewards: boolean;
  notify_milestones: boolean;
  notify_level_ups: boolean;
  notify_achievements: boolean;
}

interface SettingsInitial extends NotifValues {
  username: string;
  avatar_url: string;
  timezone: string;
}

const NOTIF_GROUPS: { key: keyof NotifValues; label: string; hint: string }[] = [
  { key: "notify_deadlines", label: "Vencimientos", hint: "Contratos próximos a vencer (48 h) y vencidos" },
  { key: "notify_goals", label: "Objetivos", hint: "Cuando alcanzas el crédito objetivo" },
  { key: "notify_rewards", label: "Recompensas", hint: "Canjes y avisos de «ya puedes permitirte esto»" },
  { key: "notify_milestones", label: "Hitos y contratos", hint: "Hitos pagados y contratos completados" },
  { key: "notify_level_ups", label: "Subidas de nivel", hint: "Nuevo nivel y rango alcanzado" },
  { key: "notify_achievements", label: "Logros", hint: "Cuando desbloqueas un logro" },
];

export function SettingsForm({ initial }: { initial: SettingsInitial }) {
  const router = useRouter();
  const [values, setValues] = useState<NotifValues>(initial);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      // El perfil (username/avatar/zona) no se toca aquí: se reenvía tal cual.
      const parsed = updateProfileSchema.safeParse({
        username: initial.username,
        avatar_url: initial.avatar_url,
        timezone: initial.timezone,
        ...values,
      });
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? "Revisa los campos");
        return;
      }
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? "No se pudo guardar");
      toast.success("Preferencias guardadas");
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
        <CardTitle className="text-base">Notificaciones</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="grid gap-1" noValidate>
          {NOTIF_GROUPS.map((g, i) => (
            <div key={g.key}>
              {i > 0 && <Separator className="my-3" />}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{g.label}</p>
                  <p className="text-xs text-muted-foreground">{g.hint}</p>
                </div>
                <Switch
                  checked={values[g.key]}
                  onCheckedChange={(v) => setValues({ ...values, [g.key]: v })}
                  aria-label={g.label}
                />
              </div>
            </div>
          ))}
          <div className="mt-4 flex justify-end">
            <Button type="submit" disabled={pending}>
              {pending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Save className="size-4" aria-hidden />
              )}
              Guardar preferencias
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
