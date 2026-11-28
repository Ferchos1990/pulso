-- Pulso · 0001 · Esquema
-- Todas las tablas viven en "public" y tienen RLS (ver migración 0002).

-- gen_random_uuid() es nativo de Postgres 13+, no hace falta ninguna extensión.

-- ─────────────────────────────────────────────
-- Perfiles y profesionales
-- ─────────────────────────────────────────────
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null,
  locale        text not null default 'es',
  birth_year    int check (birth_year between 1900 and 2100),
  created_at    timestamptz not null default now()
);

create table public.professional_profiles (
  user_id         uuid primary key references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('trainer','dietitian','both')),
  license_number  text,                 -- nº de colegiado (dietistas-nutricionistas)
  qualifications  text,                 -- titulación deportiva / ISAK
  business_name   text,
  dpa_accepted_at timestamptz not null, -- aceptación del contrato de encargo (art. 28 RGPD)
  dpa_version     text not null,
  created_at      timestamptz not null default now()
);

-- Ajustes personales (equivalente a S.settings del Pulso v1)
create table public.user_settings (
  user_id               uuid primary key references public.profiles(id) on delete cascade,
  rest_default_seconds  int  not null default 90 check (rest_default_seconds between 0 and 900),
  bell                  boolean not null default true,
  checkin_weight        text not null default 'weekly'  check (checkin_weight  in ('weekly','monthly','off')),
  checkin_measures      text not null default 'monthly' check (checkin_measures in ('weekly','monthly','off')),
  adherence_target_pct  int  not null default 80 check (adherence_target_pct between 1 and 100),
  free_meals_per_week   int  not null default 2  check (free_meals_per_week between 0 and 14),
  updated_at            timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- Vínculos profesional ↔ cliente y consentimiento
-- ─────────────────────────────────────────────
create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  pro_id      uuid not null references public.professional_profiles(user_id) on delete cascade,
  code        text not null unique,
  note        text,                                   -- p. ej. nombre del cliente, solo para el pro
  expires_at  timestamptz not null default now() + interval '14 days',
  used_by     uuid references public.profiles(id) on delete set null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);

create table public.client_links (
  id                    uuid primary key default gen_random_uuid(),
  client_id             uuid not null references public.profiles(id) on delete cascade,
  pro_id                uuid not null references public.professional_profiles(user_id) on delete cascade,
  status                text not null default 'active' check (status in ('active','revoked')),
  share_training        boolean not null default false,
  share_nutrition       boolean not null default false,
  share_body            boolean not null default false,
  share_activity        boolean not null default false,
  can_assign_training   boolean not null default false,
  can_assign_nutrition  boolean not null default false,
  created_at            timestamptz not null default now(),
  revoked_at            timestamptz,
  revoked_by            uuid references public.profiles(id) on delete set null,
  unique (client_id, pro_id),
  check (client_id <> pro_id)
);
create index on public.client_links (pro_id, status);

-- Historial de consentimiento (prueba de quién autorizó qué y cuándo)
create table public.consent_events (
  id          bigint generated always as identity primary key,
  link_id     uuid not null references public.client_links(id) on delete cascade,
  client_id   uuid not null references public.profiles(id) on delete cascade,
  permission  text not null,
  granted     boolean not null,
  created_at  timestamptz not null default now()
);
create index on public.consent_events (client_id, created_at desc);

-- Registro de accesos del profesional (visible para el cliente)
create table public.access_logs (
  id          bigint generated always as identity primary key,
  pro_id      uuid not null references public.profiles(id) on delete cascade,
  client_id   uuid not null references public.profiles(id) on delete cascade,
  scope       text not null check (scope in ('training','nutrition','body','activity')),
  created_at  timestamptz not null default now()
);
create index on public.access_logs (client_id, created_at desc);

-- ─────────────────────────────────────────────
-- Entrenamiento
-- ─────────────────────────────────────────────
create table public.exercises (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique,                         -- solo ejercicios base
  name          text not null,
  muscle_group  text not null check (muscle_group in ('chest','back','legs','shoulders','arms','core','cardio')),
  owner_id      uuid references public.profiles(id) on delete cascade,  -- null = ejercicio base
  created_at    timestamptz not null default now()
);

create table public.routines (
  id                 uuid primary key default gen_random_uuid(),
  owner_id           uuid not null references public.profiles(id) on delete cascade, -- quien la crea
  client_id          uuid references public.profiles(id) on delete cascade,          -- para quién; null = plantilla del pro
  name               text not null,
  notes              text,
  is_template        boolean not null default false,
  source_routine_id  uuid references public.routines(id) on delete set null,
  archived           boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  check (is_template = (client_id is null))
);
create index on public.routines (client_id);
create index on public.routines (owner_id);

create table public.routine_items (
  id            uuid primary key default gen_random_uuid(),
  routine_id    uuid not null references public.routines(id) on delete cascade,
  position      int  not null,
  exercise_id   uuid not null references public.exercises(id),
  sets          int  not null default 3 check (sets between 1 and 20),
  reps          text not null default '8-12',        -- rango "8-12" o texto "1 ronda"
  rest_seconds  int  not null default 90 check (rest_seconds between 0 and 900),
  superset      text,                                -- etiqueta de superserie ("1", "2"…)
  note          text,
  alternative   text
);
create index on public.routine_items (routine_id, position);

create table public.workouts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  routine_id        uuid references public.routines(id) on delete set null,
  name              text not null,
  started_at        timestamptz not null,
  duration_seconds  int not null check (duration_seconds >= 0),
  created_at        timestamptz not null default now()
);
create index on public.workouts (user_id, started_at desc);

create table public.workout_sets (
  id             uuid primary key default gen_random_uuid(),
  workout_id     uuid not null references public.workouts(id) on delete cascade,
  exercise_id    uuid references public.exercises(id) on delete set null,
  exercise_name  text not null,                      -- copia por si se borra el ejercicio
  ex_position    int not null,
  set_index      int not null,
  kg             numeric(6,2) not null default 0,
  reps           int not null default 0,
  rpe            numeric(3,1) check (rpe between 1 and 10)
);
create index on public.workout_sets (workout_id);
create index on public.workout_sets (exercise_id);

-- ─────────────────────────────────────────────
-- Actividades
-- ─────────────────────────────────────────────
create table public.activities (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  sport             text not null check (sport in ('run','row','bike','walk','sail','padel','swim','other')),
  started_at        timestamptz not null,
  duration_seconds  int not null check (duration_seconds >= 0),
  distance_m        int not null default 0,
  track             jsonb,                           -- [[lat,lng,ts,segStart?],...]
  notes             text,
  created_at        timestamptz not null default now()
);
create index on public.activities (user_id, started_at desc);

-- ─────────────────────────────────────────────
-- Nutrición
-- ─────────────────────────────────────────────
create table public.foods (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid references public.profiles(id) on delete cascade, -- null = alimento base
  name       text not null,
  kcal       numeric(7,2) not null,   -- por 100 g
  protein    numeric(6,2) not null default 0,
  carbs      numeric(6,2) not null default 0,
  fat        numeric(6,2) not null default 0,
  portion_g  numeric(7,2),
  source     text,                    -- 'base', 'user', 'bedca', 'openfoodfacts'
  created_at timestamptz not null default now()
);
create index on public.foods (owner_id);

create table public.food_entries (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  day        date not null,
  meal       text not null check (meal in ('breakfast','lunch','dinner','snack')),
  name       text not null,
  food_id    uuid references public.foods(id) on delete set null,
  grams      numeric(7,2) not null default 0,
  kcal       numeric(7,2) not null default 0,
  protein    numeric(6,2) not null default 0,
  carbs      numeric(6,2) not null default 0,
  fat        numeric(6,2) not null default 0,
  created_at timestamptz not null default now()
);
create index on public.food_entries (user_id, day);

-- Marca manual de cada toma (manda sobre el cálculo automático)
create table public.meal_marks (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  day      date not null,
  meal     text not null check (meal in ('breakfast','lunch','dinner')),
  status   text not null check (status in ('ok','no','free','fast')),
  primary key (user_id, day, meal)
);

create table public.nutrition_goals (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  kcal        int not null default 2000,
  protein     int not null default 120,
  carbs       int not null default 200,
  fat         int not null default 70,
  updated_by  uuid references public.profiles(id) on delete set null,
  updated_at  timestamptz not null default now()
);

create table public.meal_plans (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.profiles(id) on delete cascade,
  created_by  uuid not null references public.profiles(id) on delete cascade,
  name        text not null default 'Mi plan',
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);
create unique index one_active_plan_per_client on public.meal_plans (client_id) where active;

create table public.meal_plan_items (
  plan_id      uuid not null references public.meal_plans(id) on delete cascade,
  meal         text not null check (meal in ('breakfast','lunch','dinner')),
  kcal         int not null,
  protein      int not null,
  carbs        int not null,
  fat          int not null,
  protein_min  int not null,
  items        text[] not null default '{}',   -- opciones del plan, una por línea
  note         text,
  primary key (plan_id, meal)
);

-- ─────────────────────────────────────────────
-- Cuerpo
-- ─────────────────────────────────────────────
create table public.body_measurements (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles(id) on delete cascade,
  measured_on   date not null,
  weight_kg     numeric(5,2),
  body_fat_pct  numeric(4,1),
  waist_cm      numeric(5,1),
  chest_cm      numeric(5,1),
  hip_cm        numeric(5,1),
  arm_cm        numeric(5,1),
  thigh_cm      numeric(5,1),
  skinfolds     jsonb,     -- {"triceps":..,"subscapular":..,"biceps":..,"iliac_crest":..,"supraspinale":..,"abdominal":..,"front_thigh":..,"medial_calf":..} en mm
  notes         text,
  created_by    uuid not null references public.profiles(id) on delete cascade,
  created_at    timestamptz not null default now()
);
create index on public.body_measurements (user_id, measured_on desc);

-- ─────────────────────────────────────────────
-- Relación profesional
-- ─────────────────────────────────────────────
-- Notas privadas del profesional (su historia; el cliente no las ve)
create table public.pro_notes (
  id          uuid primary key default gen_random_uuid(),
  pro_id      uuid not null references public.professional_profiles(user_id) on delete cascade,
  client_id   uuid not null references public.profiles(id) on delete cascade,
  body        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on public.pro_notes (pro_id, client_id, created_at desc);

-- Comentarios visibles para cliente y profesional
create table public.comments (
  id           uuid primary key default gen_random_uuid(),
  client_id    uuid not null references public.profiles(id) on delete cascade, -- conversación del cliente
  author_id    uuid not null references public.profiles(id) on delete cascade,
  target_type  text check (target_type in ('workout','day','measurement','general')),
  target_id    text,
  body         text not null check (length(body) between 1 and 4000),
  created_at   timestamptz not null default now()
);
create index on public.comments (client_id, created_at desc);

-- Fase 2: suscripciones (solo escribe el webhook de Stripe con la service role)
create table public.subscriptions (
  pro_id                  uuid primary key references public.professional_profiles(user_id) on delete cascade,
  stripe_customer_id      text,
  stripe_subscription_id  text,
  tier                    text not null default 'free',
  status                  text not null default 'active',
  current_period_end      timestamptz,
  updated_at              timestamptz not null default now()
);

-- ─────────────────────────────────────────────
-- Triggers
-- ─────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email, '@', 1)));
  insert into public.user_settings (user_id) values (new.id);
  insert into public.nutrition_goals (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger routines_touch      before update on public.routines        for each row execute function public.touch_updated_at();
create trigger settings_touch      before update on public.user_settings   for each row execute function public.touch_updated_at();
create trigger goals_touch         before update on public.nutrition_goals for each row execute function public.touch_updated_at();
create trigger pro_notes_touch     before update on public.pro_notes       for each row execute function public.touch_updated_at();
