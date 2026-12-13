-- Círculo privado: todo lo que cuelga de la carpeta "Círculo privado" (p. ej. las ponencias del Sales Summit)
-- solo lo ven los miembros del Círculo y el equipo. La propia página del Círculo (VSL + CTA) sigue abierta a todos.

create table if not exists public.circulo_members (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.circulo_members enable row level security;
drop policy if exists circulo_own_read on public.circulo_members;
create policy circulo_own_read on public.circulo_members for select using (user_id = auth.uid() or is_staff());
drop policy if exists circulo_admin on public.circulo_members;
create policy circulo_admin on public.circulo_members for all using (is_admin()) with check (is_admin());

create or replace function public.in_circulo() returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() or exists (
    select 1 from circulo_members cm join profiles p on p.id = cm.user_id where cm.user_id = auth.uid() and p.active);
$$;

-- ¿La formación cuelga (a cualquier nivel) de la carpeta Círculo privado?
create or replace function public.course_in_circulo(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  with recursive up as (
    select c.id, c.parent_id from courses c where c.id = (select parent_id from courses where id = p_course)
    union all
    select c.id, c.parent_id from courses c join up on c.id = up.parent_id
  )
  select exists (select 1 from up join courses c on c.id = up.id where c.title = 'Círculo privado' and c.parent_id is null);
$$;

create or replace function public.course_open(p_course uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select not course_in_circulo(p_course) or in_circulo();
$$;

drop policy if exists courses_read on public.courses;
create policy courses_read on public.courses for select using (
  is_member() and (published or is_staff()) and course_open(id));

drop policy if exists modules_read on public.modules;
create policy modules_read on public.modules for select using (
  is_member() and course_open(course_id) and (is_staff() or exists (select 1 from courses c where c.id = course_id and c.published)));

drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select using (
  is_staff() or (is_member() and published and exists (
    select 1 from modules m join courses c on c.id = m.course_id
    where m.id = module_id and c.published and course_open(c.id))));

-- Vídeos y recursos: lesson_unlocked también exige acceso al Círculo
create or replace function public.lesson_unlocked(p_lesson uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  m modules%rowtype; c_pub boolean; l_pub boolean; enrolled timestamptz; prev_id uuid; pending int;
begin
  if is_staff() then return true; end if;
  if not is_member() then return false; end if;
  select mo.* into m from lessons le join modules mo on mo.id = le.module_id where le.id = p_lesson;
  if m.id is not null and not course_open(m.course_id) then return false; end if;
  select co.published, le.published into c_pub, l_pub
    from lessons le join modules mo on mo.id = le.module_id join courses co on co.id = mo.course_id where le.id = p_lesson;
  if m.id is null or not c_pub or not l_pub then return false; end if;
  if m.unlock_mode = 'fecha' then
    select enrolled_at into enrolled from profiles where id = auth.uid();
    return enrolled + make_interval(days => m.unlock_after_days) <= now();
  end if;
  if m.unlock_mode = 'progreso' then
    -- módulo anterior del mismo curso que tenga lecciones publicadas
    select mo.id into prev_id from modules mo
      where mo.course_id = m.course_id and (mo.position, mo.id) < (m.position, m.id)
        and exists (select 1 from lessons x where x.module_id = mo.id and x.published)
      order by mo.position desc, mo.id desc limit 1;
    if prev_id is null then return true; end if;
    select count(*) into pending from lessons x
      where x.module_id = prev_id and x.published
        and not exists (select 1 from lesson_progress lp where lp.lesson_id = x.id and lp.user_id = auth.uid());
    return pending = 0;
  end if;
  return true;
end $$;

-- Avisos que salieron al subir el Sales Summit: los ve todo el mundo y llevan a contenido cerrado
delete from public.notifications n
where (n.kind = 'curso' and n.ref in (select 'curso:' || c.id from courses c where course_in_circulo(c.id)))
   or (n.kind = 'leccion' and n.ref in (select m.id::text from modules m where course_in_circulo(m.course_id)));

-- Lo que se suba al Círculo no se anuncia a todos los alumnos
create or replace function public.notify_course() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.published and not course_in_circulo(new.id) and (tg_op = 'INSERT' or not old.published) then
    insert into notifications (kind, title, body, link, ref)
    values ('curso', 'Nuevo curso: ' || new.title, new.description, '/formacion/' || new.id, 'curso:' || new.id);
  end if;
  return new;
end $$;

create or replace function public.notify_lesson() returns trigger
language plpgsql security definer set search_path = public as $$
declare c_pub boolean; c_title text; m_title text; c_id uuid; existing uuid; is_update boolean;
begin
  if not new.published then return new; end if;
  is_update := tg_op = 'UPDATE' and old.published;
  if is_update and new.updated_at = old.updated_at then return new; end if;
  select co.published, co.title, mo.title, co.id into c_pub, c_title, m_title, c_id
    from modules mo join courses co on co.id = mo.course_id where mo.id = new.module_id;
  if not coalesce(c_pub, false) or course_in_circulo(c_id) then return new; end if;
  select id into existing from notifications
    where kind = 'leccion' and ref = new.module_id::text and created_at > now() - interval '12 hours'
    order by created_at desc limit 1;
  if existing is not null then
    update notifications
      set count = count + 1, title = (count + 1) || ' clases nuevas en ' || m_title,
          body = c_title, link = '/formacion/' || c_id, created_at = now()
      where id = existing;
  else
    insert into notifications (kind, title, body, link, ref)
    values ('leccion', case when is_update then 'Clase actualizada: ' else 'Nueva clase: ' end || new.title,
            c_title || ' · ' || m_title, '/formacion/leccion/' || new.id, new.module_id::text);
  end if;
  return new;
end $$;
