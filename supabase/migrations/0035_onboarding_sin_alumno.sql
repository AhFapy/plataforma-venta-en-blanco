-- Ningún onboarding se queda colgado: si no se sabe de qué alumno es, se busca por nombre;
-- si tampoco, se avisa a Ona al momento y se insiste cada día (desde el segundo, también a Javi y Ahmed).
-- Y todos los avisos de referidos a la CSM van también por WhatsApp.

alter table public.onboardings add column orphan_notices int not null default 0, add column orphan_notified_at timestamptz;

create function public.plain_name(t text) returns text
language sql immutable set search_path to 'public' as $$
  select btrim(regexp_replace(translate(lower(coalesce(t, '')), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'), '[^a-z0-9]+', ' ', 'g'))
$$;

-- Solo nombre y apellido idénticos, un único alumno y con el onboarding pendiente. Si hay duda, ninguno.
create function public.onboarding_match(p_names text[]) returns uuid
language sql stable security definer set search_path to 'public' as $$
  select case when count(*) = 1 then min(p.id::text)::uuid end
  from profiles p left join followups f on f.user_id = p.id
  where p.role = 'alumno' and p.active and not coalesce(f.onboarding_done, false)
    and plain_name(p.full_name) like '% %'
    and plain_name(p.full_name) in (select plain_name(n) from unnest(p_names) n)
$$;

create function public.onboarding_orphan(p_id uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare o onboardings; quien text; t text; b text;
begin
  update onboardings set orphan_notices = orphan_notices + 1, orphan_notified_at = now()
    where id = p_id and user_id is null and orphan_notices < 6
      and (orphan_notified_at is null or orphan_notified_at < now() - interval '20 hours') returning * into o;
  if o.id is null then return false; end if;
  quien := coalesce(nullif(o.invitee, ''), nullif(o.title, ''), 'una llamada');
  t := case when o.orphan_notices = 1 then '⚠️ Onboarding sin alumno' else '⚠️ Sigue habiendo un onboarding sin alumno' end;
  b := 'Javi ha hecho un onboarding y no sabemos de qué alumno es: ' || quien || '. Seguramente reservó con otro correo. Elige quién es y lo demás sigue solo.';
  perform csm_avisar(t, b, '/seguimiento/onboardings');
  if o.orphan_notices > 1 then
    insert into notifications (kind, title, body, link, user_id)
      select 'aviso', t, b, '/seguimiento/onboardings', p.id from onboarding_readers r join profiles p on p.id = r.profile_id where p.role = 'admin' and p.active;
  end if;
  return true;
end $$;

-- La llama el panel cada 10 minutos. De día, y como mucho una vez al día por llamada.
create function public.onboarding_orphans_remind() returns int
language sql security definer set search_path to 'public' as $$
  select count(*) filter (where onboarding_orphan(id))::int from onboardings
  where user_id is null and orphan_notices < 6 and (orphan_notified_at is null or orphan_notified_at < now() - interval '20 hours')
    and extract(hour from now() at time zone 'Europe/Madrid') between 9 and 20
$$;
revoke all on function public.onboarding_match(text[]), public.onboarding_orphan(uuid), public.onboarding_orphans_remind(), public.plain_name(text) from public, anon, authenticated;
grant execute on function public.onboarding_match(text[]), public.onboarding_orphan(uuid), public.onboarding_orphans_remind(), public.plain_name(text) to service_role;

create or replace function public.referral_tell_csm(p_title text, p_body text) returns void
language sql security definer set search_path to 'public' as $$
  select csm_avisar(p_title, p_body, '/seguimiento/referidos')
$$;

-- El WhatsApp ya sale dentro del aviso: aquí se quita para que no llegue dos veces.
create or replace function public.request_seller() returns text
language plpgsql security definer set search_path to 'public' as $$
declare who text; n int;
begin
  if not is_member() then return 'no autorizado'; end if;
  insert into referral_sellers (user_id) values (auth.uid()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return null; end if;
  select full_name into who from profiles where id = auth.uid();
  perform referral_tell_csm('🔔 ' || coalesce(who, 'Un alumno') || ' quiere vender Venta en Blanco al 20 %', 'Si le admites, podrá ver los enlaces de pago y cerrar él las ventas. Entra para admitirle o rechazarle.');
  return null;
end $$;

-- El recordatorio diario de Vercel (/api/cron/rosa) no se está ejecutando, así que los avisos de referidos
-- nunca salían. Pasan al mismo ciclo de 10 minutos; la función ya evita repetirse. Las solicitudes de prueba
-- de los admins no se reclaman.
do $$ declare d text := pg_get_functiondef('public.referral_followups()'::regprocedure); a text := 'and reminded_at is null returning user_id'; begin
  if position(a in d) = 0 then raise exception 'referral_followups ha cambiado'; end if;
  execute replace(d, a, 'and reminded_at is null and exists (select 1 from profiles a where a.id = referral_sellers.user_id and a.role = ''alumno'') returning user_id');
end $$;

create function public.csm_recordatorios() returns int
language plpgsql security definer set search_path to 'public' as $$
begin
  if extract(hour from now() at time zone 'Europe/Madrid') not between 9 and 20 then return 0; end if;
  return onboarding_orphans_remind() + referral_followups();
end $$;
revoke all on function public.csm_recordatorios() from public, anon, authenticated;
grant execute on function public.csm_recordatorios() to service_role;
