-- Círculo privado: su contenido (ponencias del Sales Summit) solo lo ven los miembros del Círculo y los admins.
-- Mentores y CSM ya no lo ven.

create or replace function public.in_circulo() returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (
    select 1 from circulo_members cm join profiles p on p.id = cm.user_id where cm.user_id = auth.uid() and p.active);
$$;

drop policy if exists courses_staff on public.courses;
create policy courses_staff on public.courses for all
  using (is_staff() and course_open(id)) with check (is_staff());

drop policy if exists modules_staff on public.modules;
create policy modules_staff on public.modules for all
  using (is_staff() and course_open(course_id)) with check (is_staff());

drop policy if exists modules_read on public.modules;
create policy modules_read on public.modules for select using (
  is_member() and course_open(course_id) and (is_staff() or exists (select 1 from courses c where c.id = course_id and c.published)));

drop policy if exists lessons_staff on public.lessons;
create policy lessons_staff on public.lessons for all
  using (is_staff() and exists (select 1 from modules m where m.id = module_id and course_open(m.course_id)))
  with check (is_staff());

drop policy if exists lessons_read on public.lessons;
create policy lessons_read on public.lessons for select using (
  exists (select 1 from modules m where m.id = module_id and course_open(m.course_id))
  and (is_staff() or (is_member() and published and exists (
    select 1 from modules m join courses c on c.id = m.course_id where m.id = module_id and c.published))));

drop policy if exists media_staff on public.lesson_media;
create policy media_staff on public.lesson_media for all
  using (is_staff() and exists (
    select 1 from lessons l join modules m on m.id = l.module_id where l.id = lesson_id and course_open(m.course_id)))
  with check (is_staff());

create or replace function public.lesson_unlocked(p_lesson uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  m modules%rowtype; c_pub boolean; l_pub boolean; enrolled timestamptz; prev_id uuid; pending int;
begin
  if not is_member() then return false; end if;
  select mo.* into m from lessons le join modules mo on mo.id = le.module_id where le.id = p_lesson;
  if m.id is not null and not course_open(m.course_id) then return false; end if;
  if is_staff() then return true; end if;
  select co.published, le.published into c_pub, l_pub
    from lessons le join modules mo on mo.id = le.module_id join courses co on co.id = mo.course_id where le.id = p_lesson;
  if m.id is null or not c_pub or not l_pub then return false; end if;
  if m.unlock_mode = 'fecha' then
    select enrolled_at into enrolled from profiles where id = auth.uid();
    return enrolled + make_interval(days => m.unlock_after_days) <= now();
  end if;
  if m.unlock_mode = 'progreso' then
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
