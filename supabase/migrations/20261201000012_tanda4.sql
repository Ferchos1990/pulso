-- Tanda 4 · Comida rápida, entreno sin conexión y semanas de descarga (docs/03 y docs/05).
--
-- 1. meal_plan_items.options: opciones de cada toma del plan con sus alimentos y cantidades.
--    Las políticas de meal_plan_items no cambian (las edita quien puede editar el plan).
-- 2. foods.barcode: código de barras de los alimentos propios creados con el escáner.
--    El rol anon NO recibe esta columna (0009 concede columnas concretas).
-- 3. workouts.client_ref: identificador que genera el teléfono para cada entreno. Un entreno
--    terminado sin conexión se reintenta al volver la red; con este índice único no se duplica.
-- 4. deload_weeks: semanas marcadas como descarga. Las ve el cliente y el profesional con
--    permiso de entrenamiento (pro_can 'training'); solo el cliente las marca o desmarca.

-- 1. Opciones del plan por comidas
alter table public.meal_plan_items
  add column options jsonb not null default '[]'::jsonb;
alter table public.meal_plan_items
  add constraint meal_plan_items_options_array
  check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) <= 8);

comment on column public.meal_plan_items.options is
  'Opciones de la toma: [{name, foods:[{food_id, name, grams, kcal, protein, carbs, fat}]}]. Valores ya calculados para esos gramos.';

-- 2. Código de barras de alimentos propios
alter table public.foods
  add column barcode text check (barcode ~ '^[0-9]{8,14}$');
create index foods_owner_barcode on public.foods (owner_id, barcode) where barcode is not null;

-- 3. Entrenos sin conexión: sin duplicados al sincronizar
alter table public.workouts add column client_ref uuid;
create unique index workouts_user_client_ref on public.workouts (user_id, client_ref) where client_ref is not null;

-- 4. Semanas de descarga
create table public.deload_weeks (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),  -- lunes
  created_at  timestamptz not null default now(),
  primary key (user_id, week_start)
);

alter table public.deload_weeks enable row level security;

create policy deload_select on public.deload_weeks for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'training'));
create policy deload_insert on public.deload_weeks for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy deload_delete on public.deload_weeks for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.deload_weeks from anon;
revoke update, truncate, references, trigger on public.deload_weeks from authenticated;
grant select, insert, delete on public.deload_weeks to authenticated;
