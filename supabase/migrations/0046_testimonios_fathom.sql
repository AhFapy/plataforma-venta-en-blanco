-- Subir testimonios desde un enlace de Fathom (31 dic 2026). Solo Javi, Ona y Ahmed.
--   analizando → el panel saca nombre, título, corte y miniatura → revisar → se pega el de YouTube → publicado
alter table public.video_testimonials add column if not exists landings boolean not null default false;

create table public.testimonial_uploads (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id),
  fathom_url text not null unique,
  status text not null default 'analizando' check (status in ('analizando', 'revisar', 'publicado', 'error')),
  name text, title text, start_s numeric, end_s numeric, thumb_url text,
  video_id uuid references public.video_testimonials(id) on delete set null,
  error text, tries int not null default 0, claimed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.testimonial_uploads enable row level security;

-- La lista de quién puede vive en app_settings, separada por comas
insert into public.app_settings (key, value)
select 'testimonios_equipo', string_agg(p.id::text, ',') from public.profiles p join public.profile_private pp on pp.id = p.id
where p.active and ((p.role = 'admin' and p.full_name in ('Ahmed Mirza', 'Javier Marco')) or (p.role = 'csm' and p.full_name = 'Ona Sotoca Causadias'))
on conflict (key) do update set value = excluded.value;

create function public.can_upload_testimonials() returns boolean
language sql stable security definer set search_path = public as $$
  select is_csm() and exists (select 1 from app_settings where key = 'testimonios_equipo' and auth.uid()::text = any (string_to_array(value::text, ',')));
$$;
revoke all on function public.can_upload_testimonials() from public, anon;
grant execute on function public.can_upload_testimonials() to authenticated;
create policy "subidas: solo quien puede" on public.testimonial_uploads for select to authenticated using (can_upload_testimonials());

-- La coge el panel una sola vez; si se queda colgada, se puede volver a coger a los 6 minutos
create function public.testimonial_claim(p_id uuid) returns jsonb
language sql security definer set search_path = public as $$
  update testimonial_uploads set claimed_at = now(), tries = tries + 1
  where id = p_id and status = 'analizando' and tries < 5 and (claimed_at is null or claimed_at < now() - interval '6 minutes')
  returning jsonb_build_object('id', id, 'fathom_url', fathom_url);
$$;
revoke all on function public.testimonial_claim(uuid) from public, anon, authenticated;
grant execute on function public.testimonial_claim(uuid) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('testimonios', 'testimonios', true, 5242880, array['image/jpeg', 'image/png']) on conflict (id) do nothing;
