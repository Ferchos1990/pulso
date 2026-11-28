-- Pulso · 0008 · Preparar el lanzamiento (Entrega 8A)
-- 1) Constancia de aceptación de las condiciones y la política de privacidad en el registro.
-- 2) Borrado de cuenta del cliente sin perder la historia del profesional (docs/06):
--    las notas privadas y las mediciones en consulta son del profesional (responsable, con su
--    propia obligación de conservación). Cuando el cliente borra su cuenta se conservan
--    BLOQUEADAS (solo lectura, solo su autor) y DESVINCULADAS (sin el id de la cuenta borrada).
--    Todos los demás datos del cliente se borran en cascada como hasta ahora.
-- 3) Corrige un fallo del borrado de cuenta: si el usuario tenía ejercicios personalizados usados
--    en rutinas, el borrado en cascada fallaba por el orden en que Postgres borra las filas
--    (routine_items → exercises sin ON DELETE). La clave pasa a comprobarse al final de la
--    transacción y, si un profesional usaba un ejercicio personalizado del cliente en sus
--    plantillas, se le hace una copia propia para no romperlas.

-- ─────────────────────────────────────────────
-- 1. Aceptación de condiciones
-- ─────────────────────────────────────────────
alter table public.profiles
  add column terms_accepted_at timestamptz,
  add column terms_version     text check (terms_version is null or length(terms_version) <= 40);

comment on column public.profiles.terms_accepted_at is
  'Momento en que el usuario aceptó las condiciones de uso y la política de privacidad al registrarse.';
comment on column public.profiles.terms_version is
  'Versión de los textos legales aceptada (src/lib/legal.ts · LEGAL_VERSION).';

-- El formulario de registro envía `terms_accepted: true` y `terms_version` en los metadatos de alta.
-- El usuario no puede modificar estas columnas después (el grant de update de 0004 no las incluye).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_terms boolean := (new.raw_user_meta_data->>'terms_accepted') = 'true';
begin
  insert into public.profiles (id, display_name, adult_confirmed_at, terms_accepted_at, terms_version)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email, '@', 1)),
    case when (new.raw_user_meta_data->>'adult_confirmed') = 'true' then now() end,
    case when v_terms then now() end,
    case when v_terms then left(new.raw_user_meta_data->>'terms_version', 40) end
  );
  insert into public.user_settings (user_id) values (new.id);
  insert into public.nutrition_goals (user_id) values (new.id);
  return new;
end $$;

-- ─────────────────────────────────────────────
-- 2a. Notas privadas: pueden quedar archivadas sin cliente
-- ─────────────────────────────────────────────
alter table public.pro_notes
  add column archived_at        timestamptz,
  add column former_client_name text check (former_client_name is null or length(former_client_name) <= 120);

alter table public.pro_notes alter column client_id drop not null;
alter table public.pro_notes drop constraint pro_notes_client_id_fkey;
alter table public.pro_notes
  add constraint pro_notes_client_id_fkey
  foreign key (client_id) references public.profiles(id) on delete set null;

-- Una nota sin cliente solo puede existir archivada.
alter table public.pro_notes
  add constraint pro_notes_client_or_archived check (client_id is not null or archived_at is not null);

comment on column public.pro_notes.archived_at is
  'Fecha en que el cliente borró su cuenta. La nota queda bloqueada: solo su autor puede leerla o eliminarla.';
comment on column public.pro_notes.former_client_name is
  'Nombre que tenía el cliente al borrar su cuenta, para que el profesional identifique su historia.';

-- Bloqueo: una nota archivada no se puede editar (sí leer y, si el profesional lo decide, eliminar).
drop policy pro_notes_update on public.pro_notes;
create policy pro_notes_update on public.pro_notes for update to authenticated
  using (pro_id = (select auth.uid()) and archived_at is null)
  with check (pro_id = (select auth.uid()) and archived_at is null and client_id is not null);

-- ─────────────────────────────────────────────
-- 2b. Mediciones en consulta archivadas
-- ─────────────────────────────────────────────
-- Copia de las mediciones que el profesional registró en consulta (body_measurements con
-- created_by = profesional) de un cliente que ha borrado su cuenta. Solo lectura.
create table public.pro_archived_measurements (
  id                  uuid primary key default gen_random_uuid(),
  pro_id              uuid not null references public.professional_profiles(user_id) on delete cascade,
  former_client_name  text check (former_client_name is null or length(former_client_name) <= 120),
  measured_on         date not null,
  weight_kg           numeric(5,2),
  body_fat_pct        numeric(4,1),
  waist_cm            numeric(5,1),
  chest_cm            numeric(5,1),
  hip_cm              numeric(5,1),
  arm_cm              numeric(5,1),
  thigh_cm            numeric(5,1),
  skinfolds           jsonb,
  notes               text,
  recorded_at         timestamptz not null,           -- created_at de la medición original
  archived_at         timestamptz not null default now()
);
create index on public.pro_archived_measurements (pro_id, measured_on desc);

comment on table public.pro_archived_measurements is
  'Mediciones en consulta de clientes que borraron su cuenta. Bloqueadas: solo su profesional las lee o elimina.';

alter table public.pro_archived_measurements enable row level security;

-- Sin políticas de insert ni update: solo las crea el trigger de borrado de cuenta.
create policy archived_meas_select on public.pro_archived_measurements for select to authenticated
  using (pro_id = (select auth.uid()));
create policy archived_meas_delete on public.pro_archived_measurements for delete to authenticated
  using (pro_id = (select auth.uid()));

revoke all on public.pro_archived_measurements from anon;
revoke insert, update, truncate, references, trigger on public.pro_archived_measurements from authenticated;

-- ─────────────────────────────────────────────
-- 2c. Trigger: al borrar el perfil (borrado de cuenta) se archiva lo del profesional
-- ─────────────────────────────────────────────
-- Se ejecuta ANTES de borrar la fila de profiles, cuando las mediciones aún existen.
-- Solo archiva lo creado por otras personas que siguen siendo profesionales: lo que el
-- propio usuario escribió sobre sí mismo se borra con su cuenta.
create or replace function public.archive_pro_records_on_profile_delete()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v record;
  v_new uuid;
begin
  -- Ejercicios personalizados del usuario usados en rutinas de otras personas: copia para el dueño.
  for v in
    select distinct r.owner_id, e.id as exercise_id, e.name, e.muscle_group
      from public.routine_items i
      join public.routines r on r.id = i.routine_id
      join public.exercises e on e.id = i.exercise_id
     where e.owner_id = old.id
       and r.owner_id <> old.id
       and r.client_id is distinct from old.id
  loop
    v_new := gen_random_uuid();
    insert into public.exercises (id, name, muscle_group, owner_id)
    values (v_new, v.name, v.muscle_group, v.owner_id);
    update public.routine_items i
       set exercise_id = v_new
      from public.routines r
     where r.id = i.routine_id
       and r.owner_id = v.owner_id
       and r.client_id is distinct from old.id
       and i.exercise_id = v.exercise_id;
  end loop;

  update public.pro_notes
     set client_id = null,
         archived_at = now(),
         former_client_name = left(old.display_name, 120)
   where client_id = old.id
     and pro_id <> old.id;

  insert into public.pro_archived_measurements
    (pro_id, former_client_name, measured_on, weight_kg, body_fat_pct, waist_cm, chest_cm,
     hip_cm, arm_cm, thigh_cm, skinfolds, notes, recorded_at)
  select m.created_by, left(old.display_name, 120), m.measured_on, m.weight_kg, m.body_fat_pct,
         m.waist_cm, m.chest_cm, m.hip_cm, m.arm_cm, m.thigh_cm, m.skinfolds, m.notes, m.created_at
    from public.body_measurements m
    join public.professional_profiles p on p.user_id = m.created_by
   where m.user_id = old.id
     and m.created_by <> old.id;

  return old;
end $$;

revoke execute on function public.archive_pro_records_on_profile_delete() from public, anon, authenticated;

create trigger profiles_archive_pro_records
  before delete on public.profiles
  for each row execute function public.archive_pro_records_on_profile_delete();

-- ─────────────────────────────────────────────
-- 3. routine_items → exercises: comprobación al final de la transacción
-- ─────────────────────────────────────────────
-- Sigue sin poder borrarse un ejercicio en uso, pero el borrado en cascada de una cuenta
-- (que elimina a la vez sus rutinas y sus ejercicios) ya no falla por el orden de borrado.
alter table public.routine_items drop constraint routine_items_exercise_id_fkey;
alter table public.routine_items
  add constraint routine_items_exercise_id_fkey
  foreign key (exercise_id) references public.exercises(id)
  deferrable initially deferred;
