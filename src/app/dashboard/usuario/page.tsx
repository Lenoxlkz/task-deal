import type { Metadata } from "next";
import { getProfile } from "@/lib/services/goals";
import { connection } from "next/server";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Usuario" };

export default async function UsuarioPage() {
  await connection();
  const profile = await getProfile();

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Usuario</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Tu identidad en TASK DEAL: avatar, nombre y zona horaria.
        </p>
      </div>

      <ProfileForm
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
    </div>
  );
}
