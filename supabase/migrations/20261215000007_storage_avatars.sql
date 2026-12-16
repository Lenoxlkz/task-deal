-- ============================================================================
-- TASK DEAL — Migración 0007: Storage de avatares
-- ----------------------------------------------------------------------------
-- Bucket público 'avatars' para avatares personalizados:
--   * Formatos: PNG, JPEG, WebP y GIF (incluidos GIF animados). Máximo 5 MB.
--   * Los límites de tamaño y MIME se fijan a nivel de bucket: el servicio de
--     Storage los aplica en cada subida (defensa en profundidad además de la
--     validación del cliente).
--   * Carpeta por usuario ({auth.uid()}/…): las políticas RLS solo permiten
--     escribir/borrar dentro de la carpeta propia.
--   * Lectura pública: se sirve por el CDN con URL estable
--     (/storage/v1/object/public/avatars/…). El nombre de archivo lleva
--     timestamp, así que cada avatar nuevo es una URL nueva y la caché nunca
--     sirve la imagen anterior.
--
-- Nota: alter table storage.objects enable row level security NO es necesario:
-- Supabase lo trae activado por defecto en el esquema storage.
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880, -- 5 MB en bytes
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Lectura pública del bucket. Las URLs públicas no pasan por RLS, pero el
-- listado/descarga vía SDK sí: cualquiera puede ver los avatares.
create policy "avatars_public_read"
  on storage.objects
  for select
  to public
  using (bucket_id = 'avatars');

-- Escritura solo dentro de la carpeta propia del usuario autenticado.
create policy "avatars_owner_insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "avatars_owner_update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Borrado solo de la carpeta propia (limpieza al reemplazar el avatar).
create policy "avatars_owner_delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
