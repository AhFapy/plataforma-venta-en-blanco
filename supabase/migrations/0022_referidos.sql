-- Referidos: 10 % si el alumno pasa el contacto a la agenda, 20 % si lo cierra él.
-- El alumno solo lee lo suyo. Escribe únicamente por funciones: no puede tocar estado, porcentaje ni importes.

create table public.referral_codes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  code text not null unique,
  clicks integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.referrals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  phone text not null check (char_length(phone) <= 30),
  phone_key text generated always as (right(regexp_replace(phone, '\D', '', 'g'), 9)) stored,
  mode text not null check (mode in ('agenda','cierre')),
  status text not null default 'registrado' check (status in ('registrado','agendado','cerrado','perdido')),
  ready_at timestamptz,
  collected_cents integer not null default 0 check (collected_cents >= 0),
  paid_cents integer not null default 0 check (paid_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index referrals_phone_key on public.referrals (phone_key);
create index referrals_user on public.referrals (user_id, created_at desc);

alter table public.referral_codes enable row level security;
alter table public.referrals enable row level security;
revoke all on public.referral_codes, public.referrals from anon;
revoke insert, update, delete, truncate on public.referral_codes from authenticated;

create policy refcodes_read on public.referral_codes for select to authenticated using ((user_id = auth.uid() and is_member()) or is_admin());
create policy referrals_own_read on public.referrals for select to authenticated using (user_id = auth.uid() and is_member());
create policy referrals_admin on public.referrals for all to authenticated using (is_admin()) with check (is_admin());

-- Código propio: nombre y apellido sin tildes (hannygiron). Se crea la primera vez que se pide.
create function public.my_referral_code() returns table (code text, clicks integer)
language plpgsql security definer set search_path to 'public' as $$
#variable_conflict use_column
declare base text; cand text; n int := 1;
begin
  if not is_member() then raise exception 'no autorizado'; end if;
  if not exists (select 1 from referral_codes where user_id = auth.uid()) then
    select left(regexp_replace(translate(lower(coalesce(full_name,'')), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'), '[^a-z0-9]', '', 'g'), 24)
      into base from profiles where id = auth.uid();
    if char_length(coalesce(base,'')) < 3 then base := 'alumno' || left(replace(auth.uid()::text,'-',''), 6); end if;
    cand := base;
    loop
      insert into referral_codes (user_id, code) values (auth.uid(), cand) on conflict do nothing;
      exit when exists (select 1 from referral_codes where user_id = auth.uid());
      n := n + 1; cand := base || n;
    end loop;
  end if;
  return query select r.code, r.clicks from referral_codes r where r.user_id = auth.uid();
end $$;

create function public.register_referral(p_name text, p_phone text, p_mode text) returns text
language plpgsql security definer set search_path to 'public' as $$
begin
  if not is_member() then return 'no autorizado'; end if;
  if p_mode not in ('agenda','cierre') then return 'Elige una opción'; end if;
  if char_length(trim(coalesce(p_name,''))) not between 2 and 80 then return 'Escribe su nombre'; end if;
  if char_length(regexp_replace(coalesce(p_phone,''), '\D', '', 'g')) not between 9 and 15 or char_length(trim(p_phone)) > 30 then return 'Revisa el teléfono'; end if;
  if (select count(*) from referrals where user_id = auth.uid() and created_at > now() - interval '1 day') >= 20 then return 'Has llegado al máximo de hoy. Sigue mañana.'; end if;
  insert into referrals (user_id, name, phone, mode) values (auth.uid(), trim(p_name), trim(p_phone), p_mode);
  return null;
exception when unique_violation then
  return 'Ese teléfono ya está apuntado. Si crees que es un error, escríbenos.';
end $$;

-- "Ha dicho que sí": avisa a los admins para que le pasen el enlace de pago
create function public.referral_ready(p_id uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare r referrals; who text;
begin
  if not is_member() then return 'no autorizado'; end if;
  update referrals set ready_at = now(), updated_at = now()
    where id = p_id and user_id = auth.uid() and mode = 'cierre' and ready_at is null and status in ('registrado','agendado') returning * into r;
  if r.id is null then return 'No se ha podido avisar'; end if;
  select full_name into who from profiles where id = auth.uid();
  insert into notifications (kind, title, body, link, user_id)
    select 'aviso', coalesce(who,'Un alumno') || ' ha cerrado a ' || r.name, 'Pásale el enlace de pago.', '/admin/referidos', id
    from profiles where role = 'admin' and active;
  return null;
end $$;

create function public.referral_click(p_code text) returns boolean
language sql security definer set search_path to 'public' as $$
  with u as (update referral_codes set clicks = clicks + 1 where code = p_code returning 1) select exists (select 1 from u);
$$;

revoke all on function public.my_referral_code(), public.register_referral(text,text,text), public.referral_ready(uuid), public.referral_click(text) from public, anon, authenticated;
grant execute on function public.my_referral_code(), public.register_referral(text,text,text), public.referral_ready(uuid) to authenticated;
grant execute on function public.referral_click(text) to service_role;
