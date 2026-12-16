-- ============================================================================
-- TASK DEAL — Migración 0011: RPC agregadas de lectura (rendimiento)
-- ----------------------------------------------------------------------------
-- Problema: Vercel (iad1) ↔ Supabase (us-west-2) pagan ~70-90 ms por
-- round-trip y cada pantalla hacía 4-7 consultas paralelas (más el barrido
-- secuencial de vencidos). Solución: una sola RPC por pantalla.
--   * maintenance_sweep(): barrido de vencidos + avisos, UNA sola llamada.
--   * top_bar_state(): perfil + saldo + notificaciones + pendientes del
--     TopBar en UNA llamada (antes 4).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Barrido de mantenimiento en una llamada (antes: 2 RPC secuenciales).
-- ----------------------------------------------------------------------------
create or replace function public.maintenance_sweep()
returns integer
language plpgsql
volatile
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  perform public.mark_expired_contracts(v_user);
  perform public.notify_expiring_contracts(v_user);

  return 0;
end;
$$;

-- ----------------------------------------------------------------------------
-- Todo lo que necesita el TopBar, en una sola respuesta.
-- ----------------------------------------------------------------------------
create or replace function public.top_bar_state()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_wallet public.wallets;
  v_pending integer;
  v_unread integer;
  v_notifications jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  select * into v_profile from public.profiles p where p.id = v_user;
  select * into v_wallet from public.wallets w where w.user_id = v_user;

  -- Cofres pendientes = contratos completados − cofres ya abiertos.
  select
    (select count(*) from public.contract_completions cc where cc.user_id = v_user)
    - (select count(*) from public.user_items ui where ui.user_id = v_user and ui.source = 'chest')
  into v_pending;

  select count(*) into v_unread
  from public.notifications n
  where n.user_id = v_user and not n.read;

  select coalesce(jsonb_agg(row_to_json(n) order by n.created_at desc), '[]'::jsonb)
  into v_notifications
  from (
    select * from public.notifications n
    where n.user_id = v_user
    order by n.created_at desc
    limit 15
  ) n;

  return jsonb_build_object(
    'username', v_profile.username,
    'avatar_url', v_profile.avatar_url,
    'available_cr', coalesce(v_wallet.available_cr, 0),
    'allocated_cr', coalesce(v_wallet.allocated_cr, 0),
    'unread', v_unread,
    'notifications', v_notifications
  );
end;
$$;

revoke execute on function public.maintenance_sweep() from public, anon;
revoke execute on function public.top_bar_state() from public, anon;
grant execute on function public.maintenance_sweep() to authenticated;
grant execute on function public.top_bar_state() to authenticated;
