-- ============================================================================
-- TASK DEAL — Harness de pruebas: grants de aplicación
-- ----------------------------------------------------------------------------
-- SOLO PARA PRUEBAS LOCALES Y CI. En Supabase real estos grants ya existen
-- (la integración los crea automáticamente). Aplicar DESPUÉS de las migraciones.
-- ============================================================================

grant usage on schema public to authenticated, anon, service_role;
grant usage on schema auth to authenticated, service_role;

grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;

grant execute on all functions in schema public to authenticated, anon, service_role;

-- Reflejar el endurecimiento de la migración 0003: los helpers internos no
-- son RPC públicas. (En Supabase real el revoke de la migración persiste.)
revoke execute on function
  public.apply_wallet_tx(uuid, public.tx_type, integer, integer, text, uuid, text),
  public.apply_xp(uuid, public.xp_source, uuid, integer, text),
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
from authenticated, anon;
