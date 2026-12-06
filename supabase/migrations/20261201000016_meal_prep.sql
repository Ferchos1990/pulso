-- Tanda 7 · Meal prep semanal (docs/03 y docs/05 · Meal prep).
--
-- 1. prep_batches: lotes cocinados de una vez («Pollo con arroz», 5 raciones). Ingredientes de la
--    base de alimentos con sus gramos (jsonb, misma forma que las opciones del plan). Las kcal y
--    macros por ración se calculan (total ÷ raciones); no se guardan aparte.
-- 2. prep_slots: plan de la semana. Una fila por día y toma (desayuno, comida, cena) con raciones
--    de un lote o una comida suelta. `foods` guarda los alimentos de lo planificado (copia, para
--    que el historial no cambie si luego se edita o borra el lote). `status`: 'followed' (cumplió
--    el meal prep) o 'skipped' (comió otra cosa); null = aún sin responder.
--
-- Permisos (como el plan por comidas):
--   · El cliente ve, crea, cambia y borra todo lo suyo.
--   · El profesional lo VE con permiso de nutrición o de asignar nutrición, y lo PROPONE (crea y
--     cambia) solo con permiso de asignar nutrición (pro_can en la base de datos). Lo que crea
--     queda con created_by = profesional y el cliente lo ve como «propuesto».
--   · El profesional solo cambia o borra lotes que creó él, y tomas que el cliente aún no ha
--     respondido. Nunca puede marcar una toma como seguida o no seguida (trigger).
--   · Si el cliente borra su cuenta, se borra todo (on delete cascade). Si el profesional borra la
--     suya, lo que propuso se queda al cliente (created_by pasa a nulo).
--
-- No se modifica ni se borra ningún dato existente: solo se añaden dos tablas nuevas.

create table public.prep_batches (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  created_by  uuid references public.profiles(id) on delete set null,
  name        text not null check (char_length(name) between 1 and 80),
  servings    int  not null check (servings between 1 and 50),
  -- [{food_id, name, grams, kcal, protein, carbs, fat}] del lote entero (máx. 30 ingredientes)
  ingredients jsonb not null default '[]'::jsonb
              check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) <= 30),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index prep_batches_user on public.prep_batches (user_id);

create trigger prep_batches_touch before update on public.prep_batches
  for each row execute function public.touch_updated_at();

create table public.prep_slots (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  created_by  uuid references public.profiles(id) on delete set null,
  day         date not null,
  meal        text not null check (meal in ('breakfast', 'lunch', 'dinner')),
  -- Raciones de un lote (batch_id + servings) o comida suelta (batch_id nulo, servings 1)
  batch_id    uuid references public.prep_batches(id) on delete set null,
  servings    numeric(4,2) not null default 1 check (servings > 0 and servings <= 10),
  name        text not null check (char_length(name) between 1 and 80),
  foods       jsonb not null default '[]'::jsonb
              check (jsonb_typeof(foods) = 'array' and jsonb_array_length(foods) between 1 and 30),
  status      text check (status in ('followed', 'skipped')),
  answered_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, day, meal)
);
create index prep_slots_batch on public.prep_slots (batch_id) where batch_id is not null;

create trigger prep_slots_touch before update on public.prep_slots
  for each row execute function public.touch_updated_at();

-- Reglas que RLS no puede expresar por columna:
--   · Solo el cliente responde (status). Cambiar lo planificado borra la respuesta.
--   · Quien cambia lo planificado pasa a figurar como autor (propuesto por el profesional o no).
create or replace function public.prep_slots_guard()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    if new.status is not null and v_uid is distinct from new.user_id then
      raise exception 'Solo el cliente puede marcar si siguió el meal prep' using errcode = '42501';
    end if;
    new.answered_at := case when new.status is null then null else now() end;
    return new;
  end if;
  if new.user_id <> old.user_id or new.day <> old.day or new.meal <> old.meal then
    raise exception 'No se puede mover una toma del meal prep a otro cliente, día o toma' using errcode = '42501';
  end if;
  if (new.batch_id is distinct from old.batch_id or new.servings <> old.servings
      or new.name <> old.name or new.foods <> old.foods) then
    new.created_by := v_uid;
    if new.status is not distinct from old.status then
      new.status := null;
    end if;
  end if;
  if new.status is distinct from old.status then
    if v_uid is distinct from new.user_id then
      raise exception 'Solo el cliente puede marcar si siguió el meal prep' using errcode = '42501';
    end if;
    new.answered_at := case when new.status is null then null else now() end;
  end if;
  return new;
end;
$$;

create trigger prep_slots_guard before insert or update on public.prep_slots
  for each row execute function public.prep_slots_guard();

alter table public.prep_batches enable row level security;
alter table public.prep_slots   enable row level security;

-- Lotes
create policy prep_batches_select on public.prep_batches for select to authenticated
  using (user_id = (select auth.uid())
    or public.pro_can(user_id, 'nutrition') or public.pro_can(user_id, 'assign_nutrition'));
create policy prep_batches_insert on public.prep_batches for insert to authenticated
  with check (created_by = (select auth.uid())
    and (user_id = (select auth.uid()) or public.pro_can(user_id, 'assign_nutrition')));
create policy prep_batches_update on public.prep_batches for update to authenticated
  using (user_id = (select auth.uid())
    or (created_by = (select auth.uid()) and public.pro_can(user_id, 'assign_nutrition')))
  with check (user_id = (select auth.uid())
    or (created_by = (select auth.uid()) and public.pro_can(user_id, 'assign_nutrition')));
create policy prep_batches_delete on public.prep_batches for delete to authenticated
  using (user_id = (select auth.uid())
    or (created_by = (select auth.uid()) and public.pro_can(user_id, 'assign_nutrition')));

-- Plan de la semana
create policy prep_slots_select on public.prep_slots for select to authenticated
  using (user_id = (select auth.uid())
    or public.pro_can(user_id, 'nutrition') or public.pro_can(user_id, 'assign_nutrition'));
create policy prep_slots_insert on public.prep_slots for insert to authenticated
  with check (created_by = (select auth.uid())
    and (user_id = (select auth.uid()) or public.pro_can(user_id, 'assign_nutrition'))
    and (batch_id is null or exists (
      select 1 from public.prep_batches b where b.id = batch_id and b.user_id = prep_slots.user_id)));
create policy prep_slots_update on public.prep_slots for update to authenticated
  using (user_id = (select auth.uid())
    or (status is null and public.pro_can(user_id, 'assign_nutrition')))
  with check ((user_id = (select auth.uid()) or public.pro_can(user_id, 'assign_nutrition'))
    and (batch_id is null or exists (
      select 1 from public.prep_batches b where b.id = batch_id and b.user_id = prep_slots.user_id)));
create policy prep_slots_delete on public.prep_slots for delete to authenticated
  using (user_id = (select auth.uid())
    or (status is null and public.pro_can(user_id, 'assign_nutrition')));

revoke all on public.prep_batches, public.prep_slots from anon;
revoke truncate, references, trigger on public.prep_batches, public.prep_slots from authenticated;
grant select, insert, update, delete on public.prep_batches, public.prep_slots to authenticated;

comment on table public.prep_batches is 'Meal prep: lotes cocinados (ingredientes del lote entero y número de raciones).';
comment on table public.prep_slots is 'Meal prep: plan de la semana por día y toma, con la respuesta del cliente (seguido / comió otra cosa).';
