"use client";

/**
 * Perfil del usuario (página /dashboard/usuario): avatar, nombre y zona
 * horaria. Las notificaciones viven en /dashboard/configuracion y la
 * contraseña en /dashboard/contrasena.
 */
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Loader2, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toAppError } from "@/lib/errors";
import { updateProfileSchema } from "@/lib/validations";
import { client } from "@/lib/supabase/browser";
import {
  AVATAR_BUCKET,
  avatarObjectPath,
  avatarPublicUrl,
  managedAvatarPath,
  storageUploadError,
  validateAvatarSelection,
  type AvatarMime,
} from "@/lib/avatar";

export interface ProfileInitial {
  username: string;
  avatar_url: string;
  timezone: string;
  /** Preferencias de notificación actuales: se reenvían tal cual al guardar
   *  (esta página no las edita; viven en /dashboard/configuracion). */
  notify_deadlines: boolean;
  notify_goals: boolean;
  notify_rewards: boolean;
  notify_milestones: boolean;
  notify_level_ups: boolean;
  notify_achievements: boolean;
}

const ACCEPTED = ".png,.jpg,.jpeg,.webp,.gif,image/png,image/jpeg,image/webp,image/gif";

interface PendingAvatar {
  file: File;
  mime: AvatarMime;
  preview: string;
}

export function ProfileForm({ initial, userId }: { initial: ProfileInitial; userId: string }) {
  const router = useRouter();
  const [values, setValues] = useState<ProfileInitial>(initial);
  const [pending, setPending] = useState(false);
  const [avatar, setAvatar] = useState<PendingAvatar | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

  async function onPickAvatar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    // Validar tamaño + firma binaria real (magic bytes) antes de subir nada.
    const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
    const result = validateAvatarSelection(file, bytes);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    if (avatar) URL.revokeObjectURL(avatar.preview);
    setAvatar({ file, mime: result.mime, preview: URL.createObjectURL(file) });
  }

  function onRemoveAvatar() {
    if (avatar) {
      URL.revokeObjectURL(avatar.preview);
      setAvatar(null);
    }
    setValues({ ...values, avatar_url: "" });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const oldAvatarUrl = values.avatar_url.trim();
    let avatarUrl = oldAvatarUrl;

    try {
      // 1) Subir el archivo elegido (si hay) al bucket propio del usuario.
      if (avatar) {
        const supabase = client();
        const path = avatarObjectPath(userId, avatar.mime);
        const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, avatar.file, {
          contentType: avatar.mime,
          cacheControl: "3600",
          upsert: true,
        });
        if (error) {
          toast.error(storageUploadError(error));
          return;
        }
        avatarUrl = avatarPublicUrl(baseUrl, path);
      }

      // 2) Guardar el perfil (incluida la URL nueva del avatar, si se subió).
      const parsed = updateProfileSchema.safeParse({
        username: values.username,
        avatar_url: avatarUrl,
        timezone: values.timezone,
        notify_deadlines: values.notify_deadlines,
        notify_goals: values.notify_goals,
        notify_rewards: values.notify_rewards,
        notify_milestones: values.notify_milestones,
        notify_level_ups: values.notify_level_ups,
        notify_achievements: values.notify_achievements,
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

      // 3) Limpiar el avatar anterior si era un archivo gestionado del bucket.
      if (avatar) {
        const previous = managedAvatarPath(baseUrl, oldAvatarUrl, userId);
        if (previous) {
          void client()
            .storage.from(AVATAR_BUCKET)
            .remove([previous])
            .catch(() => {});
        }
        URL.revokeObjectURL(avatar.preview);
        setAvatar(null);
        setValues({ ...values, avatar_url: avatarUrl });
      }

      toast.success("Perfil actualizado");
      router.refresh();
    } catch (err) {
      toast.error(toAppError(err).message);
    } finally {
      setPending(false);
    }
  }

  const shownAvatar = avatar?.preview ?? values.avatar_url;
  const initials = values.username.slice(0, 2).toUpperCase();

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Perfil</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2">
          <Label>Avatar</Label>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar className="size-16" data-slot="avatar">
              {shownAvatar ? (
                <AvatarImage src={shownAvatar} alt="Avatar actual" className="object-cover" />
              ) : null}
              <AvatarFallback className="text-lg font-bold">{initials}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col gap-2">
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <ImagePlus className="size-4" aria-hidden />
                  {avatar ? "Cambiar archivo" : "Subir imagen"}
                </Button>
                {(avatar || values.avatar_url) && (
                  <Button type="button" variant="ghost" size="sm" onClick={onRemoveAvatar} className="text-destructive">
                    <Trash2 className="size-4" aria-hidden />
                    Quitar
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                PNG, JPG, WebP o GIF (animado incluido) · máx. 5 MB · se sube al guardar los cambios.
              </p>
            </div>
            <input
              ref={fileInputRef}
              id="s-avatar-file"
              type="file"
              accept={ACCEPTED}
              onChange={onPickAvatar}
              className="sr-only"
              aria-label="Elegir imagen de avatar"
            />
          </div>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="s-username">Nombre de usuario</Label>
          <Input
            id="s-username"
            value={values.username}
            onChange={(e) => setValues({ ...values, username: e.target.value })}
            maxLength={32}
            required
          />
          <p className="text-xs text-muted-foreground">
            Así te verás en la app. Puedes cambiarlo cuando quieras.
          </p>
        </div>

        <div className="grid gap-2">
          <Label htmlFor="s-tz">Zona horaria</Label>
          <Input
            id="s-tz"
            value={values.timezone}
            onChange={(e) => setValues({ ...values, timezone: e.target.value })}
            placeholder="America/Bogota"
          />
          <p className="text-xs text-muted-foreground">
            Se usa para calcular vencimientos y rachas. Ej.: America/Mexico_City, Europe/Madrid.
          </p>
        </div>

        <div className="flex justify-end">
          <Button type="submit" onClick={onSubmit} disabled={pending}>
            {pending ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Save className="size-4" aria-hidden />
            )}
            Guardar cambios
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
