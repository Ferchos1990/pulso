-- Metas como apartado propio (docs/03 y docs/05 · Metas): «Meta libre».
--
-- 1. goals.kind admite 'free': una meta escrita por el usuario («Correr una maratón»), con fecha
--    límite opcional, que se marca a mano como cumplida (achieved_at). Progreso opcional por pasos:
--    target = número de pasos (1 = sin pasos) y steps_done = pasos hechos.
-- 2. Las metas libres son texto libre (pueden decir cualquier cosa, también de salud) y no encajan
--    en un bloque concreto: el profesional NO las ve, aunque tenga permisos. Solo las ve su dueño.
--
-- No se modifica ni se borra ningún dato existente: las metas actuales cumplen las nuevas reglas.

alter table public.goals
  add column title      text check (char_length(title) between 1 and 120),
  add column deadline   date,
  add column steps_done int not null default 0 check (steps_done >= 0);

alter table public.goals drop constraint goals_kind_check;
alter table public.goals add constraint goals_kind_check
  check (kind in ('frequency', 'distance', 'strength', 'body', 'nutrition', 'free'));

alter table public.goals drop constraint goals_shape;
alter table public.goals add constraint goals_shape check (
     (kind = 'frequency' and scope is not null and (scope <> 'sport' or sport is not null) and target <= 1000)
  or (kind = 'distance'  and sport is not null)
  or (kind = 'strength'  and exercise_name is not null and method is not null and period = 'year' and target <= 1000)
  or (kind = 'body'      and measure is not null and period = 'year' and target <= 1000)
  or (kind = 'nutrition' and period in ('week', 'month') and target <= 100)
  or (kind = 'free'      and title is not null and period = 'year' and target = round(target) and target <= 100
                         and steps_done <= target
                         and (deadline is null or extract(year from deadline)::int = year))
);
alter table public.goals add constraint goals_free_fields check (
  kind = 'free' or (title is null and deadline is null and steps_done = 0)
);

-- El profesional no ve las metas libres.
drop policy goals_v_select on public.goals;
create policy goals_v_select on public.goals for select to authenticated
  using (user_id = (select auth.uid()) or (kind <> 'free' and public.pro_can(user_id, block)));

comment on column public.goals.title is 'Meta libre: texto escrito por el usuario. Solo lo ve el usuario.';
comment on column public.goals.deadline is 'Meta libre: fecha límite opcional (dentro del año de la meta).';
comment on column public.goals.steps_done is 'Meta libre: pasos hechos (target = número de pasos; 1 = sin pasos).';
