-- Pulso · 0002 · Seguridad: funciones de permisos, RLS y RPC
-- Regla de oro: un profesional solo ve datos de un cliente si existe un vínculo
-- activo y el cliente ha activado el permiso de ese bloque.

-- ─────────────────────────────────────────────
-- Funciones auxiliares (security definer: leen client_links sin pasar por RLS)
-- ─────────────────────────────────────────────

-- ¿El usuario actual (profesional) puede acceder a este cliente con este alcance?
-- Exige MFA verificada (aal2) para cualquier acceso profesional.
create or replace function public.pro_can(p_client uuid, p_scope text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2'
     and exists (
       select 1 from public.client_links l
       where l.client_id = p_client
         and l.pro_id = (select auth.uid())
         and l.status = 'active'
         and case p_scope
               when 'training'         then l.share_training
               when 'nutrition'        then l.share_nutrition
               when 'body'             then l.share_body
               when 'activity'         then l.share_activity
               when 'assign_training'  then l.can_assign_training
               when 'assign_nutrition' then l.can_assign_nutrition
               when 'any'              then true
               else false
             end
     );
$$;

-- ¿Hay un vínculo activo entre el usuario actual y otra persona (en cualquier sentido)?
-- Solo se usa para ver nombres de perfil y ejercicios/alimentos personalizados.
create or replace function public.is_linked(p_other uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.client_links l
    where l.status = 'active'
      and ((l.client_id = (select auth.uid()) and l.pro_id = p_other)
        or (l.pro_id = (select auth.uid()) and l.client_id = p_other))
  );
$$;

create or replace function public.can_view_routine(p_routine uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.routines r
    where r.id = p_routine
      and (r.owner_id = (select auth.uid())
        or r.client_id = (select auth.uid())
        or (r.client_id is not null and public.pro_can(r.client_id, 'training')))
  );
$$;

create or replace function public.can_edit_routine(p_routine uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.routines r
    where r.id = p_routine
      and r.owner_id = (select auth.uid())
      and (r.client_id is null
        or r.client_id = (select auth.uid())
        or public.pro_can(r.client_id, 'assign_training'))
  );
$$;

create or replace function public.can_view_plan(p_plan uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.meal_plans p
    where p.id = p_plan
      and (p.client_id = (select auth.uid()) or public.pro_can(p.client_id, 'nutrition')
        or public.pro_can(p.client_id, 'assign_nutrition'))
  );
$$;

create or replace function public.can_edit_plan(p_plan uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.meal_plans p
    where p.id = p_plan
      and (p.client_id = (select auth.uid()) or public.pro_can(p.client_id, 'assign_nutrition'))
  );
$$;

-- ─────────────────────────────────────────────
-- Activar RLS en todas las tablas
-- ─────────────────────────────────────────────
alter table public.profiles              enable row level security;
alter table public.professional_profiles enable row level security;
alter table public.user_settings         enable row level security;
alter table public.invitations           enable row level security;
alter table public.client_links          enable row level security;
alter table public.consent_events        enable row level security;
alter table public.access_logs           enable row level security;
alter table public.exercises             enable row level security;
alter table public.routines              enable row level security;
alter table public.routine_items         enable row level security;
alter table public.workouts              enable row level security;
alter table public.workout_sets          enable row level security;
alter table public.activities            enable row level security;
alter table public.foods                 enable row level security;
alter table public.food_entries          enable row level security;
alter table public.meal_marks            enable row level security;
alter table public.nutrition_goals       enable row level security;
alter table public.meal_plans            enable row level security;
alter table public.meal_plan_items       enable row level security;
alter table public.body_measurements     enable row level security;
alter table public.pro_notes             enable row level security;
alter table public.comments              enable row level security;
alter table public.subscriptions         enable row level security;

-- Los usuarios anónimos no tocan ninguna tabla
revoke all on all tables in schema public from anon;

-- ─────────────────────────────────────────────
-- Políticas
-- ─────────────────────────────────────────────

-- Perfiles: el propio y los de personas vinculadas (para ver nombres)
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_linked(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy pro_profiles_select on public.professional_profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_linked(user_id));
create policy pro_profiles_insert on public.professional_profiles for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy pro_profiles_update on public.professional_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pro_profiles_delete on public.professional_profiles for delete to authenticated
  using (user_id = (select auth.uid()));

create policy settings_all on public.user_settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Invitaciones: el profesional ve y borra las suyas; se crean y canjean por RPC
create policy invitations_select on public.invitations for select to authenticated
  using (pro_id = (select auth.uid()));
create policy invitations_delete on public.invitations for delete to authenticated
  using (pro_id = (select auth.uid()));

-- Vínculos: las dos partes los ven; solo se modifican por RPC (sin políticas de escritura)
create policy links_select on public.client_links for select to authenticated
  using (client_id = (select auth.uid()) or pro_id = (select auth.uid()));

create policy consent_select on public.consent_events for select to authenticated
  using (client_id = (select auth.uid())
    or exists (select 1 from public.client_links l where l.id = link_id and l.pro_id = (select auth.uid())));

create policy access_logs_select on public.access_logs for select to authenticated
  using (client_id = (select auth.uid()) or pro_id = (select auth.uid()));

-- Ejercicios: base, propios, de personas vinculadas o usados en una rutina que puedo ver
create policy exercises_select on public.exercises for select to authenticated
  using (owner_id is null
    or owner_id = (select auth.uid())
    or public.is_linked(owner_id)
    or exists (select 1 from public.routine_items ri
               where ri.exercise_id = exercises.id and public.can_view_routine(ri.routine_id)));
create policy exercises_write on public.exercises for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Rutinas
create policy routines_select on public.routines for select to authenticated
  using (public.can_view_routine(id));
create policy routines_insert on public.routines for insert to authenticated
  with check (owner_id = (select auth.uid())
    and (client_id is null or client_id = (select auth.uid()) or public.pro_can(client_id, 'assign_training')));
create policy routines_update on public.routines for update to authenticated
  using (public.can_edit_routine(id))
  with check (owner_id = (select auth.uid())
    and (client_id is null or client_id = (select auth.uid()) or public.pro_can(client_id, 'assign_training')));
create policy routines_delete on public.routines for delete to authenticated
  using (public.can_edit_routine(id));

create policy routine_items_select on public.routine_items for select to authenticated
  using (public.can_view_routine(routine_id));
create policy routine_items_write on public.routine_items for all to authenticated
  using (public.can_edit_routine(routine_id)) with check (public.can_edit_routine(routine_id));

-- El cliente puede ajustar el descanso de las rutinas que le asignan (como en Pulso v1)
create policy routine_items_client_rest on public.routine_items for update to authenticated
  using (exists (select 1 from public.routines r where r.id = routine_id and r.client_id = (select auth.uid())))
  with check (exists (select 1 from public.routines r where r.id = routine_id and r.client_id = (select auth.uid())));

-- Entrenos
create policy workouts_select on public.workouts for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'training'));
create policy workouts_write on public.workouts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy workout_sets_select on public.workout_sets for select to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id
                 and (w.user_id = (select auth.uid()) or public.pro_can(w.user_id, 'training'))));
create policy workout_sets_write on public.workout_sets for all to authenticated
  using (exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.workouts w where w.id = workout_id and w.user_id = (select auth.uid())));

-- Actividades
create policy activities_select on public.activities for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'activity'));
create policy activities_write on public.activities for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Alimentos: base, propios o de personas vinculadas
create policy foods_select on public.foods for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()) or public.is_linked(owner_id));
create policy foods_write on public.foods for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Registro de comidas y marcas
create policy food_entries_select on public.food_entries for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'nutrition'));
create policy food_entries_write on public.food_entries for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy meal_marks_select on public.meal_marks for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'nutrition'));
create policy meal_marks_write on public.meal_marks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Objetivos: los ve quien tiene nutrición; los cambia el cliente o el pro con permiso de asignar
create policy goals_select on public.nutrition_goals for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'nutrition') or public.pro_can(user_id, 'assign_nutrition'));
create policy goals_insert on public.nutrition_goals for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy goals_update on public.nutrition_goals for update to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'assign_nutrition'))
  with check (user_id = (select auth.uid()) or public.pro_can(user_id, 'assign_nutrition'));

-- Planes por comidas
create policy plans_select on public.meal_plans for select to authenticated
  using (public.can_view_plan(id));
create policy plans_insert on public.meal_plans for insert to authenticated
  with check (created_by = (select auth.uid())
    and (client_id = (select auth.uid()) or public.pro_can(client_id, 'assign_nutrition')));
create policy plans_update on public.meal_plans for update to authenticated
  using (public.can_edit_plan(id))
  with check (client_id = (select auth.uid()) or public.pro_can(client_id, 'assign_nutrition'));
create policy plans_delete on public.meal_plans for delete to authenticated
  using (public.can_edit_plan(id));

create policy plan_items_select on public.meal_plan_items for select to authenticated
  using (public.can_view_plan(plan_id));
create policy plan_items_write on public.meal_plan_items for all to authenticated
  using (public.can_edit_plan(plan_id)) with check (public.can_edit_plan(plan_id));

-- Medidas corporales: el pro con permiso "body" puede ver y registrar mediciones en consulta
create policy body_select on public.body_measurements for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'body'));
create policy body_insert on public.body_measurements for insert to authenticated
  with check (created_by = (select auth.uid())
    and (user_id = (select auth.uid()) or public.pro_can(user_id, 'body')));
create policy body_update on public.body_measurements for update to authenticated
  using (user_id = (select auth.uid()) or (created_by = (select auth.uid()) and public.pro_can(user_id, 'body')))
  with check (user_id = (select auth.uid()) or (created_by = (select auth.uid()) and public.pro_can(user_id, 'body')));
create policy body_delete on public.body_measurements for delete to authenticated
  using (user_id = (select auth.uid()) or (created_by = (select auth.uid()) and public.pro_can(user_id, 'body')));

-- Notas privadas: solo su autor profesional. Las conserva aunque el vínculo termine.
create policy pro_notes_select on public.pro_notes for select to authenticated
  using (pro_id = (select auth.uid()));
create policy pro_notes_insert on public.pro_notes for insert to authenticated
  with check (pro_id = (select auth.uid()) and public.pro_can(client_id, 'any'));
create policy pro_notes_update on public.pro_notes for update to authenticated
  using (pro_id = (select auth.uid())) with check (pro_id = (select auth.uid()));
create policy pro_notes_delete on public.pro_notes for delete to authenticated
  using (pro_id = (select auth.uid()));

-- Comentarios: los ven el cliente y sus profesionales activos
create policy comments_select on public.comments for select to authenticated
  using (client_id = (select auth.uid()) or public.pro_can(client_id, 'any'));
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = (select auth.uid())
    and (client_id = (select auth.uid()) or public.pro_can(client_id, 'any')));
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Suscripciones: el pro ve la suya; solo escribe el webhook (service role)
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (pro_id = (select auth.uid()));

-- ─────────────────────────────────────────────
-- RPC: vinculación, permisos y registro de accesos
-- ─────────────────────────────────────────────

create or replace function public.create_invitation(p_note text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare v_code text;
begin
  if not exists (select 1 from public.professional_profiles where user_id = auth.uid()) then
    raise exception 'not_a_professional';
  end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from public.invitations where code = v_code);
  end loop;
  insert into public.invitations (pro_id, code, note) values (auth.uid(), v_code, p_note);
  return v_code;
end $$;

create or replace function public.accept_invitation(p_code text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_inv public.invitations; v_link uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into v_inv from public.invitations where code = upper(trim(p_code)) for update;
  if not found or v_inv.used_at is not null or v_inv.expires_at < now() then
    raise exception 'invalid_code';
  end if;
  if v_inv.pro_id = auth.uid() then raise exception 'self_link'; end if;

  -- El vínculo nace activo pero SIN permisos: el cliente los activa después.
  insert into public.client_links (client_id, pro_id)
  values (auth.uid(), v_inv.pro_id)
  on conflict (client_id, pro_id) do update
    set status = 'active', revoked_at = null, revoked_by = null,
        share_training = false, share_nutrition = false, share_body = false, share_activity = false,
        can_assign_training = false, can_assign_nutrition = false
  returning id into v_link;

  update public.invitations set used_by = auth.uid(), used_at = now() where id = v_inv.id;
  return v_link;
end $$;

-- p_perms: {"share_training": true, "can_assign_training": false, ...}
create or replace function public.set_link_permissions(p_link uuid, p_perms jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r public.client_links;
  k text;
  v boolean;
  allowed text[] := array['share_training','share_nutrition','share_body','share_activity',
                          'can_assign_training','can_assign_nutrition'];
begin
  select * into r from public.client_links
  where id = p_link and client_id = auth.uid() and status = 'active'
  for update;
  if not found then raise exception 'link_not_found'; end if;

  foreach k in array allowed loop
    if p_perms ? k then
      v := (p_perms ->> k)::boolean;
      if v is distinct from (to_jsonb(r) ->> k)::boolean then
        execute format('update public.client_links set %I = $1 where id = $2', k) using v, p_link;
        insert into public.consent_events (link_id, client_id, permission, granted)
        values (p_link, auth.uid(), k, v);
      end if;
    end if;
  end loop;
end $$;

-- Cualquiera de las dos partes puede terminar el vínculo
create or replace function public.revoke_link(p_link uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare r public.client_links;
begin
  select * into r from public.client_links
  where id = p_link and (client_id = auth.uid() or pro_id = auth.uid()) and status = 'active'
  for update;
  if not found then raise exception 'link_not_found'; end if;

  update public.client_links
     set status = 'revoked', revoked_at = now(), revoked_by = auth.uid(),
         share_training = false, share_nutrition = false, share_body = false, share_activity = false,
         can_assign_training = false, can_assign_nutrition = false
   where id = p_link;

  insert into public.consent_events (link_id, client_id, permission, granted)
  values (p_link, r.client_id, 'all', false);

  -- El cliente conserva las rutinas que le asignó el profesional: pasan a ser suyas.
  update public.routines set owner_id = r.client_id
   where client_id = r.client_id and owner_id = r.pro_id;
end $$;

-- La app llama a esta función cuando un profesional abre datos de un cliente
create or replace function public.log_access(p_client uuid, p_scope text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.pro_can(p_client, p_scope) then raise exception 'forbidden'; end if;
  -- Evita duplicados: como mucho un registro por pro, cliente y bloque cada 30 minutos
  if exists (select 1 from public.access_logs
             where pro_id = auth.uid() and client_id = p_client and scope = p_scope
               and created_at > now() - interval '30 minutes') then
    return;
  end if;
  insert into public.access_logs (pro_id, client_id, scope) values (auth.uid(), p_client, p_scope);
end $$;

-- Permisos de ejecución: solo usuarios autenticados
revoke execute on function public.pro_can(uuid, text)               from public, anon;
revoke execute on function public.is_linked(uuid)                   from public, anon;
revoke execute on function public.can_view_routine(uuid)            from public, anon;
revoke execute on function public.can_edit_routine(uuid)            from public, anon;
revoke execute on function public.can_view_plan(uuid)               from public, anon;
revoke execute on function public.can_edit_plan(uuid)               from public, anon;
revoke execute on function public.create_invitation(text)           from public, anon;
revoke execute on function public.accept_invitation(text)           from public, anon;
revoke execute on function public.set_link_permissions(uuid, jsonb) from public, anon;
revoke execute on function public.revoke_link(uuid)                 from public, anon;
revoke execute on function public.log_access(uuid, text)            from public, anon;

grant execute on function public.pro_can(uuid, text)               to authenticated;
grant execute on function public.is_linked(uuid)                   to authenticated;
grant execute on function public.can_view_routine(uuid)            to authenticated;
grant execute on function public.can_edit_routine(uuid)            to authenticated;
grant execute on function public.can_view_plan(uuid)               to authenticated;
grant execute on function public.can_edit_plan(uuid)               to authenticated;
grant execute on function public.create_invitation(text)           to authenticated;
grant execute on function public.accept_invitation(text)           to authenticated;
grant execute on function public.set_link_permissions(uuid, jsonb) to authenticated;
grant execute on function public.revoke_link(uuid)                 to authenticated;
grant execute on function public.log_access(uuid, text)            to authenticated;
