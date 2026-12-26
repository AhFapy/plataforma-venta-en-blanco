-- Alta automática: la venta registrada en el panel crea la cuenta del alumno y le manda sus enlaces por WhatsApp.
-- Sale por el mismo workflow de GHL que los avisos a Ona (0026). Interruptor: app_settings.alta_whatsapp = 'si'.
insert into public.app_settings (key, value) values ('alta_whatsapp', 'no') on conflict (key) do nothing;

create table public.welcome_sends (           -- un solo WhatsApp de bienvenida por alumno
  user_id uuid primary key references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now()
);
alter table public.welcome_sends enable row level security;
revoke all on public.welcome_sends from anon, authenticated;

create function public.welcome_message(p_name text) returns text
language sql immutable set search_path to 'public' as $$
  select 'Hola' || coalesce(' ' || nullif(split_part(btrim(coalesce(p_name, '')), ' ', 1), ''), '') || E'! 👋 Ya formas parte de Venta en Blanco y tu cuenta ya está creada.\n\n'
    || E'Haz estos tres pasos hoy:\n\n'
    || E'1. Entra en la plataforma con el email de tu compra. Te mandamos un código y listo:\nhttps://alumnos.trudsales.com/login\n\n'
    || E'2. Únete al grupo de alumnos y preséntate con un vídeo:\nhttps://chat.whatsapp.com/KV4CVwhAWTR0UnYnefv1Ao\n\n'
    || E'3. Programa tu llamada de arranque con Javi (paso 3 de esta página):\nhttps://app.trudsales.com/step3-1771\n\n'
    || 'Si algo no te funciona, responde a este mensaje.'
$$;

-- '+34600111222' desde lo que haya escrito el closer. Sin prefijo y con 9 cifras se da por español. null si no vale.
create function public.phone_e164(p text) returns text
language sql immutable set search_path to 'public' as $$
  select case
    when d ~ '^\+[0-9]{8,15}$' then d
    when d ~ '^00[0-9]{8,15}$' then '+' || substr(d, 3)
    when d ~ '^[6789][0-9]{8}$' then '+34' || d
    when d ~ '^34[6789][0-9]{8}$' then '+' || d
  end from (select regexp_replace(coalesce(p, ''), '[^0-9+]', '', 'g') d) x
$$;

create function public.whatsapp_welcome(p_user uuid) returns text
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
    'total', 1, 'vencidos', 0, 'de_hoy', 1, 'mensaje', welcome_message(nom), 'enlace', 'https://alumnos.trudsales.com/login'));
  return 'enviado';
end $$;
revoke all on function public.whatsapp_welcome(uuid), public.welcome_message(text), public.phone_e164(text) from public, anon, authenticated;
grant execute on function public.whatsapp_welcome(uuid) to service_role;
