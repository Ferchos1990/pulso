-- Pulso · Pruebas de permisos (RLS)
-- Ejecútalas en el SQL Editor del proyecto pulso-DEV (nunca en producción).
-- Todo ocurre dentro de una transacción que se deshace al final: no deja datos.
-- Si algo falla verás "FALLO: ..." y la ejecución se detendrá.

begin;

-- Usuarios de prueba: C = cliente, P = profesional, Q = otro profesional, D = otro cliente
insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'test+cliente@test.local'),
  ('22222222-2222-2222-2222-222222222222', 'test+pro@test.local'),
  ('33333333-3333-3333-3333-333333333333', 'test+otro.pro@test.local'),
  ('44444444-4444-4444-4444-444444444444', 'test+otro.cliente@test.local');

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

-- 9. Importación desde Pulso v1 (import_v1_rows): crea filas solo del usuario de la sesión,
--    no duplica al repetir y no mezcla los ids originales de distintos usuarios.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$
declare n int;
begin
  n := public.import_v1_rows('exercises', '[{"legacy_id":"c-abc","name":"Remo en anillas","muscle_group":"back"}]');
  assert n = 1, 'FALLO 9a: no importa el ejercicio propio';
  n := public.import_v1_rows('foods', '[{"legacy_id":"u-f1","name":"Tortilla","kcal":150,"protein":10,"carbs":2,"fat":11,"portion_g":null}]');
  assert n = 1, 'FALLO 9b: no importa el alimento propio';
  n := public.import_v1_rows('routines', '[{"legacy_id":"r1","name":"Fullbody A","items":[
      {"position":0,"exercise_slug":"sentadilla","exercise_legacy_id":null,"sets":3,"reps":"8-12","rest_seconds":90,"superset":null,"note":null,"alternative":null},
      {"position":1,"exercise_slug":null,"exercise_legacy_id":"c-abc","sets":3,"reps":"10","rest_seconds":60,"superset":null,"note":null,"alternative":null}]}]');
  assert n = 1, 'FALLO 9c: no importa la rutina';
  assert (select count(*) from public.routine_items ri join public.routines r on r.id = ri.routine_id where r.legacy_id = 'r1') = 2,
    'FALLO 9d: la rutina importada no tiene sus dos ejercicios';
  n := public.import_v1_rows('workouts', '[{"legacy_id":"w1","name":"Fullbody A","started_at":"2026-01-10T09:00:00.000Z","duration_seconds":3600,"sets":[
      {"exercise_slug":"sentadilla","exercise_legacy_id":null,"exercise_name":"Sentadilla","ex_position":0,"set_index":0,"kg":60,"reps":8,"rpe":8},
      {"exercise_slug":null,"exercise_legacy_id":"c-borrado","exercise_name":"Ejercicio borrado","ex_position":1,"set_index":0,"kg":0,"reps":12,"rpe":null}]}]');
  assert n = 1, 'FALLO 9e: no importa el entreno';
  assert (select count(*) from public.workout_sets s join public.workouts w on w.id = s.workout_id where w.legacy_id = 'w1') = 2,
    'FALLO 9f: el entreno importado no tiene sus series';
  n := public.import_v1_rows('food_entries', '[
      {"legacy_id":"e1","day":"2026-01-10","meal":"lunch","name":"Arroz","food_legacy_id":null,"base_food_name":"Arroz blanco cocido","grams":150,"kcal":195,"protein":4,"carbs":42,"fat":0.5},
      {"legacy_id":"e2","day":"2026-01-10","meal":"dinner","name":"Tortilla","food_legacy_id":"u-f1","base_food_name":null,"grams":100,"kcal":150,"protein":10,"carbs":2,"fat":11}]');
  assert n = 2, 'FALLO 9g: no importa las comidas';
  assert (select count(*) from public.food_entries where legacy_id in ('e1','e2') and food_id is not null) = 2,
    'FALLO 9h: las comidas importadas no enlazan con su alimento';
  n := public.import_v1_rows('body', '[{"legacy_id":"b1","measured_on":"2026-01-10","weight_kg":80.5,"body_fat_pct":null,"waist_cm":null,"chest_cm":null,"hip_cm":null,"arm_cm":null,"thigh_cm":null,"skinfolds":null,"notes":null}]');
  assert n = 1, 'FALLO 9i: no importa la medida';
  n := public.import_v1_rows('activities', '[{"legacy_id":"a1","sport":"run","started_at":"2026-01-11T08:00:00.000Z","duration_seconds":1800,"distance_m":5000,"track":null,"notes":""}]');
  assert n = 1, 'FALLO 9j: no importa la actividad';
  assert (select source from public.activities where legacy_id = 'a1') = 'v1',
    'FALLO 15d: las actividades de Pulso v1 no se marcan con origen v1';
  n := public.import_v1_rows('meal_marks', '[{"day":"2026-01-10","meal":"lunch","status":"ok"}]');
  assert n = 1, 'FALLO 9k: no importa la marca';

  -- Segunda importación del mismo archivo: nada nuevo
  n := public.import_v1_rows('workouts', '[{"legacy_id":"w1","name":"Otro","started_at":"2026-01-10T09:00:00.000Z","duration_seconds":1,"sets":[]}]');
  assert n = 0, 'FALLO 9l: duplica el entreno al reimportar';
  n := public.import_v1_rows('food_entries', '[{"legacy_id":"e1","day":"2026-01-10","meal":"lunch","name":"Arroz","food_legacy_id":null,"base_food_name":null,"grams":0,"kcal":1,"protein":0,"carbs":0,"fat":0}]');
  assert n = 0, 'FALLO 9m: duplica la comida al reimportar';
  n := public.import_v1_rows('routines', '[{"legacy_id":"r1","name":"Fullbody A","items":[]}]');
  assert n = 0, 'FALLO 9m2: duplica la rutina al reimportar';
  assert (select count(*) from public.workout_sets s join public.workouts w on w.id = s.workout_id where w.legacy_id = 'w1') = 2,
    'FALLO 9n: reimportar cambia las series';
end $$;
reset role;

-- 9b. Otro usuario con los mismos ids originales: crea los suyos y no toca ni ve los de C
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
do $$
declare n int;
begin
  n := public.import_v1_rows('workouts', '[{"legacy_id":"w1","name":"De D","started_at":"2026-01-12T09:00:00.000Z","duration_seconds":60,"sets":[
      {"exercise_slug":null,"exercise_legacy_id":"c-abc","exercise_name":"Remo en anillas","ex_position":0,"set_index":0,"kg":0,"reps":5,"rpe":null}]}]');
  assert n = 1, 'FALLO 9o: D no puede importar un id que ya usó C';
  assert (select count(*) from public.workouts where legacy_id = 'w1') = 1, 'FALLO 9p: D ve el entreno importado de C';
  assert (select exercise_id from public.workout_sets limit 1) is null,
    'FALLO 9q: D enlaza con el ejercicio propio de C';
end $$;
reset role;

-- 9c. Anónimo no puede importar
set local role anon;
do $$ begin
  begin
    perform public.import_v1_rows('workouts', '[]');
    raise exception 'FALLO 9r: anon puede llamar a import_v1_rows';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 10. Modo profesional y vinculación (H8, migración 0006)
-- 10a. Sin MFA (aal1) no se pueden crear invitaciones
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'aal1');
do $$ begin
  begin
    perform public.create_invitation(null);
    raise exception 'FALLO 10a: P crea invitaciones sin MFA';
  exception when raise_exception then
    if sqlerrm <> 'mfa_required' then raise; end if;
  end;
end $$;
reset role;

-- 10b. La fecha de aceptación del contrato de encargo la pone la base de datos
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.professional_profiles (user_id, kind, dpa_accepted_at, dpa_version)
values ('44444444-4444-4444-4444-444444444444', 'both', '2000-01-01', 'v1');
update public.professional_profiles set dpa_accepted_at = '2000-01-01', qualification_declared_at = null
 where user_id = '44444444-4444-4444-4444-444444444444';
do $$ begin
  assert (select dpa_accepted_at = now() and qualification_declared_at = now()
            from public.professional_profiles where user_id = '44444444-4444-4444-4444-444444444444'),
    'FALLO 10b: se puede falsear la fecha de aceptación del contrato o de la declaración';
end $$;
reset role;

-- 10c. Un segundo código del mismo profesional no borra en silencio los permisos activos
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select set_config('test.code_q1', public.create_invitation(null), true);
select set_config('test.code_q2', public.create_invitation(null), true);
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select set_config('test.link_q', public.accept_invitation(current_setting('test.code_q1'))::text, true);
select public.set_link_permissions(current_setting('test.link_q')::uuid, '{"share_nutrition": true}');
do $$ begin
  begin
    perform public.accept_invitation(current_setting('test.code_q2'));
    raise exception 'FALLO 10c1: acepta un código con un vínculo ya activo';
  exception when raise_exception then
    if sqlerrm <> 'already_linked' then raise; end if;
  end;
  assert (select share_nutrition from public.client_links where id = current_setting('test.link_q')::uuid),
    'FALLO 10c2: aceptar otro código ha retirado permisos';
end $$;
reset role;

-- 10d. my_professionals: C ve a sus profesionales (también el vínculo terminado con P); D no ve los de C
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.my_professionals()) = 2, 'FALLO 10d1: C no ve sus dos vínculos';
  assert (select display_name is not null from public.my_professionals()
           where pro_id = '22222222-2222-2222-2222-222222222222' and status = 'revoked'),
    'FALLO 10d2: C no ve el nombre del profesional con vínculo terminado';
end $$;
reset role;

select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
do $$ begin
  assert (select count(*) from public.my_professionals()) = 0, 'FALLO 10d3: D ve vínculos de otros';
end $$;
reset role;

-- 10e. Q no puede leer el historial de consentimiento de otro vínculo ni escribir en él
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.consent_events
           where link_id <> current_setting('test.link_q')::uuid) = 0,
    'FALLO 10e1: Q ve historial de consentimiento de otro vínculo';
  begin
    insert into public.consent_events (link_id, client_id, permission, granted)
    values (current_setting('test.link_q')::uuid, '11111111-1111-1111-1111-111111111111', 'share_body', true);
    raise exception 'FALLO 10e2: Q puede escribir en el historial de consentimiento';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 10f. Anónimo no puede listar profesionales
set local role anon;
do $$ begin
  begin
    perform public.my_professionals();
    raise exception 'FALLO 10f: anon puede llamar a my_professionals';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- ─────────────────────────────────────────────
-- 11. Panel del profesional (H9, migración 0007)
-- Estado de partida: C–Q activo con share_nutrition; C–P terminado. D también es profesional (10b).
-- ─────────────────────────────────────────────

-- P vuelve a vincularse con C (sin permisos) para probar el aislamiento entre profesionales
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select set_config('test.code_p2', public.create_invitation(null), true);
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select set_config('test.link_p2', public.accept_invitation(current_setting('test.code_p2'))::text, true);
reset role;

-- 11a. Ajustes de adherencia: Q (nutrición) los lee pero no los cambia; P (sin permisos) no los ve
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
update public.user_settings set adherence_target_pct = 10 where user_id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert (select count(*) from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111') = 1,
    'FALLO 11a1: Q no ve los ajustes de adherencia de C';
end $$;
reset role;
do $$ begin
  assert (select adherence_target_pct from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111') = 80,
    'FALLO 11a2: Q ha cambiado los ajustes de C';
end $$;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 11a3: P ve los ajustes de C sin permiso de nutrición';
end $$;
reset role;

-- 11b. Comentarios: cada profesional solo ve su conversación con el cliente
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.comments (client_id, author_id, pro_id, target_type, body)
values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
        '33333333-3333-3333-3333-333333333333', 'general', 'Hola Q');
do $$ begin
  begin  -- C no puede escribir a un profesional con el que no tiene vínculo (D)
    insert into public.comments (client_id, author_id, pro_id, body)
    values ('11111111-1111-1111-1111-111111111111', '11111111-1111-1111-1111-111111111111',
            '44444444-4444-4444-4444-444444444444', 'Hola D');
    raise exception 'FALLO 11b1: C escribe a un profesional sin vínculo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
insert into public.comments (client_id, author_id, pro_id, body)
values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
        '33333333-3333-3333-3333-333333333333', 'Buen trabajo esta semana');
do $$ begin
  assert (select count(*) from public.comments) = 2, 'FALLO 11b2: Q no ve su conversación con C';
  begin  -- Q no puede escribir en la conversación de P
    insert into public.comments (client_id, author_id, pro_id, body)
    values ('11111111-1111-1111-1111-111111111111', '33333333-3333-3333-3333-333333333333',
            '22222222-2222-2222-2222-222222222222', 'Suplantando a P');
    raise exception 'FALLO 11b3: Q escribe en la conversación de otro profesional';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.comments (client_id, author_id, pro_id, body)
values ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222',
        '22222222-2222-2222-2222-222222222222', 'Hola, soy P');
do $$ begin
  assert (select count(*) from public.comments) = 1, 'FALLO 11b4: P ve comentarios de la conversación de Q';
end $$;
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333', 'aal1');
do $$ begin
  assert (select count(*) from public.comments) = 0, 'FALLO 11b5: Q ve comentarios sin MFA';
end $$;
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.comments) = 3, 'FALLO 11b6: C no ve todas sus conversaciones';
end $$;
reset role;

-- 11c. Plantillas: asignar solo a clientes que lo permiten (assign_routine_template)
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select set_config('test.tpl', gen_random_uuid()::text, true);
insert into public.routines (id, owner_id, client_id, name, is_template)
values (current_setting('test.tpl')::uuid, '33333333-3333-3333-3333-333333333333', null, 'Plantilla Q', true);
insert into public.routine_items (routine_id, position, exercise_id, sets, reps)
select current_setting('test.tpl')::uuid, 0, id, 4, '6-8' from public.exercises where owner_id is null limit 1;
do $$ begin
  assert public.assign_routine_template(current_setting('test.tpl')::uuid,
           array['11111111-1111-1111-1111-111111111111']::uuid[]) = 0,
    'FALLO 11c1: Q asigna una plantilla sin permiso de asignar rutinas';
end $$;
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.routines where name = 'Plantilla Q') = 0, 'FALLO 11c2: C ve la plantilla de Q';
end $$;
select public.set_link_permissions(current_setting('test.link_q')::uuid, '{"can_assign_training": true}');
reset role;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert public.assign_routine_template(current_setting('test.tpl')::uuid,
           array['11111111-1111-1111-1111-111111111111', '44444444-4444-4444-4444-444444444444']::uuid[]) = 1,
    'FALLO 11c3: la asignación no respeta los permisos de cada cliente';
end $$;
reset role;

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.routines r join public.routine_items i on i.routine_id = r.id
           where r.client_id = '11111111-1111-1111-1111-111111111111'
             and r.owner_id = '33333333-3333-3333-3333-333333333333'
             and r.source_routine_id = current_setting('test.tpl')::uuid) = 1,
    'FALLO 11c4: C no recibe la rutina copiada con sus ejercicios';
end $$;
reset role;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  begin  -- P no puede usar la plantilla de Q
    perform public.assign_routine_template(current_setting('test.tpl')::uuid,
              array['11111111-1111-1111-1111-111111111111']::uuid[]);
    raise exception 'FALLO 11c5: P usa una plantilla ajena';
  exception when raise_exception then
    if sqlerrm <> 'template_not_found' then raise; end if;
  end;
  assert (select count(*) from public.routines where client_id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 11c6: P ve rutinas de C sin permiso de entrenamiento';
end $$;
reset role;

-- 11d. Notas privadas: solo las ve su autor; el cliente y otros profesionales no
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
insert into public.pro_notes (pro_id, client_id, body)
values ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111', 'Nota privada de Q');
do $$ begin
  begin  -- Q no puede escribir notas sobre alguien que no es su cliente
    insert into public.pro_notes (pro_id, client_id, body)
    values ('33333333-3333-3333-3333-333333333333', '44444444-4444-4444-4444-444444444444', 'Nota sobre D');
    raise exception 'FALLO 11d1: Q escribe notas sobre quien no es su cliente';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.pro_notes) = 0, 'FALLO 11d2: C ve las notas privadas de Q';
end $$;
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.pro_notes) = 0, 'FALLO 11d3: P ve las notas privadas de Q';
end $$;
reset role;

-- 11e. Mediciones en consulta: Q solo puede registrarlas si C comparte Cuerpo
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  begin
    insert into public.body_measurements (user_id, measured_on, weight_kg, created_by)
    values ('11111111-1111-1111-1111-111111111111', current_date, 79, '33333333-3333-3333-3333-333333333333');
    raise exception 'FALLO 11e1: Q registra una medición sin permiso de cuerpo';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.set_link_permissions(current_setting('test.link_q')::uuid, '{"share_body": true}');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
insert into public.body_measurements (user_id, measured_on, weight_kg, skinfolds, created_by)
values ('11111111-1111-1111-1111-111111111111', current_date, 79, '{"triceps": 12, "sum": 12}',
        '33333333-3333-3333-3333-333333333333');
do $$ begin
  begin  -- no puede firmar la medición en nombre del cliente
    insert into public.body_measurements (user_id, measured_on, weight_kg, created_by)
    values ('11111111-1111-1111-1111-111111111111', current_date, 78, '11111111-1111-1111-1111-111111111111');
    raise exception 'FALLO 11e2: Q registra una medición en nombre de C';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  assert (select count(*) from public.body_measurements where created_by = '33333333-3333-3333-3333-333333333333') = 1,
    'FALLO 11e3: C no ve la medición registrada en consulta';
end $$;
reset role;

-- 11f. Objetivos diarios: Q solo los cambia con permiso de asignar nutrición
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
update public.nutrition_goals set kcal = 2500 where user_id = '11111111-1111-1111-1111-111111111111';
reset role;
do $$ begin
  assert (select kcal from public.nutrition_goals where user_id = '11111111-1111-1111-1111-111111111111') = 2000,
    'FALLO 11f1: Q cambia objetivos sin permiso de asignar nutrición';
end $$;
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.set_link_permissions(current_setting('test.link_q')::uuid, '{"can_assign_nutrition": true}');
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
update public.nutrition_goals set kcal = 2500, updated_by = '33333333-3333-3333-3333-333333333333'
 where user_id = '11111111-1111-1111-1111-111111111111';
reset role;
do $$ begin
  assert (select kcal from public.nutrition_goals where user_id = '11111111-1111-1111-1111-111111111111') = 2500,
    'FALLO 11f2: Q no puede cambiar objetivos con permiso de asignar nutrición';
end $$;

-- 11g. Al terminar el vínculo Q deja de ver la conversación, pero conserva sus notas privadas
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select public.revoke_link(current_setting('test.link_q')::uuid);
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.comments) = 0, 'FALLO 11g1: Q ve comentarios tras terminar el vínculo';
  assert (select count(*) from public.pro_notes) = 1, 'FALLO 11g2: Q pierde sus notas privadas';
  assert (select count(*) from public.user_settings where user_id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 11g3: Q ve ajustes de C tras terminar el vínculo';
end $$;
reset role;

-- 11h. Anónimo no puede asignar plantillas
set local role anon;
do $$ begin
  begin
    perform public.assign_routine_template(gen_random_uuid(), '{}'::uuid[]);
    raise exception 'FALLO 11h: anon puede llamar a assign_routine_template';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 12. Borrado de cuenta del cliente (0008). En este punto Q tiene una nota privada sobre C (11d)
--     y una medición en consulta de C (11e); C tiene además su propia medición (80 kg).
--     Al borrar la cuenta de C, lo de Q se conserva bloqueado y desvinculado; lo de C se borra.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
do $$ begin
  begin  -- el usuario no puede falsear su constancia de aceptación de condiciones
    update public.profiles set terms_accepted_at = now() where id = '11111111-1111-1111-1111-111111111111';
    raise exception 'FALLO 12a0: el usuario modifica terms_accepted_at';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- La plantilla de Q usa un ejercicio personalizado de C (importado en la sección de importación)
insert into public.routine_items (routine_id, position, exercise_id, sets, reps)
select current_setting('test.tpl')::uuid, 1, id, 3, '10'
  from public.exercises where owner_id = '11111111-1111-1111-1111-111111111111' and name = 'Remo en anillas';

delete from auth.users where id = '11111111-1111-1111-1111-111111111111';  -- lo que hace el borrado de cuenta
do $$ begin
  assert (select count(*) from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 12a: el perfil de C sigue existiendo';
  assert (select count(*) from public.body_measurements where user_id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 12b: quedan medidas de C tras borrar su cuenta';
  assert (select count(*) from public.food_entries where user_id = '11111111-1111-1111-1111-111111111111') = 0,
    'FALLO 12c: quedan comidas de C tras borrar su cuenta';
  assert (select count(*) from public.pro_notes
           where pro_id = '33333333-3333-3333-3333-333333333333' and client_id is null
             and archived_at is not null and former_client_name = 'Nombre nuevo') = 1,
    'FALLO 12d: la nota privada de Q no se ha conservado archivada y desvinculada';
  assert (select count(*) from public.pro_archived_measurements
           where pro_id = '33333333-3333-3333-3333-333333333333' and weight_kg = 79
             and skinfolds->>'triceps' = '12') = 1,
    'FALLO 12e: la medición en consulta de Q no se ha conservado';
  assert (select count(*) from public.pro_archived_measurements where weight_kg = 80) = 0,
    'FALLO 12f: se ha conservado una medición que registró el propio C';
  assert (select count(*) from public.routine_items i join public.exercises e on e.id = i.exercise_id
           where i.routine_id = current_setting('test.tpl')::uuid
             and e.owner_id = '33333333-3333-3333-3333-333333333333' and e.name = 'Remo en anillas') = 1,
    'FALLO 12f2: la plantilla de Q pierde el ejercicio personalizado de C';
end $$;

select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.pro_notes where archived_at is not null) = 1,
    'FALLO 12g: Q no puede leer su nota archivada';
  assert (select count(*) from public.pro_archived_measurements) = 1,
    'FALLO 12h: Q no puede leer su medición archivada';
  begin  -- nadie puede crear mediciones archivadas a mano
    insert into public.pro_archived_measurements (pro_id, measured_on, recorded_at)
    values ('33333333-3333-3333-3333-333333333333', current_date, now());
    raise exception 'FALLO 12i: Q inserta mediciones archivadas';
  exception when insufficient_privilege then null;
  end;
  begin  -- ni modificarlas
    update public.pro_archived_measurements set weight_kg = 1;
    raise exception 'FALLO 12j: Q modifica mediciones archivadas';
  exception when insufficient_privilege then null;
  end;
end $$;
update public.pro_notes set body = 'Nota cambiada' where archived_at is not null;  -- bloqueada: 0 filas
reset role;
do $$ begin
  assert (select body from public.pro_notes where pro_id = '33333333-3333-3333-3333-333333333333') = 'Nota privada de Q',
    'FALLO 12k: Q ha editado una nota bloqueada';
end $$;

select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.pro_notes) = 0, 'FALLO 12l: P ve notas archivadas de Q';
  assert (select count(*) from public.pro_archived_measurements) = 0, 'FALLO 12m: P ve mediciones archivadas de Q';
end $$;
reset role;

set local role anon;
do $$ begin
  begin
    perform count(*) from public.pro_archived_measurements;
    raise exception 'FALLO 12n: anon lee mediciones archivadas';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Q puede eliminar lo archivado cuando termine su plazo de conservación
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
delete from public.pro_archived_measurements;
reset role;
do $$ begin
  assert (select count(*) from public.pro_archived_measurements) = 0, 'FALLO 12o: Q no puede eliminar lo archivado';
end $$;

-- 13. Catálogo base legible sin sesión (0009) y categorías (0010)
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.foods (owner_id, name, kcal, category) values
  ('44444444-4444-4444-4444-444444444444', 'Alimento privado de D', 100, 'other');
reset role;

set local role anon;
do $$ begin
  assert (select count(*) from public.foods) > 0, 'FALLO 13a: anon no ve el catálogo base';
  assert (select count(*) from public.foods where owner_id is not null) = 0, 'FALLO 13b: anon ve alimentos propios';
  assert (select count(*) from public.exercises where owner_id is not null) = 0, 'FALLO 13c: anon ve ejercicios propios';
  begin
    perform source from public.foods limit 1;
    raise exception 'FALLO 13d: anon lee columnas no concedidas de foods';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.foods (name, kcal) values ('Intruso', 1);
    raise exception 'FALLO 13e: anon crea alimentos';
  exception when insufficient_privilege then null;
  end;
  begin
    perform count(*) from public.food_entries;
    raise exception 'FALLO 13f: anon lee registros de comida';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

do $$ begin
  assert (select count(*) from public.foods where owner_id is null and category = 'vegetables') >= 25,
    'FALLO 13g: faltan los vegetales base de 0010';
  assert (select count(*) from (select lower(name) from public.foods where owner_id is null group by 1 having count(*) > 1) d) = 0,
    'FALLO 13h: alimentos base duplicados';
end $$;

-- 14. Tanda 4 (0012): semanas de descarga, entrenos sin duplicar y opciones del plan
-- D se vincula con P (sin permisos todavía) y marca una semana de descarga.
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select set_config('test.code_d', public.create_invitation(null), true);
reset role;
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select set_config('test.link_d', public.accept_invitation(current_setting('test.code_d'))::text, true);
insert into public.deload_weeks (user_id, week_start)
values ('44444444-4444-4444-4444-444444444444', date_trunc('week', current_date)::date);
do $$ begin
  begin
    insert into public.deload_weeks (user_id, week_start)
    values ('44444444-4444-4444-4444-444444444444', date_trunc('week', current_date)::date + 2);
    raise exception 'FALLO 14a: se acepta una semana que no empieza en lunes';
  exception when check_violation then null;
  end;
  begin
    insert into public.deload_weeks (user_id, week_start)
    values ('22222222-2222-2222-2222-222222222222', date_trunc('week', current_date)::date);
    raise exception 'FALLO 14b: D marca descargas de otra persona';
  exception when insufficient_privilege then null;
  end;
end $$;
-- Entreno con referencia del teléfono: el segundo envío con la misma referencia se rechaza.
insert into public.workouts (user_id, name, started_at, duration_seconds, client_ref)
values ('44444444-4444-4444-4444-444444444444', 'Sin red', now(), 1800, 'aaaaaaaa-0000-4000-8000-000000000001');
do $$ begin
  begin
    insert into public.workouts (user_id, name, started_at, duration_seconds, client_ref)
    values ('44444444-4444-4444-4444-444444444444', 'Sin red', now(), 1800, 'aaaaaaaa-0000-4000-8000-000000000001');
    raise exception 'FALLO 14c: entreno duplicado con la misma referencia';
  exception when unique_violation then null;
  end;
end $$;
-- Plan con opciones: D lo crea y guarda opciones; más de 8 se rechaza.
insert into public.meal_plans (id, client_id, created_by)
values ('bbbbbbbb-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444');
insert into public.meal_plan_items (plan_id, meal, kcal, protein, carbs, fat, protein_min, options)
values ('bbbbbbbb-0000-4000-8000-000000000001', 'breakfast', 500, 30, 60, 15, 21,
        '[{"name":"Opción 1","foods":[{"food_id":null,"name":"Avena","grams":60,"kcal":233,"protein":8,"carbs":40,"fat":4}]}]');
do $$ begin
  begin
    update public.meal_plan_items set options = (select jsonb_agg(x) from generate_series(1, 9) x)
    where plan_id = 'bbbbbbbb-0000-4000-8000-000000000001';
    raise exception 'FALLO 14d: más de 8 opciones por toma';
  exception when check_violation then null;
  end;
end $$;
reset role;

-- P sin permiso de entrenamiento no ve las descargas; con permiso las ve pero no las cambia.
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.deload_weeks) = 0, 'FALLO 14e: P ve descargas sin permiso';
end $$;
reset role;
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select public.set_link_permissions(current_setting('test.link_d')::uuid, '{"share_training": true}');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.deload_weeks) = 1, 'FALLO 14f: P no ve las descargas compartidas';
  delete from public.deload_weeks;
  begin
    insert into public.deload_weeks (user_id, week_start)
    values ('44444444-4444-4444-4444-444444444444', date_trunc('week', current_date)::date - 7);
    raise exception 'FALLO 14g: P marca descargas del cliente';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.deload_weeks) = 1, 'FALLO 14h: P ha borrado descargas del cliente';
end $$;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.deload_weeks) = 0, 'FALLO 14i: Q ve descargas de D';
end $$;
reset role;

-- anon no ve el código de barras de los alimentos
set local role anon;
do $$ begin
  begin
    perform barcode from public.foods limit 1;
    raise exception 'FALLO 14j: anon lee foods.barcode';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 15. Tanda 5: actividades importadas de archivo (origen y desnivel)
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.activities (user_id, sport, started_at, duration_seconds, distance_m, source, elevation_gain_m)
values ('44444444-4444-4444-4444-444444444444', 'run', now() - interval '1 day', 1800, 5000, 'file', 42);
do $$ begin
  begin
    insert into public.activities (user_id, sport, started_at, duration_seconds, source)
    values ('44444444-4444-4444-4444-444444444444', 'run', now(), 60, 'hackeado');
    raise exception 'FALLO 15a: se acepta un origen no válido';
  exception when check_violation then null;
  end;
  begin
    insert into public.activities (user_id, sport, started_at, duration_seconds, source)
    values ('11111111-1111-1111-1111-111111111111', 'run', now(), 60, 'file');
    raise exception 'FALLO 15b: D importa actividades en la cuenta de C';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.activities where source = 'file') = 0, 'FALLO 15c: Q ve actividades importadas de D';
end $$;
reset role;

-- 16. Tanda 6 (0014): metas, celebraciones y suscripciones push
-- Estado de partida: D–P activo con share_training (14); Q sin vínculo con D.
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.goals (id, user_id, year, kind, period, target, scope)
values ('cccccccc-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444', 2026, 'frequency', 'week', 3, 'gym');
insert into public.goals (id, user_id, year, kind, target, measure, baseline)
values ('cccccccc-0000-4000-8000-000000000002', '44444444-4444-4444-4444-444444444444', 2026, 'body', 75, 'weight', 80);
insert into public.goal_events (goal_id, user_id, period_key)
values ('cccccccc-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444', 'W:2026-12-07');
do $$ begin
  assert (select block from public.goals where id = 'cccccccc-0000-4000-8000-000000000002') = 'nutrition',
    'FALLO 16a: una meta de cuerpo debería ser del bloque de nutrición';
  assert (select goal_push from public.user_settings where user_id = '44444444-4444-4444-4444-444444444444') is not true,
    'FALLO 16b: las notificaciones deberían estar apagadas por defecto';
  begin
    insert into public.goals (user_id, year, kind, period, target) values ('44444444-4444-4444-4444-444444444444', 2026, 'strength', 'year', 100);
    raise exception 'FALLO 16c: se acepta una meta de fuerza sin ejercicio';
  exception when check_violation then null;
  end;
  begin
    insert into public.goals (user_id, year, kind, period, target) values ('44444444-4444-4444-4444-444444444444', 2026, 'nutrition', 'week', 150);
    raise exception 'FALLO 16d: se acepta una meta de nutrición de más del 100 por cien';
  exception when check_violation then null;
  end;
  begin
    insert into public.goals (user_id, year, kind, period, target, scope) values ('11111111-1111-1111-1111-111111111111', 2026, 'frequency', 'week', 3, 'gym');
    raise exception 'FALLO 16e: D crea metas en la cuenta de C';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.goal_events (goal_id, user_id, period_key)
    values ('cccccccc-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444', 'W:2026-12-07');
    raise exception 'FALLO 16f: la misma celebración se apunta dos veces';
  exception when unique_violation then null;
  end;
  begin
    insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values ('44444444-4444-4444-4444-444444444444', 'https://push.example.com/x', 'k', 'a');
    raise exception 'FALLO 16g: se insertan suscripciones sin la función';
  exception when insufficient_privilege then null;
  end;
end $$;
select public.save_push_subscription('https://push.example.com/dispositivo-1', 'clave', 'auth');
do $$ begin
  assert (select count(*) from public.push_subscriptions) = 1, 'FALLO 16h: D no ve su suscripción';
end $$;
reset role;

-- P (entrenamiento) ve solo la meta de entrenamiento, no la cambia y no ve celebraciones ni suscripciones
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
update public.goals set target = 99;
do $$ begin
  assert (select count(*) from public.goals where user_id = '44444444-4444-4444-4444-444444444444') = 1,
    'FALLO 16i: P debería ver solo la meta del bloque compartido';
  assert (select kind from public.goals where user_id = '44444444-4444-4444-4444-444444444444') = 'frequency',
    'FALLO 16j: P ve una meta de un bloque no compartido';
  assert (select count(*) from public.goal_events) = 0, 'FALLO 16k: P ve las celebraciones de D';
  assert (select count(*) from public.push_subscriptions) = 0, 'FALLO 16l: P ve suscripciones de D';
  begin
    insert into public.goal_events (goal_id, user_id, period_key)
    values ('cccccccc-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444', 'Y:2026');
    raise exception 'FALLO 16m: P apunta celebraciones en la cuenta de D';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  assert (select target from public.goals where id = 'cccccccc-0000-4000-8000-000000000001') = 3, 'FALLO 16n: P ha cambiado una meta de D';
end $$;

-- Sin MFA, P no ve metas; Q (sin vínculo con D) tampoco
select pg_temp.act_as('22222222-2222-2222-2222-222222222222', 'aal1');
do $$ begin
  assert (select count(*) from public.goals where user_id = '44444444-4444-4444-4444-444444444444') = 0, 'FALLO 16o: metas sin MFA';
end $$;
reset role;
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.goals where user_id = '44444444-4444-4444-4444-444444444444') = 0, 'FALLO 16p: Q ve metas de D';
end $$;
-- El mismo dispositivo se suscribe con la cuenta de Q: deja de estar a nombre de D.
select public.save_push_subscription('https://push.example.com/dispositivo-1', 'clave2', 'auth2');
reset role;
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
do $$ begin
  assert (select count(*) from public.push_subscriptions) = 0, 'FALLO 16q: el dispositivo sigue a nombre de D';
end $$;
reset role;

-- anon no puede guardar suscripciones
set local role anon;
do $$ begin
  begin
    perform public.save_push_subscription('https://push.example.com/anon', 'k', 'a');
    raise exception 'FALLO 16r: anon guarda suscripciones';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 17. Metas libres (0015): solo las ve su dueño, también con el vínculo y el permiso del bloque.
-- Estado de partida: D–P activo con share_training (14).
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.goals (id, user_id, year, kind, period, target, title, deadline)
values ('cccccccc-0000-4000-8000-000000000003', '44444444-4444-4444-4444-444444444444', 2026, 'free', 'year', 4, 'Correr una maratón', '2026-10-25');
update public.goals set steps_done = 2 where id = 'cccccccc-0000-4000-8000-000000000003';
do $$ begin
  assert (select steps_done from public.goals where id = 'cccccccc-0000-4000-8000-000000000003') = 2, 'FALLO 17a: D no avanza su meta libre';
  begin
    insert into public.goals (user_id, year, kind, period, target) values ('44444444-4444-4444-4444-444444444444', 2026, 'free', 'year', 1);
    raise exception 'FALLO 17b: se acepta una meta libre sin texto';
  exception when check_violation then null;
  end;
  begin
    insert into public.goals (user_id, year, kind, period, target, title, deadline)
    values ('44444444-4444-4444-4444-444444444444', 2026, 'free', 'year', 1, 'X', '2027-03-01');
    raise exception 'FALLO 17c: se acepta una fecha límite de otro año';
  exception when check_violation then null;
  end;
  begin
    update public.goals set steps_done = 5 where id = 'cccccccc-0000-4000-8000-000000000003';
    raise exception 'FALLO 17d: se aceptan más pasos hechos que pasos';
  exception when check_violation then null;
  end;
  begin
    update public.goals set title = 'X' where id = 'cccccccc-0000-4000-8000-000000000001';
    raise exception 'FALLO 17e: una meta que no es libre acepta texto';
  exception when check_violation then null;
  end;
end $$;
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.goals where kind = 'free') = 0, 'FALLO 17f: P ve las metas libres de D';
  assert (select count(*) from public.goals where user_id = '44444444-4444-4444-4444-444444444444') = 1,
    'FALLO 17g: P debería seguir viendo la meta de entrenamiento';
end $$;
reset role;

-- 18. Meal prep (0016 y 0017): lotes, plan de la semana y respuestas del cliente.
-- Estado de partida: D–P activo con share_training (sin nutrición).
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.prep_batches (id, user_id, created_by, name, servings, ingredients)
values ('dddddddd-0000-4000-8000-000000000001', '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444',
        'Pollo con arroz', 4, '[{"food_id": null, "name": "Pollo", "grams": 600, "kcal": 990, "protein": 186, "carbs": 0, "fat": 21}]');
insert into public.prep_slots (id, user_id, created_by, day, meal, batch_id, servings, name, foods)
values ('dddddddd-0000-4000-8000-000000000002', '44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444',
        current_date, 'lunch', 'dddddddd-0000-4000-8000-000000000001', 1, 'Pollo con arroz',
        '[{"food_id": null, "name": "Pollo", "grams": 150, "kcal": 248, "protein": 46, "carbs": 0, "fat": 5}]');
insert into public.prep_answers (slot_id, user_id, status)
values ('dddddddd-0000-4000-8000-000000000002', '44444444-4444-4444-4444-444444444444', 'followed');
do $$ begin
  assert (select count(*) from public.prep_answers) = 1, 'FALLO 18a: D no puede marcar su meal prep como seguido';
  begin
    insert into public.prep_slots (user_id, created_by, day, meal, name, foods)
    values ('44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444', current_date, 'lunch', 'Otra',
            '[{"name": "X", "grams": 1, "kcal": 1, "protein": 0, "carbs": 0, "fat": 0}]');
    raise exception 'FALLO 18b: dos meal prep en la misma toma';
  exception when unique_violation then null;
  end;
  begin
    insert into public.prep_slots (user_id, created_by, day, meal, batch_id, name, foods)
    values ('44444444-4444-4444-4444-444444444444', '44444444-4444-4444-4444-444444444444', current_date, 'dinner',
            'dddddddd-0000-4000-8000-000000000099', 'Ajeno', '[{"name": "X", "grams": 1, "kcal": 1, "protein": 0, "carbs": 0, "fat": 0}]');
    raise exception 'FALLO 18c: se acepta un lote que no es del cliente';
  exception when insufficient_privilege or foreign_key_violation then null;
  end;
end $$;
reset role;

-- Sin permiso de nutrición, P no ve el meal prep ni puede proponerlo.
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.prep_batches) = 0, 'FALLO 18d: P ve lotes sin permiso de nutrición';
  assert (select count(*) from public.prep_slots) = 0, 'FALLO 18e: P ve el meal prep sin permiso de nutrición';
  begin
    insert into public.prep_batches (user_id, created_by, name, servings)
    values ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'Propuesto', 3);
    raise exception 'FALLO 18f: P crea lotes sin permiso de asignar nutrición';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Solo con «ver nutrición»: ve el plan y las respuestas, pero no propone.
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select public.set_link_permissions(current_setting('test.link_d')::uuid, '{"share_training": true, "share_nutrition": true}');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
do $$ begin
  assert (select count(*) from public.prep_slots) = 1, 'FALLO 18g: P no ve el meal prep compartido';
  assert (select count(*) from public.prep_answers) = 1, 'FALLO 18h: P no ve si D siguió el meal prep (comparte nutrición)';
  begin
    insert into public.prep_slots (user_id, created_by, day, meal, name, foods)
    values ('44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', current_date + 1, 'lunch', 'Propuesta',
            '[{"name": "X", "grams": 1, "kcal": 1, "protein": 0, "carbs": 0, "fat": 0}]');
    raise exception 'FALLO 18i: P propone meal prep solo con permiso de ver';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- Solo con «asignar nutrición»: propone lotes y tomas, NO ve las respuestas, no responde por el
-- cliente y no toca lo ya respondido.
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select public.set_link_permissions(current_setting('test.link_d')::uuid,
  '{"share_training": true, "share_nutrition": false, "can_assign_nutrition": true}');
reset role;
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
insert into public.prep_batches (id, user_id, created_by, name, servings)
values ('dddddddd-0000-4000-8000-000000000003', '44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222', 'Lentejas', 5);
insert into public.prep_slots (id, user_id, created_by, day, meal, batch_id, name, foods)
values ('dddddddd-0000-4000-8000-000000000004', '44444444-4444-4444-4444-444444444444', '22222222-2222-2222-2222-222222222222',
        current_date + 1, 'lunch', 'dddddddd-0000-4000-8000-000000000003', 'Lentejas',
        '[{"name": "Lentejas", "grams": 300, "kcal": 350, "protein": 25, "carbs": 50, "fat": 3}]');
update public.prep_batches set name = 'Pollo (cambiado por P)' where id = 'dddddddd-0000-4000-8000-000000000001';
update public.prep_slots set servings = 2 where id = 'dddddddd-0000-4000-8000-000000000002';
delete from public.prep_slots where id = 'dddddddd-0000-4000-8000-000000000002';
do $$ begin
  assert (select count(*) from public.prep_slots) = 2, 'FALLO 18j: P no ve el plan con permiso de asignar';
  assert (select count(*) from public.prep_answers) = 0, 'FALLO 18k: P ve las respuestas sin permiso de ver nutrición';
  assert (select name from public.prep_batches where id = 'dddddddd-0000-4000-8000-000000000001') = 'Pollo con arroz',
    'FALLO 18l: P cambia un lote que no creó';
  assert (select servings from public.prep_slots where id = 'dddddddd-0000-4000-8000-000000000002') = 1,
    'FALLO 18m: P cambia una toma ya respondida';
  assert (select count(*) from public.prep_slots where id = 'dddddddd-0000-4000-8000-000000000002') = 1,
    'FALLO 18n: P borra una toma ya respondida';
  begin
    insert into public.prep_answers (slot_id, user_id, status)
    values ('dddddddd-0000-4000-8000-000000000004', '44444444-4444-4444-4444-444444444444', 'followed');
    raise exception 'FALLO 18o: P marca el meal prep como seguido en nombre del cliente';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- El cliente ve lo propuesto (created_by = P) y lo responde; al cambiarlo pasa a ser suyo y la
-- respuesta se borra.
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
insert into public.prep_answers (slot_id, user_id, status)
values ('dddddddd-0000-4000-8000-000000000004', '44444444-4444-4444-4444-444444444444', 'skipped');
do $$ begin
  assert (select created_by from public.prep_slots where id = 'dddddddd-0000-4000-8000-000000000004') = '22222222-2222-2222-2222-222222222222',
    'FALLO 18p: responder no debe cambiar quién lo propuso';
  begin
    insert into public.prep_answers (slot_id, user_id, status)
    values ('dddddddd-0000-4000-8000-000000000002', '22222222-2222-2222-2222-222222222222', 'followed');
    raise exception 'FALLO 18q: D responde a nombre de otra persona';
  exception when insufficient_privilege or unique_violation then null;
  end;
end $$;
update public.prep_slots set servings = 2 where id = 'dddddddd-0000-4000-8000-000000000004';
do $$ begin
  assert (select created_by from public.prep_slots where id = 'dddddddd-0000-4000-8000-000000000004') = '44444444-4444-4444-4444-444444444444',
    'FALLO 18r: cambiar lo planificado debe pasarlo al cliente';
  assert (select count(*) from public.prep_answers where slot_id = 'dddddddd-0000-4000-8000-000000000004') = 0,
    'FALLO 18s: cambiar lo planificado debe borrar la respuesta';
end $$;
reset role;

-- Otro profesional y anónimo: nada.
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
do $$ begin
  assert (select count(*) from public.prep_batches) = 0, 'FALLO 18t: Q ve lotes ajenos';
  assert (select count(*) from public.prep_slots) = 0, 'FALLO 18u: Q ve meal prep ajeno';
  assert (select count(*) from public.prep_answers) = 0, 'FALLO 18v: Q ve respuestas ajenas';
end $$;
reset role;
set local role anon;
do $$ begin
  begin
    perform count(*) from public.prep_answers;
    raise exception 'FALLO 18w: anónimo lee el meal prep';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

select 'OK: todas las pruebas de permisos han pasado' as resultado;
rollback;
