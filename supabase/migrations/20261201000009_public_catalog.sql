-- Catálogo base legible sin sesión (velocidad).
--
-- Los alimentos y ejercicios BASE (owner_id is null) son datos de referencia genéricos, iguales
-- para todos y sin ningún dato personal. Permitimos leerlos con la clave pública (rol anon) para
-- que el servidor los cachee una vez para todos los usuarios en vez de consultarlos en cada
-- pantalla. Los alimentos y ejercicios propios de cada usuario siguen protegidos como antes:
-- la política de anon solo deja ver filas con owner_id nulo y solo estas columnas.

grant select (id, name, kcal, protein, carbs, fat, portion_g, owner_id) on public.foods to anon;
grant select (id, name, muscle_group, owner_id) on public.exercises to anon;

create policy foods_base_select_anon on public.foods for select to anon
  using (owner_id is null);

create policy exercises_base_select_anon on public.exercises for select to anon
  using (owner_id is null);
