-- Tanda 6 · Metas anuales y notificaciones push web (docs/03 y docs/05).
--
-- 1. goals: metas de un año (frecuencia, distancia, fuerza, cuerpo, nutrición). El progreso NO se
--    guarda: se calcula con los datos que ya existen. Solo el propio usuario las crea, edita y borra.
--    Bloque (columna generada): frecuencia, distancia y fuerza → 'training'; cuerpo y nutrición →
--    'nutrition'. El profesional las ve si tiene ese permiso (pro_can), igual que los datos.
-- 2. goal_events: cada vez que se cumple una meta (o un periodo de una meta semanal o mensual).
--    Sirve para celebrarlo una sola vez en la app (seen_at) y no repetir la notificación.
--    Solo las ve el propio usuario.
-- 3. push_subscriptions: suscripciones push web de cada dispositivo (endpoint + claves públicas del
--    navegador). Solo las ve y borra el propio usuario. Se guardan con save_push_subscription, que
--    quita ese mismo dispositivo a otra cuenta (teléfono compartido) para que no reciba avisos ajenos.
-- 4. user_settings.goal_push: interruptor de las notificaciones de metas, apagado por defecto.
--
-- No se modifica ni se borra ningún dato existente.

-- 1. Metas
create table public.goals (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,
  year           int  not null check (year between 2020 and 2100),
  kind           text not null check (kind in ('frequency', 'distance', 'strength', 'body', 'nutrition')),
  block          text generated always as (
                   case when kind in ('frequency', 'distance', 'strength') then 'training' else 'nutrition' end
                 ) stored,
  period         text not null default 'year' check (period in ('week', 'month', 'year')),
  target         numeric(8,2) not null check (target > 0 and target <= 100000),
  -- Frecuencia: gimnasio, un deporte concreto o todo
  scope          text check (scope in ('gym', 'sport', 'all')),
  sport          text check (sport in ('run', 'row', 'bike', 'walk', 'sail', 'padel', 'swim', 'other')),
  -- Fuerza: ejercicio (se guarda el nombre por si se borra) y método
  exercise_id    uuid references public.exercises(id) on delete set null,
  exercise_name  text check (char_length(exercise_name) between 1 and 120),
  method         text check (method in ('max', 'e1rm')),
  -- Cuerpo: medida y valor de partida (para la barra y el ritmo)
  measure        text check (measure in ('weight', 'waist', 'sum')),
  baseline       numeric(8,2),
  achieved_at    timestamptz,
  copied_from    uuid references public.goals(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint goals_shape check (
       (kind = 'frequency' and scope is not null and (scope <> 'sport' or sport is not null) and target <= 1000)
    or (kind = 'distance'  and sport is not null)
    or (kind = 'strength'  and exercise_name is not null and method is not null and period = 'year' and target <= 1000)
    or (kind = 'body'      and measure is not null and period = 'year' and target <= 1000)
    or (kind = 'nutrition' and period in ('week', 'month') and target <= 100)
  )
);
create index goals_user_year on public.goals (user_id, year);

create trigger goals_touch before update on public.goals
  for each row execute function public.touch_updated_at();

alter table public.goals enable row level security;

create policy goals_v_select on public.goals for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, block));
create policy goals_v_insert on public.goals for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy goals_v_update on public.goals for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy goals_v_delete on public.goals for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.goals from anon;
revoke truncate, references, trigger on public.goals from authenticated;
grant select, insert, update, delete on public.goals to authenticated;

-- 2. Metas cumplidas (celebraciones)
create table public.goal_events (
  id           uuid primary key default gen_random_uuid(),
  goal_id      uuid not null references public.goals(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  -- Y:2026 (la meta del año) · M:2026-12 (un mes) · W:2026-12-07 (la semana que empieza ese lunes)
  period_key   text not null check (period_key ~ '^(Y:[0-9]{4}|M:[0-9]{4}-[0-9]{2}|W:[0-9]{4}-[0-9]{2}-[0-9]{2})$'),
  achieved_at  timestamptz not null default now(),
  seen_at      timestamptz,
  unique (goal_id, period_key)
);
create index goal_events_unseen on public.goal_events (user_id) where seen_at is null;

alter table public.goal_events enable row level security;

create policy goal_events_select on public.goal_events for select to authenticated
  using (user_id = (select auth.uid()));
create policy goal_events_insert on public.goal_events for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))
  );
create policy goal_events_update on public.goal_events for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.goal_events from anon;
revoke truncate, references, trigger, delete on public.goal_events from authenticated;
grant select, insert, update on public.goal_events to authenticated;

-- 3. Suscripciones push web
create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) between 1 and 200),
  auth        text not null check (char_length(auth) between 1 and 100),
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

create policy push_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
-- Sin políticas de insert/update: se guardan con save_push_subscription.

revoke all on public.push_subscriptions from anon;
revoke insert, update, truncate, references, trigger on public.push_subscriptions from authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- Guarda la suscripción de este dispositivo para el usuario actual. Si el mismo dispositivo
-- (endpoint) estaba a nombre de otra cuenta, deja de estarlo: los avisos solo llegan a quien
-- tiene la sesión abierta y los ha activado.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;

revoke execute on function public.save_push_subscription(text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;

-- 4. Interruptor (apagado por defecto, CLAUDE.md regla 9)
alter table public.user_settings add column goal_push boolean not null default false;

comment on table public.goals is 'Metas anuales (tanda 6). El progreso se calcula con los datos existentes.';
comment on table public.goal_events is 'Metas o periodos cumplidos: celebración en la app y notificación (una sola vez).';
comment on table public.push_subscriptions is 'Suscripciones push web por dispositivo (sin datos de salud).';
comment on column public.user_settings.goal_push is 'Notificaciones push al cumplir una meta (apagado por defecto).';
