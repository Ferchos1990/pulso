-- Pulso · 0006 · Modo profesional y vinculación (H8)
-- 1) Constancia fiable del alta profesional: la fecha de aceptación del contrato de
--    encargo y de la declaración de cualificación la pone la base de datos, no la app.
-- 2) create_invitation exige MFA verificada (aal2), igual que el resto del modo profesional.
-- 3) accept_invitation ya no "resetea" en silencio los permisos de un vínculo activo.
-- 4) my_professionals(): el cliente ve el nombre de sus profesionales también cuando el
--    vínculo ha terminado (para entender su registro de accesos y su historial).

-- ─────────────────────────────────────────────
-- 1. Alta profesional
-- ─────────────────────────────────────────────
alter table public.professional_profiles
  add column qualification_declared_at timestamptz;

comment on column public.professional_profiles.qualification_declared_at is
  'Momento en que el profesional declaró tener la cualificación necesaria y ser responsable de sus pautas (docs/06).';

create or replace function public.stamp_professional_profile()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.dpa_accepted_at := now();
    new.qualification_declared_at := now();
    new.created_at := now();
  else
    new.user_id := old.user_id;
    new.created_at := old.created_at;
    -- Solo una nueva versión del contrato renueva la fecha de aceptación.
    if new.dpa_version is distinct from old.dpa_version then
      new.dpa_accepted_at := now();
    else
      new.dpa_accepted_at := old.dpa_accepted_at;
    end if;
    new.qualification_declared_at := old.qualification_declared_at;
  end if;
  return new;
end $$;

create trigger professional_profiles_stamp
  before insert or update on public.professional_profiles
  for each row execute function public.stamp_professional_profile();

-- ─────────────────────────────────────────────
-- 2. Invitaciones: solo con MFA verificada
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
  if coalesce((select auth.jwt() ->> 'aal'), 'aal1') <> 'aal2' then
    raise exception 'mfa_required';
  end if;
  loop
    v_code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    exit when not exists (select 1 from public.invitations where code = v_code);
  end loop;
  insert into public.invitations (pro_id, code, note) values (auth.uid(), v_code, nullif(trim(p_note), ''));
  return v_code;
end $$;

-- ─────────────────────────────────────────────
-- 3. Aceptar invitación sin tocar un vínculo ya activo
-- ─────────────────────────────────────────────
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

  -- Si ya hay un vínculo activo no se cambia nada (ni se gasta el código): así nunca
  -- se retiran permisos sin dejar rastro en consent_events.
  if exists (select 1 from public.client_links
             where client_id = auth.uid() and pro_id = v_inv.pro_id and status = 'active') then
    raise exception 'already_linked';
  end if;

  -- El vínculo nace (o se reactiva) activo pero SIN permisos: el cliente los activa después.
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

-- ─────────────────────────────────────────────
-- 4. Mis profesionales (vista del cliente, también vínculos terminados)
-- ─────────────────────────────────────────────
create or replace function public.my_professionals()
returns table (
  link_id               uuid,
  pro_id                uuid,
  display_name          text,
  business_name         text,
  kind                  text,
  license_number        text,
  qualifications        text,
  status                text,
  share_training        boolean,
  share_nutrition       boolean,
  share_body            boolean,
  share_activity        boolean,
  can_assign_training   boolean,
  can_assign_nutrition  boolean,
  created_at            timestamptz,
  revoked_at            timestamptz
)
language sql stable security definer set search_path = public
as $$
  select l.id, l.pro_id, p.display_name, pp.business_name, pp.kind, pp.license_number, pp.qualifications,
         l.status, l.share_training, l.share_nutrition, l.share_body, l.share_activity,
         l.can_assign_training, l.can_assign_nutrition, l.created_at, l.revoked_at
  from public.client_links l
  join public.profiles p on p.id = l.pro_id
  left join public.professional_profiles pp on pp.user_id = l.pro_id
  where l.client_id = (select auth.uid())
  order by (l.status = 'active') desc, l.created_at desc;
$$;

revoke execute on function public.create_invitation(text) from public, anon;
revoke execute on function public.accept_invitation(text) from public, anon;
revoke execute on function public.my_professionals()      from public, anon;
grant execute on function public.create_invitation(text) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.my_professionals()      to authenticated;
