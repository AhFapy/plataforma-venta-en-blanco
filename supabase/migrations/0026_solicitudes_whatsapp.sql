-- La solicitud de vender al 20 % también llega al WhatsApp privado de la CSM.
-- Sale por el workflow de GHL que ya manda los seguimientos del panel (un privado por persona, contacto por teléfono).
-- La URL vive en Vault con el nombre 'ghl_whatsapp_privado'. Si falta, o falla el envío, la solicitud entra igual.
create extension if not exists pg_net;

create or replace function public.whatsapp_csm(p_message text, p_link text) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare hook text; c record; n int := 0;
begin
  select decrypted_secret into hook from vault.decrypted_secrets where name = 'ghl_whatsapp_privado';
  if coalesce(hook, '') = '' then return 0; end if;
  for c in select p.id, p.full_name, pp.phone from profiles p join profile_private pp on pp.id = p.id
    where p.role = 'csm' and p.active and coalesce(trim(pp.phone), '') <> '' loop
    perform net.http_post(url := hook, body := jsonb_build_object(
      'tipo', 'solicitud-vendedor', 'proyecto_slug', 'venta-en-blanco', 'fecha', (now() at time zone 'Europe/Madrid')::date,
      'profile_id', c.id, 'ghl_contact_id', null, 'telefono', trim(c.phone), 'nombre', c.full_name,
      'total', 1, 'vencidos', 0, 'de_hoy', 1, 'mensaje', p_message, 'enlace', p_link));
    n := n + 1;
  end loop;
  return n;
exception when others then
  raise warning 'whatsapp_csm: %', sqlerrm;
  return 0;
end $$;
revoke all on function public.whatsapp_csm(text, text) from public, anon, authenticated;

create or replace function public.request_seller() returns text
language plpgsql security definer set search_path to 'public' as $$
declare who text; n int; url text := 'https://alumnos.trudsales.com/seguimiento/referidos';
begin
  if not is_member() then return 'no autorizado'; end if;
  insert into referral_sellers (user_id) values (auth.uid()) on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then return null; end if;
  select full_name into who from profiles where id = auth.uid();
  who := coalesce(who, 'Un alumno');
  perform referral_tell_csm(who || ' quiere vender Venta en Blanco al 20 %', 'Si le admites, podrá ver los enlaces de pago y cerrar él las ventas.');
  perform whatsapp_csm('🔔 ' || who || E' quiere vender Venta en Blanco al 20 %.\n\nEntra para admitirle o rechazarle:\n' || url, url);
  return null;
end $$;
