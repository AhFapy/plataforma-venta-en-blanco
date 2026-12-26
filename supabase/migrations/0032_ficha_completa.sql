-- Ficha completa antes de la llamada con Javi, feedback obligatorio y bienvenida con enhorabuena y contrato.

-- Lo que le frena: se pregunta en la bienvenida
alter table public.profile_private add column fears text check (char_length(fears) <= 600);
grant update (fears) on public.profile_private to authenticated;

-- Si está en el grupo de WhatsApp: lo marca el equipo (WhatsApp no deja consultarlo)
alter table public.followups add column whatsapp_group boolean not null default false;

-- Lo de la venta, que manda el panel. La ven los mismos que ven los onboardings.
create table public.sale_info (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.sale_info enable row level security;
revoke all on public.sale_info from anon, authenticated;
grant select on public.sale_info to authenticated;
create policy sale_info_read on public.sale_info for select to authenticated using (can_read_onboardings());

-- ¿Le toca contestar al alumno que entra? Él no puede leer sus onboardings, por eso va por función.
create function public.onboarding_feedback_due() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from onboardings o join profiles p on p.id = o.user_id
      where o.user_id = auth.uid() and o.notified_at is not null and p.role = 'alumno' and p.active)
    and not exists (select 1 from onboarding_feedback where user_id = auth.uid());
$$;
revoke all on function public.onboarding_feedback_due() from public, anon;
grant execute on function public.onboarding_feedback_due() to authenticated;

create function public.welcome_message(p_name text, p_contract text) returns text
language sql immutable set search_path to 'public' as $$
  select '¡Enhorabuena' || coalesce(', ' || nullif(split_part(btrim(coalesce(p_name, '')), ' ', 1), ''), '') || E'! 🎉\n\n'
    || E'Has dado el paso que mucha gente deja para después. Ya formas parte de Venta en Blanco y vamos a estar contigo desde hoy.\n\n'
    || 'Haz estos ' || case when p_contract is null then 'tres' else 'cuatro' end || E' pasos hoy:\n\n'
    || coalesce(E'1. Firma tu contrato. También lo tienes en tu correo:\n' || p_contract || E'\n\n', '')
    || (n + 1) || E'. Entra en la plataforma con el email de tu compra. Tu cuenta ya está creada, te mandamos un código y listo:\nhttps://alumnos.trudsales.com/login\n\n'
    || (n + 2) || E'. Únete al grupo de alumnos y preséntate con un vídeo:\nhttps://chat.whatsapp.com/KV4CVwhAWTR0UnYnefv1Ao\n\n'
    || (n + 3) || E'. Programa tu llamada de arranque con Javi (paso 3 de esta página):\nhttps://app.trudsales.com/step3-1771\n\n'
    || 'Si algo no te funciona, responde a este mensaje.'
  from (select case when p_contract is null then 0 else 1 end n) x
$$;
create or replace function public.welcome_message(p_name text) returns text
language sql immutable set search_path to 'public' as $$ select welcome_message(p_name, null) $$;

create function public.whatsapp_welcome(p_user uuid, p_contract text) returns text
language plpgsql security definer set search_path to 'public' as $$
declare hook text; tel text; nom text;
begin
  if coalesce((select value from app_settings where key = 'alta_whatsapp'), 'no') <> 'si' then return 'apagado'; end if;
  select decrypted_secret into hook from vault.decrypted_secrets where name = 'ghl_whatsapp_privado';
  if coalesce(hook, '') = '' then return 'sin_webhook'; end if;
  select phone_e164(pp.phone), p.full_name into tel, nom from profiles p join profile_private pp on pp.id = p.id where p.id = p_user and p.role = 'alumno';
  if tel is null then return 'sin_telefono'; end if;
  insert into welcome_sends (user_id) values (p_user) on conflict do nothing;
  if not found then return 'ya_enviado'; end if;
  perform net.http_post(url := hook, body := jsonb_build_object(
    'tipo', 'bienvenida-alumno', 'proyecto_slug', 'venta-en-blanco', 'fecha', (now() at time zone 'Europe/Madrid')::date,
    'profile_id', p_user, 'ghl_contact_id', null, 'telefono', tel, 'nombre', nom,
    'total', 1, 'vencidos', 0, 'de_hoy', 1, 'mensaje', welcome_message(nom, p_contract), 'enlace', coalesce(p_contract, 'https://alumnos.trudsales.com/login')));
  return 'enviado';
end $$;
create or replace function public.whatsapp_welcome(p_user uuid) returns text
language sql security definer set search_path to 'public' as $$ select whatsapp_welcome(p_user, null) $$;
revoke all on function public.whatsapp_welcome(uuid, text), public.welcome_message(text, text) from public, anon, authenticated;
grant execute on function public.whatsapp_welcome(uuid, text) to service_role;
