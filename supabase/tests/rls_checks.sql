-- Pulso · Pruebas de permisos (RLS)
-- Ejecútalas en el SQL Editor del proyecto pulso-DEV (nunca en producción).
-- Todo ocurre dentro de una transacción que se deshace al final: no deja datos.
-- Si algo falla verás "FALLO: ..." y la ejecución se detendrá.

begin;

-- Usuarios de prueba: C = cliente, P = profesional, Q = otro profesional, D = otro cliente
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'cliente@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'pro@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'otro.pro@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'otro.cliente@test.local');

-- Cambia el usuario "simulado" (como si viniera de la app con su sesión)
create or replace function pg_temp.act_as(p uuid, p_aal text default 'aal2') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p, 'role', 'authenticated', 'aal', p_aal)::text, true);
  execute 'set local role authenticated';
end $$;

-- P y Q se dan de alta como profesionales
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.professional_profiles (user_id, kind, dpa_accepted_at, dpa_version)
values ('22222222-2222-2222-2222-222222222222', 'trainer', now(), 'v1');
select set_config('test.code', public.create_invitation('Cliente de prueba'), true);
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
insert into public.professional_profiles (user_id, kind, dpa_accepted_at, dpa_version)
values ('33333333-3333-3333-3333-333333333333', 'dietitian', now(), 'v1');
reset role;

-- C acepta la invitación de P y registra datos
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select set_config('test.link', public.accept_invitation(current_setting('test.code'))::text, true);
insert into public.body_measurements (user_id, measured_on, weight_kg, created_by)
values ('11111111-1111-1111-1111-111111111111', current_date, 80, '11111111-1111-1111-1111-111111111111');
insert into public.food_entries (user_id, day, meal, name, kcal)
values ('11111111-1111-1111-1111-111111111111', current_date, 'lunch', 'Arroz con pollo', 650);
reset role;

-- 1. Vínculo sin permisos: P no ve nada
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.body_measurements) = 0, 'FALLO 1a: P ve medidas sin permiso';
  assert (select count(*) from public.food_entries) = 0, 'FALLO 1b: P ve comidas sin permiso';
  assert (select count(*) from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 1,
    'FALLO 1c: P debería ver el nombre de su cliente';
end $$;
reset role;

-- 2. P no puede darse permisos a sí mismo ni tocar el vínculo directamente
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
update public.client_links set share_body = true;  -- sin política: no afecta a ninguna fila
reset role;
do $$ begin
  assert (select share_body from public.client_links limit 1) = false, 'FALLO 2: P se ha dado permisos';
end $$;

-- 3. C activa "cuerpo": P ve las medidas, pero sigue sin ver comidas
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.set_link_permissions(current_setting('test.link')::uuid, '{"share_body": true}');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.body_measurements) = 1, 'FALLO 3a: P no ve medidas compartidas';
  assert (select count(*) from public.food_entries) = 0, 'FALLO 3b: P ve comidas no compartidas';
end $$;
select public.log_access('11111111-1111-1111-1111-111111111111', 'body');
reset role;

-- 4. Sin MFA (aal1) P no ve nada aunque tenga permiso
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'aal1');
do $$ begin
  assert (select count(*) from public.body_measurements) = 0, 'FALLO 4: acceso profesional sin MFA';
end $$;
reset role;

-- 5. Otros usuarios no ven nada de C
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.body_measurements) = 0, 'FALLO 5a: Q ve medidas de C';
  assert (select count(*) from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 5b: Q ve el perfil de C';
end $$;
reset role;
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
do $$ begin
  assert (select count(*) from public.body_measurements) = 0, 'FALLO 5c: D ve medidas de C';
  assert (select count(*) from public.client_links) = 0, 'FALLO 5d: D ve vínculos ajenos';
end $$;
reset role;

-- 6. Asignar rutina: falla sin permiso, funciona con permiso
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  begin
    insert into public.routines (owner_id, client_id, name)
    values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Fullbody');
    raise exception 'FALLO 6a: P asigna rutina sin permiso';
  exception when insufficient_privilege then null;  -- esperado: RLS lo impide
  end;
end $$;
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.set_link_permissions(current_setting('test.link')::uuid, '{"can_assign_training": true}');
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.routines (owner_id, client_id, name)
values ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Fullbody');
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.routines where name = 'Fullbody') = 1, 'FALLO 6b: C no ve la rutina asignada';
  assert (select count(*) from public.access_logs) = 1, 'FALLO 6c: C no ve el registro de accesos';
  assert (select count(*) from public.consent_events) = 2, 'FALLO 6d: falta historial de consentimiento';
end $$;

-- 7. C termina el vínculo: P pierde el acceso y C se queda la rutina
select public.revoke_link(current_setting('test.link')::uuid);
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.body_measurements) = 0, 'FALLO 7a: P sigue viendo datos tras revocar';
  assert (select count(*) from public.routines where client_id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 7b: P sigue viendo la rutina del cliente';
end $$;
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select owner_id from public.routines where name = 'Fullbody') = '11111111-1111-1111-1111-111111111111',
    'FALLO 7c: la rutina no ha pasado al cliente';
end $$;
reset role;

-- 7b. Perfil: C puede cambiar su nombre pero no la constancia de mayoría de edad
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
update public.profiles set display_name = 'Nombre nuevo' where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Nombre nuevo',
    'FALLO 7b1: C no puede cambiar su nombre';
  begin
    update public.profiles set adult_confirmed_at = now() where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FALLO 7b2: C puede modificar adult_confirmed_at';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 8. Anónimo: sin acceso
set local role anon;
do $$ begin
  begin
    perform count(*) from public.profiles;
    raise exception 'FALLO 8: anon puede leer perfiles';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'OK: todas las pruebas de permisos han pasado' as resultado;
rollback;
