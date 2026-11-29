-- Tanda 2 · Tipo de objetivo nutricional (déficit, mantenimiento o superávit).
-- Cambia los márgenes de cumplimiento de cada toma y del día (docs/05, «Tipo de objetivo»).
-- Las políticas RLS de nutrition_goals no cambian: lo edita el cliente o el profesional con
-- permiso `assign_nutrition` (goals_update), y lo ve quien ya veía los objetivos (goals_select).

alter table public.nutrition_goals
  add column goal_type text not null default 'maintenance'
  check (goal_type in ('deficit', 'maintenance', 'surplus'));

comment on column public.nutrition_goals.goal_type is
  'Tipo de objetivo: deficit, maintenance (por defecto) o surplus. Ajusta los márgenes de cumplimiento.';
