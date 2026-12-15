-- ============================================================================
-- TASK DEAL — Migración 0002: Row Level Security (RLS)
-- ----------------------------------------------------------------------------
-- Aislamiento total de los datos de cada usuario (requisito obligatorio del
-- PRD, sección 9). Reglas:
--   * Todas las tablas con información privada tienen RLS activado.
--   * Las escrituras económicas (billetera, libro mayor, XP, completados,
--     asignaciones, canjes) NO tienen políticas de escritura: solo son
--     modificables mediante las funciones RPC (security definer) de 0003.
--   * Las entidades simples (categorías, objetivos, recompensas, contratos,
--     hitos) permiten escrituras directas del propietario; los valores
--     económicos y transiciones ilegales quedan bloqueados por triggers (0003).
-- ============================================================================

alter table public.profiles            enable row level security;
alter table public.wallets             enable row level security;
alter table public.contract_categories enable row level security;
alter table public.goals               enable row level security;
alter table public.contracts           enable row level security;
alter table public.milestones          enable row level security;
alter table public.goal_allocations    enable row level security;
alter table public.transactions        enable row level security;
alter table public.xp_events           enable row level security;
alter table public.contract_completions enable row level security;
alter table public.rewards             enable row level security;
alter table public.redemptions         enable row level security;
alter table public.achievements        enable row level security;
alter table public.user_achievements   enable row level security;
alter table public.notifications       enable row level security;
alter table public.contract_changes    enable row level security;
alter table public.idempotency_keys    enable row level security;
alter table public.economy_settings    enable row level security;

-- ----------------------------------------------------------------------------
-- profiles: lectura y edición del propio perfil. La creación la hace el
-- trigger on_auth_user_created; xp_total y level están protegidos por trigger.
-- ----------------------------------------------------------------------------
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (id = auth.uid());

create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ----------------------------------------------------------------------------
-- wallets / transactions / xp_events / contract_completions /
-- goal_allocations / redemptions / user_achievements / contract_changes:
-- solo lectura del propio usuario. Sin políticas de escritura.
-- ----------------------------------------------------------------------------
create policy "wallets_select_own" on public.wallets
  for select to authenticated using (user_id = auth.uid());

create policy "transactions_select_own" on public.transactions
  for select to authenticated using (user_id = auth.uid());

create policy "xp_events_select_own" on public.xp_events
  for select to authenticated using (user_id = auth.uid());

create policy "contract_completions_select_own" on public.contract_completions
  for select to authenticated using (user_id = auth.uid());

create policy "goal_allocations_select_own" on public.goal_allocations
  for select to authenticated using (user_id = auth.uid());

create policy "redemptions_select_own" on public.redemptions
  for select to authenticated using (user_id = auth.uid());

create policy "user_achievements_select_own" on public.user_achievements
  for select to authenticated using (user_id = auth.uid());

create policy "contract_changes_select_own" on public.contract_changes
  for select to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- contract_categories: CRUD completo del propietario (entidad sin economía).
-- ----------------------------------------------------------------------------
create policy "categories_select_own" on public.contract_categories
  for select to authenticated using (user_id = auth.uid());
create policy "categories_insert_own" on public.contract_categories
  for insert to authenticated with check (user_id = auth.uid());
create policy "categories_update_own" on public.contract_categories
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "categories_delete_own" on public.contract_categories
  for delete to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- goals: CRUD del propietario. Las asignaciones de créditos pasan por RPC.
-- ----------------------------------------------------------------------------
create policy "goals_select_own" on public.goals
  for select to authenticated using (user_id = auth.uid());
create policy "goals_insert_own" on public.goals
  for insert to authenticated with check (user_id = auth.uid());
create policy "goals_update_own" on public.goals
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "goals_delete_own" on public.goals
  for delete to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- contracts: lectura, creación y edición del propietario. Sin DELETE directo
-- (se usa archivado) para preservar el historial económico. Los valores
-- económicos y transiciones de estado se fuerzan por trigger (0003).
-- ----------------------------------------------------------------------------
create policy "contracts_select_own" on public.contracts
  for select to authenticated using (user_id = auth.uid());
create policy "contracts_insert_own" on public.contracts
  for insert to authenticated with check (user_id = auth.uid());
create policy "contracts_update_own" on public.contracts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- milestones: CRUD del propietario verificando SIEMPRE que el contrato padre
-- también pertenece al usuario (evita inyectar hitos en contratos ajenos).
-- ----------------------------------------------------------------------------
create policy "milestones_select_own" on public.milestones
  for select to authenticated using (user_id = auth.uid());

create policy "milestones_insert_own" on public.milestones
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.contracts c
      where c.id = contract_id and c.user_id = auth.uid()
    )
  );

create policy "milestones_update_own" on public.milestones
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.contracts c
      where c.id = contract_id and c.user_id = auth.uid()
    )
  );

create policy "milestones_delete_own" on public.milestones
  for delete to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- rewards: CRUD del propietario. El borrado de recompensas canjeadas queda
-- bloqueado por FK (redemptions) y por trigger.
-- ----------------------------------------------------------------------------
create policy "rewards_select_own" on public.rewards
  for select to authenticated using (user_id = auth.uid());
create policy "rewards_insert_own" on public.rewards
  for insert to authenticated with check (user_id = auth.uid());
create policy "rewards_update_own" on public.rewards
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "rewards_delete_own" on public.rewards
  for delete to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- achievements (definiciones globales): lectura para autenticados.
-- ----------------------------------------------------------------------------
create policy "achievements_select_all" on public.achievements
  for select to authenticated using (true);

-- ----------------------------------------------------------------------------
-- notifications: lectura del propio usuario; solo puede marcar como leídas
-- (campos protegidos por trigger en 0003).
-- ----------------------------------------------------------------------------
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = auth.uid());
create policy "notifications_update_own" on public.notifications
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- idempotency_keys: sin políticas. Solo las funciones RPC (security definer)
-- escriben; el resultado no debe exponerse al cliente.
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- economy_settings: lectura para usuarios autenticados (la UI muestra la
-- tabla de recompensas por dificultad). Escritura solo con service_role.
-- ----------------------------------------------------------------------------
create policy "economy_settings_select_all" on public.economy_settings
  for select to authenticated using (true);
