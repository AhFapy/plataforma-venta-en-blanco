-- Cada mentor cambia su propio horario: el día y la hora fijos, o una sesión suelta (moverla o cancelarla).
-- Mentor es quien da la mentoría, no el rol `mentor`, que abre toda la administración.
--
-- `slot_at` es cuándo tocaba según el horario y no cambia; `starts_at`, cuándo es de verdad.
alter table public.events add column slot_at timestamptz, add column cancelled_at timestamptz;
update public.events set slot_at = starts_at where mentoria_id is not null;
drop index public.events_mentoria;
create unique index events_mentoria on public.events (mentoria_id, slot_at);

create or replace function public.mentorias_generar() returns void
language sql security definer set search_path = public, pg_temp as $$
  with fechas as (
    select m.*, ((d::date + m.at_time) at time zone 'Europe/Madrid') ini
    from mentorias m, generate_series((now() at time zone 'Europe/Madrid')::date, (now() at time zone 'Europe/Madrid')::date + 13, interval '1 day') d
    where m.active and extract(isodow from d) = m.weekday and d::date >= m.starts_on),
  fuera as (
    -- Una ya movida a más adelante no se pierde porque su hueco haya pasado
    delete from events e where e.mentoria_id is not null and e.starts_at > now() and e.slot_at > now() and e.recording_url is null
      and not exists (select 1 from fechas f where f.id = e.mentoria_id and f.ini = e.slot_at))
  insert into events (title, description, starts_at, ends_at, meeting_url, mentoria_id, mentor_id, slot_at)
  select title, description, ini, ini + make_interval(mins => minutes), meeting_url, id, mentor_id, ini from fechas where ini > now()
  on conflict (mentoria_id, slot_at) do update set title = excluded.title, description = excluded.description, meeting_url = excluded.meeting_url, mentor_id = excluded.mentor_id,
    ends_at = events.starts_at + (excluded.ends_at - excluded.starts_at);
$$;

create function public.mentoria_cuando(p timestamptz) returns text
language sql immutable set search_path = public, pg_temp as $$
  select (array['lunes','martes','miércoles','jueves','viernes','sábado','domingo'])[extract(isodow from p at time zone 'Europe/Madrid')::int] || to_char(p at time zone 'Europe/Madrid', ' FMDD/MM "a las" HH24:MI');
$$;
revoke all on function public.mentoria_cuando(timestamptz) from public, anon, authenticated;

-- El horario fijo. Las sesiones futuras se rehacen con el nuevo.
create function public.mentoria_horario(p_mentoria uuid, p_weekday int, p_time time, p_minutes int) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mentorias; v_otra text; v_dia text;
begin
  select * into m from mentorias where id = p_mentoria and active and (mentor_id = auth.uid() or is_staff());
  if not found then raise exception 'sin permiso' using errcode = '42501'; end if;
  if p_weekday is null or p_time is null or p_weekday not between 1 and 7 or coalesce(p_minutes, 0) not between 15 and 240 then return 'Revisa el día, la hora y la duración'; end if;
  if (m.weekday, m.at_time, m.minutes) = (p_weekday, p_time, p_minutes) then return null; end if;
  select title into v_otra from mentorias o where o.active and o.id <> m.id and o.weekday = p_weekday
    and o.at_time::interval < p_time::interval + make_interval(mins => p_minutes) and p_time::interval < o.at_time::interval + make_interval(mins => o.minutes) limit 1;
  if v_otra is not null then return 'A esa hora ya está: ' || v_otra; end if;
  update mentorias set weekday = p_weekday, at_time = p_time, minutes = p_minutes where id = m.id;
  if (m.weekday, m.at_time) <> (p_weekday, p_time) then
    v_dia := (array['lunes','martes','miércoles','jueves','viernes','sábados','domingos'])[p_weekday];
    insert into notifications (kind, title, body, link, ref, created_by) values ('directo', m.title || ' cambia de horario', 'Ahora es los ' || v_dia || ' a las ' || to_char(p_time, 'HH24:MI') || ' (hora España)', '/eventos', 'mentoria:' || m.id, auth.uid());
  end if;
  return null;
end $$;
revoke all on function public.mentoria_horario(uuid, int, time, int) from public, anon;
grant execute on function public.mentoria_horario(uuid, int, time, int) to authenticated;

-- Una sesión suelta: p_nuevo la mueve, sin p_nuevo se cancela. Moverla a su hora de siempre la recupera.
create function public.mentoria_mover(p_event uuid, p_nuevo timestamptz default null) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare e events; v_dur interval; v_otra text;
begin
  select * into e from events where id = p_event and mentoria_id is not null and (mentor_id = auth.uid() or is_staff()) for update;
  if not found then raise exception 'sin permiso' using errcode = '42501'; end if;
  if e.recording_url is not null or (e.starts_at <= now() and e.cancelled_at is null) then return 'Esa sesión ya ha empezado'; end if;
  if p_nuevo is null then
    if e.cancelled_at is not null then return null; end if;
    update events set cancelled_at = now() where id = e.id;
    insert into notifications (kind, title, body, link, ref, created_by) values ('directo', 'Se cancela: ' || e.title, 'No habrá sesión el ' || mentoria_cuando(e.starts_at), '/eventos', 'mentoria:' || e.id, auth.uid());
    return null;
  end if;
  if p_nuevo <= now() then return 'Esa hora ya ha pasado'; end if;
  if p_nuevo > now() + interval '21 days' then return 'Como mucho, tres semanas por delante'; end if;
  if p_nuevo = e.starts_at and e.cancelled_at is null then return null; end if;
  v_dur := coalesce(e.ends_at - e.starts_at, interval '1 hour');
  select title into v_otra from events o where o.id <> e.id and o.cancelled_at is null and o.starts_at < p_nuevo + v_dur and p_nuevo < coalesce(o.ends_at, o.starts_at + interval '1 hour') limit 1;
  if v_otra is not null then return 'A esa hora ya está: ' || v_otra; end if;
  update events set starts_at = p_nuevo, ends_at = p_nuevo + v_dur, cancelled_at = null where id = e.id;
  insert into notifications (kind, title, body, link, ref, created_by)
  values ('directo', case when e.cancelled_at is null then 'Cambio de hora: ' else 'Sí hay sesión: ' end || e.title, 'Será el ' || mentoria_cuando(p_nuevo) || ' (hora España)', '/eventos', 'mentoria:' || e.id, auth.uid());
  return null;
end $$;
revoke all on function public.mentoria_mover(uuid, timestamptz) from public, anon;
grant execute on function public.mentoria_mover(uuid, timestamptz) to authenticated;

-- Una grabación sin sesión cerca crea la suya
create or replace function public.mentoria_grabacion(p_meeting text, p_url text, p_ini timestamptz, p_min int, p_transcript text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m mentorias; v_ev uuid; v_code text := substring(lower(p_meeting) from '[a-z]{3}-[a-z]{4}-[a-z]{3}'); v_antes int;
begin
  if v_code is null or coalesce(p_min, 0) < 10 then return null; end if;  -- menos de 10 minutos es una prueba
  select * into m from mentorias where active and meeting_url = 'https://meet.google.com/' || v_code;
  if not found then return null; end if;
  select id into v_ev from events where mentoria_id = m.id and starts_at between p_ini - interval '36 hours' and p_ini + interval '36 hours'
    order by abs(extract(epoch from starts_at - p_ini)) limit 1;
  if v_ev is null then
    insert into events (title, description, starts_at, ends_at, meeting_url, mentoria_id, mentor_id, slot_at)
    values (m.title, m.description, p_ini, p_ini + make_interval(mins => p_min), m.meeting_url, m.id, m.mentor_id, p_ini) returning id into v_ev;
  end if;
  -- Dos que graban la misma: se queda la más larga. El mismo aviso repetido no hace nada.
  select duration_min into v_antes from mentoria_grabaciones where event_id = v_ev;
  if v_antes >= p_min then return v_ev; end if;
  update events set cancelled_at = null where id = v_ev and cancelled_at is not null;  -- se dio al final
  insert into mentoria_grabaciones (event_id, fathom_url, recorded_at, duration_min, transcript) values (v_ev, p_url, p_ini, p_min, left(p_transcript, 250000))
  on conflict (event_id) do update set fathom_url = excluded.fathom_url, recorded_at = excluded.recorded_at, duration_min = excluded.duration_min, transcript = excluded.transcript;
  return v_ev;
end $$;
