-- Preguntas abiertas al final del quiz de cada módulo, sacadas de los deberes. Las corrige la IA al momento.
-- Las preguntas y lo que se busca en cada una viven solo en la base (el repositorio es público).

create table public.quiz_open (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id) on delete cascade,
  position int not null default 1,
  prompt text not null,
  looking_for text not null,           -- criterio de corrección: nunca sale al navegador del alumno
  published boolean not null default false,
  created_at timestamptz not null default now()
);
create index quiz_open_module on public.quiz_open (module_id, position);

create table public.quiz_open_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  question_id uuid not null references public.quiz_open(id) on delete cascade,
  body text not null,
  status text not null default 'pendiente' check (status in ('pendiente', 'bien', 'mejorable', 'fallo')),
  feedback text,
  tries int not null default 0,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  graded_at timestamptz
);
create index quiz_open_answers_user on public.quiz_open_answers (user_id, question_id, created_at desc);

alter table public.quiz_open enable row level security;
alter table public.quiz_open_answers enable row level security;
create policy "abiertas: miembros leen" on public.quiz_open for select to authenticated using (is_member() and (published or is_staff()));
create policy "abiertas: equipo gestiona" on public.quiz_open for all to authenticated using (is_staff()) with check (is_staff());
create policy "respuestas: las mías o equipo" on public.quiz_open_answers for select to authenticated using (user_id = auth.uid() or is_staff());

revoke all on public.quiz_open, public.quiz_open_answers from anon, authenticated;
grant select (id, module_id, position, prompt, published) on public.quiz_open to authenticated;
grant insert, update, delete on public.quiz_open to authenticated;
grant select on public.quiz_open_answers to authenticated;

create function public.quiz_open_admin_list(p_module uuid) returns setof public.quiz_open
language sql stable security definer set search_path = public as $$
  select * from quiz_open where module_id = p_module and is_staff() order by position, created_at;
$$;

-- Guarda la respuesta. Máximo 10 al día por pregunta, para que nadie dispare el gasto de IA.
create function public.quiz_open_submit(p_question uuid, p_body text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if not is_member() then raise exception 'sin acceso'; end if;
  if not exists (select 1 from quiz_open where id = p_question and (published or is_staff())) then raise exception 'pregunta no encontrada'; end if;
  if length(v_body) < 10 then raise exception 'corta'; end if;
  if length(v_body) > 3000 then raise exception 'larga'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || p_question::text));
  if (select count(*) from quiz_open_answers where user_id = auth.uid() and question_id = p_question and created_at > now() - interval '1 day') >= 10 then
    raise exception 'limite';
  end if;
  insert into quiz_open_answers (user_id, question_id, body) values (auth.uid(), p_question, v_body) returning id into v_id;
  return v_id;
end $$;

-- Solo la función quiz-abiertas (service_role): reserva, guarda la corrección o anota el fallo.
create function public.quiz_open_claim(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a quiz_open_answers; q quiz_open;
begin
  update quiz_open_answers set claimed_at = now(), tries = tries + 1
    where id = p_id and status in ('pendiente', 'fallo') and tries < 3 and (claimed_at is null or status = 'fallo' or claimed_at < now() - interval '1 minute')
    returning * into a;
  if a.id is null then return null; end if;
  select * into q from quiz_open where id = a.question_id;
  return jsonb_build_object('pregunta', q.prompt, 'busca', q.looking_for, 'respuesta', a.body);
end $$;

create function public.quiz_open_grade(p_id uuid, p_ok boolean, p_feedback text) returns void
language sql security definer set search_path = public as $$
  update quiz_open_answers set status = case when p_ok then 'bien' else 'mejorable' end, feedback = left(p_feedback, 800), graded_at = now()
    where id = p_id and status in ('pendiente', 'fallo');
$$;

create function public.quiz_open_failed(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update quiz_open_answers set status = 'fallo' where id = p_id and status = 'pendiente';
$$;

revoke all on function public.quiz_open_admin_list(uuid), public.quiz_open_submit(uuid, text), public.quiz_open_claim(uuid), public.quiz_open_grade(uuid, boolean, text), public.quiz_open_failed(uuid) from public, anon, authenticated;
grant execute on function public.quiz_open_admin_list(uuid), public.quiz_open_submit(uuid, text) to authenticated;
grant execute on function public.quiz_open_claim(uuid), public.quiz_open_grade(uuid, boolean, text), public.quiz_open_failed(uuid) to service_role;

-- submit_quiz suma también las abiertas: cuenta como acierto si alguna respuesta está bien.
-- Si la última se quedó sin corregir por un fallo nuestro, esa pregunta no cuenta ni a favor ni en contra.
do $mig$
declare d text := pg_get_functiondef('public.submit_quiz(uuid, integer[])'::regprocedure);
  v_old text := $o$  if total = 0 then raise exception 'este módulo no tiene quiz'; end if;$o$;
  v_new text := $n$  for qs in select o.id,
      exists (select 1 from quiz_open_answers a where a.question_id = o.id and a.user_id = auth.uid() and a.status = 'bien') as bien,
      (select a.status from quiz_open_answers a where a.question_id = o.id and a.user_id = auth.uid() order by a.created_at desc limit 1) as ultima
    from quiz_open o where o.module_id = p_module and (o.published or is_staff()) loop
    if qs.bien then score := score + 1; total := total + 1;
    elsif coalesce(qs.ultima, '') not in ('pendiente', 'fallo') then total := total + 1; end if;
  end loop;
$n$;
begin
  if position(v_old in d) = 0 then raise exception 'submit_quiz ha cambiado'; end if;
  execute replace(d, v_old, v_new || v_old);
end $mig$;
