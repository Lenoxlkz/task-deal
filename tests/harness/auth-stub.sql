-- ============================================================================
-- TASK DEAL — Harness de pruebas: emulación local del esquema auth de Supabase
-- ----------------------------------------------------------------------------
-- SOLO PARA PRUEBAS LOCALES Y CI. NO aplicar en un proyecto Supabase real
-- (allí auth.users y auth.uid() ya existen).
--
-- Emula el comportamiento de Supabase:
--   * auth.users: tabla de usuarios gestionada por GoTrue
--   * auth.uid(): lee el subject del JWT (request.jwt.claims.sub), igual que
--     la función real de Supabase
--   * auth.role(): rol del JWT (authenticated / service_role)
--
-- En las pruebas se simula al usuario con:
--   SET request.jwt.claims.sub = '<uuid>';
--   SET request.jwt.claims.role = 'authenticated';
-- ============================================================================

create schema if not exists auth;

-- Roles de aplicación de Supabase (en Supabase real ya existen)
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin;
  end if;
end
$$;

create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claims.sub', true), '')::uuid
$$;

create or replace function auth.role()
returns text
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims.role', true), ''), 'authenticated')
$$;

-- Rol de aplicación para probar acceso sin sesión (anon).
create or replace function auth.anon_role()
returns text
language sql
stable
as $$
  select coalesce(nullif(current_setting('request.jwt.claims.role', true), ''), 'anon')
$$;
