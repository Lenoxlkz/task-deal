-- ============================================================================
-- TASK DEAL — Migración 0012: más coleccionables + mascotas virtuales
-- ----------------------------------------------------------------------------
-- Colección: 12 piezas nuevas (36 en total) para que los cofres sigan dando
-- sorpresa más tiempo.
--
-- Mascotas: una por usuario. Nace como cría al adoptarla y crece con la
-- racha semanal de contratos completados (misma definición que
-- get_analytics): 2 semanas → adulta. Se alimenta con CR del saldo libre
-- (no del reservado en objetivos) y NO otorga ventajas: es compañía y
-- motivación visual, la economía real queda intacta.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 12 coleccionables nuevos.
-- ----------------------------------------------------------------------------
insert into public.collection_items (item_key, name, icon, rarity, sort) values
  ('mapa-tesoro',       'Mapa del tesoro',  '🗺️', 'comun', 9),
  ('tintero',           'Tintero',          '🖋️', 'comun', 10),
  ('cuerda',            'Cuerda de seda',   '🪢', 'comun', 11),
  ('baculo',            'Báculo corto',     '🪈', 'comun', 12),
  ('linterna',          'Linterna',         '🔦', 'comun', 13),
  ('cristal-heledo',    'Cristal de hielo', '❄️', 'raro', 8),
  ('reloj-arena',       'Reloj de arena',   '⏳', 'raro', 9),
  ('pergamino',         'Pergamino',        '📜', 'raro', 10),
  ('corazon-roble',     'Corazón de roble', '🪵', 'raro', 11),
  ('fenix-pluma',       'Pluma de fénix',   '🔥', 'epico', 6),
  ('tortuga-dragon',    'Tortuga-dragón',   '🐢', 'epico', 7),
  ('portal',            'Portal',           '🌀', 'legendario', 5)
on conflict (item_key) do nothing;

-- ----------------------------------------------------------------------------
-- Mascotas: catálogo (solo lectura) + una por usuario.
-- ----------------------------------------------------------------------------
create table public.pet_species (
  species_key text primary key,
  name text not null,
  -- Emojis de las 3 etapas: cría, joven, adulta.
  icon_baby text not null,
  icon_juvenile text not null,
  icon_adult text not null,
  sort integer not null default 0
);

comment on table public.pet_species is
  'Catálogo de mascotas adoptables. Cada etapa se muestra con un emoji distinto.';

create table public.user_pets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  species_key text not null references public.pet_species (species_key),
  name text not null,
  adopted_at timestamptz not null default now(),
  fed_at timestamptz,              -- última vez que se le dio de comer (CR)
  fed_count integer not null default 0
);

comment on table public.user_pets is
  'Mascota del usuario (una por cuenta). Crece con la racha semanal, no con CR.';

create index user_pets_user_idx on public.user_pets (user_id);

-- ----------------------------------------------------------------------------
-- RLS: catálogo legible por todos los autenticados; la mascota propia solo
-- se lee. Adopción, comida y renombrado SIEMPRE por RPC (security definer):
-- ninguna política de escritura directa.
-- ----------------------------------------------------------------------------
alter table public.pet_species enable row level security;
alter table public.user_pets enable row level security;

create policy "pet_species_select_all" on public.pet_species
  for select to authenticated using (true);

create policy "user_pets_select_own" on public.user_pets
  for select to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Semilla del catálogo (8 especies).
-- ----------------------------------------------------------------------------
insert into public.pet_species (species_key, name, icon_baby, icon_juvenile, icon_adult, sort) values
  ('dragon',    'Dragón',     '🐉', '🐲', '🐉', 1),
  ('zorro',     'Zorro',      '🦊', '🐾', '🦊', 2),
  ('gato',      'Gato',       '🐱', '🐈', '🐈‍⬛', 3),
  ('buho',      'Búho',       '🐣', '🦉', '🦉', 4),
  ('conejo',    'Conejo',     '🐰', '🐇', '🐇', 5),
  ('pinguino',  'Pingüino',   '🐣', '🐧', '🐧', 6),
  ('axolotl',   'Axolotl',    '🐟', '🦎', '🦎', 7),
  ('unicornio', 'Unicornio',  '🦄', '🐴', '🦄', 8)
on conflict (species_key) do nothing;

-- ----------------------------------------------------------------------------
-- pet_state(): todo lo que la UI de la mascota necesita, en una llamada.
--   streak      → racha semanal actual (semanas consecutivas con ≥1 contrato
--                  completado, mismo criterio que get_analytics)
--   stage       → 'baby' (<2), 'juvenile' (2-3), 'adult' (≥4)
--   growth      → 0-100 dentro de la etapa actual
--   next_feed   → puede comer (hace >12 h) y hay CR suficiente
--   feed_cost   → coste de la próxima comida (crece con fed_count)
-- ----------------------------------------------------------------------------
create or replace function public.pet_state()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_pet public.user_pets;
  v_species public.pet_species;
  v_streak integer := 0;
  v_week date;
  v_weeks date[];
  v_stage text;
  v_growth integer := 0;
  v_feed_cost integer;
  v_can_feed boolean;
  v_available integer;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  select * into v_pet from public.user_pets up where up.user_id = v_user;
  if not found then
    return jsonb_build_object('pet', null);
  end if;
  select * into v_species from public.pet_species ps where ps.species_key = v_pet.species_key;

  -- Todas las semanas con ≥1 completado, en UNA consulta.
  select array_agg(distinct date_trunc('week', cc.completed_at)::date) into v_weeks
  from public.contract_completions cc
  where cc.user_id = v_user;

  if v_weeks is not null then
    -- Avanzar hasta la semana con datos más reciente (máx. 52 saltos).
    -- La racha previa a la adopción también cuenta: la mascota puede nacer
    -- ya crecida si el usuario venía cumpliendo contratos.
    v_week := date_trunc('week', now())::date;
    while not (v_week = any(v_weeks)) and v_week > (select min(w) from unnest(v_weeks) w) loop
      v_week := v_week - 7;
    end loop;
    -- Contar semanas consecutivas hacia atrás.
    if v_week = any(v_weeks) then
      loop
        v_streak := v_streak + 1;
        v_week := v_week - 7;
        exit when not (v_week = any(v_weeks));
      end loop;
    end if;
  end if;

  -- Etapa y crecimiento dentro de la etapa.
  if v_streak >= 4 then
    v_stage := 'adult';
    v_growth := 100;
  elsif v_streak >= 2 then
    v_stage := 'juvenile';
    v_growth := round((v_streak - 2) * 100.0 / 2)::integer;  -- 2→0%, 3→50%
  else
    v_stage := 'baby';
    v_growth := round(v_streak * 100.0 / 2)::integer;        -- 0→0%, 1→50%
  end if;

  -- Comida: coste creciente y cooldown de 12 h.
  v_feed_cost := 10 + least(v_pet.fed_count, 20) * 2;        -- 10-50 CR
  select coalesce(w.available_cr, 0) into v_available
  from public.wallets w where w.user_id = v_user;
  v_can_feed := (v_pet.fed_at is null or v_pet.fed_at < now() - interval '12 hours')
    and v_available >= v_feed_cost;

  return jsonb_build_object(
    'pet', jsonb_build_object(
      'name', v_pet.name,
      'species', v_species.name,
      'species_key', v_pet.species_key,
      'adopted_at', v_pet.adopted_at,
      'fed_at', v_pet.fed_at,
      'fed_count', v_pet.fed_count
    ),
    'icons', jsonb_build_object(
      'baby', v_species.icon_baby,
      'juvenile', v_species.icon_juvenile,
      'adult', v_species.icon_adult
    ),
    'streak', v_streak,
    'stage', v_stage,
    'growth', v_growth,
    'feed_cost', v_feed_cost,
    'can_feed', v_can_feed
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- adopt_pet(): crea la mascota (una por usuario, idempotente).
-- ----------------------------------------------------------------------------
create or replace function public.adopt_pet(p_species_key text, p_name text)
returns jsonb
language plpgsql
volatile
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_species public.pet_species;
  v_existing public.user_pets;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  select * into v_existing from public.user_pets up where up.user_id = v_user;
  if found then
    return jsonb_build_object('error', 'ERR_PET_ALREADY_ADOPTED');
  end if;

  select * into v_species from public.pet_species ps where ps.species_key = p_species_key;
  if not found then raise exception 'ERR_PET_SPECIES_NOT_FOUND'; end if;

  if p_name is null or length(trim(p_name)) < 2 or length(trim(p_name)) > 24 then
    raise exception 'ERR_PET_NAME_INVALID';
  end if;

  insert into public.user_pets (user_id, species_key, name)
  values (v_user, p_species_key, trim(p_name));

  return jsonb_build_object('ok', true);
end;
$$;

-- ----------------------------------------------------------------------------
-- rename_pet(): cambia el nombre de la mascota (2-24 caracteres).
-- ----------------------------------------------------------------------------
create or replace function public.rename_pet(p_name text)
returns jsonb
language plpgsql
volatile
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  if p_name is null or length(trim(p_name)) < 2 or length(trim(p_name)) > 24 then
    raise exception 'ERR_PET_NAME_INVALID';
  end if;

  update public.user_pets
     set name = trim(p_name)
   where user_id = v_user;

  if not found then raise exception 'ERR_PET_NOT_FOUND'; end if;

  return jsonb_build_object('ok', true);
end;
$$;

-- ----------------------------------------------------------------------------
-- feed_pet(): gasta CR del saldo libre (transacción real en el libro mayor).
-- ----------------------------------------------------------------------------
create or replace function public.feed_pet(
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
volatile
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_pet public.user_pets;
  v_cost integer;
  v_available integer;
  v_result jsonb;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'feed_pet');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  select * into v_pet from public.user_pets up where up.user_id = v_user
   for update;
  if not found then raise exception 'ERR_PET_NOT_FOUND'; end if;

  if v_pet.fed_at is not null and v_pet.fed_at > now() - interval '12 hours' then
    raise exception 'ERR_PET_NOT_HUNGRY';
  end if;

  v_cost := 10 + least(v_pet.fed_count, 20) * 2;

  -- Validar saldo libre (mismo patrón que redeem_reward).
  select w.available_cr into v_available
  from public.wallets w where w.user_id = v_user for update;
  if not found then raise exception 'ERR_WALLET_NOT_FOUND'; end if;
  if v_available < v_cost then
    raise exception 'ERR_INSUFFICIENT_FUNDS';
  end if;

  perform set_config('td.system_op', 'true', true);

  -- Gasto real en el libro mayor (billetera + transactions).
  perform public.apply_wallet_tx(
    v_user, 'reward_redemption', -v_cost, 0,
    'pet', v_pet.id, 'Comida para ' || v_pet.name
  );

  update public.user_pets
     set fed_at = now(), fed_count = fed_count + 1
   where user_id = v_user;

  v_result := jsonb_build_object('ok', true, 'cost', v_cost);

  update public.idempotency_keys k
     set result = v_result
   where k.key = p_idempotency_key and k.user_id = v_user;

  return v_result;
end;
$$;

revoke execute on function public.pet_state() from public, anon;
revoke execute on function public.adopt_pet(text, text) from public, anon;
revoke execute on function public.rename_pet(text) from public, anon;
revoke execute on function public.feed_pet(uuid) from public, anon;
grant execute on function public.pet_state() to authenticated;
grant execute on function public.adopt_pet(text, text) to authenticated;
grant execute on function public.rename_pet(text) to authenticated;
grant execute on function public.feed_pet(uuid) to authenticated;
