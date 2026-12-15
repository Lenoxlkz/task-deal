-- ============================================================================
-- TASK DEAL — Migración 0006: Datos iniciales (configuración económica y logros)
-- ----------------------------------------------------------------------------
-- Idempotente: puede ejecutarse varias veces sin duplicar. Aplica con
-- `supabase db push` o pegándolo en el SQL Editor de Supabase.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Configuración económica del servidor (secciones 6.1, 6.2 y FR-06 del PRD)
-- ----------------------------------------------------------------------------
insert into public.economy_settings (id, settings)
values (
  1,
  $json$
  {
    "difficultyRewards": {
      "easy":     { "xp": 20,  "cr": 10 },
      "normal":   { "xp": 50,  "cr": 25 },
      "hard":     { "xp": 100, "cr": 50 },
      "advanced": { "xp": 180, "cr": 90 },
      "epic":     { "xp": 300, "cr": 150 }
    },
    "bonusTiers": [
      { "minRatio": 0.5, "multiplier": 1.5 },
      { "minRatio": 0.3, "multiplier": 1.3 },
      { "minRatio": 0.1, "multiplier": 1.1 },
      { "minRatio": 0.0, "multiplier": 1.0 }
    ],
    "xp": { "base": 100, "perLevel": 50 },
    "ranks": [
      { "name": "Novato",     "minLevel": 1 },
      { "name": "Operador",   "minLevel": 6 },
      { "name": "Estratega",  "minLevel": 11 },
      { "name": "Ejecutivo",  "minLevel": 21 },
      { "name": "Maestro",    "minLevel": 36 },
      { "name": "Élite",      "minLevel": 51 }
    ]
  }
  $json$::jsonb
)
on conflict (id) do nothing;

-- ----------------------------------------------------------------------------
-- Logros iniciales (FR-08). El otorgamiento lo gestiona check_achievements().
-- ----------------------------------------------------------------------------
insert into public.achievements (code, name, description, icon, threshold, sort_order)
values
  ('first_contract', 'Primer acuerdo',
   'Completa tu primer contrato y cobra tu primera recompensa.', 'handshake', 1, 1),
  ('first_credits', 'Primer capital',
   'Gana tus primeros créditos virtuales completando trabajo real.', 'coins', 1, 2),
  ('first_goal', 'Primer objetivo',
   'Crea tu primer objetivo personal financiado con créditos.', 'target', 1, 3),
  ('negotiator', 'Negociador',
   'Completa 10 contratos. Cierras tratos y los cumples.', 'briefcase', 10, 4),
  ('anticipation', 'Anticipación',
   'Completa 5 contratos antes del plazo y reclama la bonificación.', 'zap', 5, 5),
  ('collector', 'Coleccionista',
   'Canjea 5 recompensas personales con tus créditos.', 'gift', 5, 6),
  ('visionary', 'Visionario',
   'Alcanza el crédito objetivo de una meta personal.', 'eye', 1, 7),
  ('constancy', 'Constancia',
   'Completa contratos durante 3 semanas distintas.', 'calendar-check', 3, 8)
on conflict (code) do nothing;
