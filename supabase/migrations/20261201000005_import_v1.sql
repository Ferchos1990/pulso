-- Pulso · 0005 · Importación desde Pulso v1
-- Guarda el id original de cada registro del Pulso v1 (`legacy_id`) para no duplicar
-- nada si el usuario importa el mismo archivo dos veces, y añade la función
-- `import_v1_rows`, que inserta un lote con la sesión del usuario (RLS activa).

alter table public.exercises         add column legacy_id text;
alter table public.routines          add column legacy_id text;
alter table public.workouts          add column legacy_id text;
alter table public.activities        add column legacy_id text;
alter table public.foods             add column legacy_id text;
alter table public.food_entries      add column legacy_id text;
alter table public.body_measurements add column legacy_id text;

-- Únicos por usuario. Los registros creados en v2 tienen legacy_id nulo y no chocan
-- (en Postgres dos nulos nunca son iguales).
create unique index exercises_owner_legacy  on public.exercises         (owner_id, legacy_id);
create unique index routines_owner_legacy   on public.routines          (owner_id, legacy_id);
create unique index workouts_user_legacy    on public.workouts          (user_id, legacy_id);
create unique index activities_user_legacy  on public.activities        (user_id, legacy_id);
create unique index foods_owner_legacy      on public.foods             (owner_id, legacy_id);
create unique index food_entries_user_legacy on public.food_entries     (user_id, legacy_id);
create unique index body_user_legacy        on public.body_measurements (user_id, legacy_id);

comment on column public.workouts.legacy_id is 'Id del registro en Pulso v1 (importación). Nulo en registros creados en v2.';

-- Inserta un lote ya convertido al formato v2. Devuelve cuántas filas nuevas se han creado
-- (las que ya existían se saltan). Es SECURITY INVOKER: las políticas RLS se aplican igual
-- que si el usuario insertara cada fila; cada llamada es una transacción (todo o nada).
create or replace function public.import_v1_rows(p_kind text, p_rows jsonb)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_n   int := 0;
  v_rc  int;
  v_id  uuid;
  r     jsonb;
begin
  if v_uid is null then
    raise exception 'Sin sesión' using errcode = '28000';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1000 then
    raise exception 'Lote no válido' using errcode = '22023';
  end if;

  if p_kind = 'exercises' then
    insert into exercises (owner_id, legacy_id, name, muscle_group)
    select v_uid, x->>'legacy_id', x->>'name', x->>'muscle_group'
    from jsonb_array_elements(p_rows) x
    on conflict (owner_id, legacy_id) do nothing;
    get diagnostics v_n = row_count;

  elsif p_kind = 'foods' then
    insert into foods (owner_id, legacy_id, name, kcal, protein, carbs, fat, portion_g, source)
    select v_uid, x->>'legacy_id', x->>'name', (x->>'kcal')::numeric, (x->>'protein')::numeric,
           (x->>'carbs')::numeric, (x->>'fat')::numeric, (x->>'portion_g')::numeric, 'user'
    from jsonb_array_elements(p_rows) x
    on conflict (owner_id, legacy_id) do nothing;
    get diagnostics v_n = row_count;

  elsif p_kind = 'routines' then
    -- Fila a fila, sin RETURNING ni ON CONFLICT: la política de lectura de rutinas no ve
    -- la fila nueva dentro de la misma sentencia (ver docs/03), así que se comprueba antes
    -- si ya existe. Si dos importaciones coinciden a la vez, el índice único lo impide.
    for r in select * from jsonb_array_elements(p_rows) loop
      if not exists (select 1 from routines where owner_id = v_uid and legacy_id = r->>'legacy_id') then
        v_id := gen_random_uuid();
        insert into routines (id, owner_id, client_id, name, is_template, legacy_id)
        values (v_id, v_uid, v_uid, r->>'name', false, r->>'legacy_id');
        v_n := v_n + 1;
        insert into routine_items (routine_id, position, exercise_id, sets, reps, rest_seconds, superset, note, alternative)
        select v_id, (i->>'position')::int, e.id, (i->>'sets')::int, i->>'reps', (i->>'rest_seconds')::int,
               i->>'superset', i->>'note', i->>'alternative'
        from jsonb_array_elements(r->'items') i
        join lateral (
          select ex.id from exercises ex
          where (ex.owner_id is null and ex.slug = i->>'exercise_slug')
             or (ex.owner_id = v_uid and ex.legacy_id = i->>'exercise_legacy_id')
          limit 1
        ) e on true;
      end if;
    end loop;

  elsif p_kind = 'workouts' then
    for r in select * from jsonb_array_elements(p_rows) loop
      v_id := gen_random_uuid();
      insert into workouts (id, user_id, name, started_at, duration_seconds, legacy_id)
      values (v_id, v_uid, r->>'name', (r->>'started_at')::timestamptz, (r->>'duration_seconds')::int, r->>'legacy_id')
      on conflict (user_id, legacy_id) do nothing;
      get diagnostics v_rc = row_count;
      if v_rc = 1 then
        v_n := v_n + 1;
        insert into workout_sets (workout_id, exercise_id, exercise_name, ex_position, set_index, kg, reps, rpe)
        select v_id,
               (select ex.id from exercises ex
                where (ex.owner_id is null and ex.slug = s->>'exercise_slug')
                   or (ex.owner_id = v_uid and ex.legacy_id = s->>'exercise_legacy_id')
                limit 1),
               s->>'exercise_name', (s->>'ex_position')::int, (s->>'set_index')::int,
               (s->>'kg')::numeric, (s->>'reps')::int, (s->>'rpe')::numeric
        from jsonb_array_elements(r->'sets') s;
      end if;
    end loop;

  elsif p_kind = 'activities' then
    insert into activities (user_id, legacy_id, sport, started_at, duration_seconds, distance_m, track, notes)
    select v_uid, x->>'legacy_id', x->>'sport', (x->>'started_at')::timestamptz, (x->>'duration_seconds')::int,
           (x->>'distance_m')::int, nullif(x->'track', 'null'::jsonb), x->>'notes'
    from jsonb_array_elements(p_rows) x
    on conflict (user_id, legacy_id) do nothing;
    get diagnostics v_n = row_count;

  elsif p_kind = 'food_entries' then
    insert into food_entries (user_id, legacy_id, day, meal, name, food_id, grams, kcal, protein, carbs, fat)
    select v_uid, x->>'legacy_id', (x->>'day')::date, x->>'meal', x->>'name',
           coalesce(
             (select f.id from foods f where f.owner_id = v_uid and f.legacy_id = x->>'food_legacy_id' limit 1),
             (select f.id from foods f where f.owner_id is null and f.name = x->>'base_food_name' limit 1)
           ),
           (x->>'grams')::numeric, (x->>'kcal')::numeric, (x->>'protein')::numeric,
           (x->>'carbs')::numeric, (x->>'fat')::numeric
    from jsonb_array_elements(p_rows) x
    on conflict (user_id, legacy_id) do nothing;
    get diagnostics v_n = row_count;

  elsif p_kind = 'body' then
    insert into body_measurements (user_id, legacy_id, measured_on, weight_kg, body_fat_pct, waist_cm, chest_cm,
                                   hip_cm, arm_cm, thigh_cm, skinfolds, notes, created_by)
    select v_uid, x->>'legacy_id', (x->>'measured_on')::date, (x->>'weight_kg')::numeric, (x->>'body_fat_pct')::numeric,
           (x->>'waist_cm')::numeric, (x->>'chest_cm')::numeric, (x->>'hip_cm')::numeric, (x->>'arm_cm')::numeric,
           (x->>'thigh_cm')::numeric, nullif(x->'skinfolds', 'null'::jsonb), x->>'notes', v_uid
    from jsonb_array_elements(p_rows) x
    on conflict (user_id, legacy_id) do nothing;
    get diagnostics v_n = row_count;

  elsif p_kind = 'meal_marks' then
    -- Si ya hay una marca para ese día y toma, se respeta la actual.
    insert into meal_marks (user_id, day, meal, status)
    select v_uid, (x->>'day')::date, x->>'meal', x->>'status'
    from jsonb_array_elements(p_rows) x
    on conflict (user_id, day, meal) do nothing;
    get diagnostics v_n = row_count;

  else
    raise exception 'Tipo de lote desconocido: %', p_kind using errcode = '22023';
  end if;

  return v_n;
end $$;

revoke execute on function public.import_v1_rows(text, jsonb) from public, anon;
grant execute on function public.import_v1_rows(text, jsonb) to authenticated;
