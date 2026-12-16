-- ============================================================================
-- TASK DEAL — Migración 0010: notificaciones de logros (fix drift de esquema)
-- ----------------------------------------------------------------------------
-- El código (types, validaciones, UI de Configuración y notify_user en 0003)
-- ya contemplaba `profiles.notify_achievements`, pero ninguna migración la
-- creó: en producción POST /api/profile fallaba con 500 (columna inexistente)
-- y por eso tampoco se guardaban el avatar ni el resto de preferencias.
-- ----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists notify_achievements boolean not null default true;

-- notify_user (0003) filtraba por tipo pero ignoraba este flag: ahora la
-- notificación de logro respeta la preferencia del usuario.
create or replace function public.notify_user(
  p_user uuid,
  p_type public.notification_type,
  p_title text,
  p_body text,
  p_reference_type text default null,
  p_reference_id uuid default null
)
returns void
language plpgsql
security definer set search_path = public
as $$
begin
  if exists (
    select 1 from public.profiles p
    where p.id = p_user
      and case p_type
        when 'level_up' then p.notify_level_ups
        when 'goal_completed' then p.notify_goals
        when 'reward_redeemed' then p.notify_rewards
        when 'reward_unlocked' then p.notify_rewards
        when 'milestone_completed' then p.notify_milestones
        when 'contract_completed' then p.notify_milestones
        when 'contract_expiring' then p.notify_deadlines
        when 'contract_expired' then p.notify_deadlines
        when 'achievement_unlocked' then p.notify_achievements
        else true
      end
  ) then
    insert into public.notifications (user_id, type, title, body, reference_type, reference_id)
    values (p_user, p_type, p_title, p_body, p_reference_type, p_reference_id);
  end if;
end;
$$;
