-- Mentorías semanales: cada una tiene su día, su enlace fijo y su mentor. Los directos salen solos
-- dos semanas por delante, y la grabación de Fathom se publica sola al terminar.
create table public.mentorias (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.profiles(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  description text,
  weekday int not null check (weekday between 1 and 7),          -- 1 lunes … 7 domingo
  at_time time not null,                                         -- hora de España
  minutes int not null default 60 check (minutes between 15 and 240),
  meeting_url text not null check (meeting_url ~ '^https://meet\.google\.com/[a-z]{3}-[a-z]{4}-[a-z]{3}$'),
  starts_on date not null default current_date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index mentorias_enlace on public.mentorias (meeting_url) where active;  -- por el enlace se sabe cuál es cada grabación
create index on public.mentorias (mentor_id);
alter table public.mentorias enable row level security;
revoke all on public.mentorias from anon, authenticated;
grant select, insert, update, delete on public.mentorias to authenticated;
create policy mentorias_staff on public.mentorias for all to authenticated using (public.is_staff()) with check (public.is_staff());

alter table public.events add column mentoria_id uuid references public.mentorias(id) on delete set null,
  add column mentor_id uuid references public.profiles(id) on delete set null;
create unique index events_mentoria on public.events (mentoria_id, starts_at);
create index on public.events (mentor_id);

-- El Fathom de cada mentor. El secreto solo sirve para comprobar que los avisos son suyos. Nadie lo lee desde fuera.
create table public.mentor_fathom (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  webhook_id text,
  secret text not null,
  connected_at timestamptz not null default now(),
  last_at timestamptz
);
-- Lo que llega de Fathom, mientras el panel lo resume
create table public.mentoria_grabaciones (
  event_id uuid primary key references public.events(id) on delete cascade,
  fathom_url text not null unique,
  recorded_at timestamptz not null,
  duration_min int,
  transcript text,
  lesson_id uuid references public.lessons(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.mentoria_grabaciones (lesson_id);
alter table public.mentor_fathom enable row level security;
alter table public.mentoria_grabaciones enable row level security;
revoke all on public.mentor_fathom, public.mentoria_grabaciones from anon, authenticated;

-- Los directos de las próximas dos semanas. Si cambia el horario, los futuros se rehacen.
create function public.mentorias_generar() returns void
language sql security definer set search_path = public, pg_temp as $$
  with fechas as (
    select m.*, ((d::date + m.at_time) at time zone 'Europe/Madrid') ini
    from mentorias m, generate_series((now() at time zone 'Europe/Madrid')::date, (now() at time zone 'Europe/Madrid')::date + 13, interval '1 day') d
    where m.active and extract(isodow from d) = m.weekday and d::date >= m.starts_on),
  fuera as (
    delete from events e where e.mentoria_id is not null and e.starts_at > now() and e.recording_url is null
      and not exists (select 1 from fechas f where f.id = e.mentoria_id and f.ini = e.starts_at))
  insert into events (title, description, starts_at, ends_at, meeting_url, mentoria_id, mentor_id)
  select title, description, ini, ini + make_interval(mins => minutes), meeting_url, id, mentor_id from fechas where ini > now()
  on conflict (mentoria_id, starts_at) do update set title = excluded.title, description = excluded.description, ends_at = excluded.ends_at, meeting_url = excluded.meeting_url, mentor_id = excluded.mentor_id;
$$;
revoke all on function public.mentorias_generar() from public, anon, authenticated;
grant execute on function public.mentorias_generar() to service_role;

create function public.mentorias_cambio() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then delete from events where mentoria_id = old.id and starts_at > now() and recording_url is null; return old; end if;
  perform mentorias_generar();
  return null;
end $$;
create trigger mentorias_cambio after insert or update on public.mentorias for each row execute function public.mentorias_cambio();
create trigger mentorias_borrado before delete on public.mentorias for each row execute function public.mentorias_cambio();

-- Una grabación de Fathom. Solo se queda si es de una mentoría: por su enlace de Meet. Lo demás ni se guarda.
create function public.mentoria_grabacion(p_meeting text, p_url text, p_ini timestamptz, p_min int, p_transcript text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mentorias; v_ev uuid; v_code text := substring(lower(p_meeting) from '[a-z]{3}-[a-z]{4}-[a-z]{3}'); v_antes int;
begin
  if v_code is null or coalesce(p_min, 0) < 10 then return null; end if;  -- menos de 10 minutos es una prueba
  select * into m from mentorias where active and meeting_url = 'https://meet.google.com/' || v_code;
  if not found then return null; end if;
  select id into v_ev from events where mentoria_id = m.id and starts_at between p_ini - interval '36 hours' and p_ini + interval '36 hours'
    order by abs(extract(epoch from starts_at - p_ini)) limit 1;
  if v_ev is null then
    insert into events (title, description, starts_at, ends_at, meeting_url, mentoria_id, mentor_id)
    values (m.title, m.description, p_ini, p_ini + make_interval(mins => p_min), m.meeting_url, m.id, m.mentor_id) returning id into v_ev;
  end if;
  -- Dos que graban la misma: se queda la más larga. El mismo aviso repetido no hace nada.
  select duration_min into v_antes from mentoria_grabaciones where event_id = v_ev;
  if v_antes >= p_min then return v_ev; end if;
  insert into mentoria_grabaciones (event_id, fathom_url, recorded_at, duration_min, transcript) values (v_ev, p_url, p_ini, p_min, left(p_transcript, 250000))
  on conflict (event_id) do update set fathom_url = excluded.fathom_url, recorded_at = excluded.recorded_at, duration_min = excluded.duration_min, transcript = excluded.transcript;
  return v_ev;
end $$;
revoke all on function public.mentoria_grabacion(text, text, timestamptz, int, text) from public, anon, authenticated;
grant execute on function public.mentoria_grabacion(text, text, timestamptz, int, text) to service_role;

-- Publica la grabación en Directos y en Formación → Sesiones grabadas → Mentorías semanales
create function public.mentoria_publicar(p_event uuid, p_url text, p_ini timestamptz, p_min int, p_tema text, p_resumen text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare e record; v_mod uuid; v_curso uuid; v_les uuid; v_titulo text; v_embed text := replace(p_url, '/share/', '/embed/');
begin
  if p_url !~ '^https://fathom\.video/share/[A-Za-z0-9_-]+$' then raise exception 'enlace no válido'; end if;
  select ev.*, split_part(coalesce(p.full_name, ''), ' ', 1) mentor into e from events ev left join profiles p on p.id = ev.mentor_id where ev.id = p_event and ev.mentoria_id is not null;
  if not found then return null; end if;
  select id into v_curso from courses where title = 'Sesiones grabadas' limit 1;
  if v_curso is null then raise exception 'falta el curso Sesiones grabadas'; end if;
  select id into v_mod from modules where course_id = v_curso and title = 'Mentorías semanales' limit 1;
  if v_mod is null then
    insert into modules (course_id, title, position) values (v_curso, 'Mentorías semanales', (select coalesce(max(position), 0) + 1 from modules where course_id = v_curso)) returning id into v_mod;
  end if;
  insert into mentoria_grabaciones (event_id, fathom_url, recorded_at, duration_min) values (p_event, p_url, p_ini, p_min)
  on conflict (event_id) do update set fathom_url = excluded.fathom_url, recorded_at = excluded.recorded_at, duration_min = excluded.duration_min, transcript = null;
  v_titulo := coalesce(nullif(btrim(p_tema), ''), e.title) || ' (con ' || e.mentor || ') - ' || to_char(p_ini at time zone 'Europe/Madrid', 'FMDD/MM/YYYY');
  select lesson_id into v_les from mentoria_grabaciones where event_id = p_event;
  if v_les is null then
    insert into lessons (module_id, title, description, duration_min, position, published)
    values (v_mod, v_titulo, p_resumen, p_min, (select coalesce(max(position), 0) + 1 from lessons where module_id = v_mod), true) returning id into v_les;
    insert into lesson_media (lesson_id, video_url) values (v_les, v_embed);
    update mentoria_grabaciones set lesson_id = v_les where event_id = p_event;
  else
    update lessons set title = v_titulo, description = p_resumen, duration_min = p_min where id = v_les;
    update lesson_media set video_url = v_embed where lesson_id = v_les;
  end if;
  update events set recording_url = '/formacion/leccion/' || v_les where id = p_event;
  return v_les;
end $$;
revoke all on function public.mentoria_publicar(uuid, text, timestamptz, int, text, text) from public, anon, authenticated;
grant execute on function public.mentoria_publicar(uuid, text, timestamptz, int, text, text) to service_role;

-- Las mentorías no avisan al programarse (serían 5 avisos cada semana: ya está el de la mañana del directo)
-- ni al colgarse la grabación (ya avisa la clase nueva)
create or replace function public.notify_event() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.mentoria_id is not null then return new; end if;
  if tg_op = 'INSERT' then
    insert into notifications (kind, title, body, link, ref)
    values ('directo', 'Nuevo directo: ' || new.title,
            to_char(new.starts_at at time zone 'Europe/Madrid', 'DD/MM "a las" HH24:MI') || ' (hora España)',
            '/eventos', 'evento:' || new.id);
  elsif new.recording_url is not null and old.recording_url is null then
    insert into notifications (kind, title, body, link, ref)
    values ('directo', 'Grabación disponible: ' || new.title, null, '/eventos', 'grabacion:' || new.id);
  end if;
  return new;
end $function$;
