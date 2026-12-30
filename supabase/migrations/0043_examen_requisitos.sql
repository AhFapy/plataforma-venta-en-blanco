-- Para hacer el examen: 7 roleplays de Fathom antes de empezar y un solo reloj de 30 minutos para todo.
-- (La cámara encendida se exige en la pantalla; no se graba.)
alter table public.exam_attempts add column roleplays text[] not null default '{}', add column clock_at timestamptz;

-- El reloj arranca al empezar la primera parte y ya no para. 5 s de margen por la red (la voz, 75: la última grabación puede estar subiendo).
create or replace function public.exam_sync(p_id uuid) returns exam_attempts
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  if not exam_open() then raise exception 'sin acceso'; end if;
  select * into a from exam_attempts where id = p_id and user_id = auth.uid() for update;
  if not found then raise exception 'examen no encontrado'; end if;
  if a.status = 'en_curso' then
    if now() > a.clock_at + make_interval(mins => 30, secs => case when a.part = 4 and a.part_started_at is not null then 75 else 5 end) then
      perform exam_finish(p_id);
    end if;
    select * into a from exam_attempts where id = p_id;
  end if;
  return a;
end $$;

create or replace function public.exam_view(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; q jsonb; it exam_items; n jsonb; v exam_voice; sc exam_scenarios; item jsonb; tot int;
begin
  select * into a from exam_attempts where id = p_id;
  select * into sc from exam_scenarios where slug = a.plan->>'scenario';
  tot := case a.part when 1 then jsonb_array_length(a.plan->'situacion') when 2 then jsonb_array_length(a.plan->'error') when 3 then (a.plan->>'steps')::int when 4 then jsonb_array_length(a.plan->'voz') else 0 end;
  if a.status = 'en_curso' and a.part_started_at is not null then
    if a.part in (1, 2) then
      q := a.plan->(case a.part when 1 then 'situacion' else 'error' end)->a.idx;
      select * into it from exam_items where id = (q->>'id')::uuid;
      item := jsonb_build_object('prompt', it.prompt, 'lines', it.lines,
        'options', (select jsonb_agg(it.options[p.v::int + 1] order by p.i) from jsonb_array_elements_text(q->'perm') with ordinality p(v, i)));
    elsif a.part = 3 then
      n := sc.nodes->a.node;
      item := jsonb_build_object('stage', n->'stage', 'lead', n->'lead',
        'options', (select jsonb_agg(n->'options'->p.v->'t' order by p.i) from unnest(a.node_perm) with ordinality p(v, i)),
        'history', (select coalesce(jsonb_agg(jsonb_build_object('lead', x.v->'lead', 'me', x.v->'chose') order by x.i), '[]'::jsonb) from jsonb_array_elements(a.calls) with ordinality x(v, i)));
    elsif a.part = 4 then
      update exam_attempts set seen_at = coalesce(seen_at, now()) where id = p_id;
      select * into v from exam_voice where id = (a.plan->'voz'->>a.idx)::uuid;
      item := jsonb_build_object('context', v.context, 'objection', v.objection, 'audio_url', v.audio_url);
    end if;
  end if;
  return jsonb_build_object('id', a.id, 'status', a.status, 'part', a.part, 'started', a.part_started_at is not null, 'idx', a.idx, 'total', tot,
    'left', case when a.clock_at is not null then greatest(0, ceil(extract(epoch from a.clock_at + interval '30 minutes' - now()))) end,
    'item', item,
    'call', case when a.part = 3 then jsonb_build_object('title', sc.title, 'persona', sc.persona, 'context', sc.context, 'offer', sc.offer) end);
end $$;

create or replace function public.exam_begin(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts;
begin
  a := exam_sync(p_id);
  if a.status = 'en_curso' and a.part_started_at is null then update exam_attempts set part_started_at = now(), clock_at = coalesce(clock_at, now()) where id = p_id; end if;
  return exam_view(p_id);
end $$;

drop function public.exam_start();
create function public.exam_start(p_links text[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; sc exam_scenarios; pl jsonb; steps int; k text; ls text[];
begin
  if not exam_open() then raise exception 'sin acceso'; end if;
  select * into a from exam_attempts where user_id = auth.uid() and status = 'en_curso';
  if found then
    a := exam_sync(a.id);
    if a.status = 'en_curso' then return exam_view(a.id); end if;
  end if;
  -- 7 roleplays distintos, con el enlace de compartir de Fathom (los de /calls/ solo los abre su dueño)
  select array_agg(distinct l) into ls from (select 'https://' || substring(btrim(x) from '^(?:https?://)?(?:www\.)?(fathom\.video/share/[A-Za-z0-9_-]+)/?(?:[?#].*)?$') l from unnest(p_links) x) t where l is not null;
  if coalesce(cardinality(ls), 0) <> 7 or cardinality(p_links) <> 7 then raise exception 'faltan roleplays'; end if;
  -- El lead de la llamada, uno que no le haya tocado antes si queda alguno
  select * into sc from exam_scenarios s where s.active
    order by (select count(*) from exam_attempts x where x.user_id = auth.uid() and x.plan->>'scenario' = s.slug), random() limit 1;
  steps := 0; k := sc.start_node;
  while k is not null loop steps := steps + 1; k := sc.nodes->k->'options'->0->>'next'; end loop;
  -- 20 repartidas por módulo, con más peso para comunicación, estructura y objeciones, y primero las que no ha visto en intentos anteriores
  with vistas as (
    select (q->>'id')::uuid id from exam_attempts x, jsonb_array_elements((x.plan->'situacion') || (x.plan->'error')) q where x.user_id = auth.uid()
  ), voz_vista as (
    select v::uuid id from exam_attempts x, jsonb_array_elements_text(x.plan->'voz') v where x.user_id = auth.uid()
  ), s as (
    select id, module, row_number() over (partition by module order by (id in (select id from vistas)), random()) r from exam_items where part = 'situacion' and active
  )
  select jsonb_build_object(
    'situacion', (select jsonb_agg(jsonb_build_object('id', id, 'perm', exam_perm(4)) order by random()) from (select id from s where r <= (array[1, 2, 2, 2, 2, 2, 3, 3, 3])[module]) x),
    'error', (select jsonb_agg(jsonb_build_object('id', id, 'perm', exam_perm(4))) from (select id from exam_items where part = 'error' and active order by (id in (select id from vistas)), random() limit 3) x),
    'voz', (select jsonb_agg(id) from (select id from exam_voice where active order by (id in (select id from voz_vista)), random() limit 3) x),
    'scenario', sc.slug, 'steps', steps) into pl;
  insert into exam_attempts (user_id, roleplays, plan, node, node_perm)
    values (auth.uid(), ls, pl, sc.start_node, exam_perm(jsonb_array_length(sc.nodes->sc.start_node->'options'))) returning * into a;
  return exam_view(a.id);
end $$;
revoke all on function public.exam_start(text[]) from public, anon;
grant execute on function public.exam_start(text[]) to authenticated;

create or replace function public.exam_result(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a exam_attempts; r jsonb;
begin
  if auth.uid() is null or not exam_open() then raise exception 'sin acceso'; end if;
  select * into a from exam_attempts where id = p_id and (user_id = auth.uid() or is_csm());
  if not found then return null; end if;
  r := jsonb_build_object('id', a.id, 'user_id', a.user_id, 'name', (select full_name from profiles where id = a.user_id), 'status', a.status,
    'started_at', a.started_at, 'finished_at', a.finished_at, 'graded_at', a.graded_at, 'total', a.total, 'scores', a.scores, 'grave', a.grave, 'code', a.code, 'roleplays', to_jsonb(a.roleplays), 'grade_error', a.grade_error,
    'review', (select coalesce(jsonb_agg(jsonb_build_object('module', m, 'title', (select mo.title from modules mo join courses c on c.id = mo.course_id where c.title = 'Venta en Blanco' and mo.position = m), 'ok', ok, 'n', n) order by ok / n, m), '[]'::jsonb)
      from (select (x->>'module')::int m, sum((x->>'pts')::numeric) ok, count(*) n from jsonb_array_elements(a.answers) x group by 1) t where ok / n < .6),
    'voice', (select coalesce(jsonb_agg(jsonb_build_object('objection', ev.objection, 'path', x.v->'path', 'secs', x.v->'secs', 'wait', x.v->'wait', 'transcript', x.v->'transcript', 'score', x.v->'score', 'criteria', x.v->'criteria', 'feedback', x.v->'feedback') order by x.i), '[]'::jsonb)
      from jsonb_array_elements(a.voice) with ordinality x(v, i) join exam_voice ev on ev.id = (x.v->>'id')::uuid));
  if is_csm() then
    r := r || jsonb_build_object('calls', a.calls, 'answers', (select coalesce(jsonb_agg(jsonb_build_object('part', i.part, 'module', i.module, 'prompt', i.prompt, 'lines', i.lines, 'bad_line', i.bad_line, 'line', x.v->'line',
      'chose', i.options[(x.v->>'opt')::int + 1], 'right', i.options[i.correct + 1], 'explanation', i.explanation, 'pts', x.v->'pts') order by x.i), '[]'::jsonb)
      from jsonb_array_elements(a.answers) with ordinality x(v, i) join exam_items i on i.id = (x.v->>'id')::uuid));
  end if;
  return r;
end $$;

drop function public.exam_minutes(int);

-- El examen que tiene a medias, si lo hay
create function public.exam_current() returns uuid
language plpgsql security definer set search_path = public as $$
declare k uuid;
begin
  if not exam_open() then raise exception 'sin acceso'; end if;
  select id into k from exam_attempts where user_id = auth.uid() and status = 'en_curso';
  if k is null then return null; end if;
  return case when (exam_sync(k)).status = 'en_curso' then k end;
end $$;
revoke all on function public.exam_current() from public, anon;
grant execute on function public.exam_current() to authenticated;
