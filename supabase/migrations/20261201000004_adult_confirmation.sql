-- Pulso · 0004 · Constancia de mayoría de edad
-- Guarda cuándo confirmó el usuario que es mayor de 18 años (casilla del registro).
-- El formulario de registro envía `adult_confirmed: true` en los metadatos de alta;
-- el trigger lo convierte en una fecha que el usuario no puede modificar después.

alter table public.profiles
  add column adult_confirmed_at timestamptz;

comment on column public.profiles.adult_confirmed_at is
  'Momento en que el usuario confirmó ser mayor de 18 años al registrarse (docs/06).';

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, adult_confirmed_at)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'display_name',''), split_part(new.email, '@', 1)),
    case when (new.raw_user_meta_data->>'adult_confirmed') = 'true' then now() end
  );
  insert into public.user_settings (user_id) values (new.id);
  insert into public.nutrition_goals (user_id) values (new.id);
  return new;
end $$;

-- El usuario solo puede editar sus datos de perfil, nunca la constancia de edad.
revoke update on public.profiles from authenticated;
grant update (display_name, locale, birth_year) on public.profiles to authenticated;
