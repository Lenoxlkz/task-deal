-- ============================================================================
-- TASK DEAL — Migración 0008: Gamificación — cofres, colección y jardín
-- ----------------------------------------------------------------------------
-- Cofres: cada contrato completado genera un cofre pendiente (no consume CR
-- ni XP: la economía queda intacta). Abrir un cofre otorga un coleccionable
-- aleatorio por rareza (común 60% / raro 25% / épico 12% / legendario 3%),
-- de forma atómica e idempotente. Si la rareza tirada ya está completa, se
-- escala a la siguiente; la colección completa detiene la apertura.
--
-- Jardín: los árboles se derivan de contract_completions (especie según la
-- dificultad del contrato, ejemplar dorado si fue anticipado). Sin estado
-- extra en la base de datos.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Catálogo de coleccionables (solo lectura para los usuarios).
-- ----------------------------------------------------------------------------
create table public.collection_items (
  item_key text primary key,
  name text not null,
  icon text not null,
  rarity text not null check (rarity in ('comun', 'raro', 'epico', 'legendario')),
  sort integer not null default 0
);

comment on table public.collection_items is
  'Catálogo estático de coleccionables que pueden salir de los cofres.';

-- ----------------------------------------------------------------------------
-- Items obtenidos por el usuario. Solo el RPC open_chest (security definer)
-- inserta: no existen políticas de escritura para clientes.
-- ----------------------------------------------------------------------------
create table public.user_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_key text not null references public.collection_items (item_key),
  rarity text not null check (rarity in ('comun', 'raro', 'epico', 'legendario')),
  source text not null default 'chest',
  acquired_at timestamptz not null default now(),
  unique (user_id, item_key)
);

create index user_items_user_idx on public.user_items (user_id, acquired_at desc);

-- ----------------------------------------------------------------------------
-- RLS: los usuarios leen su colección y el catálogo. Nada de escritura
-- directa desde el cliente (el RPC es la única puerta).
-- ----------------------------------------------------------------------------
alter table public.collection_items enable row level security;
alter table public.user_items enable row level security;

create policy "collection_items_select_all" on public.collection_items
  for select to authenticated using (true);

create policy "user_items_select_own" on public.user_items
  for select to authenticated using (user_id = auth.uid());

-- ----------------------------------------------------------------------------
-- Semilla del catálogo (24 piezas).
-- ----------------------------------------------------------------------------
insert into public.collection_items (item_key, name, icon, rarity, sort) values
  ('brote',            'Brote',            '🌱', 'comun', 1),
  ('trebol',           'Trébol',           '🍀', 'comun', 2),
  ('piedra-pulida',    'Piedra pulida',    '🪨', 'comun', 3),
  ('vela',             'Vela',             '🕯️', 'comun', 4),
  ('hilo-rojo',        'Hilo rojo',        '🧵', 'comun', 5),
  ('pluma',            'Pluma',            '🪶', 'comun', 6),
  ('caracol',          'Caracol',          '🐌', 'comun', 7),
  ('hoja',             'Hoja',             '🍃', 'comun', 8),
  ('seta-luminosa',    'Seta luminosa',    '🍄', 'raro', 1),
  ('concha-nacar',     'Concha nácar',     '🐚', 'raro', 2),
  ('orbe-menor',       'Orbe menor',       '🔮', 'raro', 3),
  ('llave-antigua',    'Llave antigua',    '🗝️', 'raro', 4),
  ('nido',             'Nido',             '🪺', 'raro', 5),
  ('brujula',          'Brújula',          '🧭', 'raro', 6),
  ('campana',          'Campana',          '🔔', 'raro', 7),
  ('gema-runica',      'Gema rúnica',      '💎', 'epico', 1),
  ('prisma',           'Prisma',           '🌈', 'epico', 2),
  ('mariposa-estelar', 'Mariposa estelar', '🦋', 'epico', 3),
  ('estrella-fugaz',   'Estrella fugaz',   '🌠', 'epico', 4),
  ('varita',           'Varita',           '🪄', 'epico', 5),
  ('dragon-diminuto',  'Dragón diminuto',  '🐉', 'legendario', 1),
  ('corona-del-alba',  'Corona del alba',  '👑', 'legendario', 2),
  ('nucleo-solar',     'Núcleo solar',     '🌟', 'legendario', 3),
  ('luna-menguante',   'Luna menguante',   '🌙', 'legendario', 4);

-- ----------------------------------------------------------------------------
-- Estado de cofres (lectura): ganados, abiertos y pendientes, más el resumen
-- de la colección.
-- ----------------------------------------------------------------------------
create or replace function public.chest_status()
returns jsonb
language plpgsql
stable
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_earned integer;
  v_opened integer;
  v_owned integer;
  v_total integer;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  select count(*) into v_earned
  from public.contract_completions cc where cc.user_id = v_user;

  select count(*) into v_opened
  from public.user_items i where i.user_id = v_user and i.source = 'chest';

  select count(*), (select count(*) from public.collection_items)
  into v_owned, v_total
  from public.user_items i where i.user_id = v_user;

  return jsonb_build_object(
    'earned', v_earned,
    'opened', v_opened,
    'pending', greatest(v_earned - v_opened, 0),
    'owned', v_owned,
    'total', v_total
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Abrir un cofre (RPC atómica e idempotente).
-- ----------------------------------------------------------------------------
create or replace function public.open_chest(
  p_idempotency_key uuid default gen_random_uuid()
)
returns jsonb
language plpgsql
volatile
security definer set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_result jsonb;
  v_earned integer;
  v_opened integer;
  v_roll numeric;
  v_rarity text;
  v_tier integer;
  v_item public.collection_items;
begin
  if v_user is null then raise exception 'ERR_NOT_AUTHENTICATED'; end if;

  -- (idempotencia) misma clave → mismo resultado, sin repetir efectos
  begin
    insert into public.idempotency_keys (key, user_id, operation)
    values (p_idempotency_key, v_user, 'open_chest');
  exception when unique_violation then
    select k.result into v_result
    from public.idempotency_keys k
    where k.key = p_idempotency_key and k.user_id = v_user;
    if v_result is not null then
      return v_result;
    end if;
    raise exception 'ERR_OPERATION_IN_PROGRESS';
  end;

  select count(*) into v_earned
  from public.contract_completions cc where cc.user_id = v_user;
  select count(*) into v_opened
  from public.user_items i where i.user_id = v_user and i.source = 'chest';

  if v_earned - v_opened <= 0 then
    raise exception 'ERR_NO_CHEST_AVAILABLE';
  end if;

  -- Tirada ponderada (una sola llamada a random()): 60/25/12/3.
  v_roll := random();
  v_rarity := case
    when v_roll < 0.03 then 'legendario'
    when v_roll < 0.15 then 'epico'
    when v_roll < 0.40 then 'raro'
    else 'comun'
  end;

  -- Elegir pieza pendiente de la rareza tirada; si está completa, escalar
  -- a la siguiente hasta la legendaria.
  v_tier := array_position(array['comun', 'raro', 'epico', 'legendario'], v_rarity);
  while v_tier <= 4 loop
    select * into v_item
    from public.collection_items ci
    where ci.rarity = (array['comun', 'raro', 'epico', 'legendario'])[v_tier]
      and not exists (
        select 1 from public.user_items ui
        where ui.user_id = v_user and ui.item_key = ci.item_key
      )
    order by random()
    limit 1;
    exit when found;
    v_tier := v_tier + 1;
  end loop;

  -- Plan B: cualquier pieza pendiente del catálogo.
  if v_item is null then
    select * into v_item
    from public.collection_items ci
    where not exists (
      select 1 from public.user_items ui
      where ui.user_id = v_user and ui.item_key = ci.item_key
    )
    order by random()
    limit 1;
  end if;

  if v_item is null then
    raise exception 'ERR_COLLECTION_COMPLETE';
  end if;

  insert into public.user_items (user_id, item_key, rarity, source)
  values (v_user, v_item.item_key, v_item.rarity, 'chest');

  v_result := jsonb_build_object(
    'item', jsonb_build_object(
      'item_key', v_item.item_key,
      'name', v_item.name,
      'icon', v_item.icon,
      'rarity', v_item.rarity
    ),
    'pending', greatest(v_earned - v_opened - 1, 0)
  );

  update public.idempotency_keys k
     set result = v_result
   where k.key = p_idempotency_key and k.user_id = v_user;

  return v_result;
end;
$$;

-- ----------------------------------------------------------------------------
-- PERMISOS: RPC de gamificación solo para usuarios autenticados.
-- ----------------------------------------------------------------------------
revoke execute on function public.chest_status() from public, anon;
revoke execute on function public.open_chest(uuid) from public, anon;
grant execute on function public.chest_status() to authenticated;
grant execute on function public.open_chest(uuid) to authenticated;
