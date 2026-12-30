-- El examen, abierto a los alumnos (30 dic 2026).
--   · Quien ya estaba (antes de la 0044) cuenta como aprobado: no lo hace y conserva la bolsa.
--   · Los nuevos lo desbloquean con los módulos 1 a 9 (hasta Objeciones), viendo al menos el 90 %.
--   · El resultado no se enseña al acabar: llega a los 2 días, aquí y por correo. Lo impone la base.
--   · Si suspenden, repiten a partir de una semana después de recibir la respuesta.
--   · La bolsa se ve en Comunidad con candado; sus ofertas siguen cerradas por la 0044.

drop policy channels_bolsa on public.channels;

alter table public.exam_attempts
  add column released_at timestamptz, add column email_sent_at timestamptz, add column email_claimed_at timestamptz,
  add column email_tries int not null default 0, add column email_error text;
-- Las pruebas del equipo de antes de abrirlo no avisan a nadie
update public.exam_attempts set released_at = now(), email_sent_at = now() where status in ('apto', 'no_apto');

create or replace function public.exam_open() returns boolean
language sql stable security definer set search_path = public as $$ select is_member(); $$;

-- Lo que puede saber quien pregunta: el equipo lo ve al momento; el alumno, a los 2 días
create function public.exam_visible_status(p_status text, p_graded timestamptz) returns text
language sql stable security definer set search_path = public as $$
  select case when p_status in ('apto', 'no_apto') and p_graded > now() - interval '2 days' and not is_csm() then 'entregado' else p_status end;
$$;
revoke all on function public.exam_visible_status(text, timestamptz) from public, anon, authenticated;

create function public.exam_info() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare me profiles; a exam_attempts; need int; done int; st text;
begin
  if not is_member() then raise exception 'sin acceso'; end if;
  select * into me from profiles where id = auth.uid();
  with l as (select l.id from lessons l join modules m on m.id = l.module_id join courses c on c.id = m.course_id
    where c.title = 'Venta en Blanco' and l.published and m.position <= 9)
  select ceil(count(*) * .9), count(lp.lesson_id) into need, done from l left join lesson_progress lp on lp.lesson_id = l.id and lp.user_id = me.id;
  select * into a from exam_attempts where user_id = me.id and status <> 'en_curso' order by started_at desc limit 1;
  st := exam_visible_status(a.status, a.graded_at);
  return jsonb_build_object('exempt', me.role <> 'alumno' or me.created_at < timestamptz '2026-12-30 18:30:00+00',
    'need', need, 'done', least(done, need), 'ready', done >= need,
    'last', case when a.id is not null then jsonb_build_object('id', a.id, 'status', st, 'retry_at', case when st = 'no_apto' then a.graded_at + interval '9 days' end) end);
end $$;
revoke all on function public.exam_info() from public, anon;
grant execute on function public.exam_info() to authenticated;

-- Tres cambios pequeños en funciones de la 0043. Si el texto no está, falla en vez de no hacer nada.
do $do$
declare d text;
  procedure_missing constant text := 'no se encuentra el texto a cambiar en ';
begin
  d := pg_get_functiondef('public.exam_view(uuid)'::regprocedure);
  if position('''status'', a.status, ''part''' in d) = 0 then raise exception '%exam_view', procedure_missing; end if;
  execute replace(d, '''status'', a.status, ''part''', '''status'', exam_visible_status(a.status, a.graded_at), ''part''');

  d := pg_get_functiondef('public.exam_result(uuid)'::regprocedure);
  if position('if not found then return null; end if;' in d) = 0 then raise exception '%exam_result', procedure_missing; end if;
  d := replace(d, 'if not found then return null; end if;', $x$if not found then return null; end if;
  -- Antes de tiempo el alumno solo sabe que está entregado: ni nota, ni fallos, ni comentarios
  if not is_csm() and (a.status in ('en_curso', 'corrigiendo') or exam_visible_status(a.status, a.graded_at) = 'entregado') then
    return jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', null, 'status', exam_visible_status(a.status, a.graded_at), 'started_at', a.started_at, 'finished_at', a.finished_at,
      'graded_at', null, 'total', null, 'scores', null, 'grave', false, 'code', null, 'roleplays', '[]'::jsonb, 'grade_error', null, 'retry_at', null, 'review', '[]'::jsonb, 'voice', '[]'::jsonb);
  end if;$x$);
  if position('''code'', a.code,' in d) = 0 then raise exception '%exam_result (code)', procedure_missing; end if;
  execute replace(d, '''code'', a.code,', '''code'', a.code, ''retry_at'', case when a.status = ''no_apto'' then a.graded_at + interval ''9 days'' end,');

  d := pg_get_functiondef('public.exam_start(text[])'::regprocedure);
  if position('  -- 7 roleplays distintos' in d) = 0 then raise exception '%exam_start', procedure_missing; end if;
  execute replace(d, '  -- 7 roleplays distintos', $x$  if not is_csm() then
    if (exam_info()->>'exempt')::boolean then raise exception 'ya aprobado'; end if;
    if not (exam_info()->>'ready')::boolean then raise exception 'faltan clases'; end if;
    if exists (select 1 from exam_attempts where user_id = auth.uid() and (status in ('corrigiendo', 'apto') or graded_at > now() - interval '9 days')) then raise exception 'todavía no'; end if;
  end if;
  -- 7 roleplays distintos$x$);
end $do$;

-- A los 2 días: aviso en la plataforma y lista de correos por mandar. La llama el panel cada hora.
create function public.exam_release() returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; r jsonb;
begin
  for a in update exam_attempts set released_at = now()
    where released_at is null and status in ('apto', 'no_apto') and graded_at <= now() - interval '2 days' returning id, user_id, status, graded_at
  loop
    insert into notifications (kind, user_id, ref, link, title, body) values ('aviso', a.user_id, 'examen:' || a.id, '/examen/' || a.id,
      case a.status when 'apto' then 'Has aprobado el examen' else 'Ya tienes la respuesta de tu examen' end,
      case a.status when 'apto' then 'Ya tienes tu certificado y la bolsa de trabajo abierta.'
        else 'Esta vez no has aprobado. Puedes repetirlo a partir del ' || to_char((a.graded_at + interval '9 days') at time zone 'Europe/Madrid', 'DD/MM/YYYY') || '. Dentro tienes qué repasar.' end);
  end loop;
  with c as (
    update exam_attempts set email_claimed_at = now(), email_tries = email_tries + 1
    where released_at is not null and email_sent_at is null and email_tries < 6 and (email_claimed_at is null or email_claimed_at < now() - interval '30 minutes')
    returning id, user_id, status, total, graded_at)
  select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nombre', p.full_name, 'email', pp.email, 'telefono', pp.phone, 'apto', c.status = 'apto', 'total', c.total, 'repetir', c.graded_at + interval '9 days')), '[]'::jsonb)
    into r from c join profiles p on p.id = c.user_id join profile_private pp on pp.id = c.user_id where p.active and coalesce(pp.email, '') <> '';
  return r;
end $$;
create function public.exam_email_done(p_id uuid, p_error text) returns void
language sql security definer set search_path = public as $$
  update exam_attempts set email_sent_at = case when p_error is null then now() end, email_error = left(p_error, 300) where id = p_id and email_sent_at is null;
$$;
revoke all on function public.exam_release(), public.exam_email_done(uuid, text) from public, anon, authenticated;
grant execute on function public.exam_release(), public.exam_email_done(uuid, text) to service_role;
