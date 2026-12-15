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
