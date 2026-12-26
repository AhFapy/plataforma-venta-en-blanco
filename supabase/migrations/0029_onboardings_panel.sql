-- El panel analiza cada onboarding con IA y guarda ahí las notas de Javi; aquí llegan a la ficha y a Ona.
alter table public.onboardings add column notes text;

-- Un aviso a la CSM: campana, mensaje de Rosa y WhatsApp, siempre los tres.
create function public.csm_avisar(p_title text, p_body text, p_path text, p_url text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare rosa uuid; c record; conv uuid; u text := coalesce(p_url, 'https://alumnos.trudsales.com' || p_path);
begin
  select value::uuid into rosa from app_settings where key = 'rosa_profile_id' and value <> '';
  for c in select id from profiles where role = 'csm' and active loop
    insert into notifications (kind, title, body, link, user_id) values ('aviso', p_title, p_body, p_path, c.id);
    if rosa is not null and rosa <> c.id then
      insert into conversations (user_a, user_b) values (least(rosa, c.id), greatest(rosa, c.id))
        on conflict (user_a, user_b) do update set last_message_at = now() returning id into conv;
      insert into messages (conversation_id, sender_id, body) values (conv, rosa, left(p_title || E'\n' || p_body || E'\n\n' || u, 4000));
    end if;
  end loop;
  perform whatsapp_csm(p_title || E'\n\n' || p_body || E'\n\n' || u, u);
end $$;

create function public.onboarding_note(p_id uuid, p_text text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare o onboardings; who text;
begin
  update onboardings set notes = nullif(btrim(p_text), '') where id = p_id and notes is distinct from nullif(btrim(p_text), '') returning * into o;
  if o.id is null or o.notes is null or o.user_id is null then return false; end if;
  select coalesce(nullif(full_name, ''), 'un alumno') into who from profiles where id = o.user_id;
  perform csm_avisar('📝 Javi ha dejado notas del onboarding de ' || who, left(o.notes, 600), '/seguimiento/' || o.user_id);
  return true;
end $$;
revoke all on function public.csm_avisar(text, text, text, text), public.onboarding_note(uuid, text) from public, anon, authenticated;
grant execute on function public.csm_avisar(text, text, text, text), public.onboarding_note(uuid, text) to service_role;

-- Clave pública del panel (no es secreta)
insert into public.app_settings (key, value) values ('puente_publica', 'Gp1vJgqTJnANthoG06EJWp7h4xR5z9cSvrpnn3T/gSc=') on conflict (key) do update set value = excluded.value;
