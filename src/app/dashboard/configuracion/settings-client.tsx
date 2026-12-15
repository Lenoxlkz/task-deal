"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { toAppError } from "@/lib/errors";
import { updateProfileSchema, type UpdateProfileInput } from "@/lib/validations";

interface InitialValues {
  username: string
  avatar_url: string
  timezone: string
  notify_deadlines: boolean
  notify_goals: boolean
  notify_rewards: boolean
  notify_milestones: boolean
  notify_level_ups: boolean
  notify_achievements: boolean
}

const NOTIF_GROUPS: { key: keyof InitialValues; label: string; hint: string }[] = [
  { key: "notify_deadlines", label: "Vencimientos", hint: "Contratos próximos a vencer (48 h) y vencidos" },
  { key: "notify_goals", label: "Objetivos", hint: "Cuando alcanzas el crédito objetivo" },
  { key: "notify_rewards", label: "Recompensas", hint: "Canjes y avisos de «ya puedes permitirte esto»" },
  { key: "notify_milestones", label: "Hitos y contratos", hint: "Hitos pagados y contratos completados" },
  { key: "notify_level_ups", label: "Subidas de nivel", hint: "Nuevo nivel y rango alcanzado" },
  { key: "notify_achievements", label: "Logros", hint: "Cuando desbloqueas un logro" },
];

export function SettingsForm({ initial }: { initial: InitialValues }) {
  const router = useRouter();
  const [values, setValues] = useState<InitialValues>(initial);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    try {
      const parsed = updateProfileSchema.safeParse(values);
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
      toast.success("Perfil actualizado");
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-6">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Perfil</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="s-username">Nombre de usuario</Label>
            <Input
              id="s-username"
              value={values.username}
              onChange={(e) => setValues({ ...values, username: e.target.value })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="s-avatar">URL de avatar (opcional)</Label>
            <Input
              id="s-avatar"
              type="url"
              placeholder="https://…"
              value={values.avatar_url}
              onChange={(e) => setValues({ ...values, avatar_url: e.target.value })}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="s-tz">Zona horaria</Label>
            <Input
              id="s-tz"
              value={values.timezone}
              onChange={(e) => setValues({ ...values, timezone: e.target.value })}
              placeholder="Europe/Madrid"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Notificaciones</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-1">
          {NOTIF_GROUPS.map((g, i) => (
            <div key={g.key}>
              {i > 0 && <Separator className="my-3" />}
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium">{g.label}</p>
                  <p className="text-xs text-muted-foreground">{g.hint}</p>
                </div>
                <Switch
                  checked={values[g.key] as boolean}
                  onCheckedChange={(v) => setValues({ ...values, [g.key]: v })}
                  aria-label={g.label}
                />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          Guardar cambios
        </Button>
      </div>
    </form>
  );
}
