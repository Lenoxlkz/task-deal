-- ============================================================================
-- TASK DEAL — Migración 0001: Esquema de base de datos
-- ----------------------------------------------------------------------------
-- Crea extensiones, tipos enumerados, tablas, restricciones, índices y vistas.
-- Diseñado para Supabase (PostgreSQL 15+). Todas las claves primarias son UUID.
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Tipos enumerados
-- ----------------------------------------------------------------------------
create type public.difficulty as enum ('easy', 'normal', 'hard', 'advanced', 'epic');

create type public.contract_status as enum (
  'draft',        -- Borrador: creado pero no aceptado
  'available',    -- Disponible: aceptado y listo para comenzar
  'in_progress',  -- En progreso
  'in_review',    -- En revisión: pendiente de confirmar finalización
  'completed',    -- Completado y recompensado
  'expired',      -- Superó la fecha límite sin finalizar
  'cancelled'     -- Abandonado por el usuario
);

create type public.milestone_status as enum ('pending', 'completed');

create type public.goal_status as enum ('active', 'paused', 'completed', 'archived');

create type public.goal_priority as enum ('low', 'medium', 'high');

create type public.reward_status as enum ('available', 'redeemed', 'archived');

create type public.reward_type as enum (
  'entertainment', -- Entretenimiento
  'shopping',      -- Compras personales
  'experience',    -- Experiencias
  'free_time',     -- Tiempo libre
  'symbolic',      -- Objetivos simbólicos
  'custom'         -- Personalizadas
);

-- Tipos de transacción del libro mayor de la billetera (FR-05)
create type public.tx_type as enum (
  'contract_reward',    -- Créditos obtenidos por contratos/hitos
  'early_bonus',        -- Bonificación anticipada
  'reward_redemption', -- Canje de recompensa
  'goal_allocation',    -- Reserva de créditos en un objetivo
  'goal_release',      -- Liberación de créditos reservados
  'admin_adjustment'    -- Corrección administrativa excepcional
);

create type public.xp_source as enum ('contract', 'milestone');

create type public.notification_type as enum (
  'level_up',
  'goal_completed',
  'reward_redeemed',
  'achievement_unlocked',
  'reward_unlocked',
  'milestone_completed',
  'contract_completed',
  'contract_expiring',
  'contract_expired'
);

-- ----------------------------------------------------------------------------
-- Tabla: profiles
-- Extiende auth.users. La creación de usuario se maneja por trigger (0003).
-- ----------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (char_length(username) between 3 and 32),
  avatar_url text,
  timezone text not null default 'UTC',
  xp_total integer not null default 0 check (xp_total >= 0),
  level integer not null default 1 check (level >= 1),
  -- Preferencias de notificación (FR-10: configurables)
  notify_deadlines boolean not null default true,
  notify_goals boolean not null default true,
  notify_rewards boolean not null default true,
  notify_level_ups boolean not null default true,
  notify_milestones boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Tabla: wallets
-- Proyección atómica del libro mayor (transactions). available_cr son los
-- créditos libres; allocated_cr los reservados en objetivos. El patrimonio
-- virtual del usuario es available_cr + allocated_cr (FR-04).
-- Nunca se actualiza directamente desde el cliente: solo RPCs.
-- ----------------------------------------------------------------------------
create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  available_cr integer not null default 0 check (available_cr >= 0),
  allocated_cr integer not null default 0 check (allocated_cr >= 0),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Tabla: contract_categories
-- Categorías definidas por cada usuario (principio de personalización).
-- ----------------------------------------------------------------------------
create table public.contract_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null default '#24A875',
  icon text,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- ----------------------------------------------------------------------------
-- Tabla: goals (objetivos personales)
-- En el PRD aparece como "projects"; se renombra a goals para alinear el
-- lenguaje con las rutas (/goals) y la UI. Decisión documentada.
-- ----------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text,
  image_url text,
  target_cr integer not null check (target_cr > 0),
  priority public.goal_priority not null default 'medium',
  status public.goal_status not null default 'active',
  target_date date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index goals_user_status_idx on public.goals (user_id, status);

-- ----------------------------------------------------------------------------
-- Tabla: contracts
-- base_xp / base_cr se calculan SIEMPRE en el servidor a partir de la
-- dificultad (trigger en 0003). El cliente jamás define valores económicos.
-- accepted_at y accepted_deadline_at quedan congelados al aceptar (anti-abuso
-- de la bonificación anticipada, sección 6.2 del PRD).
-- ----------------------------------------------------------------------------
create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text,
  category_id uuid references public.contract_categories (id) on delete set null,
  difficulty public.difficulty not null,
  base_xp integer not null default 0 check (base_xp >= 0),
  base_cr integer not null default 0 check (base_cr >= 0),
  status public.contract_status not null default 'draft',
  estimated_minutes integer check (estimated_minutes is null or estimated_minutes > 0),
  start_at timestamptz,
  deadline_at timestamptz,
  accepted_at timestamptz,
  accepted_deadline_at timestamptz,
  completed_at timestamptz,
  goal_id uuid references public.goals (id) on delete set null,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contracts_deadline_after_start check (
    deadline_at is null or start_at is null or deadline_at > start_at
  ),
  constraint contracts_accepted_window_valid check (
    accepted_at is null
    or accepted_deadline_at is null
    or accepted_deadline_at > accepted_at
  )
);

create index contracts_user_status_idx on public.contracts (user_id, status);
create index contracts_user_archived_idx on public.contracts (user_id, archived);
create index contracts_deadline_idx on public.contracts (user_id, deadline_at)
  where status in ('available', 'in_progress', 'in_review');

-- ----------------------------------------------------------------------------
-- Tabla: milestones
-- La suma de recompensas de hitos no puede superar el presupuesto del contrato
-- (trigger en 0003). user_id desnormalizado para RLS + rendimiento.
-- ----------------------------------------------------------------------------
create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  contract_id uuid not null references public.contracts (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text,
  status public.milestone_status not null default 'pending',
  reward_xp integer not null default 0 check (reward_xp >= 0),
  reward_cr integer not null default 0 check (reward_cr >= 0),
  position integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index milestones_contract_idx on public.milestones (contract_id);

-- ----------------------------------------------------------------------------
-- Tabla: goal_allocations
-- Movimientos de reserva de créditos. La parte liberada se rastrea con
-- released_cr para soportar retiros parciales (FR-04). Escrituras solo vía RPC.
-- ----------------------------------------------------------------------------
create table public.goal_allocations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete restrict,
  amount_cr integer not null check (amount_cr > 0),
  released_cr integer not null default 0
    check (released_cr >= 0 and released_cr <= amount_cr),
  created_at timestamptz not null default now()
);

create index goal_allocations_goal_idx on public.goal_allocations (goal_id);

-- ----------------------------------------------------------------------------
-- Tabla: transactions (libro mayor inmutable de la billetera)
-- amount_cr con signo respecto al saldo disponible: ingresos positivos,
-- gastos y reservas negativos. available_after / allocated_after son
-- instantáneas del estado de la billetera tras cada movimiento (auditoría).
-- ----------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  wallet_id uuid not null references public.wallets (id) on delete cascade,
  type public.tx_type not null,
  amount_cr integer not null check (amount_cr <> 0),
  available_after integer not null check (available_after >= 0),
  allocated_after integer not null check (allocated_after >= 0),
  reference_type text,
  reference_id uuid,
  description text,
  created_at timestamptz not null default now()
);

create index transactions_user_created_idx on public.transactions (user_id, created_at desc);
-- Idempotencia dura a nivel de libro mayor para operaciones 1:1 con su origen:
-- un contrato solo puede generar un reward y un early_bonus; una asignación
-- de objetivo y un canje de recompensa también son únicos por referencia.
create unique index transactions_unique_ref_idx on public.transactions (type, reference_id)
  where reference_id is not null
    and type in ('contract_reward', 'early_bonus', 'reward_redemption', 'goal_allocation');

-- ----------------------------------------------------------------------------
-- Tabla: xp_events (historial de experiencia)
-- UNIQUE(source_type, source_id) impide otorgar XP dos veces por el mismo
-- contrato o hito.
-- ----------------------------------------------------------------------------
create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount_xp integer not null check (amount_xp > 0),
  source_type public.xp_source not null,
  source_id uuid not null,
  description text,
  created_at timestamptz not null default now()
);

create unique index xp_events_unique_source_idx on public.xp_events (source_type, source_id);
create index xp_events_user_created_idx on public.xp_events (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Tabla: contract_completions
-- Registro único de finalización con copia de las condiciones originales
-- (regla FR-02). unique(contract_id) impide finalizar dos veces.
-- ----------------------------------------------------------------------------
create table public.contract_completions (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null unique references public.contracts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  title_snapshot text not null,
  difficulty_snapshot public.difficulty not null,
  base_xp_snapshot integer not null,
  base_cr_snapshot integer not null,
  milestone_xp_paid integer not null default 0,
  milestone_cr_paid integer not null default 0,
  bonus_multiplier numeric(4, 2) not null default 1.00,
  bonus_cr integer not null default 0,
  xp_awarded integer not null default 0,
  cr_awarded integer not null default 0,
  was_early boolean not null default false,
  accepted_at timestamptz,
  deadline_at timestamptz,
  completed_at timestamptz not null default now()
);

create index contract_completions_user_idx on public.contract_completions (user_id, completed_at desc);

-- ----------------------------------------------------------------------------
-- Tabla: rewards y redemptions
-- ----------------------------------------------------------------------------
create table public.rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 120),
  description text,
  image_url text,
  type public.reward_type not null default 'custom',
  cost_cr integer not null check (cost_cr > 0),
  status public.reward_status not null default 'available',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index rewards_user_status_idx on public.rewards (user_id, status);

create table public.redemptions (
  id uuid primary key default gen_random_uuid(),
  reward_id uuid not null unique references public.rewards (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete cascade,
  amount_cr integer not null check (amount_cr > 0),
  reward_title_snapshot text not null,
  redeemed_at timestamptz not null default now()
);

create index redemptions_user_idx on public.redemptions (user_id, redeemed_at desc);

-- ----------------------------------------------------------------------------
-- Tablas: achievements / user_achievements
-- Definiciones globales (seed). Otorgamiento único por (user, achievement).
-- ----------------------------------------------------------------------------
create table public.achievements (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text not null,
  icon text not null default 'trophy',
  threshold integer not null default 1,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.user_achievements (
  user_id uuid not null references public.profiles (id) on delete cascade,
  achievement_id uuid not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- ----------------------------------------------------------------------------
-- Tabla: notifications (FR-10)
-- ----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.notification_type not null,
  title text not null,
  body text,
  read boolean not null default false,
  reference_type text,
  reference_id uuid,
  created_at timestamptz not null default now()
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
-- Una notificación por contrato y tipo (evita spam de "próximo a vencer").
create unique index notifications_unique_ref_idx on public.notifications (type, reference_id)
  where reference_id is not null and type in ('contract_expiring', 'contract_expired', 'reward_unlocked');

-- ----------------------------------------------------------------------------
-- Tabla: contract_changes (auditoría de modificaciones)
-- "Modificar un contrato activo debe generar un registro de cambios" (FR-02).
-- ----------------------------------------------------------------------------
create table public.contract_changes (
  id uuid primary key default gen_random_uuid(),
  contract_id uuid not null references public.contracts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  changes jsonb not null,
  reason text,
  created_at timestamptz not null default now()
);

create index contract_changes_contract_idx on public.contract_changes (contract_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Tabla: idempotency_keys
-- Las operaciones económicas aceptan una clave de idempotencia (patrón
-- Stripe): si la misma clave llega dos veces (doble clic, reintento tras
-- error de red) se devuelve el resultado original sin repetir efectos.
-- ----------------------------------------------------------------------------
create table public.idempotency_keys (
  key uuid primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  operation text not null,
  result jsonb,
  created_at timestamptz not null default now()
);

create index idempotency_keys_user_idx on public.idempotency_keys (user_id, created_at desc);

-- ----------------------------------------------------------------------------
-- Tabla: economy_settings (singleton)
-- Configuración económica del servidor: recompensas por dificultad,
-- tramos de bonificación, fórmula de XP y rangos. Legible por usuarios
-- autenticados; modificable solo con service_role.
-- ----------------------------------------------------------------------------
create table public.economy_settings (
  id integer primary key default 1 check (id = 1),
  settings jsonb not null,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Vistas (security_invoker: respetan el RLS de las tablas base)
-- ----------------------------------------------------------------------------

-- Actividad reciente unificada para el dashboard y el historial.
create view public.v_activity with (security_invoker = true) as
  select cc.user_id,
         'contract_completed' as kind,
         cc.title_snapshot as title,
         cc.cr_awarded as amount_cr,
         cc.completed_at as occurred_at
  from public.contract_completions cc
union all
  select m.user_id,
         'milestone_completed',
         m.title,
         m.reward_cr,
         m.completed_at
  from public.milestones m
  where m.status = 'completed'
union all
  select r.user_id,
         'reward_redeemed',
         r.reward_title_snapshot,
         r.amount_cr,
         r.redeemed_at
  from public.redemptions r
union all
  select g.user_id,
         'goal_completed',
         g.title,
         null::integer,
         g.completed_at
  from public.goals g
  where g.completed_at is not null
union all
  select ua.user_id,
         'achievement_unlocked',
         a.name,
         null::integer,
         ua.unlocked_at
  from public.user_achievements ua
  join public.achievements a on a.id = ua.achievement_id;

-- Progreso de objetivos con créditos activos reservados.
create view public.v_goal_progress with (security_invoker = true) as
  select g.id,
         g.user_id,
         g.title,
         g.description,
         g.image_url,
         g.target_cr,
         g.priority,
         g.status,
         g.target_date,
         g.completed_at,
         g.created_at,
         g.updated_at,
         coalesce((
           select sum(a.amount_cr - a.released_cr)
           from public.goal_allocations a
           where a.goal_id = g.id
         ), 0)::integer as allocated_cr
  from public.goals g;
