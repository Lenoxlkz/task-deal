-- ============================================================================
-- TASK DEAL — Migración 0003: Triggers y funciones auxiliares
-- ----------------------------------------------------------------------------
-- La base de datos es la guardiana de las invariantes económicas:
--   * base_xp/base_cr se calculan SIEMPRE desde economy_settings (nunca del cliente)
--   * transiciones de estado solo por RPC (td.system_op)
--   * presupuesto de hitos <= presupuesto del contrato
--   * xp_total/level del perfil protegidos contra escrituras del cliente
--   * auditoría automática de cambios en contratos aceptados
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Utilidad: updated_at
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger wallets_updated_at before update on public.wallets
  for each row execute function public.set_updated_at();
create trigger contracts_updated_at before update on public.contracts
  for each row execute function public.set_updated_at();
create trigger milestones_updated_at before update on public.milestones
  for each row execute function public.set_updated_at();
create trigger goals_updated_at before update on public.goals
  for each row execute function public.set_updated_at();
create trigger rewards_updated_at before update on public.rewards
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- Creación de usuarios: perfil + billetera (FR-01)
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_username text;
begin
  v_username := nullif(trim(coalesce(new.raw_user_meta_data ->> 'username', '')), '');
  if v_username is null or char_length(v_username) not between 3 and 32 then
    v_username := 'operador_' || left(new.id::text, 8);
  end if;

  insert into public.profiles (id, username, avatar_url, timezone)
  values (
    new.id,
    v_username,
    nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  )
  on conflict (id) do nothing;

  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Lectura de la configuración económica (singleton)
-- ----------------------------------------------------------------------------
create or replace function public.get_economy_settings()
returns jsonb
language sql
stable
set search_path = public
as $$
  select settings from public.economy_settings where id = 1
$$;

-- ----------------------------------------------------------------------------
-- Progresión (FR-06): fórmula configurable XP_siguiente = base + per·(L-1)
-- ----------------------------------------------------------------------------
create or replace function public.xp_for_next_level(p_level integer)
returns integer
language sql
stable
set search_path = public
as $$
  select ((get_economy_settings() -> 'xp' ->> 'base')::numeric
        + (get_economy_settings() -> 'xp' ->> 'perLevel')::numeric
          * greatest(p_level - 1, 0))::integer
$$;

-- XP acumulada total necesaria para alcanzar el nivel p_level.
-- Suma de XP_siguiente(i) para i = 1 .. L-1 (producto de consecutivos: exacto).
create or replace function public.total_xp_for_level(p_level integer)
returns bigint
language sql
stable
set search_path = public
as $$
  select (
    (get_economy_settings() -> 'xp' ->> 'base')::numeric * greatest(p_level - 1, 0)
    + (get_economy_settings() -> 'xp' ->> 'perLevel')::numeric
      * greatest(p_level - 1, 0) * greatest(p_level - 2, 0) / 2
  )::bigint
$$;

create or replace function public.level_from_xp(p_xp integer)
returns integer
language plpgsql
stable
set search_path = public
as $$
declare
  v_level integer := 1;
begin
  loop
    exit when total_xp_for_level(v_level + 1) > p_xp or v_level >= 500;
    v_level := v_level + 1;
  end loop;
  return v_level;
end;
$$;

create or replace function public.rank_from_level(p_level integer)
returns text
language plpgsql
stable
set search_path = public
as $$
declare
  v_rank jsonb;
begin
  for v_rank in
    select value
    from jsonb_array_elements(get_economy_settings() -> 'ranks')
    order by (value ->> 'minLevel')::integer desc
  loop
    if p_level >= (v_rank ->> 'minLevel')::integer then
      return v_rank ->> 'name';
    end if;
  end loop;
  return 'Novato';
end;
$$;

-- ----------------------------------------------------------------------------
-- Bonificación anticipada (sección 6.2 del PRD)
-- A = (T_límite - T_finalización) / (T_límite - T_inicio); tope del 50 %.
-- ----------------------------------------------------------------------------
create or replace function public.diff_multiplier(p_ratio numeric)
returns numeric
language plpgsql
stable
set search_path = public
as $$
declare
  v_tier jsonb;
begin
  for v_tier in
    select value
    from jsonb_array_elements(get_economy_settings() -> 'bonusTiers')
  loop
    if greatest(p_ratio, 0) >= (v_tier ->> 'minRatio')::numeric then
      return least((v_tier ->> 'multiplier')::numeric, 1.5);
    end if;
  end loop;
  return 1.0;
end;
$$;

-- ----------------------------------------------------------------------------
-- Notificaciones con preferencias del usuario (FR-10)
-- ----------------------------------------------------------------------------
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
        else true
      end
  ) then
    insert into public.notifications (user_id, type, title, body, reference_type, reference_id)
    values (p_user, p_type, p_title, p_body, p_reference_type, p_reference_id);
  end if;
end;
$$;

-- Aviso único de recompensas que el saldo ya permite canjear.
create or replace function public.notify_unlocked_rewards(p_user uuid, p_available integer)
returns void
language sql
security definer set search_path = public
as $$
  insert into public.notifications (user_id, type, title, body, reference_type, reference_id)
  select p_user,
         'reward_unlocked',
         'Recompensa desbloqueada: ' || r.title,
         'Ya tienes ' || p_available || ' CR disponibles.',
         'reward',
         r.id
  from public.rewards r
  join public.profiles p on p.id = p_user
  where r.user_id = p_user
    and r.status = 'available'
    and r.cost_cr <= p_available
    and p.notify_rewards
  on conflict do nothing;
$$;

-- ----------------------------------------------------------------------------
-- Logros (FR-08): otorgamiento único + notificación
-- ----------------------------------------------------------------------------
create or replace function public.unlock_achievement(p_user uuid, p_code text)
returns boolean
language plpgsql
security definer set search_path = public
as $$
declare
  v_achievement public.achievements;
begin
  select * into v_achievement
  from public.achievements a
  where a.code = p_code;

  if not found then
    return false;
  end if;

  insert into public.user_achievements (user_id, achievement_id)
  values (p_user, v_achievement.id)
  on conflict do nothing;

  if found then
    perform public.notify_user(
      p_user,
      'achievement_unlocked',
      'Logro desbloqueado: ' || v_achievement.name,
      v_achievement.description,
      'achievement',
      v_achievement.id
    );
    return true;
  end if;
  return false;
end;
$$;

create or replace function public.check_achievements(p_user uuid)
returns text[]
language plpgsql
security definer set search_path = public
as $$
declare
  v_unlocked text[] := '{}';
  v_threshold integer;
begin
  if exists (select 1 from public.contract_completions c where c.user_id = p_user) then
    if public.unlock_achievement(p_user, 'first_contract') then
      v_unlocked := array_append(v_unlocked, 'first_contract');
    end if;
  end if;

  if exists (
    select 1 from public.transactions t
    where t.user_id = p_user and t.type = 'contract_reward' and t.amount_cr > 0
  ) then
    if public.unlock_achievement(p_user, 'first_credits') then
      v_unlocked := array_append(v_unlocked, 'first_credits');
    end if;
  end if;

  if exists (select 1 from public.goals g where g.user_id = p_user) then
    if public.unlock_achievement(p_user, 'first_goal') then
      v_unlocked := array_append(v_unlocked, 'first_goal');
    end if;
  end if;

  select threshold into v_threshold from public.achievements a where a.code = 'negotiator';
  if (select count(*) from public.contract_completions c where c.user_id = p_user) >= v_threshold then
    if public.unlock_achievement(p_user, 'negotiator') then
      v_unlocked := array_append(v_unlocked, 'negotiator');
    end if;
  end if;

  select threshold into v_threshold from public.achievements a where a.code = 'anticipation';
  if (
    select count(*) from public.contract_completions c
    where c.user_id = p_user and c.was_early
  ) >= v_threshold then
    if public.unlock_achievement(p_user, 'anticipation') then
      v_unlocked := array_append(v_unlocked, 'anticipation');
    end if;
  end if;

  select threshold into v_threshold from public.achievements a where a.code = 'collector';
  if (select count(*) from public.redemptions r where r.user_id = p_user) >= v_threshold then
    if public.unlock_achievement(p_user, 'collector') then
      v_unlocked := array_append(v_unlocked, 'collector');
    end if;
  end if;

  if exists (select 1 from public.goals g where g.user_id = p_user and g.status = 'completed') then
    if public.unlock_achievement(p_user, 'visionary') then
      v_unlocked := array_append(v_unlocked, 'visionary');
    end if;
  end if;

  select threshold into v_threshold from public.achievements a where a.code = 'constancy';
  if (
    select count(distinct date_trunc('week', c.completed_at))
    from public.contract_completions c where c.user_id = p_user
  ) >= v_threshold then
    if public.unlock_achievement(p_user, 'constancy') then
      v_unlocked := array_append(v_unlocked, 'constancy');
    end if;
  end if;

  return v_unlocked;
end;
$$;

-- ============================================================================
-- TRIGGERS DE PROTECCIÓN
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Contratos: recompensas base forzadas desde la configuración del servidor.
-- Aunque un cliente malicioso escriba base_xp/base_cr vía REST, el trigger
-- los sobreescribe con los valores oficiales de la dificultad.
-- ----------------------------------------------------------------------------
create or replace function public.contracts_enforce_rewards()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_cfg jsonb;
begin
  v_cfg := get_economy_settings() -> 'difficultyRewards' -> new.difficulty::text;
  if v_cfg is null then
    raise exception 'ERR_INVALID_DIFFICULTY';
  end if;
  new.base_xp := (v_cfg ->> 'xp')::integer;
  new.base_cr := (v_cfg ->> 'cr')::integer;
  return new;
end;
$$;

drop trigger if exists trg_contracts_enforce_rewards on public.contracts;
create trigger trg_contracts_enforce_rewards
  before insert or update of difficulty, base_xp, base_cr on public.contracts
  for each row execute function public.contracts_enforce_rewards();

-- ----------------------------------------------------------------------------
-- Contratos: transiciones de estado permitidas. Los cambios de estado SOLO
-- pueden realizarlos las funciones RPC (td.system_op); un cliente nunca puede
-- saltarse el flujo económico marcando un contrato como completado.
-- ----------------------------------------------------------------------------
create or replace function public.contracts_guard_status()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_allowed text;
begin
  if new.status = old.status then
    return new;
  end if;

  if current_setting('td.system_op', true) is distinct from 'true' then
    raise exception 'ERR_STATUS_VIA_RPC';
  end if;

  v_allowed := case old.status
    when 'draft' then 'available,cancelled'
    when 'available' then 'in_progress,completed,cancelled,expired'
    when 'in_progress' then 'in_review,completed,cancelled,expired'
    when 'in_review' then 'completed,in_progress,cancelled,expired'
    when 'expired' then 'available,cancelled'
    else ''
  end;

  if not (',' || v_allowed || ',') like '%,' || new.status::text || ',%' then
    raise exception 'ERR_INVALID_TRANSITION';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_contracts_guard_status on public.contracts;
create trigger trg_contracts_guard_status
  before update of status on public.contracts
  for each row execute function public.contracts_guard_status();

-- Bloqueo de dificultad una vez iniciado el trabajo (post-aceptación).
create or replace function public.contracts_guard_difficulty()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if current_setting('td.system_op', true) is distinct from 'true'
     and new.difficulty is distinct from old.difficulty
     and old.status in ('in_progress', 'in_review', 'completed', 'cancelled') then
    raise exception 'ERR_DIFFICULTY_LOCKED';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_contracts_guard_difficulty on public.contracts;
create trigger trg_contracts_guard_difficulty
  before update of difficulty on public.contracts
  for each row execute function public.contracts_guard_difficulty();

-- ----------------------------------------------------------------------------
-- Contratos: auditoría de cambios en contratos aceptados (FR-02).
-- Registra diff jsonb {campo: {old, new}} con motivo opcional (td.change_reason).
-- ----------------------------------------------------------------------------
create or replace function public.contracts_audit_changes()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_changes jsonb := '{}'::jsonb;
  v_field text;
  v_fields text[] := array['title', 'description', 'category_id', 'difficulty',
                           'estimated_minutes', 'start_at', 'deadline_at', 'goal_id', 'archived'];
begin
  if old.accepted_at is null then
    return null;
  end if;

  foreach v_field in array v_fields loop
    if to_jsonb(new) -> v_field is distinct from to_jsonb(old) -> v_field then
      v_changes := v_changes || jsonb_build_object(
        v_field,
        jsonb_build_object('old', to_jsonb(old) -> v_field, 'new', to_jsonb(new) -> v_field)
      );
    end if;
  end loop;

  if v_changes <> '{}'::jsonb then
    insert into public.contract_changes (contract_id, user_id, changes, reason)
    values (
      new.id,
      new.user_id,
      v_changes,
      coalesce(nullif(current_setting('td.change_reason', true), ''), null)
    );
  end if;

  return null;
end;
$$;

drop trigger if exists trg_contracts_audit_changes on public.contracts;
create trigger trg_contracts_audit_changes
  after update on public.contracts
  for each row execute function public.contracts_audit_changes();

-- ----------------------------------------------------------------------------
-- Hitos: presupuesto (FR-03) y bloqueo tras finalización/pago.
-- ----------------------------------------------------------------------------
create or replace function public.milestones_guard()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_contract public.contracts;
  v_sib_xp integer;
  v_sib_cr integer;
  v_new_xp integer;
  v_new_cr integer;
begin
  -- FIX concurrencia: bloquear la fila del contrato serializa la comprobación
  -- de presupuesto entre hitos concurrentes del mismo contrato.
  select * into v_contract from public.contracts c
   where c.id = new.contract_id for update;
  if not found then
    raise exception 'ERR_CONTRACT_NOT_FOUND';
  end if;

  if v_contract.status in ('completed', 'cancelled') then
    raise exception 'ERR_MILESTONE_LOCKED';
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'completed' and new.status = 'pending' then
      raise exception 'ERR_MILESTONE_COMPLETED';
    end if;
    if old.status = 'completed'
       and (new.reward_xp is distinct from old.reward_xp
            or new.reward_cr is distinct from old.reward_cr) then
      raise exception 'ERR_MILESTONE_REWARD_LOCKED';
    end if;
  end if;

  select coalesce(sum(m.reward_xp), 0), coalesce(sum(m.reward_cr), 0)
  into v_sib_xp, v_sib_cr
  from public.milestones m
  where m.contract_id = new.contract_id
    and (tg_op = 'INSERT' or m.id <> new.id);

  v_new_xp := coalesce(v_sib_xp, 0) + new.reward_xp;
  v_new_cr := coalesce(v_sib_cr, 0) + new.reward_cr;

  if v_new_xp > v_contract.base_xp or v_new_cr > v_contract.base_cr then
    raise exception 'ERR_MILESTONE_BUDGET_EXCEEDED';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_milestones_guard on public.milestones;
create trigger trg_milestones_guard
  before insert or update on public.milestones
  for each row execute function public.milestones_guard();

-- ----------------------------------------------------------------------------
-- Hitos: al completarse vía RPC se escriben la fecha y el estado; se prohíbe
-- que el cliente marque un hito como completado directamente (sin recompensa).
-- ----------------------------------------------------------------------------
create or replace function public.milestones_guard_status()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if new.status = 'completed' and old.status = 'pending'
     and (new.completed_at is null
          or new.completed_at > now() + interval '1 minute'
          or current_setting('td.system_op', true) is distinct from 'true') then
    raise exception 'ERR_MILESTONE_COMPLETE_VIA_RPC';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_milestones_guard_status on public.milestones;
create trigger trg_milestones_guard_status
  before update of status on public.milestones
  for each row execute function public.milestones_guard_status();

-- ----------------------------------------------------------------------------
-- Perfil: xp_total y level solo mutables por las RPC económicas.
-- ----------------------------------------------------------------------------
create or replace function public.profiles_guard_economy()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if current_setting('td.system_op', true) is distinct from 'true'
     and (new.xp_total is distinct from old.xp_total
          or new.level is distinct from old.level) then
    raise exception 'ERR_PROTECTED_FIELD';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_economy on public.profiles;
create trigger trg_profiles_guard_economy
  before update on public.profiles
  for each row execute function public.profiles_guard_economy();

-- ----------------------------------------------------------------------------
-- Notificaciones: el cliente solo puede marcar como leídas (fuera de RPC).
-- ----------------------------------------------------------------------------
create or replace function public.notifications_guard()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if current_setting('td.system_op', true) is distinct from 'true' then
    if new.type is distinct from old.type
       or new.title is distinct from old.title
       or new.body is distinct from old.body
       or new.created_at is distinct from old.created_at
       or new.user_id is distinct from old.user_id
       or new.reference_type is distinct from old.reference_type
       or new.reference_id is distinct from old.reference_id then
      raise exception 'ERR_NOTIFICATION_IMMUTABLE';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_notifications_guard on public.notifications;
create trigger trg_notifications_guard
  before update on public.notifications
  for each row execute function public.notifications_guard();

-- ----------------------------------------------------------------------------
-- Recompensas: no se puede eliminar una recompensa canjeadа (historial).
-- ----------------------------------------------------------------------------
create or replace function public.rewards_guard_delete()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  if old.status = 'redeemed' then
    raise exception 'ERR_REWARD_REDEEMED';
  end if;
  return old;
end;
$$;

drop trigger if exists trg_rewards_guard_delete on public.rewards;
create trigger trg_rewards_guard_delete
  before delete on public.rewards
  for each row execute function public.rewards_guard_delete();

-- ----------------------------------------------------------------------------
-- Objetivos: primer objetivo → logro "first_goal"
-- ----------------------------------------------------------------------------
create or replace function public.goals_after_insert()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  perform public.unlock_achievement(new.user_id, 'first_goal');
  return null;
end;
$$;

drop trigger if exists trg_goals_after_insert on public.goals;
create trigger trg_goals_after_insert
  after insert on public.goals
  for each row execute function public.goals_after_insert();

-- ============================================================================
-- PERMISOS: helpers internos NO expuestos como RPC
-- ----------------------------------------------------------------------------
-- CREATE FUNCTION concede EXECUTE a PUBLIC por defecto. Estos 10 helpers de
-- 0003 son de uso interno (triggers y funciones del motor 0004); varios son
-- SECURITY DEFINER y aceptan un p_user arbitrario, así que un cliente podría
-- generar notificaciones o desbloquear logros de cualquier usuario si se
-- pudieran invocar directamente. Se revoca EXECUTE de public/anon/authenticated
-- (service_role conserva acceso administrativo; el propietario y las llamadas
-- internas entre funciones SECURITY DEFINER no se ven afectadas).
-- ============================================================================
revoke execute on function
  public.notify_user(uuid, public.notification_type, text, text, text, uuid),
  public.notify_unlocked_rewards(uuid, integer),
  public.unlock_achievement(uuid, text),
  public.check_achievements(uuid),
  public.xp_for_next_level(integer),
  public.total_xp_for_level(integer),
  public.level_from_xp(integer),
  public.rank_from_level(integer),
  public.diff_multiplier(numeric),
  public.get_economy_settings()
from public, anon, authenticated;

grant execute on function
  public.notify_user(uuid, public.notification_type, text, text, text, uuid),
  public.notify_unlocked_rewards(uuid, integer),
  public.unlock_achievement(uuid, text),
  public.check_achievements(uuid),
  public.xp_for_next_level(integer),
  public.total_xp_for_level(integer),
  public.level_from_xp(integer),
  public.rank_from_level(integer),
  public.diff_multiplier(numeric),
  public.get_economy_settings()
to service_role;
