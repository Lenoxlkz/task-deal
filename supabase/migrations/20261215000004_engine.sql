-- ============================================================================
-- TASK DEAL — Migración 0004: Motor económico (RPCs transaccionales)
-- ----------------------------------------------------------------------------
-- Todas las operaciones económicas del PRD (secciones 5 y 6) se ejecutan aquí,
-- dentro de UNA transacción de base de datos (security definer):
--   complete_contract, complete_milestone, allocate_to_goal,
--   release_from_goal, redeem_reward, accept/start/review/cancel/reschedule.
-- Incluyen idempotencia (patrón Stripe), bloqueos FOR UPDATE, libro mayor
-- auditable y protección anti-duplicación a nivel de índices únicos.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helper: aplicar un movimiento a la billetera + registrar la transacción.
-- Debe llamarse con la fila de wallets ya bloqueada (FOR UPDATE).
-- ----------------------------------------------------------------------------
create or replace function public.apply_wallet_tx(
  p_user uuid,
  p_type public.tx_type,
  p_amount_cr integer,          -- firmado respecto al saldo disponible
  p_allocated_delta integer,   -- cambio en reservas de objetivos
  p_reference_type text,
  p_reference_id uuid,
  p_description text
)
returns table (available_cr integer, allocated_cr integer)
language plpgsql
security definer set search_path = public
as $$
declare
  v_available integer;
  v_allocated integer;
begin
  if p_amount_cr = 0 and p_allocated_delta = 0 then
    raise exception 'ERR_ZERO_TRANSACTION';
  end if;

  update public.wallets w
     set available_cr = w.available_cr + p_amount_cr,
         allocated_cr = w.allocated_cr + p_allocated_delta,
         updated_at = now()
   where w.user_id = p_user
  returning w.available_cr, w.allocated_cr
  into v_available, v_allocated;

  if not found then
    raise exception 'ERR_WALLET_NOT_FOUND';
  end if;

  insert into public.transactions
    (user_id, wallet_id, type, amount_cr, available_after, allocated_after,
     reference_type, reference_id, description)
  select p_user, w.id, p_type, p_amount_cr, v_available, v_allocated,
         p_reference_type, p_reference_id, p_description
  from public.wallets w
  where w.user_id = p_user;

  return query select v_available, v_allocated;
end;
$$;

-- ----------------------------------------------------------------------------
-- Helper: otorgar XP (evento único + proyección de nivel con notificación).
-- ----------------------------------------------------------------------------
create or replace function public.apply_xp(
  p_user uuid,
  p_source public.xp_source,
  p_source_id uuid,
  p_amount integer,
  p_description text
)
returns integer  -- nuevo xp_total
language plpgsql
security definer set search_path = public
as $$
declare
  v_total integer;
  v_old_level integer;
  v_new_level integer;
begin
  if p_amount <= 0 then
    raise exception 'ERR_INVALID_AMOUNT';
  end if;

  -- Índice único (source_type, source_id): nunca dos veces por el mismo origen.
  insert into public.xp_events (user_id, amount_xp, source_type, source_id, description)
  values (p_user, p_amount, p_source, p_source_id, p_description);

  update public.profiles p
     set xp_total = p.xp_total + p_amount
   where p.id = p_user
  returning p.xp_total, p.level into v_total, v_old_level;

  if not found then
    raise exception 'ERR_PROFILE_NOT_FOUND';
  end if;

  v_new_level := public.level_from_xp(v_total);
  if v_new_level <> v_old_level then
    update public.profiles set level = v_new_level where id = p_user;
    perform public.notify_user(
      p_user, 'level_up',
      '¡Nivel ' || v_new_level || ' alcanzado!',
      'Nuevo rango: ' || public.rank_from_level(v_new_level)
    );
  end if;

  return v_total;
end;
$$;

-- ============================================================================
-- CONTRATOS: flujo de estados + finalización
-- ============================================================================

-- Aceptar contrato (borrador → disponible). Registra el inicio real y congela
-- la fecha límite para el cálculo de la bonificación (anti-abuso, PRD 6.2).
create or replace function public.accept_contract(p_contract_id uuid)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_contract_id uuid;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);

  update public.contracts c
     set status = 'available',
         accepted_at = now(),
         accepted_deadline_at = c.deadline_at
   where c.id = p_contract_id
     and c.user_id = v_user
     and c.status = 'draft'
     and c.deadline_at is not null
     and c.deadline_at > now()
  returning c.id into v_contract_id;

  if not found then
    -- distinguir el motivo del rechazo
    perform 1 from public.contracts c
     where c.id = p_contract_id and c.user_id = v_user;
    if not found then raise exception 'ERR_CONTRACT_NOT_FOUND'; end if;
    raise exception 'ERR_CONTRACT_NOT_ACCEPTABLE';
  end if;

  return jsonb_build_object('ok', true, 'contract_id', p_contract_id);
end;
$$;

create or replace function public.start_contract(p_contract_id uuid)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);

  update public.contracts c
     set status = 'in_progress'
   where c.id = p_contract_id and c.user_id = v_user and c.status = 'available';

  if not found then
    perform 1 from public.contracts c where c.id = p_contract_id and c.user_id = v_user;
    if not found then raise exception 'ERR_CONTRACT_NOT_FOUND'; end if;
    raise exception 'ERR_INVALID_STATUS';
  end if;

  return jsonb_build_object('ok', true, 'contract_id', p_contract_id);
end;
$$;

create or replace function public.submit_contract_for_review(p_contract_id uuid)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);

  update public.contracts c
     set status = 'in_review'
   where c.id = p_contract_id and c.user_id = v_user and c.status = 'in_progress';

  if not found then
    perform 1 from public.contracts c where c.id = p_contract_id and c.user_id = v_user;
    if not found then raise exception 'ERR_CONTRACT_NOT_FOUND'; end if;
    raise exception 'ERR_INVALID_STATUS';
  end if;

  return jsonb_build_object('ok', true, 'contract_id', p_contract_id);
end;
$$;

create or replace function public.cancel_contract(p_contract_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_old public.contracts;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);
  perform set_config('td.change_reason', coalesce(p_reason, 'cancelación'), true);

  select * into v_old from public.contracts c
   where c.id = p_contract_id and c.user_id = v_user for update;

  if not found then raise exception 'ERR_CONTRACT_NOT_FOUND'; end if;
  if v_old.status = 'completed' then raise exception 'ERR_CONTRACT_ALREADY_COMPLETED'; end if;
  if v_old.status = 'cancelled' then raise exception 'ERR_INVALID_STATUS'; end if;

  update public.contracts set status = 'cancelled' where id = p_contract_id;

  if v_old.accepted_at is not null then
    insert into public.contract_changes (contract_id, user_id, changes, reason)
    values (
      p_contract_id, v_user,
      jsonb_build_object('status', jsonb_build_object('old', v_old.status, 'new', 'cancelled')),
      coalesce(p_reason, 'cancelación del usuario')
    );
  end if;

  return jsonb_build_object('ok', true, 'contract_id', p_contract_id);
end;
$$;

-- Reprogramar: los vencidos obtienen una ventana nueva (independiente);
-- los activos solo mueven la fecha operativa, la ventana de bonificación
-- aceptada queda congelada (evita inflar la bonificación).
create or replace function public.reschedule_contract(
  p_contract_id uuid,
  p_new_deadline timestamptz,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_old public.contracts;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  if p_new_deadline is null or p_new_deadline <= now() then
    raise exception 'ERR_DEADLINE_PAST';
  end if;

  perform set_config('td.system_op', 'true', true);
  perform set_config('td.change_reason', coalesce(p_reason, 'reprogramación'), true);

  select * into v_old from public.contracts c
   where c.id = p_contract_id and c.user_id = v_user for update;

  if not found then raise exception 'ERR_CONTRACT_NOT_FOUND'; end if;
  if v_old.status not in ('available', 'in_progress', 'in_review', 'expired') then
    raise exception 'ERR_INVALID_STATUS';
  end if;

  if v_old.status = 'expired' then
    -- Ventana de evaluación nueva e independiente (PRD 6.2)
    update public.contracts
       set status = 'available',
           deadline_at = p_new_deadline,
           accepted_at = now(),
           accepted_deadline_at = p_new_deadline
     where id = p_contract_id;
  else
    -- La ventana aceptada (accepted_deadline_at) permanece congelada.
    update public.contracts
       set deadline_at = p_new_deadline
     where id = p_contract_id;
  end if;

  return jsonb_build_object('ok', true, 'contract_id', p_contract_id, 'deadline_at', p_new_deadline);
end;
$$;

-- ----------------------------------------------------------------------------
-- FINALIZACIÓN DE CONTRATO (sección 6.3 del PRD): una sola transacción que
-- valida, calcula, acredita XP/CR, registra el libro mayor, actualiza la
-- progresión, comprueba logros y notifica. Idempotente por p_idempotency_key.
-- ----------------------------------------------------------------------------
create or replace function public.complete_contract(
  p_contract_id uuid,
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_contract public.contracts;
  v_pending_milestones integer;
  v_milestone_xp integer;
  v_milestone_cr integer;
  v_xp_award integer;
  v_cr_base integer;
  v_ratio numeric;
  v_multiplier numeric := 1.0;
  v_bonus integer := 0;
  v_was_early boolean := false;
  v_avail integer;
  v_alloc integer;
  v_xp_total integer;
  v_level integer;
  v_rank text;
  v_unlocked text[];
  v_achievement_names text[] := '{}';
  v_result jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);

  -- (idempotencia) misma clave → mismo resultado, sin repetir efectos
  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'complete_contract');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  -- (1) bloquear y validar el contrato
  select * into v_contract from public.contracts c
   where c.id = p_contract_id and c.user_id = v_user
   for update;

  if not found then raise exception 'ERR_CONTRACT_NOT_FOUND'; end if;
  if v_contract.status = 'completed' then
    raise exception 'ERR_CONTRACT_ALREADY_COMPLETED';
  end if;
  if v_contract.status not in ('available', 'in_progress', 'in_review') then
    raise exception 'ERR_INVALID_STATUS';
  end if;
  if v_contract.deadline_at is not null and v_contract.deadline_at < now() then
    raise exception 'ERR_CONTRACT_EXPIRED';
  end if;

  -- (2) hitos: todos completados; el pago de hitos descontó parte del presupuesto
  select count(*) filter (where m.status = 'pending'),
         coalesce(sum(m.reward_xp), 0),
         coalesce(sum(m.reward_cr), 0)
    into v_pending_milestones, v_milestone_xp, v_milestone_cr
    from public.milestones m
   where m.contract_id = p_contract_id;

  if v_pending_milestones > 0 then
    raise exception 'ERR_MILESTONES_PENDING';
  end if;

  -- (3) recompensas restantes (autoridad del servidor; nunca del cliente)
  v_xp_award := greatest(v_contract.base_xp - v_milestone_xp, 0);
  v_cr_base := greatest(v_contract.base_cr - v_milestone_cr, 0);

  -- (4) bonificación anticipada sobre los créditos restantes (sección 6.2)
  if v_contract.accepted_at is not null
     and v_contract.accepted_deadline_at is not null
     and v_contract.accepted_deadline_at > v_contract.accepted_at then
    v_ratio := extract(epoch from (v_contract.accepted_deadline_at - now()))
             / extract(epoch from (v_contract.accepted_deadline_at - v_contract.accepted_at));
    v_multiplier := public.diff_multiplier(v_ratio);
    if v_multiplier > 1 and v_cr_base > 0 then
      v_bonus := floor(v_cr_base * (v_multiplier - 1))::integer;
      v_was_early := v_bonus > 0;
    end if;
  end if;

  -- (5) acreditar créditos + libro mayor
  select w.available_cr, w.allocated_cr into v_avail, v_alloc from public.wallets w where w.user_id = v_user for update;
  if not found then raise exception 'ERR_WALLET_NOT_FOUND'; end if;

  if v_cr_base > 0 then
    select available_cr, allocated_cr into v_avail, v_alloc
    from public.apply_wallet_tx(v_user, 'contract_reward', v_cr_base, 0,
      'contract', p_contract_id, 'Recompensa: ' || v_contract.title);
  end if;
  if v_bonus > 0 then
    select available_cr, allocated_cr into v_avail, v_alloc
    from public.apply_wallet_tx(v_user, 'early_bonus', v_bonus, 0,
      'contract', p_contract_id, 'Bonificación anticipada: ' || v_contract.title);
  end if;

  -- (6) XP + nivel
  if v_xp_award > 0 then
    v_xp_total := public.apply_xp(v_user, 'contract', p_contract_id, v_xp_award,
      'Contrato completado: ' || v_contract.title);
  end if;

  -- (7) estado + snapshot de condiciones originales (FR-02)
  update public.contracts
     set status = 'completed',
         completed_at = now()
   where id = p_contract_id;

  insert into public.contract_completions (
    contract_id, user_id, title_snapshot, difficulty_snapshot,
    base_xp_snapshot, base_cr_snapshot, milestone_xp_paid, milestone_cr_paid,
    bonus_multiplier, bonus_cr, xp_awarded, cr_awarded, was_early,
    accepted_at, deadline_at
  ) values (
    p_contract_id, v_user, v_contract.title, v_contract.difficulty,
    v_contract.base_xp, v_contract.base_cr, v_milestone_xp, v_milestone_cr,
    v_multiplier, v_bonus, v_xp_award, v_cr_base + v_bonus, v_was_early,
    v_contract.accepted_at, v_contract.accepted_deadline_at
  );

  -- (8) notificaciones + recompensas desbloqueadas + logros
  perform public.notify_user(v_user, 'contract_completed', 'Contrato completado',
    v_contract.title, 'contract', p_contract_id);
  perform public.notify_unlocked_rewards(v_user, v_avail);
  v_unlocked := public.check_achievements(v_user);

  if array_length(v_unlocked, 1) > 0 then
    select array_agg(a.name) into v_achievement_names
    from public.achievements a
    where a.code = any (v_unlocked);
  end if;

  select p.xp_total, p.level into v_xp_total, v_level
  from public.profiles p where p.id = v_user;
  v_rank := public.rank_from_level(v_level);

  v_result := jsonb_build_object(
    'ok', true,
    'contract_id', p_contract_id,
    'xp_awarded', v_xp_award,
    'cr_awarded', v_cr_base + v_bonus,
    'cr_base', v_cr_base,
    'bonus_cr', v_bonus,
    'bonus_multiplier', v_multiplier,
    'was_early', v_was_early,
    'wallet', jsonb_build_object('available_cr', v_avail, 'allocated_cr', v_alloc),
    'xp_total', v_xp_total,
    'level', v_level,
    'rank', v_rank,
    'achievements', to_jsonb(coalesce(v_achievement_names, '{}'::text[]))
  );

  update public.idempotency_keys
     set result = v_result
   where key = p_idempotency_key;

  return v_result;
end;
$$;

-- ----------------------------------------------------------------------------
-- Completar hito: paga la recompensa parcial (XP+CR) de forma atómica.
-- No otorga nunca la recompensa completa del contrato (FR-03).
-- ----------------------------------------------------------------------------
create or replace function public.complete_milestone(
  p_milestone_id uuid,
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_milestone public.milestones;
  v_contract public.contracts;
  v_avail integer;
  v_alloc integer;
  v_xp_total integer;
  v_level integer;
  v_unlocked text[];
  v_achievement_names text[] := '{}';
  v_result jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);

  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'complete_milestone');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  select * into v_milestone from public.milestones m
   where m.id = p_milestone_id and m.user_id = v_user
   for update;

  if not found then raise exception 'ERR_MILESTONE_NOT_FOUND'; end if;
  if v_milestone.status = 'completed' then
    raise exception 'ERR_MILESTONE_COMPLETED';
  end if;

  select * into v_contract from public.contracts c
   where c.id = v_milestone.contract_id
   for update;

  if v_contract.status not in ('available', 'in_progress', 'in_review') then
    raise exception 'ERR_INVALID_STATUS';
  end if;
  if v_contract.deadline_at is not null and v_contract.deadline_at < now() then
    raise exception 'ERR_CONTRACT_EXPIRED';
  end if;

  select w.available_cr, w.allocated_cr into v_avail, v_alloc from public.wallets w where w.user_id = v_user for update;
  if not found then raise exception 'ERR_WALLET_NOT_FOUND'; end if;

  if v_milestone.reward_cr > 0 then
    select available_cr, allocated_cr into v_avail, v_alloc
    from public.apply_wallet_tx(v_user, 'contract_reward', v_milestone.reward_cr, 0,
      'milestone', p_milestone_id, 'Hito completado: ' || v_milestone.title);
  end if;
  if v_milestone.reward_xp > 0 then
    v_xp_total := public.apply_xp(v_user, 'milestone', p_milestone_id, v_milestone.reward_xp,
      'Hito completado: ' || v_milestone.title);
  end if;

  update public.milestones
     set status = 'completed', completed_at = now()
   where id = p_milestone_id;

  perform public.notify_user(v_user, 'milestone_completed', 'Hito completado',
    v_milestone.title, 'milestone', p_milestone_id);
  perform public.notify_unlocked_rewards(v_user, v_avail);
  v_unlocked := public.check_achievements(v_user);

  if array_length(v_unlocked, 1) > 0 then
    select array_agg(a.name) into v_achievement_names
    from public.achievements a
    where a.code = any (v_unlocked);
  end if;

  select p.xp_total, p.level into v_xp_total, v_level
  from public.profiles p where p.id = v_user;

  v_result := jsonb_build_object(
    'ok', true,
    'milestone_id', p_milestone_id,
    'xp_awarded', v_milestone.reward_xp,
    'cr_awarded', v_milestone.reward_cr,
    'wallet', jsonb_build_object('available_cr', v_avail, 'allocated_cr', v_alloc),
    'xp_total', v_xp_total,
    'level', v_level,
    'achievements', to_jsonb(coalesce(v_achievement_names, '{}'::text[]))
  );

  update public.idempotency_keys
     set result = v_result
   where key = p_idempotency_key;

  return v_result;
end;
$$;

-- ============================================================================
-- OBJETIVOS: asignación y liberación de créditos (FR-04)
-- ============================================================================

create or replace function public.allocate_to_goal(
  p_goal_id uuid,
  p_amount_cr integer,
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_goal public.goals;
  v_avail integer;
  v_alloc integer;
  v_active integer;
  v_allocation_id uuid;
  v_completed boolean := false;
  v_unlocked text[];
  v_achievement_names text[] := '{}';
  v_result jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  if p_amount_cr is null or p_amount_cr <= 0 then
    raise exception 'ERR_INVALID_AMOUNT';
  end if;
  perform set_config('td.system_op', 'true', true);

  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'allocate_to_goal');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  select * into v_goal from public.goals g
   where g.id = p_goal_id and g.user_id = v_user
   for update;

  if not found then raise exception 'ERR_GOAL_NOT_FOUND'; end if;
  if v_goal.status not in ('active', 'paused') then
    raise exception 'ERR_GOAL_NOT_ACTIVE';
  end if;

  select w.available_cr, w.allocated_cr into v_avail, v_alloc from public.wallets w where w.user_id = v_user for update;
  if not found then raise exception 'ERR_WALLET_NOT_FOUND'; end if;
  if v_avail < p_amount_cr then
    raise exception 'ERR_INSUFFICIENT_FUNDS';
  end if;

  insert into public.goal_allocations (user_id, goal_id, amount_cr)
  values (v_user, p_goal_id, p_amount_cr)
  returning id into v_allocation_id;

  select available_cr, allocated_cr into v_avail, v_alloc
  from public.apply_wallet_tx(v_user, 'goal_allocation', -p_amount_cr, p_amount_cr,
    'allocation', v_allocation_id, 'Asignado al objetivo: ' || v_goal.title);

  -- ¿objetivo alcanzado? Los créditos asignados permanecen como patrimonio
  -- reservado del objetivo completado (FR-04: reservas internas).
  select coalesce(sum(a.amount_cr - a.released_cr), 0)::integer into v_active
  from public.goal_allocations a
  where a.goal_id = p_goal_id;

  if v_active >= v_goal.target_cr then
    update public.goals
       set status = 'completed', completed_at = now()
     where id = p_goal_id;
    v_completed := true;
    perform public.notify_user(v_user, 'goal_completed',
      '¡Objetivo alcanzado!', v_goal.title, 'goal', p_goal_id);
  end if;

  v_unlocked := public.check_achievements(v_user);
  if array_length(v_unlocked, 1) > 0 then
    select array_agg(a.name) into v_achievement_names
    from public.achievements a
    where a.code = any (v_unlocked);
  end if;

  v_result := jsonb_build_object(
    'ok', true,
    'goal_id', p_goal_id,
    'allocated_cr', v_active,
    'target_cr', v_goal.target_cr,
    'goal_completed', v_completed,
    'wallet', jsonb_build_object('available_cr', v_avail, 'allocated_cr', v_alloc),
    'achievements', to_jsonb(coalesce(v_achievement_names, '{}'::text[]))
  );

  update public.idempotency_keys
     set result = v_result
   where key = p_idempotency_key;

  return v_result;
end;
$$;

-- Retirar créditos de un objetivo (parcial o total) → vuelven al saldo disponible.
create or replace function public.release_from_goal(
  p_goal_id uuid,
  p_amount_cr integer,
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_goal public.goals;
  v_row record;
  v_active integer;
  v_remaining integer;
  v_take integer;
  v_avail integer;
  v_alloc integer;
  v_result jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  if p_amount_cr is null or p_amount_cr <= 0 then
    raise exception 'ERR_INVALID_AMOUNT';
  end if;
  perform set_config('td.system_op', 'true', true);

  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'release_from_goal');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  select * into v_goal from public.goals g
   where g.id = p_goal_id and g.user_id = v_user
   for update;

  if not found then raise exception 'ERR_GOAL_NOT_FOUND'; end if;
  if v_goal.status not in ('active', 'paused') then
    raise exception 'ERR_GOAL_NOT_ACTIVE';
  end if;

  select coalesce(sum(a.amount_cr - a.released_cr), 0)::integer into v_active
  from public.goal_allocations a
  where a.goal_id = p_goal_id;

  if v_active < p_amount_cr then
    raise exception 'ERR_INSUFFICIENT_ACTIVE_ALLOCATION';
  end if;

  -- liberar LIFO (asignaciones más recientes primero)
  v_remaining := p_amount_cr;
  for v_row in
    select a.id, (a.amount_cr - a.released_cr) as active_part
    from public.goal_allocations a
    where a.goal_id = p_goal_id and a.released_cr < a.amount_cr
    order by a.created_at desc
    for update
  loop
    exit when v_remaining <= 0;
    v_take := least(v_remaining, v_row.active_part);
    update public.goal_allocations
       set released_cr = released_cr + v_take
     where id = v_row.id;
    v_remaining := v_remaining - v_take;
  end loop;

  select available_cr, allocated_cr into v_avail, v_alloc
  from public.apply_wallet_tx(v_user, 'goal_release', p_amount_cr, -p_amount_cr,
    'goal', p_goal_id, 'Liberado desde el objetivo: ' || v_goal.title);

  v_result := jsonb_build_object(
    'ok', true,
    'goal_id', p_goal_id,
    'released_cr', p_amount_cr,
    'wallet', jsonb_build_object('available_cr', v_avail, 'allocated_cr', v_alloc)
  );

  update public.idempotency_keys
     set result = v_result
   where key = p_idempotency_key;

  return v_result;
end;
$$;

-- ============================================================================
-- RECOMPENSAS: canje (FR-07)
-- ============================================================================

create or replace function public.redeem_reward(
  p_reward_id uuid,
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_reward public.rewards;
  v_avail integer;
  v_alloc integer;
  v_unlocked text[];
  v_achievement_names text[] := '{}';
  v_result jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;
  perform set_config('td.system_op', 'true', true);

  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'redeem_reward');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  select * into v_reward from public.rewards r
   where r.id = p_reward_id and r.user_id = v_user
   for update;

  if not found then raise exception 'ERR_REWARD_NOT_FOUND'; end if;
  if v_reward.status <> 'available' then
    raise exception 'ERR_REWARD_NOT_AVAILABLE';
  end if;

  select w.available_cr, w.allocated_cr into v_avail, v_alloc from public.wallets w where w.user_id = v_user for update;
  if not found then raise exception 'ERR_WALLET_NOT_FOUND'; end if;
  if v_avail < v_reward.cost_cr then
    raise exception 'ERR_INSUFFICIENT_FUNDS';
  end if;

  insert into public.redemptions (reward_id, user_id, amount_cr, reward_title_snapshot)
  values (p_reward_id, v_user, v_reward.cost_cr, v_reward.title);

  update public.rewards
     set status = 'redeemed'
   where id = p_reward_id;

  select available_cr, allocated_cr into v_avail, v_alloc
  from public.apply_wallet_tx(v_user, 'reward_redemption', -v_reward.cost_cr, 0,
    'reward', p_reward_id, 'Canje de recompensa: ' || v_reward.title);

  perform public.notify_user(v_user, 'reward_redeemed', 'Recompensa canjeada',
    v_reward.title, 'reward', p_reward_id);
  v_unlocked := public.check_achievements(v_user);

  if array_length(v_unlocked, 1) > 0 then
    select array_agg(a.name) into v_achievement_names
    from public.achievements a
    where a.code = any (v_unlocked);
  end if;

  v_result := jsonb_build_object(
    'ok', true,
    'reward_id', p_reward_id,
    'cost_cr', v_reward.cost_cr,
    'wallet', jsonb_build_object('available_cr', v_avail, 'allocated_cr', v_alloc),
    'achievements', to_jsonb(coalesce(v_achievement_names, '{}'::text[]))
  );

  update public.idempotency_keys
     set result = v_result
   where key = p_idempotency_key;

  return v_result;
end;
$$;

-- ============================================================================
-- Vencimientos y avisos (FR-10 / QA-14)
-- ============================================================================

-- Marca como vencidos los contratos pasados de fecha (idempotente).
create or replace function public.mark_expired_contracts(p_user uuid default null)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_target uuid;
  v_count integer;
begin
  if v_user is not null and p_user is not null and p_user <> v_user then
    raise exception 'ERR_FORBIDDEN';
  end if;
  v_target := coalesce(p_user, v_user);
  if v_target is null then
    raise exception 'ERR_NOT_AUTHENTICATED';
  end if;

  perform set_config('td.system_op', 'true', true);

  with updated as (
    update public.contracts
       set status = 'expired'
     where user_id = v_target
       and status in ('available', 'in_progress', 'in_review')
       and deadline_at is not null
       and deadline_at < now()
    returning id, title
  )
  insert into public.notifications (user_id, type, title, body, reference_type, reference_id)
  select v_target, 'contract_expired', 'Contrato vencido',
         'Se superó la fecha límite: ' || u.title, 'contract', u.id
  from updated u
  on conflict do nothing;

  select count(*) into v_count
  from public.contracts
  where user_id = v_target and status = 'expired';

  return v_count;
end;
$$;

-- Aviso único de contratos próximos a vencer (48 h).
create or replace function public.notify_expiring_contracts(p_user uuid default null)
returns integer
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_target uuid;
begin
  if v_user is not null and p_user is not null and p_user <> v_user then
    raise exception 'ERR_FORBIDDEN';
  end if;
  v_target := coalesce(p_user, v_user);
  if v_target is null then
    raise exception 'ERR_NOT_AUTHENTICATED';
  end if;

  insert into public.notifications (user_id, type, title, body, reference_type, reference_id)
  select v_target, 'contract_expiring', 'Contrato próximo a vencer',
         'Quedan menos de 48 h: ' || c.title, 'contract', c.id
  from public.contracts c
  join public.profiles p on p.id = v_target
  where c.user_id = v_target
    and c.status in ('available', 'in_progress', 'in_review')
    and c.deadline_at is not null
    and c.deadline_at between now() and now() + interval '48 hours'
    and p.notify_deadlines
  on conflict do nothing;

  return 0;
end;
$$;

-- ============================================================================
-- FIX SEGURIDAD: funciones internas NO expuestas como RPC
-- ----------------------------------------------------------------------------
-- apply_wallet_tx / apply_xp / notify_user / unlock_achievement /
-- check_achievements / xp_* / level_* / rank_* / diff_multiplier /
-- total_xp_for_level / get_economy_settings son helpers internos
-- (SECURITY DEFINER, varios aceptan p_user arbitrario). Revocamos EXECUTE
-- para roles de cliente: solo los triggers, las RPC del motor (0004) y el
-- service_role pueden invocarlas. El propietario (postgres) conserva acceso;
-- las llamadas internas entre funciones SECURITY DEFINER no se ven afectadas.
-- ============================================================================

-- CREATE FUNCTION concede EXECUTE a PUBLIC por defecto: hay que revocar de
-- public (y de los roles de cliente por si alguien los re-concede). service_role
-- conserva acceso para operaciones administrativas.
revoke execute on function
  public.apply_wallet_tx(uuid, public.tx_type, integer, integer, text, uuid, text),
  public.apply_xp(uuid, public.xp_source, uuid, integer, text),
  public.notify_user(uuid, public.notification_type, text, text, text, uuid),
  public.unlock_achievement(uuid, text),
  public.check_achievements(uuid),
  public.xp_for_next_level(integer),
  public.total_xp_for_level(integer),
  public.level_from_xp(integer),
  public.rank_from_level(integer),
  public.diff_multiplier(numeric),
  public.get_economy_settings()
from public, authenticated, anon;

grant execute on function
  public.apply_wallet_tx(uuid, public.tx_type, integer, integer, text, uuid, text),
  public.apply_xp(uuid, public.xp_source, uuid, integer, text),
  public.notify_user(uuid, public.notification_type, text, text, text, uuid),
  public.unlock_achievement(uuid, text),
  public.check_achievements(uuid),
  public.xp_for_next_level(integer),
  public.total_xp_for_level(integer),
  public.level_from_xp(integer),
  public.rank_from_level(integer),
  public.diff_multiplier(numeric),
  public.get_economy_settings()
to service_role;
