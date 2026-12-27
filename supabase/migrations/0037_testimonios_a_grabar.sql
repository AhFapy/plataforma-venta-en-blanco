-- Botón «Avisar a Javi»: Ona dice qué alumno tiene que grabar testimonio y a Javi le llega a la campana y al WhatsApp.
alter table public.followups
  add column testimonial_requested_at timestamptz,
  add column testimonial_requested_by uuid references public.profiles(id) on delete set null;

insert into public.app_settings (key, value)
  select 'testimonios_profile_id', id::text from public.profiles where full_name = 'Javier Marco' and role = 'admin'
  on conflict (key) do nothing;

-- WhatsApp privado a una persona, por el mismo workflow de GHL que los avisos a la CSM.
create function public.whatsapp_perfil(p_profile uuid, p_message text, p_link text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare hook text; c record;
begin
  select decrypted_secret into hook from vault.decrypted_secrets where name = 'ghl_whatsapp_privado';
  select p.id, p.full_name, trim(pp.phone) phone into c from profiles p join profile_private pp on pp.id = p.id where p.id = p_profile and p.active;
  if coalesce(hook, '') = '' or coalesce(c.phone, '') = '' then return false; end if;
  perform net.http_post(url := hook, body := jsonb_build_object(
    'tipo', 'solicitud-vendedor', 'proyecto_slug', 'venta-en-blanco', 'fecha', (now() at time zone 'Europe/Madrid')::date,
    'profile_id', c.id, 'ghl_contact_id', null, 'telefono', c.phone, 'nombre', c.full_name,
    'total', 1, 'vencidos', 0, 'de_hoy', 1, 'mensaje', p_message, 'enlace', p_link));
  return true;
exception when others then
  raise warning 'whatsapp_perfil: %', sqlerrm;
  return false;
end $$;
revoke all on function public.whatsapp_perfil(uuid, text, text) from public, anon, authenticated;

-- Devuelve null si ha ido bien, o el motivo. Como mucho un aviso al día por alumno.
create function public.request_testimonial(p_user uuid, p_note text default null) returns text
language plpgsql security definer set search_path to 'public' as $$
declare f followups; javi uuid; quien text; tel text; t text; b text; u text := 'https://alumnos.trudsales.com/seguimiento/' || p_user;
begin
  if not is_csm() then return 'No autorizado'; end if;
  select * into f from followups where user_id = p_user for update;
  if f.user_id is null then return 'Este alumno no está en seguimiento'; end if;
  if f.testimonial = 'hecho' then return 'Este alumno ya tiene el testimonio hecho'; end if;
  if f.testimonial_requested_at > now() - interval '20 hours' then return 'Javi ya está avisado'; end if;
  select value::uuid into javi from app_settings where key = 'testimonios_profile_id' and value <> '';
  if javi is null then return 'Falta decir a quién se avisa'; end if;
  select coalesce(nullif(p.full_name, ''), 'Un alumno'), nullif(regexp_replace(coalesce(pp.phone, ''), '\D', '', 'g'), '')
    into quien, tel from profiles p left join profile_private pp on pp.id = p.id where p.id = p_user;

  update followups set testimonial_requested_at = now(), testimonial_requested_by = auth.uid() where user_id = p_user;
  t := '🎬 ' || quien || ' tiene que grabar testimonio';
  b := concat_ws(E'\n',
    case when f.objective_met then 'Ha cumplido su objetivo.' end,
    case when f.revenue > 0 then 'Factura ' || replace(to_char(round(f.revenue), 'FM999,999,990'), ',', '.') || ' €.' end,
    nullif(btrim(left(p_note, 500)), ''));
  insert into notifications (kind, title, body, link, user_id) values ('aviso', t, nullif(b, ''), '/seguimiento/' || p_user, javi);
  perform whatsapp_perfil(javi, concat_ws(E'\n\n', t, nullif(b, ''), 'Su WhatsApp: https://wa.me/' || tel, 'Su ficha: ' || u), u);
  return null;
end $$;
revoke all on function public.request_testimonial(uuid, text) from public, anon;
grant execute on function public.request_testimonial(uuid, text) to authenticated;
