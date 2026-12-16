import type { Metadata } from "next";
import { getProfile } from "@/lib/services/goals";
import { SettingsForm } from "./settings-client";
import { PasswordForm } from "./password-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  await connection();
  const profile = await getProfile();

  return (
    <div className="mx-auto grid max-w-2xl gap-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Configuración</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tu perfil y qué notificaciones quieres recibir.
        </p>
      </div>

      <SettingsForm
        userId={profile.id}
        initial={{
          username: profile.username,
          avatar_url: profile.avatar_url ?? "",
          timezone: profile.timezone,
          notify_deadlines: profile.notify_deadlines,
          notify_goals: profile.notify_goals,
          notify_rewards: profile.notify_rewards,
          notify_milestones: profile.notify_milestones,
          notify_level_ups: profile.notify_level_ups,
          notify_achievements: profile.notify_achievements,
        }}
      />

      <div id="seguridad" className="scroll-mt-20">
        <h2 className="mb-3 text-lg font-semibold">Seguridad</h2>
        <PasswordForm />
      </div>
    </div>
  );
}
