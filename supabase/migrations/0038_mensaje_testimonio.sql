-- El aviso a Javi dice solo lo que necesita para llamar: quién es y su teléfono (y la nota de Ona, si la hay).
create or replace function public.request_testimonial(p_user uuid, p_note text default null) returns text
language plpgsql security definer set search_path to 'public' as $$
declare f followups; javi uuid; quien text; tel text; t text := '🎬 Esta persona está lista para grabar un testimonio'; b text;
begin
  if not is_csm() then return 'No autorizado'; end if;
  select * into f from followups where user_id = p_user for update;
  if f.user_id is null then return 'Este alumno no está en seguimiento'; end if;
  if f.testimonial = 'hecho' then return 'Este alumno ya tiene el testimonio hecho'; end if;
  if f.testimonial_requested_at > now() - interval '20 hours' then return 'Javi ya está avisado'; end if;
  select value::uuid into javi from app_settings where key = 'testimonios_profile_id' and value <> '';
  if javi is null then return 'Falta decir a quién se avisa'; end if;
  select coalesce(nullif(btrim(p.full_name), ''), 'Sin nombre'), coalesce(nullif(btrim(pp.phone), ''), 'no está en su ficha')
    into quien, tel from profiles p left join profile_private pp on pp.id = p.id where p.id = p_user;

  update followups set testimonial_requested_at = now(), testimonial_requested_by = auth.uid() where user_id = p_user;
  b := concat_ws(E'\n', 'Nombre: ' || quien, 'Teléfono: ' || tel, 'Nota: ' || nullif(btrim(left(p_note, 500)), ''));
  insert into notifications (kind, title, body, link, user_id) values ('aviso', t, b, '/seguimiento/' || p_user, javi);
  perform whatsapp_perfil(javi, t || E'\n\n' || b, 'https://alumnos.trudsales.com/seguimiento/' || p_user);
  return null;
end $$;
