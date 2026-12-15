-- ============================================================================
-- TASK DEAL — Migración 0005: Analíticas y reconciliación
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Estadísticas del usuario (FR-09) en una sola llamada RPC.
-- Las series devuelven solo meses/semanas con datos; el frontend completa
-- los vacíos. Nunca se presentan estimaciones como hechos: completion_rate
-- se calcula sobre contratos aceptados (KPI del PRD).
-- ----------------------------------------------------------------------------
create or replace function public.get_analytics()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_completed integer;
  v_expired integer;
  v_cancelled integer;
  v_accepted integer;
  v_active integer;
  v_drafts integer;
  v_archived integer;
  v_minutes integer;
  v_rate numeric;
  v_early integer;
  v_cr_earned integer;
  v_cr_spent integer;
  v_available integer;
  v_allocated integer;
  v_goals_completed integer;
  v_streak integer;
  v_week date;
  v_months jsonb;
  v_weeks jsonb;
  v_difficulty jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  select
    count(*) filter (where c.status = 'completed'),
    count(*) filter (where c.status = 'expired'),
    count(*) filter (where c.status = 'cancelled'),
    count(*) filter (where c.accepted_at is not null),
    count(*) filter (where c.status in ('available', 'in_progress', 'in_review')),
    count(*) filter (where c.status = 'draft'),
    count(*) filter (where c.archived),
    coalesce(sum(c.estimated_minutes) filter (where c.status = 'completed'), 0)::integer
  into v_completed, v_expired, v_cancelled, v_accepted, v_active, v_drafts,
       v_archived, v_minutes
  from public.contracts c
  where c.user_id = v_user;

  v_rate := case when v_accepted > 0
    then round(v_completed::numeric * 100 / v_accepted, 1)
    else 0 end;

  select count(*) into v_early
  from public.contract_completions cc
  where cc.user_id = v_user and cc.was_early;

  select
    coalesce(sum(t.amount_cr) filter (
      where t.type in ('contract_reward', 'early_bonus')
         or (t.type = 'admin_adjustment' and t.amount_cr > 0)), 0)::integer,
    coalesce(-sum(t.amount_cr) filter (
      where t.type = 'reward_redemption'
         or (t.type = 'admin_adjustment' and t.amount_cr < 0)), 0)::integer
  into v_cr_earned, v_cr_spent
  from public.transactions t
  where t.user_id = v_user;

  select w.available_cr, w.allocated_cr
  into v_available, v_allocated
  from public.wallets w
  where w.user_id = v_user;

  select count(*) into v_goals_completed
  from public.goals g
  where g.user_id = v_user and g.status = 'completed';

  -- Serie mensual (últimos 12 meses)
  select coalesce(jsonb_agg(row_to_json(s) order by s.month), '[]'::jsonb) into v_months
  from (
    select to_char(m.month, 'YYYY-MM') as month,
      (select count(*) from public.contract_completions cc
        where cc.user_id = v_user and date_trunc('month', cc.completed_at) = m.month)::integer as completed,
      (select coalesce(sum(x.amount_xp), 0) from public.xp_events x
        where x.user_id = v_user and date_trunc('month', x.created_at) = m.month)::integer as xp,
      (select coalesce(sum(t.amount_cr), 0) from public.transactions t
        where t.user_id = v_user and t.type in ('contract_reward', 'early_bonus')
          and date_trunc('month', t.created_at) = m.month)::integer as cr_earned,
      (select coalesce(-sum(t.amount_cr), 0) from public.transactions t
        where t.user_id = v_user and t.type = 'reward_redemption'
          and date_trunc('month', t.created_at) = m.month)::integer as cr_spent
    from generate_series(
      date_trunc('month', now()) - interval '11 months',
      date_trunc('month', now()),
      interval '1 month'
    ) as m(month)
  ) s;

  -- Serie semanal de XP (últimas 12 semanas)
  select coalesce(jsonb_agg(row_to_json(s) order by s.week_start), '[]'::jsonb) into v_weeks
  from (
    select w.week_start::date as week_start,
      (select coalesce(sum(x.amount_xp), 0) from public.xp_events x
        where x.user_id = v_user
          and x.created_at >= w.week_start
          and x.created_at < w.week_start + interval '1 week')::integer as xp
    from generate_series(
      date_trunc('week', now()) - interval '11 weeks',
      date_trunc('week', now()),
      interval '1 week'
    ) as w(week_start)
  ) s;

  -- Distribución por dificultad
  select coalesce(jsonb_object_agg(s.difficulty, jsonb_build_object(
      'total', s.total, 'completed', s.completed
    )), '{}'::jsonb) into v_difficulty
  from (
    select c.difficulty::text as difficulty,
           count(*)::integer as total,
           count(*) filter (where c.status = 'completed')::integer as completed
    from public.contracts c
    where c.user_id = v_user
    group by c.difficulty
  ) s;

  -- Rachas: semanas consecutivas (hasta la actual) con al menos una finalización
  v_streak := 0;
  for v_week in
    select (date_trunc('week', now()) - (n || ' weeks')::interval)::date
    from generate_series(0, 51) n
  loop
    if exists (
      select 1 from public.contract_completions cc
      where cc.user_id = v_user
        and cc.completed_at >= v_week
        and cc.completed_at < v_week + interval '1 week'
    ) then
      v_streak := v_streak + 1;
    else
      exit when v_streak > 0;
    end if;
  end loop;

  return jsonb_build_object(
    'contracts', jsonb_build_object(
      'total', v_completed + v_expired + v_cancelled + v_active + v_drafts,
      'completed', v_completed,
      'expired', v_expired,
      'cancelled', v_cancelled,
      'accepted', v_accepted,
      'active', v_active,
      'drafts', v_drafts,
      'archived', v_archived,
      'completion_rate', v_rate,
      'estimated_minutes_completed', v_minutes
    ),
    'early_completions', v_early,
    'economy', jsonb_build_object(
      'cr_earned', v_cr_earned,
      'cr_spent', v_cr_spent,
      'cr_available', v_available,
      'cr_allocated', v_allocated
    ),
    'goals_completed', v_goals_completed,
    'streak_weeks', v_streak,
    'monthly', v_months,
    'weekly_xp', v_weeks,
    'by_difficulty', v_difficulty
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Reconciliación de billetera (sección 7.2 del PRD): el saldo almacenado debe
-- coincidir con la proyección del libro mayor. Corrige divergencias (solo uso
-- administrativo o de pruebas; el propio usuario también puede verificarse).
-- ----------------------------------------------------------------------------
create or replace function public.reconcile_wallet(p_user uuid default null)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_target uuid;
  v_ledger_available integer;
  v_ledger_allocated integer;
  v_stored_available integer;
  v_stored_allocated integer;
begin
  if v_user is not null and p_user is not null and p_user <> v_user then
    raise exception 'ERR_FORBIDDEN';
  end if;
  v_target := coalesce(p_user, v_user);
  if v_target is null then
    raise exception 'ERR_NOT_AUTHENTICATED';
  end if;

  select coalesce(sum(t.amount_cr), 0)::integer into v_ledger_available
  from public.transactions t
  where t.user_id = v_target;

  select coalesce(sum(a.amount_cr - a.released_cr), 0)::integer into v_ledger_allocated
  from public.goal_allocations a
  where a.user_id = v_target;

  select w.available_cr, w.allocated_cr
  into v_stored_available, v_stored_allocated
  from public.wallets w
  where w.user_id = v_target;

  if v_stored_available is null then
    raise exception 'ERR_WALLET_NOT_FOUND';
  end if;

  if v_stored_available <> v_ledger_available or v_stored_allocated <> v_ledger_allocated then
    perform set_config('td.system_op', 'true', true);
    update public.wallets
       set available_cr = v_ledger_available,
           allocated_cr = v_ledger_allocated
     where user_id = v_target;
  end if;

  return jsonb_build_object(
    'ledger_available', v_ledger_available,
    'stored_available', v_stored_available,
    'ledger_allocated', v_ledger_allocated,
    'stored_allocated', v_stored_allocated,
    'consistent', v_stored_available = v_ledger_available
      and v_stored_allocated = v_ledger_allocated
  );
end;
$$;
