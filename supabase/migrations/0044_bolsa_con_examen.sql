-- La bolsa de trabajo se gana con el examen (30 dic 2026).
-- Quien ya tenía cuenta la conserva. A los alumnos que entren a partir de ahora se les
-- abre cuando les llega la respuesta: 2 días después de aprobar. Mientras, no ven el canal
-- ni sus ofertas en ningún sitio (Comunidad, Inicio, perfiles). El equipo la ve siempre.

create function public.bolsa_canal() returns uuid
language sql stable security definer set search_path = public as $$
  select id from channels where slug = 'bolsa-de-trabajo';
$$;

create function public.bolsa_abierta() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles p where p.id = auth.uid() and p.active and (
      p.role <> 'alumno'
      or p.created_at < timestamptz '2026-12-30 18:30:00+00'
      or exists (select 1 from exam_attempts a where a.user_id = p.id and a.status = 'apto' and a.graded_at <= now() - interval '2 days')));
$$;
revoke all on function public.bolsa_canal(), public.bolsa_abierta() from public, anon;
grant execute on function public.bolsa_canal(), public.bolsa_abierta() to authenticated;

-- Restrictivas: se suman con AND a las que ya hay
create policy channels_bolsa on public.channels as restrictive for select to authenticated
  using (id is distinct from (select bolsa_canal()) or (select bolsa_abierta()));
create policy posts_bolsa on public.posts as restrictive for all to authenticated
  using (channel_id is distinct from (select bolsa_canal()) or (select bolsa_abierta()));
-- Los comentarios siguen a su publicación
create policy comments_bolsa_read on public.comments as restrictive for select to authenticated
  using ((select bolsa_abierta()) or exists (select 1 from posts p where p.id = post_id));
create policy comments_bolsa_insert on public.comments as restrictive for insert to authenticated
  with check ((select bolsa_abierta()) or exists (select 1 from posts p where p.id = post_id));

-- El contador de no leídos se salta la RLS: sin esto saldría un número sin canal
create or replace function public.unread_posts_by_channel()
returns table(channel_id uuid, n integer)
language sql stable security definer set search_path to 'public' as $$
  select c.id, count(po.id)::int
  from channels c
  join profiles me on me.id = auth.uid()
  left join channel_reads cr on cr.user_id = me.id and cr.channel_id = c.id
  join posts po on po.channel_id = c.id
    and po.author_id is distinct from me.id
    and po.created_at > coalesce(cr.seen_at, me.onboarded_at, me.enrolled_at, now())
    and po.created_at <= now()
  where is_member() and (c.slug <> 'bolsa-de-trabajo' or bolsa_abierta())
  group by c.id;
$$;
