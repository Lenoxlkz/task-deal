-- ============================================================================
-- TASK DEAL — Harness de pruebas: emulación local del esquema storage
-- ----------------------------------------------------------------------------
-- SOLO PARA PRUEBAS LOCALES Y CI. En un proyecto Supabase real el esquema
-- storage ya existe (con RLS activado en storage.objects y la función
-- storage.foldername). Aquí se emula lo mínimo que usan las migraciones y las
-- políticas de avatares (0007).
-- ============================================================================

create schema if not exists storage;

create table if not exists storage.buckets (
  id text primary key,
  name text not null unique,
  public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  file_size_limit integer,
  allowed_mime_types text[]
);

create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id) on delete cascade,
  name text not null,
  owner uuid,
  metadata jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Igual que Supabase real: RLS siempre activo en storage.objects.
alter table storage.objects enable row level security;

-- Réplica de la función real de Supabase: devuelve las carpetas de una ruta.
-- foldername('<uid>/avatar-123.png') → '{<uid>}'.
create or replace function storage.foldername(name text)
returns text[]
language plpgsql
as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  if array_length(_parts, 1) < 2 then
    return '{}';
  end if;
  return _parts[1 : array_length(_parts, 1) - 1];
end;
$$;

-- Privilegios de tabla equivalentes a los que Supabase concede por defecto.
grant usage on schema storage to authenticated, anon, service_role;
grant select on storage.buckets to authenticated, anon, service_role;
grant select on storage.objects to anon, service_role;
grant select, insert, update, delete on storage.objects to authenticated;
