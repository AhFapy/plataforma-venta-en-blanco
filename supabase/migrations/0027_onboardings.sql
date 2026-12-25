-- Onboardings con Javi: la grabación de Fathom entra sola en la ficha, avisa a Ona y pide feedback al alumno.
create table public.onboardings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,   -- null = sin asignar
  fathom_url text not null unique,
  title text,
  invitee text,                          -- con quién era la llamada, para poder asignarla a mano
  recorded_at timestamptz not null default now(),
  duration_min int,
  transcript text not null,
  summary text,                          -- resumen (el de Fathom al entrar; el nuestro cuando se analiza)
  reasons jsonb not null default '[]',   -- por qué ha comprado: [{motivo, frase}]
  points jsonb,                          -- {objetivo_3m, objetivo_1y, miedos, compromiso, ruta_upsell, primeros_pasos}
  status text not null default 'pendiente' check (status in ('pendiente','analizado','error')),
  attempts int not null default 0,
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index onboardings_user on public.onboardings (user_id, recorded_at desc);
create index onboardings_date on public.onboardings (recorded_at desc);
alter table public.onboardings enable row level security;
revoke all on public.onboardings from anon, authenticated;
grant select on public.onboardings to authenticated;
create policy onboardings_csm_read on public.onboardings for select to authenticated using (is_csm());

create table public.onboarding_feedback (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  score int not null check (score between 1 and 5),
  why text not null check (char_length(btrim(why)) between 3 and 1000),
  missing text check (char_length(missing) <= 1000),
  created_at timestamptz not null default now()
);
alter table public.onboarding_feedback enable row level security;
revoke all on public.onboarding_feedback from anon, authenticated;
grant select, insert on public.onboarding_feedback to authenticated;
create policy onb_feedback_read on public.onboarding_feedback for select to authenticated using ((user_id = auth.uid() and is_member()) or is_csm());
create policy onb_feedback_insert on public.onboarding_feedback for insert to authenticated with check (user_id = auth.uid() and is_member());

-- Marca el onboarding como hecho, avisa a Ona (campana, mensaje de Rosa y WhatsApp) y pide feedback al alumno. Una sola vez.
create function public.onboarding_finish(p_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare o onboardings; who text; rosa uuid; c record; conv uuid; t text; b text;
begin
  update onboardings set notified_at = now() where id = p_id and user_id is not null and notified_at is null returning * into o;
  if o.id is null then return; end if;
  select coalesce(nullif(full_name,''),'Un alumno') into who from profiles where id = o.user_id;
  insert into followups (user_id) values (o.user_id) on conflict do nothing;
  update followups set onboarding_done = true,
    goals_3m = coalesce(nullif(btrim(goals_3m),''), nullif(o.points->>'objetivo_3m',''))
    where user_id = o.user_id;
  t := who || ' ya ha hecho el onboarding con Javi';
  b := 'Tienes el resumen y la grabación en su ficha. Te toca marcarle los quick wins de la primera semana.';
  select value::uuid into rosa from app_settings where key = 'rosa_profile_id' and value <> '';
  for c in select id from profiles where role = 'csm' and active loop
    insert into notifications (kind, title, body, link, user_id) values ('aviso', t, b, '/seguimiento/' || o.user_id, c.id);
    if rosa is not null and rosa <> c.id then
      insert into conversations (user_a, user_b) values (least(rosa, c.id), greatest(rosa, c.id))
        on conflict (user_a, user_b) do update set last_message_at = now() returning id into conv;
      insert into messages (conversation_id, sender_id, body)
        values (conv, rosa, t || E'\n' || b || E'\n\nhttps://alumnos.trudsales.com/seguimiento/' || o.user_id);
    end if;
  end loop;
  -- Todo aviso a la CSM va también a su WhatsApp privado (0026). Si falla el envío, el resto sigue.
  perform whatsapp_csm('🎥 ' || t || E'.\n\n' || b || E'\n\nhttps://alumnos.trudsales.com/seguimiento/' || o.user_id,
    'https://alumnos.trudsales.com/seguimiento/' || o.user_id);
  if not exists (select 1 from onboarding_feedback where user_id = o.user_id) then
    insert into notifications (kind, title, body, link, user_id)
      values ('aviso', '¿Qué tal tu llamada con Javi?', 'Tres preguntas, un minuto. Nos ayuda a mejorarla.', '/feedback-onboarding', o.user_id);
  end if;
end $$;

-- Asignar a mano una grabación que no se ha podido emparejar
create function public.assign_onboarding(p_id uuid, p_user uuid) returns text
language plpgsql security definer set search_path to 'public' as $$
declare s text;
begin
  if not is_csm() then return 'no autorizado'; end if;
  if not exists (select 1 from profiles where id = p_user and role = 'alumno') then return 'Elige un alumno'; end if;
  update onboardings set user_id = p_user where id = p_id and user_id is null returning status into s;
  if s is null then return 'Ya estaba asignada'; end if;
  perform onboarding_finish(p_id);
  return null;
end $$;

revoke all on function public.onboarding_finish(uuid), public.assign_onboarding(uuid,uuid) from public, anon, authenticated;
grant execute on function public.assign_onboarding(uuid,uuid) to authenticated;
grant execute on function public.onboarding_finish(uuid) to service_role;
