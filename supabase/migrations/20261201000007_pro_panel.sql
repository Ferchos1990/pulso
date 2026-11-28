-- Pulso · 0007 · Panel del profesional (H9)
-- 1) Comentarios por conversación: cada comentario pertenece a la conversación del cliente con
--    UN profesional (pro_id). Así lo que escribe la nutricionista no lo lee el entrenador.
-- 2) El profesional con permiso de nutrición puede leer los ajustes de adherencia del cliente
--    (objetivo de cumplimiento y comidas libres) para calcular el semáforo.
-- 3) assign_routine_template(): copia una plantilla del profesional en una rutina para cada
--    cliente que lo permita, en una sola transacción y con RLS (SECURITY INVOKER).

-- ─────────────────────────────────────────────
-- 1. Comentarios por profesional
-- ─────────────────────────────────────────────
alter table public.comments
  add column pro_id uuid references public.profiles(id) on delete set null;

comment on column public.comments.pro_id is
  'Profesional de la conversación. Solo él (con vínculo activo) y el cliente ven el comentario.';

create index comments_client_pro_idx on public.comments (client_id, pro_id, created_at desc);

drop policy comments_select on public.comments;
drop policy comments_insert on public.comments;

-- El cliente ve todas sus conversaciones; el profesional, solo la suya y con vínculo activo (y aal2).
create policy comments_select on public.comments for select to authenticated
  using (client_id = (select auth.uid())
    or (pro_id = (select auth.uid()) and public.pro_can(client_id, 'any')));

-- Escribe el cliente (a un profesional con el que tiene vínculo activo) o el profesional (en su conversación).
create policy comments_insert on public.comments for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and pro_id is not null
    and (
      (client_id = (select auth.uid())
        and exists (select 1 from public.client_links l
                    where l.client_id = (select auth.uid()) and l.pro_id = comments.pro_id and l.status = 'active'))
      or (pro_id = (select auth.uid()) and public.pro_can(client_id, 'any'))
    )
  );
-- comments_delete (solo el autor) se mantiene de la migración 0002.

-- ─────────────────────────────────────────────
-- 2. Ajustes de adherencia visibles para el profesional de nutrición
-- ─────────────────────────────────────────────
create policy settings_pro_select on public.user_settings for select to authenticated
  using (public.pro_can(user_id, 'nutrition') or public.pro_can(user_id, 'assign_nutrition'));

-- ─────────────────────────────────────────────
-- 3. Asignar una plantilla a varios clientes
-- ─────────────────────────────────────────────
-- Devuelve cuántas rutinas ha creado. Los clientes sin permiso de asignar rutinas se saltan.
-- SECURITY INVOKER: las políticas de routines y routine_items se aplican igual que en la app.
create or replace function public.assign_routine_template(p_template uuid, p_clients uuid[])
returns int
language plpgsql security invoker set search_path = public
as $$
declare
  v_t public.routines;
  v_client uuid;
  v_id uuid;
  v_count int := 0;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_t from public.routines
   where id = p_template and owner_id = auth.uid() and is_template;
  if not found then raise exception 'template_not_found'; end if;

  foreach v_client in array coalesce(p_clients, '{}') loop
    continue when not public.pro_can(v_client, 'assign_training');
    -- Sin RETURNING: la política de lectura no ve la fila nueva en la misma sentencia (docs/03).
    v_id := gen_random_uuid();
    insert into public.routines (id, owner_id, client_id, name, notes, is_template, source_routine_id)
    values (v_id, auth.uid(), v_client, v_t.name, v_t.notes, false, v_t.id);
    insert into public.routine_items (routine_id, position, exercise_id, sets, reps, rest_seconds, superset, note, alternative)
    select v_id, position, exercise_id, sets, reps, rest_seconds, superset, note, alternative
      from public.routine_items where routine_id = v_t.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

revoke execute on function public.assign_routine_template(uuid, uuid[]) from public, anon;
grant execute on function public.assign_routine_template(uuid, uuid[]) to authenticated;
