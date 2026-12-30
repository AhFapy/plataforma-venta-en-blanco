-- Salas de roleplay (vídeo, voz y pantalla). El vídeo va de navegador a navegador;
-- aquí solo se guarda quién está sentado en cada sala y quién puede señalizar en ella.
create table if not exists public.practice_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position int not null default 0,
  capacity int not null default 6 check (capacity between 2 and 6),
  active boolean not null default true
);
create table if not exists public.room_seats (
  user_id uuid primary key references public.profiles(id) on delete cascade, -- una sala a la vez
  room_id uuid not null references public.practice_rooms(id) on delete cascade,
  conn uuid not null,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
create index if not exists room_seats_room on public.room_seats(room_id);
-- Sin políticas a propósito: solo se entra por las funciones de abajo
alter table public.practice_rooms enable row level security;
alter table public.room_seats enable row level security;
revoke all on public.practice_rooms, public.room_seats from anon, authenticated;

insert into public.practice_rooms (name, position)
select 'Sala ' || n, n from generate_series(1, 6) n
where not exists (select 1 from public.practice_rooms);

-- En prueba solo la ven los admins. Para abrirla a alumnos: app_settings.salas_abiertas = '1'
insert into public.app_settings (key, value) values ('salas_abiertas', '0') on conflict (key) do nothing;

create or replace function public.salas_open() returns boolean
language sql stable security definer set search_path = public as $$
  select is_member() and (is_admin() or exists (select 1 from app_settings where key = 'salas_abiertas' and value = '1'));
$$;

create or replace function public.salas_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not salas_open() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'capacity', r.capacity, 'people', coalesce((
      select jsonb_agg(jsonb_build_object('conn', s.conn, 'user_id', p.id, 'name', p.full_name, 'avatar', p.avatar_url) order by s.joined_at)
      from room_seats s join profiles p on p.id = s.user_id and p.active
      where s.room_id = r.id and s.seen_at > now() - interval '75 seconds'), '[]'::jsonb)) order by r.position)
    from practice_rooms r where r.active), '[]'::jsonb) end;
$$;

create or replace function public.sala_join(p_room uuid, p_conn uuid) returns text
language plpgsql security definer set search_path = public as $$
declare cap int; n int;
begin
  if not salas_open() then return 'cerrada'; end if;
  perform pg_advisory_xact_lock(hashtext('sala:' || p_room::text));
  select capacity into cap from practice_rooms where id = p_room and active;
  if cap is null then return 'cerrada'; end if;
  select count(*) into n from room_seats where room_id = p_room and user_id <> auth.uid() and seen_at > now() - interval '75 seconds';
  if n >= cap then return 'llena'; end if;
  insert into room_seats (user_id, room_id, conn) values (auth.uid(), p_room, p_conn)
    on conflict (user_id) do update set room_id = excluded.room_id, conn = excluded.conn, joined_at = now(), seen_at = now();
  return 'ok';
end $$;

-- Latido: false = este asiento ya no es de esta pestaña (entró desde otra, o ya no tiene acceso)
create or replace function public.sala_beat(p_conn uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if not salas_open() then
    delete from room_seats where user_id = auth.uid();
    return false;
  end if;
  update room_seats set seen_at = now() where user_id = auth.uid() and conn = p_conn;
  return found;
end $$;

create or replace function public.sala_leave(p_conn uuid) returns void
language sql security definer set search_path = public as $$
  delete from room_seats where user_id = auth.uid() and conn = p_conn;
$$;

create or replace function public.sala_topic_ok(p_topic text) returns boolean
language sql stable security definer set search_path = public as $$
  select salas_open() and exists (select 1 from room_seats
    where user_id = auth.uid() and 'sala:' || room_id::text = p_topic and seen_at > now() - interval '75 seconds');
$$;

revoke execute on function public.salas_open(), public.salas_state(), public.sala_join(uuid, uuid), public.sala_beat(uuid), public.sala_leave(uuid), public.sala_topic_ok(text) from public, anon;
grant execute on function public.salas_open(), public.salas_state(), public.sala_join(uuid, uuid), public.sala_beat(uuid), public.sala_leave(uuid), public.sala_topic_ok(text) to authenticated;

-- Señalización: solo quien está sentado en la sala lee y escribe en su canal
drop policy if exists salas_read on realtime.messages;
create policy salas_read on realtime.messages for select to authenticated
  using (extension = 'broadcast' and public.sala_topic_ok((select realtime.topic())));
drop policy if exists salas_write on realtime.messages;
create policy salas_write on realtime.messages for insert to authenticated
  with check (extension = 'broadcast' and public.sala_topic_ok((select realtime.topic())));
