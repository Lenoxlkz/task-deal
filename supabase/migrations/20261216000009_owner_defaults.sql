-- ============================================================================
-- TASK DEAL — Migración 0009: propietario por defecto en altas de usuario
-- ----------------------------------------------------------------------------
-- Las tablas de datos propios definen `user_id uuid not null` SIN default, y
-- los servicios de servidor insertan sin enviarlo (el usuario nunca debe
-- declarar su identidad: la deduce la base de datos). Resultado: toda alta
-- desde la app chocaba contra la política RLS `user_id = auth.uid()` con
-- user_id NULL ("new row violates row-level security policy").
--
-- `default auth.uid()` (patrón canónico de Supabase) resuelve las cinco
-- altas de una vez. La seguridad no cambia: las políticas INSERT siguen
-- exigiendo que la fila pertenezca a quien llama, y las operaciones del
-- sistema (service_role / td.system_op) pasan user_id explícito.
-- ============================================================================

alter table public.contracts           alter column user_id set default auth.uid();
alter table public.goals               alter column user_id set default auth.uid();
alter table public.rewards             alter column user_id set default auth.uid();
alter table public.contract_categories alter column user_id set default auth.uid();
alter table public.milestones          alter column user_id set default auth.uid();
