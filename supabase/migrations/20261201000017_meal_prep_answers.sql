-- Tanda 7 · Meal prep: la respuesta del cliente va aparte (docs/03 y docs/04).
--
-- Si el cliente siguió o no el meal prep de una toma es un dato de cumplimiento, como las marcas
-- de las comidas (meal_marks). Un profesional que solo tiene permiso de ASIGNAR nutrición ve y
-- propone el plan de la semana, pero no debe ver si se cumplió: eso exige el permiso de VER
-- nutrición. RLS no puede ocultar una columna a unos profesionales y no a otros, así que la
-- respuesta pasa de prep_slots.status a una tabla propia, prep_answers, con su propia política.
--
-- prep_slots se creó en la 0016 hace unos minutos y aún no tiene datos de usuarios: quitar sus
-- columnas status y answered_at no borra nada.

create table public.prep_answers (
  slot_id     uuid primary key references public.prep_slots(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  status      text not null check (status in ('followed', 'skipped')),
  answered_at timestamptz not null default now()
);
create index prep_answers_user on public.prep_answers (user_id);

-- ¿Ya respondió el cliente esta toma? (security definer: el profesional que solo asigna no ve
-- las respuestas, pero no puede cambiar ni borrar una toma ya respondida).
create or replace function public.prep_slot_answered(p_slot uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.prep_answers a where a.slot_id = p_slot);
$$;
revoke execute on function public.prep_slot_answered(uuid) from public, anon;
grant execute on function public.prep_slot_answered(uuid) to authenticated;

alter table public.prep_answers enable row level security;

create policy prep_answers_select on public.prep_answers for select to authenticated
  using (user_id = (select auth.uid()) or public.pro_can(user_id, 'nutrition'));
-- Solo el cliente responde, y solo tomas suyas.
create policy prep_answers_insert on public.prep_answers for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.prep_slots s where s.id = slot_id and s.user_id = (select auth.uid())));
create policy prep_answers_update on public.prep_answers for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy prep_answers_delete on public.prep_answers for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.prep_answers from anon;
revoke truncate, references, trigger on public.prep_answers from authenticated;
grant select, insert, update, delete on public.prep_answers to authenticated;

-- prep_slots: fuera la respuesta; las políticas usan prep_slot_answered.
drop policy prep_slots_update on public.prep_slots;
drop policy prep_slots_delete on public.prep_slots;
drop trigger prep_slots_guard on public.prep_slots;
alter table public.prep_slots drop column status, drop column answered_at;

create or replace function public.prep_slots_guard()
returns trigger
language plpgsql security definer
set search_path = public
as $$
begin
  if new.user_id <> old.user_id or new.day <> old.day or new.meal <> old.meal then
    raise exception 'No se puede mover una toma del meal prep a otro cliente, día o toma' using errcode = '42501';
  end if;
  -- Cambiar lo planificado: quien lo cambia pasa a figurar como autor y la respuesta se borra
  -- (ya no corresponde a lo que hay planificado).
  if (new.batch_id is distinct from old.batch_id or new.servings <> old.servings
      or new.name <> old.name or new.foods <> old.foods) then
    new.created_by := (select auth.uid());
    delete from public.prep_answers where slot_id = new.id;
  end if;
  return new;
end;
$$;

create trigger prep_slots_guard before update on public.prep_slots
  for each row execute function public.prep_slots_guard();

create policy prep_slots_update on public.prep_slots for update to authenticated
  using (user_id = (select auth.uid())
    or (public.pro_can(user_id, 'assign_nutrition') and not public.prep_slot_answered(id)))
  with check ((user_id = (select auth.uid()) or public.pro_can(user_id, 'assign_nutrition'))
    and (batch_id is null or exists (
      select 1 from public.prep_batches b where b.id = batch_id and b.user_id = prep_slots.user_id)));
create policy prep_slots_delete on public.prep_slots for delete to authenticated
  using (user_id = (select auth.uid())
    or (public.pro_can(user_id, 'assign_nutrition') and not public.prep_slot_answered(id)));

comment on table public.prep_answers is 'Meal prep: respuesta del cliente a cada toma planificada (seguido / comió otra cosa). Solo la ven el cliente y el profesional con permiso de ver nutrición.';
