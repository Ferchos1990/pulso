-- Tanda 5 · Importar recorridos y quitar comidas libres (docs/03 y docs/05).
--
-- 1. activities.source: de dónde viene la actividad: 'gps' (grabada en Pulso), 'manual' (a mano),
--    'file' (importada de un archivo GPX/TCX) o 'v1' (importada de Pulso v1).
--    Las actividades existentes se clasifican sin borrar nada: con legacy_id → 'v1'; con recorrido → 'gps';
--    el resto → 'manual'.
-- 2. activities.elevation_gain_m: desnivel positivo (m) leído del archivo importado (null si no hay altitud).
--    Las políticas de activities no cambian (solo el propio usuario escribe; el profesional con
--    permiso 'activity' lee, también estas columnas).
-- 3. Comidas libres: la regla de libres por semana desaparece. user_settings.free_meals_per_week y
--    las marcas 'free' guardadas se conservan (no se borra ningún dato), pero la app ya no las usa:
--    una marca 'free' cuenta como «sin marca» y se aplica el cálculo automático.

-- 1 y 2. Origen y desnivel
alter table public.activities
  add column source text not null default 'manual'
    check (source in ('gps', 'manual', 'file', 'v1')),
  add column elevation_gain_m int
    check (elevation_gain_m is null or elevation_gain_m between 0 and 20000);

update public.activities set source = 'gps' where track is not null and legacy_id is null;
update public.activities set source = 'v1' where legacy_id is not null;

-- Las importaciones de Pulso v1 (import_v1_rows) no indican origen: se marcan con un trigger
-- para no tener que tocar esa función.
create or replace function public.activities_source_v1()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.legacy_id is not null then
    new.source := 'v1';
  end if;
  return new;
end;
$$;

create trigger activities_source_v1
  before insert on public.activities
  for each row execute function public.activities_source_v1();

-- Duplicados al importar: búsqueda por usuario y hora de inicio (ya existe el índice
-- (user_id, started_at desc) de 0001, que sirve para esta consulta).

comment on column public.activities.source is
  'Origen: gps (grabada en Pulso), manual, file (GPX/TCX importado) o v1 (importada de Pulso v1).';
comment on column public.activities.elevation_gain_m is
  'Desnivel positivo en metros (solo actividades importadas de archivo con altitud).';

-- 3. Comidas libres (obsoleto desde la tanda 5)
comment on column public.user_settings.free_meals_per_week is
  'Obsoleto (tanda 5): las comidas libres ya no existen. Se conserva para no borrar datos.';
